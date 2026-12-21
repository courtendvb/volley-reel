// The drawing of a custom report's court part: what was drawn with the video's own drawing tools, over a
// plain court (or nothing), on a 4:3 picture. Kept in the report's written content as JSON.
import type { Annotation } from './annotation'

export const BOARD = { w: 960, h: 720 }
const LINE = '#33527D'

// The court as seen by a camera behind the near end line, looking at the part of the court asked for:
// from high up (nearly a plan), from the stand, from low down, or from about eye height; straight down the
// court, or from behind its near left or right corner, turned 45°. The net stands on the centre line.
export const COURT_ANGLES = ['top', 'tilt', 'low', 'eye'] as const
export type CourtAngle = typeof COURT_ANGLES[number]
export const COURT_RANGES = ['full', 'near', 'far', 'near3', 'far3'] as const
export type CourtRange = typeof COURT_RANGES[number]
export const COURT_TURNS = ['front', 'left', 'right'] as const
export type CourtTurn = typeof COURT_TURNS[number]
// zoom: times the usual size, about the middle; turn: none is straight down the court
// aspect: the picture's width over its height (a data slide's 16:9); missing: the report's 4:3.
// pan: how far the court is moved on the picture, as shares of its width and height; missing: in the middle.
// tall: a court part's picture as tall as this over its width (the report's is 0.75): the court and what is
// drawn keep their size on the page, a taller picture shows more above and below them (frameOf).
// paint: the court's floor painted under everything, the front zones darker than the back ones; missing: bare lines.
export const COURT_PAINTS = ['wood', 'gray', 'blue', 'orange'] as const
export type CourtPaint = typeof COURT_PAINTS[number]
export interface CourtView { angle: CourtAngle; range: CourtRange; zoom?: number; turn?: CourtTurn; aspect?: number; pan?: [number, number]; tall?: number; paint?: CourtPaint }
// A picture's width and height (its height always BOARD.h, what line widths and text sizes go by), and how
// much smaller everything is drawn on it than on the report's 4:3 for the same size on the page.
export function frameOf(tall?: number): { w: number; h: number; k: number } {
  if (!tall || Math.abs(tall - BOARD.h / BOARD.w) < 1e-9) return { w: BOARD.w, h: BOARD.h, k: 1 }
  const w = BOARD.h / tall
  return { w, h: BOARD.h, k: w / BOARD.w }
}
export const PAN_MOST = 0.6
export const COURT_VIEW: CourtView = { angle: 'tilt', range: 'full' }
const TURN: Record<CourtTurn, number> = { front: 0, left: 45, right: -45 } // degrees the camera is taken round the court's middle
const ELEVATION: Record<CourtAngle, number> = { top: 78, tilt: 50, low: 26, eye: 12 } // degrees above the floor; eye: about a standing coach's eyes
// Metres from the near end line: the court runs 0–18, the net at 9.
const SPAN: Record<CourtRange, [number, number]> = { full: [0, 18], near: [0, 9], far: [9, 18], near3: [0, 13.5], far3: [4.5, 18] }
const NET = { top: 2.43, depth: 1, post: 2.55, postOut: 1, antenna: 0.8 }
const SIDE_ROOM = 1.6, END_ROOM = 2, CUT_ROOM = 0.4

export type P3 = [number, number, number] // across (0–9), up, along (0 at the near end line)
function camera(view: CourtView) {
  const [z0, z1] = SPAN[view.range]
  const th0 = (ELEVATION[view.angle] * Math.PI) / 180, ps0 = (TURN[view.turn ?? 'front'] * Math.PI) / 180
  const zc = (z0 + z1) / 2, dist = 1.5 * Math.max(z1 - z0, 11) + 4, back = dist * Math.cos(th0)
  // The eye: behind the middle of what is shown, raised, and taken round it by the turn.
  const eye: P3 = [4.5 - back * Math.sin(ps0), dist * Math.sin(th0), zc - back * Math.cos(ps0)]
  type Basis = { right: P3; up: P3; fwd: P3 }
  const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  // Looking ps round from straight down the court and th below level.
  const basis = (th: number, ps: number): Basis => ({
    right: [Math.cos(ps), 0, -Math.sin(ps)],
    up: [Math.sin(ps) * Math.sin(th), Math.cos(th), Math.cos(ps) * Math.sin(th)],
    fwd: [Math.sin(ps) * Math.cos(th), -Math.sin(th), Math.cos(ps) * Math.cos(th)],
  })
  // Across and down the picture, the look in its middle.
  const look = (b: Basis) => (p: P3): [number, number] => {
    const v: P3 = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], depth = dot(v, b.fwd)
    return [dot(v, b.right) / depth, -dot(v, b.up) / depth]
  }
  // What has to fit in the picture: the floor shown, with room beyond the ends that are the court's own,
  // and the net's top when the net is shown.
  const lo = z0 === 0 ? -END_ROOM : z0 - CUT_ROOM, hi = z1 === 18 ? 18 + END_ROOM : z1 + CUT_ROOM
  const fit: P3[] = [[-SIDE_ROOM, 0, lo], [9 + SIDE_ROOM, 0, lo], [-SIDE_ROOM, 0, hi], [9 + SIDE_ROOM, 0, hi]]
  if (z0 <= 9 && z1 >= 9) fit.push([-NET.postOut, NET.post, 9], [9 + NET.postOut, NET.post, 9], [0, NET.top + NET.antenna, 9], [9, NET.top + NET.antenna, 9])
  // The camera is turned to look at the middle of what it shows, so the middle of the picture is where it
  // looks: as a video's camera, which the shapes laid on a video's court work back from its corners.
  let th = th0, ps = ps0
  for (let n = 0; n < 8; n++) {
    const q = fit.map(look(basis(th, ps))), mid = (k: 0 | 1) => (Math.min(...q.map(x => x[k])) + Math.max(...q.map(x => x[k]))) / 2
    th += Math.atan(mid(1)); ps += Math.atan(mid(0))
  }
  const b = basis(th, ps), raw = look(b), pts = fit.map(raw)
  // A taller or shorter court part: the court fitted as on the report's 4:3, then drawn as big on the page.
  const frame = frameOf(view.tall), fitW = view.tall ? BOARD.w : BOARD.h * (view.aspect ?? BOARD.w / BOARD.h)
  const W = view.tall ? frame.w : fitW, H = BOARD.h
  const k = Math.min((fitW * 0.47) / Math.max(...pts.map(q => Math.abs(q[0]))), (H * 0.46) / Math.max(...pts.map(q => Math.abs(q[1])))) * (view.zoom ?? 1) * (view.tall ? frame.k : 1)
  const [px, py] = view.pan ?? [0, 0]
  const at = (p: P3): [number, number] => { const [x, y] = raw(p); return [(W / 2 + x * k) / W + px, (H / 2 + y * k) / H + py] }
  // The spot on the floor under a point of the picture (metres across, along); null above the horizon.
  const floor = ([u, v]: [number, number]): [number, number] | null => {
    const sx = ((u - px) * W - W / 2) / k, sy = ((v - py) * H - H / 2) / k
    const dir = [0, 1, 2].map(i => b.right[i] * sx - b.up[i] * sy + b.fwd[i]) as P3
    if (dir[1] >= -1e-9) return null
    const t = -eye[1] / dir[1]
    return [eye[0] + t * dir[0], eye[2] + t * dir[2]]
  }
  // How far a point is from the camera, along its look: for drawing the nearer parts last.
  const depth = (p: P3) => dot([p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], b.fwd)
  return { z0, z1, at, floor, depth, w: W, h: H, zoom: view.zoom ?? 1 }
}
export type CourtCamera = Omit<ReturnType<typeof camera>, 'z0' | 'z1'>
export const courtCamera = (view: CourtView): CourtCamera => camera(view)
// The court's four corners on the picture, as a court fitted to a video gives them (far left, far right,
// near left, near right): so the shapes laid on a video's court can be laid on this one.
export function courtCorners(view: CourtView): [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }] {
  return cornersAt(view, 0)
}
// The same corners BOX_Z metres above the floor: with these, where anything in the air is on the picture.
export const BOX_Z = 3
export const courtRoof = (view: CourtView) => cornersAt(view, BOX_Z)
function cornersAt(view: CourtView, up: number): ReturnType<typeof courtCorners> {
  const { at } = camera(view), pt = (x: number, z: number) => { const [u, v] = at([x, up, z]); return { x: u, y: v } }
  return [pt(0, 18), pt(9, 18), pt(0, 0), pt(9, 0)]
}

// The floor's plain colours. The back ones are pale, so that the mannequins (tan), the landings and what is
// written stand out on them.
const PLAIN: Record<Exclude<CourtPaint, 'wood'>, { front: string; back: string }> = {
  gray: { front: '#A9B2BF', back: '#E7EAEF' },
  blue: { front: '#86AFD8', back: '#DCE9F6' },
  orange: { front: '#E08A5B', back: '#FBEDE2' },
}
const ZONES = [[0, 6, 'back'], [6, 12, 'front'], [12, 18, 'back']] as const // metres along the court
function plainFloor(view: CourtView, look: { front: string; back: string }): Annotation[] {
  const { z0, z1, at } = camera(view)
  return ZONES.flatMap(([from, to, zone]): Annotation[] => {
    const a = Math.max(from, z0), b = Math.min(to, z1)
    return a >= b ? [] : [{ id: `court-paint-${from}`, kind: 'polygon', color: look[zone], width: 0.6, fill: look[zone], fillOpacity: 1, locked: true, points: ([[0, 0, a], [9, 0, a], [9, 0, b], [0, 0, b]] as P3[]).map(at) }]
  })
}
// The wooden floor, walnut in front and white ash behind: boards along the court, 30 across, their ends
// staggered, each a little lighter or darker than the next with a line of grain in it. The same boards
// every time it is drawn.
const WOOD = { front: { board: [142, 100, 72], seam: '#6B4830' }, back: { board: [236, 230, 219], seam: '#CFC6B6' } }
const BOARD_WIDE = 0.3, BOARD_LONG = 2.4
const chance = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) } // 0-1
function woodFloor(view: CourtView): Annotation[] {
  const { z0, z1, at } = camera(view), out: Annotation[] = []
  for (const [from, to, zone] of ZONES) {
    const look = WOOD[zone]
    const a = Math.max(from, z0), b = Math.min(to, z1)
    if (a >= b) continue
    for (let i = 0; i < 9 / BOARD_WIDE - 1e-9; i++) {
      const x = i * BOARD_WIDE, r = x + BOARD_WIDE, start = -chance(i, from + 1) * BOARD_LONG
      for (let n = 0; from + start + n * BOARD_LONG < b; n++) {
        const s = Math.max(a, from + start + n * BOARD_LONG), e = Math.min(b, from + start + (n + 1) * BOARD_LONG)
        if (e <= s) continue
        const id = `${from}-${i}-${n}`, tint = 0.93 + 0.12 * chance(i + 7, from * 10 + n)
        out.push({ id: `court-paint-${id}`, kind: 'polygon', color: look.seam, width: 0.6, fill: `#${look.board.map(c => Math.min(255, Math.round(c * tint)).toString(16).padStart(2, '0')).join('')}`, fillOpacity: 1, locked: true,
          points: ([[x, 0, s], [r, 0, s], [r, 0, e], [x, 0, e]] as P3[]).map(at) })
        const g = x + BOARD_WIDE * (0.25 + 0.5 * chance(i, from * 10 + n + 3)), sway = BOARD_WIDE * 0.16
        out.push({ id: `court-paint-grain-${id}`, kind: 'polyline', color: look.seam, width: 0.6, opacity: 0.45, locked: true,
          points: ([0, 0.25, 0.5, 0.75, 1].map((q, j) => [g + (j % 2 ? sway : -sway) * chance(i + j, n), 0, s + (e - s) * q]) as P3[]).map(at) })
      }
    }
  }
  return out
}

export function courtLines(view: CourtView = COURT_VIEW): Annotation[] {
  const { z0, z1, at } = camera(view)
  const line = (id: string, points: P3[], width = 3, color = LINE, dash?: 'dash'): Annotation =>
    ({ id: `court-${id}`, kind: 'polyline', color, width, points: points.map(at), locked: true, ...(dash ? { dash } : {}) })
  const shown = (z: number) => z >= z0 - 1e-9 && z <= z1 + 1e-9
  const across = (id: string, z: number, width?: number) => (shown(z) ? [line(id, [[0, 0, z], [9, 0, z]], width)] : [])
  const beyond = (id: string, z: number) => (shown(z) ? [line(`${id}-l`, [[-1.5, 0, z], [0, 0, z]], 3, LINE, 'dash'), line(`${id}-r`, [[9, 0, z], [10.5, 0, z]], 3, LINE, 'dash')] : [])
  const floor = (far: boolean): Annotation[] => {
    const a = far ? Math.max(z0, 9) : z0, b = far ? z1 : Math.min(z1, 9)
    if (a >= b) return []
    const ends = far ? [18, 12] : [0, 6]
    return [
      line(`left-${far ? 'far' : 'near'}`, [[0, 0, a], [0, 0, b]]), line(`right-${far ? 'far' : 'near'}`, [[9, 0, a], [9, 0, b]]),
      ...across(`end-${far ? 'far' : 'near'}`, ends[0]), ...across(`attack-${far ? 'far' : 'near'}`, ends[1]), ...beyond(`attack-${far ? 'far' : 'near'}-x`, ends[1]),
    ]
  }
  const net: Annotation[] = !shown(9) ? [] : [
    { id: 'court-net', kind: 'polygon', color: '#475569', width: 1.5, fill: '#64748B', fillOpacity: 0.14, locked: true,
      points: ([[-0.5, NET.top - NET.depth, 9], [9.5, NET.top - NET.depth, 9], [9.5, NET.top, 9], [-0.5, NET.top, 9]] as P3[]).map(at) },
    ...Array.from({ length: 19 }, (_, i) => line(`mesh-${i}`, [[i * 0.5, NET.top - NET.depth, 9], [i * 0.5, NET.top, 9]], 1, '#94A3B8')),
    line('net-top', [[-0.5, NET.top, 9], [9.5, NET.top, 9]], 5, '#1E293B'),
    line('post-l', [[-NET.postOut, 0, 9], [-NET.postOut, NET.post, 9]], 6, '#64748B'), line('post-r', [[9 + NET.postOut, 0, 9], [9 + NET.postOut, NET.post, 9]], 6, '#64748B'),
    line('cable-l', [[-NET.postOut, NET.top, 9], [-0.5, NET.top, 9]], 2, '#64748B'), line('cable-r', [[9.5, NET.top, 9], [9 + NET.postOut, NET.top, 9]], 2, '#64748B'),
    line('antenna-l', [[0, NET.top - NET.depth, 9], [0, NET.top + NET.antenna, 9]], 3, '#DC2626'), line('antenna-r', [[9, NET.top - NET.depth, 9], [9, NET.top + NET.antenna, 9]], 3, '#DC2626'),
  ]
  // Far to near, so the net stands over the far court and the near court's lines over the net's feet.
  const all = [...(!view.paint ? [] : view.paint === 'wood' ? woodFloor(view) : plainFloor(view, PLAIN[view.paint])), ...floor(true), ...across('centre', 9, 6), ...net, ...floor(false)], { k } = frameOf(view.tall)
  return k === 1 ? all : all.map(a => (a.kind === 'text' || a.kind === 'image' ? a : { ...a, width: a.width * k })) // as thick on the page
}
// A view as a court part keeps it: only what is not the usual.
export const courtViewPart = (v: CourtView) => ({ turn: v.turn && v.turn !== 'front' ? v.turn : undefined, angle: v.angle === COURT_VIEW.angle ? undefined : v.angle, range: v.range === COURT_VIEW.range ? undefined : v.range, zoom: v.zoom && Math.round(v.zoom * 100) !== 100 ? Math.round(v.zoom * 100) : undefined, pan: panPart(v.pan), paint: v.paint })
const panPart = (p: [number, number] | undefined): [number, number] | undefined => {
  const r = (x: number) => Math.round(Math.max(-PAN_MOST, Math.min(PAN_MOST, x)) * 1000) / 1000
  return p && (r(p[0]) || r(p[1])) ? [r(p[0]), r(p[1])] : undefined
}
export const courtViewOf = (b: { angle?: CourtAngle; range?: CourtRange; zoom?: number; turn?: CourtTurn; pan?: [number, number]; tall?: number; paint?: CourtPaint }): CourtView => ({ angle: b.angle ?? COURT_VIEW.angle, range: b.range ?? COURT_VIEW.range, ...(b.zoom ? { zoom: b.zoom / 100 } : {}), ...(b.turn && b.turn !== 'front' ? { turn: b.turn } : {}), ...(panPart(b.pan) ? { pan: panPart(b.pan) } : {}), ...(b.tall ? { tall: b.tall / 100 } : {}), ...(b.paint ? { paint: b.paint } : {}) })

const KINDS = ['text', 'arrow', 'circle', 'rect', 'freehand', 'polyline', 'polygon']
// What a part has drawn on it, read back; anything unreadable is left out.
export function boardObjects(value: string | undefined): Annotation[] {
  try {
    const v: unknown = JSON.parse(value || '[]')
    if (!Array.isArray(v)) return []
    return v.filter((a): a is Annotation => !!a && typeof a === 'object' && typeof (a as Annotation).id === 'string' && KINDS.includes((a as Annotation).kind))
  } catch { return [] }
}
export const boardValue = (list: Annotation[]) => { const own = list.filter(a => !a.locked); return own.length ? JSON.stringify(own) : '' }

// What is written over a figure or table of the report: the objects, and the size of the cell they were
// drawn on (the picture laid over it is made in that shape). Kept under `<cell>:ink` in the content.
export const inkKey = (cell: string) => `${cell}:ink`
// on: the figures it was drawn over (figureMark), to tell when they have changed since; missing in older ones.
export interface Ink { w: number; h: number; list: Annotation[]; on?: string }
export function readInk(value: string | undefined): Ink | null {
  try {
    const v = JSON.parse(value || 'null') as { w?: unknown; h?: unknown; list?: unknown; on?: unknown } | null
    const size = (n: unknown): n is number => typeof n === 'number' && n > 0 && n <= 4000
    if (!v || !size(v.w) || !size(v.h)) return null
    const list = boardObjects(JSON.stringify(v.list ?? []))
    return list.length ? { w: v.w, h: v.h, list, ...(typeof v.on === 'string' ? { on: v.on } : {}) } : null
  } catch { return null }
}
export const inkValue = (w: number, h: number, list: Annotation[], on?: string) => (list.some(a => !a.locked) ? JSON.stringify({ w, h, list: list.filter(a => !a.locked), ...(on ? { on } : {}) }) : '')

// A short mark of the words and numbers in a cell: another mark, other figures. Not a security hash.
export function figureMark(text: string): string {
  let a = 0x811c9dc5
  for (const c of text.replace(/\s+/g, ' ').trim()) a = Math.imul(a ^ c.codePointAt(0)!, 0x01000193)
  return (a >>> 0).toString(16).padStart(8, '0')
}
// The cells whose figures are no longer those they were written over (a circle on a table's third row may
// now be round another player). now: the marks of the cells as they are drawn.
export function changedInks(content: Record<string, string>, now: Record<string, string>): string[] {
  return Object.keys(now).filter(cell => {
    const on = readInk(content[inkKey(cell)])?.on
    return on !== undefined && on !== now[cell]
  })
}
// The same content with those cells' writing taken as right for the figures there now.
export function keepInks(content: Record<string, string>, cells: string[], now: Record<string, string>): Record<string, string> {
  return { ...content, ...Object.fromEntries(cells.flatMap(cell => {
    const ink = readInk(content[inkKey(cell)])
    return ink && now[cell] ? [[inkKey(cell), inkValue(ink.w, ink.h, ink.list, now[cell])]] : []
  })) }
}
