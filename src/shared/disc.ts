import { discPair, type Annotation, type DiscShape } from './annotation'
import { dragHandle, handlesOf, type Handle } from './annotationEdit'
import { courtCamera, floorAt, homography, project, type CourtFit, type Pt } from './court'
import { mix } from './overlayDraw'

// A round disc standing on the court, with a thickness (a cylinder), drawn in the court's
// perspective: its centre in court units (u across, v from the far end line, 0..1), its radius and
// height in metres. Seen through the camera recovered from the fitted court, so the top sits higher
// in the picture the thicker it is.
export interface FloorDisc { u: number; v: number; r: number; z: number }
export type DiscPart = FloorDisc & { part: 'top' | 'side' }

const COURT_W = 9, COURT_L = 18, STEPS = 48
const PW0 = 1600, PH0 = 900 // a 16:9 picture in pixels, for the camera; the result is 0..1
// pic: the picture's shape where it is not a video's 16:9 (a report's 4:3 court drawing), any size.
type Pic = { w: number; h: number }

// The disc's top (an ellipse in perspective) and the outline of the whole solid (its side, seen as
// the hull of the bottom and top rims), as points of the picture (0..1). Without a camera to tell
// heights, or no thickness, both are the floor's ring.
export function discOutline(corners: CourtFit['corners'], d: FloorDisc, pic?: Pic): { top: [number, number][]; side: [number, number][] } {
  const PW = pic ? 1600 : PW0, PH = pic ? (1600 * pic.h) / pic.w : PH0
  const ring = (at: (u: number, v: number) => Pt) => Array.from({ length: STEPS }, (_, i) => {
    const a = (i / STEPS) * Math.PI * 2
    return at(d.u + (d.r / COURT_W) * Math.cos(a), d.v + (d.r / COURT_L) * Math.sin(a))
  })
  const cam = d.z > 0 ? courtCamera(corners.map(c => ({ x: c.x * PW, y: c.y * PH })) as [Pt, Pt, Pt, Pt], PW, PH) : null
  const out = (ps: Pt[]) => ps.map(p => [round(p.x), round(p.y)] as [number, number])
  if (!cam) {
    const H = homography(corners), floor = out(ring((u, v) => project(H, u, v)))
    return { top: floor, side: floor }
  }
  const norm = (p: Pt) => ({ x: p.x / PW, y: p.y / PH })
  const bottom = ring((u, v) => norm(cam(u, v, 0))), top = ring((u, v) => norm(cam(u, v, d.z)))
  return { top: out(top), side: out(hull([...bottom, ...top])) }
}

// The disc as two filled polygons in one group: the side in a darker shade, then the top over it;
// both take the outline, so it goes round the whole solid and the top's rim. Each keeps the disc, so its thickness can be changed later.
export function discShapes(corners: CourtFit['corners'], d: FloorDisc, s: { color: string; fill: string; fillOpacity: number; width: number; dash?: Annotation['dash'] },
  ids: { side: string; top: string; group: string }, pic?: Pic): [Annotation, Annotation] {
  const o = discOutline(corners, d, pic)
  const common = { kind: 'polygon' as const, groupId: ids.group, fillOpacity: s.fillOpacity, ...(s.dash ? { dash: s.dash } : {}) }
  return [
    { ...common, id: ids.side, color: s.color, width: s.width, fill: mix(s.fill, '#000000', 0.35), points: o.side, disc: { ...d, part: 'side' } }, // the outline round the whole solid
    { ...common, id: ids.top, color: s.color, width: s.width, fill: s.fill, points: o.top, disc: { ...d, part: 'top' } },
  ]
}

// The disc one of whose parts has this id, again with a new size or thickness (or none: stood again where
// it was moved to, as large as it is seen there), each part keeping its own look. Where it stands is taken
// from the picture: a disc dragged since it was drawn keeps its new place (its centre moved on the floor as
// far as its top was moved in the picture). Left as it is where it can't stand (past the horizon).
export function reshapeDisc(list: Annotation[], id: string, corners: CourtFit['corners'], patch: Partial<FloorDisc>, pic?: Pic): Annotation[] {
  const pair = discPair(list, id), was = pair && standing(pair.top, corners, pic)
  if (!pair || !was) return list
  const d = { ...was, ...patch }, o = discOutline(corners, d, pic)
  if (![...o.top, ...o.side].every(p => p.every(v => v > -2 && v < 3))) return list // (NaN too) reaches past the horizon
  return list.map(a => (a === pair.side ? { ...pair.side, points: o.side, disc: { ...d, part: 'side' } }
    : a === pair.top ? { ...pair.top, points: o.top, disc: { ...d, part: 'top' } } : a))
}

// Where a disc stands now and its size, from its top as it is in the picture.
function standing(top: DiscShape, corners: CourtFit['corners'], pic?: Pic): FloorDisc | null {
  const { part: _p, ...d } = top.disc
  if (!top.points.length) return d
  const was = discOutline(corners, d, pic).top[0], now = top.points[0], dx = now[0] - was[0], dy = now[1] - was[1]
  if (Math.hypot(dx, dy) <= 1e-4) return d
  const c = project(homography(corners), d.u, d.v), f = floorAt({ corners }, { x: c.x + dx, y: c.y + dy })
  return f && { ...d, u: f.x, v: f.y }
}

// Its handles, on the rim of its top: the highest one sets the thickness, the others the radius. Without
// a court to stand on, those of a box round the whole of it. Null: not a disc.
const RIM = [0, STEPS / 4, STEPS / 2, (STEPS * 3) / 4]
export function discHandles(list: Annotation[], id: string, corners: CourtFit['corners'] | null, pic?: Pic): Handle[] | null {
  const pair = discPair(list, id)
  if (!pair) return null
  const { side, top } = pair, rim = top.points
  if (!corners || rim.length !== STEPS) return handlesOf({ ...side, points: [...side.points, ...rim] })
  const high = RIM.reduce((b, i) => (rim[i][1] < rim[b][1] ? i : b))
  const thick = !!heights(corners, pic) // a court seen from straight above shows no heights
  return RIM.map(i => ({ id: `${thick && i === high ? 'z' : 'r'}${i}`, kind: thick && i === high ? 'ctrl' as const : 'resize' as const, x: rim[i][0], y: rim[i][1] }))
}

// One of those handles dragged to (x, y): the whole disc, its centre staying where it stands.
export function dragDisc(list: Annotation[], id: string, handle: string, x: number, y: number, corners: CourtFit['corners'] | null, pic?: Pic, keepAspect = false): Annotation[] {
  const pair = discPair(list, id)
  if (!pair) return list
  const m = /^([rz])(\d+)$/.exec(handle)
  if (!corners || !m) {
    const n = pair.side.points.length
    const { a } = dragHandle({ ...pair.side, points: [...pair.side.points, ...pair.top.points] }, handle, x, y, { keepAspect })
    if (a.kind !== 'polygon') return list
    return list.map(o => (o === pair.side ? { ...pair.side, points: a.points.slice(0, n) } : o === pair.top ? { ...pair.top, points: a.points.slice(n) } : o))
  }
  const d = standing(pair.top, corners, pic), up = heights(corners, pic)
  if (!d) return list
  if (m[1] === 'z') {
    if (!up) return list
    const a = (Number(m[2]) / STEPS) * Math.PI * 2, u = d.u + (d.r / COURT_W) * Math.cos(a), v = d.v + (d.r / COURT_L) * Math.sin(a)
    let lo = 0, hi = MAX_Z // the higher, the further up the picture
    for (let i = 0; i < 20; i++) { const z = (lo + hi) / 2; if (up(u, v, z).y > y) lo = z; else hi = z }
    return reshapeDisc(list, id, corners, { z: step(lo) }, pic)
  }
  // The radius is measured on the plane the top lies in.
  const raised = up && d.z > 0 ? [up(0, 0, d.z), up(1, 0, d.z), up(0, 1, d.z), up(1, 1, d.z)] as CourtFit['corners'] : corners
  const f = floorAt({ corners: raised }, { x, y })
  return f ? reshapeDisc(list, id, corners, { r: step(Math.min(9, Math.max(0.1, Math.hypot((f.x - d.u) * COURT_W, (f.y - d.v) * COURT_L)))) }, pic) : list
}
const MAX_Z = 5 // metres
const step = (m: number) => Math.round(m * 20) / 20 // to 5 cm

// A point so many metres over the floor, in the picture (0..1); null when the court can't tell heights.
function heights(corners: CourtFit['corners'], pic?: Pic): ((u: number, v: number, z: number) => Pt) | null {
  const PW = PW0, PH = pic ? (PW0 * pic.h) / pic.w : PH0
  const cam = courtCamera(corners.map(c => ({ x: c.x * PW, y: c.y * PH })) as [Pt, Pt, Pt, Pt], PW, PH)
  return cam && ((u, v, z) => { const p = cam(u, v, z); return { x: p.x / PW, y: p.y / PH } })
}

// Discs' sides follow their tops: a darker shade of the top's fill at its opacity, and the same
// outline (after the top's look was changed).
export function syncDiscSides(list: Annotation[]): Annotation[] {
  return list.map(a => {
    const pair = discPair(list, a.id)
    if (!pair || a !== pair.side) return a
    const top = pair.top, fill = top.fill ?? top.color
    const { dash: _d, lineOpacity: _l, ...rest } = pair.side
    return { ...rest, fill: mix(fill, '#000000', 0.35), color: top.color, width: top.width, fillOpacity: top.fillOpacity ?? 1, ...(top.dash ? { dash: top.dash } : {}),
      ...(top.lineOpacity !== undefined ? { lineOpacity: top.lineOpacity } : {}), ...(top.opacity !== undefined ? { opacity: top.opacity } : {}) }
  })
}

const round = (v: number) => Math.round(v * 10000) / 10000

// Convex hull (monotone chain).
function hull(ps: Pt[]): Pt[] {
  const p = [...ps].sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: Pt[] = [], upper: Pt[] = []
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q) }
  for (const q of [...p].reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q) }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}
