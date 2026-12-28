// The serve scouting sheet (serveScout.ts) as A4 portrait pages of HTML, for the screen and the PDF
// alike: the team and its totals at the top, then four players across and three down (sheetPages),
// each with their serves drawn on the receiving court in perspective (the server at the top, beyond
// the net) and a faint cone over where most of each kind went, their BP% / S= / Ace, the kinds of
// serve and where most went. The lines under each card are left for notes by hand.
import { CONE_COLOR as FAN_COLOR, coneShares, coneSpan } from './court'
import { aceHot, cardNotes, COURSE_NAMES, COURSES, serveIdx, sheetPages, TYPE_NAMES, type Server, type ServeScout, type ServeLine, type ServeType } from './serveScout'
import type { PlayerRole } from './types'

export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
export const pc = (v: number) => `${Math.round(v * 100)}%`
export const rate = (n: number, of: number) => (of ? pc(n / of) : '–')
export const dateOf = (d: string) => d.split('-').reverse().join('/')

export const TYPE_COLOR: Record<ServeType, string> = { jump: '#DC2626', float: '#EAB308' }
// The colours chosen in 設定 → 資料の色 (a missing or malformed one: the usual).
export type TypeColors = Record<ServeType, string>
export const cleanTypeColors = (v: unknown): TypeColors => {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<ServeType, unknown>>
  const ok = (x: unknown, d: string) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toUpperCase() : d)
  return { jump: ok(o.jump, TYPE_COLOR.jump), float: ok(o.float, TYPE_COLOR.float) }
}
const NO_TYPE = '#94A3B8'
export const ROLE_FILL: Record<PlayerRole, string> = { OP: '#DC2626', MB: '#16A34A', OH: '#2563EB', S: '#FACC15', L: '#64748B' }
// Floats drawn first, jumps last (on top), as the hand-made sheets show the jump serves most.
const SERVE_ORDER: ServeType[] = ['float', 'jump']

// The court in one perspective, as seen from behind the receivers' end line: their end line at the
// bottom (widest), the net, the server's half beyond it (narrower and shorter, as further away), and
// room behind its end line for where the server stood. The side lines run straight from the bottom
// to the top (one vanishing point), so nothing bends at the net.
// x across 0–1 as the receivers see it; depth 0 (net) – 1 (end line) on either side.
// The shape: persp how strongly it narrows into the distance (0: seen from straight above, no
// narrowing), height how tall the drawing is (it is always 100 wide), half: half the court's width at the
// receivers' end line (missing: END_HALF), beyond: how far along it is drawn (of the whole length; missing: BEYOND).
export interface CourtShape { persp: number; height: number; half?: number; beyond?: number }
export const COURT_SHAPE: CourtShape = { persp: 0.8, height: 65 }
// The shapes to choose from, numbered as 角度 1–3 (the weakest to the strongest perspective), then the plan from straight above. The plan is squashed on purpose, so it isn't too tall for a card;
// it is narrower, as nothing narrows into the distance: hits from wide of the side lines need the room.
export const COURT_SHAPES: { id: string; label: string; shape: CourtShape }[] = [
  { id: 'std', label: '1', shape: COURT_SHAPE },
  { id: '5', label: '2', shape: { persp: 1.3, height: 65 } },
  { id: '6', label: '3', shape: { persp: 1.8, height: 65 } },
  { id: 'flat', label: '2D', shape: { persp: 0, height: 78, half: 41 } },
]
// Which of them a shape is, by its numbers: a saved report's comes back as a copy.
export const courtShapeId = (g: CourtShape = COURT_SHAPE) => COURT_SHAPES.find(x => x.shape.persp === g.persp && x.shape.height === g.height)?.id ?? 'std'
// The shape a saved report is drawn in now: one no longer offered (there were a stronger perspective and a
// taller court) is the one narrowing most nearly as much.
export const keptShape = (g: CourtShape): CourtShape => (COURT_SHAPES.some(x => x.shape.persp === g.persp && x.shape.height === g.height) ? g
  : COURT_SHAPES.map(x => x.shape).reduce((a, b) => (Math.abs(b.persp - g.persp) < Math.abs(a.persp - g.persp) ? b : a)))
// An attack chart's plan leaves out the back of the attackers' side: only the first 5.4 m from the net are
// drawn (of 5199 attacks, 2 were hit from further back), so the side they land on is larger.
const ATTACK_FLAT: CourtShape = { persp: 0, height: 70, half: 41, beyond: 0.8 }
export const attackShape = (g: CourtShape = COURT_SHAPE): CourtShape => (g.persp === 0 ? ATTACK_FLAT : g)
// The serve sheet's own plan: it has the room for a court nearer its real proportions, 1.65 times as long
// as wide (really 2). Elsewhere a court is only 30 mm tall, and one that long would be tiny.
// Only 1.45 m behind the servers' end line shows (of 3717 serves, none was hit from further back).
const SERVE_FLAT: CourtShape = { persp: 0, height: 112, half: 31, beyond: 1.05 }
// The courts in perspective fill a card's width already, so there they are drawn deeper instead.
const SERVE_DEEPER = 1.37
export const serveSheetShape = (g: CourtShape = COURT_SHAPE): CourtShape => (g.persp === 0 ? SERVE_FLAT : { ...g, height: Math.round(g.height * SERVE_DEEPER) })
const W = 100, END_HALF = 48, BEYOND = 1.2 // half the width at the receivers' end line; how far past the far end line is drawn (of the whole length)
let G: CourtShape = COURT_SHAPE // the shape being drawn: court() and cones() set it for their call
const halfOf = (g: CourtShape) => g.half ?? END_HALF
const rise = (g: CourtShape) => { const b = g.beyond ?? BEYOND; return (g.height - 5) * (1 + g.persp * b) / b }
const withShape = <T>(g: CourtShape, f: () => T): T => { const was = G; G = g; try { return f() } finally { G = was } }
// The court drawing's size (its viewBox), for placing the cones over its picture in the Excel file.
export const courtView = (g: CourtShape = COURT_SHAPE) => ({ w: W, h: g.height })
export const COURT_VIEW = courtView()
// A point u along the whole court, from the receivers' end line (0) to the server's (1): how wide the
// court is drawn there (scale 1 at the bottom) and how far up.
const scale = (u: number) => 1 / (1 + G.persp * u)
const up = (u: number) => rise(G) * u * scale(u)
const place = (x: number, u: number): [number, number] => [W / 2 + (x - 0.5) * 2 * halfOf(G) * scale(u), G.height - 2 - up(u)]

// The court of a drawing of this shape, for what stands on it (chartDoll.ts): where a spot of the floor
// is on the drawing (x across 0–1, u along 0–1 from the receivers' end line, in the viewBox's units), how
// many of them a metre across is there, and the spot under a point of the drawing (null above the far
// distance). Off the court too.
export function chartFloor(g: CourtShape) {
  const k = rise(g)
  {
    const on = (x: number, u: number) => withShape(g, () => place(x, u))
    const metre = (u: number) => (2 * halfOf(g) * (1 / (1 + g.persp * u))) / 9
    const under = (sx: number, sy: number): [number, number] | null => {
      const above = g.height - 2 - sy, d = k - g.persp * above
      if (d <= 1e-6) return null
      const u = above / d
      return [0.5 + (sx - W / 2) / (2 * halfOf(g) / (1 + g.persp * u)), u]
    }
    return { w: W, h: g.height, on, metre, under }
  }
}
const at = (x: number, depth: number): [number, number] => place(x, 0.5 - depth / 2)
const serverAt = (x: number, depth: number): [number, number] => place(x, 0.5 + depth / 2)
const NET_Y = () => at(0, 0)[1]
const END_Y = () => at(0, 1)[1]
const pt = ([x, y]: [number, number]) => `${x.toFixed(1)},${y.toFixed(1)}`
// Where a serve starts on the drawing: where the server stood, on their side.
const start = (l: ServeLine) => serverAt(l.from, l.fromDepth)

// The convex hull of points (Andrew's monotone chain), in order round it.
function hull(ps: [number, number][]): [number, number][] {
  const p = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: [number, number][]) => {
    const out: [number, number][] = []
    for (const q of list) { while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop(); out.push(q) }
    return out.slice(0, -1)
  }
  return [...half(p), ...half([...p].reverse())]
}

// What the courts show: the zone lines (the attack lines are always drawn), each serve's line from the
// server, the dots where they landed, and the cones (a polygon round the landings, a triangle from the
// server out to them, or none). Any of them may be left out: only the cones, say.
export type ConeShape = 'polygon' | 'triangle' | 'none'
// heat: a heat map of where the balls landed, under the rest.
// fan: the share of the shots in each of five equal angles from where they were hit, as the video's
// overlay draws them (the attack sheet's).
// fanClear: how see-through the fan's fills are over a heat map, 0–1 (missing: FAN_CLEAR); without a
// heat map they are always drawn in full.
// shape: the court's perspective (CourtShape; missing: the usual).
// typeColors: the colours of the jump and float serves (missing: TYPE_COLOR).
export interface CourtLook { grid: boolean; lines: boolean; dots: boolean; cone: ConeShape; heat: boolean; fan?: boolean; fanClear?: number; shape?: CourtShape; dotSize?: number; typeColors?: TypeColors } // dotSize: the landing points' size, DOT_SIZE.min–max times the usual (none: 1)
export const DOT_SIZE = { min: 0.5, max: 2, step: 0.1 }
export const COURT_LOOK: CourtLook = { grid: true, lines: true, dots: true, cone: 'polygon', heat: false }
export const FAN_CLEAR = 0.5
// The look as a fan: no lines, dots or cones; the grid and the heat map stay as they are.
export const asFan = (look: CourtLook): CourtLook => ({ ...look, fan: true, lines: false, dots: false, cone: 'none' })

// A heat map of the landings on the defending half: how many landed near each small cell (each landing
// spread as a soft blob), from pale yellow where few did to deep red where most did. Cells with next to
// none stay clear. Cells about 30 cm across, each landing spread about 55 cm, so close groups of
// landings stay apart.
const HEAT_N = 30, HEAT_SIGMA = 0.06
export function heatCells(lines: ServeLine[]): { x: number; d: number; v: number }[] {
  if (!lines.length) return []
  const cells: { x: number; d: number; v: number }[] = []
  for (let i = 0; i < HEAT_N; i++) for (let j = 0; j < HEAT_N; j++) {
    const x = (i + 0.5) / HEAT_N, d = (j + 0.5) / HEAT_N
    let v = 0
    for (const l of lines) v += Math.exp(-(((l.x - x) ** 2) + ((l.depth - d) ** 2)) / (2 * HEAT_SIGMA ** 2))
    cells.push({ x, d, v })
  }
  const top = Math.max(...cells.map(c => c.v))
  return cells.map(c => ({ ...c, v: top ? c.v / top : 0 }))
}
const heatColor = (v: number) => { const t = Math.min(1, v), mix = (a: number, b: number) => Math.round(a + (b - a) * t); return `rgb(${mix(253, 185)},${mix(224, 28)},${mix(71, 28)})` }
function heatMap(lines: ServeLine[]): string {
  const h = 1 / HEAT_N / 2
  return heatCells(lines).filter(c => c.v >= 0.08).map(c => {
    const q = [at(c.x - h, c.d - h), at(c.x + h, c.d - h), at(c.x + h, c.d + h), at(c.x - h, c.d + h)].map(pt).join(' ')
    return `<polygon points="${q}" fill="${heatColor(c.v)}" fill-opacity="${(0.25 + 0.6 * c.v).toFixed(2)}" stroke="none"/>`
  }).join('')
}

// A cone over where a kind of serve goes, from where the server stands (on average) out to the
// landings, leaving out the widest tenth on each side, so the area most of them cover shows: as a
// polygon round those landings, or as a triangle whose sides run along the outermost of them and
// reach as far as the farthest. Short serves (zones 2 3 4 and the near half of 7 8 9) are left out
// of it. Only for a kind with enough serves (three, and a fifth of the server's that weren't short).
// multi: a cone for each course the landings bunch along (courses()), not one over them all (attacks).
// The points are kept inside the drawing (a ball landing wide of the court would take a cone off it).
export function cones(lines: ServeLine[], shape: ConeShape = 'polygon', g: CourtShape = COURT_SHAPE, multi = false): { type: ServeType; points: [number, number][] }[] {
  return withShape(multi ? attackShape(g) : g, () => coneShapes(lines, shape, multi))
}
const inView = (ps: [number, number][]): [number, number][] => ps.map(([x, y]) => [Math.min(W, Math.max(0, x)), Math.min(G.height, Math.max(0, y))])
function coneShapes(lines: ServeLine[], shape: ConeShape, multi = false): { type: ServeType; points: [number, number][] }[] {
  const out: { type: ServeType; points: [number, number][] }[] = [], deep = lines.filter(l => !l.short)
  if (shape === 'none') return out
  for (const type of SERVE_ORDER) {
    const ls = deep.filter(l => l.type === type)
    if (ls.length < 3 || ls.length < deep.length * 0.2) continue
    const starts = ls.map(start), o: [number, number] = [starts.reduce((a, p) => a + p[0], 0) / ls.length, starts.reduce((a, p) => a + p[1], 0) / ls.length]
    const angle = (p: [number, number]) => Math.atan2(p[0] - o[0], p[1] - o[1])
    const all = ls.map(l => at(l.x, l.depth))
    for (const group of multi ? courses(all, angle) : [all]) {
      const ends = [...group].sort((a, b) => angle(a) - angle(b))
      const cut = Math.floor(ends.length * 0.1), kept = ends.slice(cut, ends.length - cut)
      if (shape === 'triangle') {
        const reach = Math.max(...kept.map(p => Math.hypot(p[0] - o[0], p[1] - o[1])))
        // Each side as long as the farthest landing, but no further than the end line.
        const side = (p: [number, number]): [number, number] => {
          const a = angle(p), len = Math.cos(a) > 0 ? Math.min(reach, (END_Y() + 1 - o[1]) / Math.cos(a)) : reach
          return [o[0] + len * Math.sin(a), o[1] + len * Math.cos(a)]
        }
        if (kept.length >= 2 && angle(kept[kept.length - 1]) - angle(kept[0]) > 0.01) out.push({ type, points: inView([o, side(kept[0]), side(kept[kept.length - 1])]) })
        continue
      }
      const h = hull([o, ...kept])
      if (h.length >= 3) out.push({ type, points: inView(h) })
    }
  }
  return out
}

// The courses the landings bunch along, as seen from where they were hit: their directions smoothed
// (a bell about 6° each side), cut at each dip between two peaks that falls below 60% of the lower of
// them. A course is kept with three landings and a sixth of them all; all in one bunch: one course.
export function courses<T>(items: T[], angleOf: (t: T) => number): T[][] {
  if (items.length < 3) return []
  const as = items.map(angleOf), lo = Math.min(...as) - 0.3, hi = Math.max(...as) + 0.3, N = 160, step = (hi - lo) / N, bw = 0.1
  const dens = Array.from({ length: N + 1 }, (_, i) => as.reduce((s, b) => s + Math.exp(-((lo + i * step - b) ** 2) / (2 * bw * bw)), 0))
  const cuts: number[] = []
  let peak = 0, valley = -1
  for (let i = 1; i < N; i++) {
    const d = dens[i]
    if (d < dens[i - 1] && d <= dens[i + 1] && (valley < 0 || d < dens[valley])) valley = i
    if (d >= dens[i - 1] && d > dens[i + 1]) {
      if (valley >= 0 && peak > 0 && dens[valley] < 0.6 * Math.min(peak, d)) { cuts.push(lo + valley * step); peak = d } else peak = Math.max(peak, d)
      valley = -1
    }
  }
  const groups: T[][] = Array.from({ length: cuts.length + 1 }, () => [])
  items.forEach((t, i) => groups[cuts.filter(c => c < as[i]).length].push(t))
  return groups.filter(g => g.length >= 3 && g.length >= items.length / 6)
}

// Where each cone's share is written over a heat map: the one of its spots (the first: the usual one)
// that covers the least heat, inside its cone and clear of the other shares, the net and the drawing's
// edge. Each is placed in turn, then again now that the others have their places.
const SHARE_OVER_HEAT = 5.4 // the shares' font size there
interface ShareLabel { text: string; outline: [number, number][]; spots: [number, number][] }
function sharePlaces(labels: ShareLabel[], heat: { at: [number, number]; v: number }[]): [number, number][] {
  const h = SHARE_OVER_HEAT / 2, half = (l: ShareLabel) => (l.text.length * 0.56 + 0.33) * h + 0.6
  const inside = (ps: [number, number][], x: number, y: number) => ps.reduce((odd, a, i) => {
    const b = ps[(i + 1) % ps.length]
    return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !odd : odd
  }, false)
  const own = labels.map(l => l.spots.map(([x, y]) => {
    const w = half(l)
    let covered = 0, out = 0
    for (const c of heat) if (Math.abs(c.at[0] - x) < w && Math.abs(c.at[1] - y) < h) covered = Math.max(covered, c.v)
    for (const i of [-1, -0.5, 0, 0.5, 1]) for (const j of [-0.8, 0, 0.8]) if (!inside(l.outline, x + i * w, y + j * h)) out++
    const off = x - w < 0 || x + w > W || y + h > G.height || y - h < NET_Y() + 0.8
    return covered + out / 15 + (off ? 5 : 0) + Math.hypot(x - l.spots[0][0], y - l.spots[0][1]) / 300
  }))
  const places = labels.map(() => null as [number, number] | null)
  for (let round = 0; round < 3; round++) labels.forEach((l, i) => {
    const costs = l.spots.map(([x, y], k) => own[i][k] + labels.reduce((sum, o, j) => {
      const p = places[j]
      return j !== i && p && Math.abs(p[0] - x) < half(l) + half(o) && Math.abs(p[1] - y) < 2 * h ? sum + 3 : sum
    }, 0))
    places[i] = l.spots[costs.indexOf(Math.min(...costs))]
  })
  return places as [number, number][]
}

// The video overlay's cones (court.ts) on this court: the shots from where they were hit (on average),
// their share in each of five equal angles, filled thicker where more went. y there is u here (place).
// clear: how see-through the fills are (0–1); the borders and the shares stay, so they can still be read.
// heat: over a heat map, each share is written where its cone has the least heat (sharePlaces).
function fan(lines: ServeLine[], clear = 0, heat = false): { under: string; over: string } {
  const f = coneShares(lines.map(l => ({ start: { x: l.from, y: 0.5 + l.fromDepth / 2 }, end: { x: l.x, y: 0.5 - l.depth / 2 } })))
  if (!f) return { under: '', over: '' }
  const top = Math.max(...f.shares), show = (p: { x: number; y: number }) => place(p.x, p.y)
  let under = '', over = ''
  const labels: ShareLabel[] = []
  f.shares.forEach((share, i) => {
    const from = f.rays[i], to = f.rays[i + 1]
    const spans = Array.from({ length: 17 }, (_, k) => coneSpan(f, from + ((to - from) * k) / 16)).filter(s => !!s)
    const outline = [...spans.map(s => s[0]), ...spans.map(s => s[1]).reverse()].map(show)
    if (spans.length >= 2) under += `<polygon points="${outline.map(pt).join(' ')}" fill="${FAN_COLOR}" fill-opacity="${((0.04 + (0.45 * share) / top) * (1 - clear)).toFixed(2)}" stroke="none"/>`
    const mid = coneSpan(f, (from + to) / 2)
    if (!mid || !Math.round(share * 100)) return // no 0% on paper: an empty cone says it
    const along = ([a, b]: typeof mid, t: number) => show({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    const spots = [along(mid, 0.62)]
    if (heat) for (const across of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const span = coneSpan(f, from + (to - from) * across)
      if (span) for (let t = 0.1; t < 0.99; t += 0.08) spots.push(along(span, t))
    }
    labels.push({ text: `${Math.round(share * 100)}%`, outline, spots })
  })
  const places = heat ? sharePlaces(labels, heatCells(lines).map(c => ({ at: at(c.x, c.d), v: c.v }))) : labels.map(l => l.spots[0])
  labels.forEach(({ text }, i) => {
    const [x, y] = places[i]
    over += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" font-size="${heat ? SHARE_OVER_HEAT : 6}" font-weight="700" fill="#7F1D1D" stroke="#FFFFFF" stroke-width="1.6" paint-order="stroke">${text}</text>`
  })
  for (const angle of f.rays) {
    const s = coneSpan(f, angle)
    if (!s) continue
    const [x1, y1] = show(s[0]), [x2, y2] = show(s[1])
    under += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${FAN_COLOR}" stroke-opacity="0.8" stroke-width="0.4"/>`
  }
  return { under, over }
}

// The court as an SVG (also drawn into the Excel file as a picture), as `look` says (CourtLook). Without
// the zone lines only the courts' outlines, the attack lines, the net and the short area stay. withCones:
// false leaves the cones out (the Excel file draws them as shapes of their own). A line's own colour (an
// attack's, by its result) wins over its type's; coneColor: the cones' colour in place of the types'.
// multi: an attack chart (a cone per course, attackShape()).
export function court(lines: ServeLine[], id: string, look: CourtLook = COURT_LOOK, withCones = true, coneColor?: string, multi = false): string {
  return withShape(multi ? attackShape(look.shape) : look.shape ?? COURT_SHAPE, () => drawCourt(lines, id, look, withCones, coneColor, multi))
}
function drawCourt(lines: ServeLine[], id: string, look: CourtLook, withCones: boolean, coneColor?: string, multi = false): string {
  const corners = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)].map(pt).join(' ')
  const far = [serverAt(0, 0), serverAt(1, 0), serverAt(1, 1), serverAt(0, 1)].map(pt).join(' ')
  const short = [at(0, 0), at(1, 0), at(1, 1 / 3), at(0, 1 / 3)].map(pt).join(' ')
  const seg = (a: [number, number], b: [number, number]) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/>`
  // Both attack lines always; the other lines dividing the court into zones only when asked.
  const zones = `<g stroke="#334155" stroke-width="0.45">${seg(at(0, 1 / 3), at(1, 1 / 3))}</g><g stroke="#94A3B8" stroke-width="0.4">${seg(serverAt(0, 1 / 3), serverAt(1, 1 / 3))}</g>`
    + (look.grid ? `<g stroke="#334155" stroke-width="0.4">${seg(at(0, 2 / 3), at(1, 2 / 3))}${[1 / 3, 2 / 3].map(x => seg(at(x, 0), at(x, 1))).join('')}</g>` : '')
  // The cones under the lines, faint.
  const TC = look.typeColors ?? TYPE_COLOR
  const cone = (withCones ? coneShapes(lines, look.cone, multi) : []).map(c => `<polygon points="${c.points.map(pt).join(' ')}" fill="${coneColor ?? TC[c.type]}" fill-opacity="0.16" stroke="${coneColor ?? TC[c.type]}" stroke-opacity="0.35" stroke-width="0.5" stroke-linejoin="round"/>`).join('')
  // Many serves: thinner, fainter lines, so where most of them went still shows.
  const n = lines.length, op = n > 300 ? 0.08 : n > 120 ? 0.14 : n > 40 ? 0.25 : n > 15 ? 0.4 : 0.6
  const marks = SERVE_ORDER.flatMap(t => lines.filter(l => l.type === t)).concat(lines.filter(l => !l.type)).map(l => {
    const c = l.color ?? (l.type ? TC[l.type] : NO_TYPE), [x2, y2] = at(l.x, l.depth), [x1, y1] = start(l)
    return (look.lines ? `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-opacity="${op}" stroke-width="0.8"/>` : '')
      + (!look.dots ? '' : `<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="${((l.ace ? (n > 120 ? 1.5 : 2.2) : n > 120 ? 0.8 : 1.3) * (look.dotSize ?? 1)).toFixed(2)}" fill="${l.dot ?? c}" fill-opacity="${l.ace ? 0.95 : Math.min(1, op + 0.25)}"${l.ace ? ' stroke="#0F172A" stroke-width="0.5"' : ''}/>`)
  }).join('')
  const shares = look.fan ? fan(lines, look.heat ? look.fanClear ?? FAN_CLEAR : 0, look.heat) : { under: '', over: '' }
  return `<svg class="court" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${G.height}"${G.beyond ? ` data-beyond="${G.beyond}"` : ''} aria-label="${esc(id)}">`
    + `<polygon points="${far}" fill="#FAFAFA" stroke="#94A3B8" stroke-width="0.6"/><polygon points="${corners}" fill="#FFFFFF" stroke="#0F172A" stroke-width="0.8"/>`
    + `<polygon points="${short}" fill="#F1F5F9"/>${look.heat ? heatMap(lines) : ''}${shares.under}${cone}${zones}`
    + `<line x1="${(at(0, 0)[0] - 3).toFixed(1)}" y1="${NET_Y().toFixed(1)}" x2="${(at(1, 0)[0] + 3).toFixed(1)}" y2="${NET_Y().toFixed(1)}" stroke="#0F172A" stroke-width="1.6"/>${marks}${shares.over}</svg>`
}

// photo: the player's photo as a data: URL, beside their name (none: the name and numbers only).
// null: an empty place on the page.
// bare: without the photo and name (the player sheet has them over all its parts), and with the share of
// the serves that went to each zone, which the serve sheet leaves out for larger courts and notes.
// noteLines: 4, or fewer with what the sheet can tell all on the first.
export function card(s: Server | null, photo?: string, look: CourtLook = COURT_LOOK, withIdx = false, bare = false, noteLines = 4): string {
  if (!s) return '<div class="card empty"></div>'
  const c = s.counts, notes = cardNotes(s)
  const role = s.role ? `<span class="role" style="background:${ROLE_FILL[s.role]};color:${s.role === 'S' ? '#0F172A' : '#FFFFFF'}">${s.role}</span>` : '<span class="role none">–</span>'
  const placed = COURSES.reduce((a, k) => a + (s.courses[k] ?? 0), 0)
  const courses = !bare ? '' : `<div class="courses">${COURSES.map(k => `<span${k === 4 && notes.short ? ' class="hot"' : ''}><em>${COURSE_NAMES[k]}</em>${rate(s.courses[k] ?? 0, placed)}</span>`).join('')}</div>`
  const types = notes.types.map(x => `<div class="type" style="border-color:${(look.typeColors ?? TYPE_COLOR)[x.type]}">${TYPE_NAMES[x.type]}${notes.types.length > 1 ? ` (${pc(x.share)})` : ''}</div>`)
  while (types.length < 2) types.push('<div class="type none"></div>')
  const lines = [notes.main, notes.one ? 'Only one serve' : null].filter(Boolean).map(x => `<div class="note">${esc(x!)}</div>`)
  if (notes.short) lines.push(`<div class="note warn">※ ${notes.short === 'many' ? 'Many Short' : 'Short Serve'}</div>`)
  if (noteLines < 4 && lines.length > 1) lines.splice(0, lines.length, `<div class="note">${esc(notes.main ?? 'Only one serve')} · <b>※ ${notes.short === 'many' ? 'Many Short' : 'Short Serve'}</b></div>`)
  while (lines.length < noteLines) lines.push('<div class="note"></div>') // room to write by hand
  const stats = `<div class="stats">${withIdx ? `<span>Idx <b>${serveIdx(c)}</b></span>` : ''}<span>BP% <b>${rate(c.brk, c.n)}</b></span><span>S= <b>${rate(c.err, c.n)}</b></span><span>Ace <b class="${aceHot(c) ? 'ace' : ''}">${rate(c.ace, c.n)}</b></span></div>`
  // The photo, the position over the number, the name; the numbers on a line of their own below.
  const head = bare ? '' : `<div class="head">${photo ? `<img class="photo" src="${photo}" alt="">` : ''}<div class="id">${role}<b class="no">${s.jersey}</b></div>`
    + `<div class="head-text"><span class="name">${esc(s.name)}</span></div></div>`
  return `<div class="card">${head}${stats}`
    + `<div class="court-box">${court(s.lines, `${s.jersey} ${s.name}`, look)}<span class="n">${c.n}<em>serves</em></span></div>`
    + `<div class="types">${types.join('')}</div>${courses}${lines.join('')}</div>`
}

// The sheet as A4 portrait pages (sheetPages). photos: by player key, data: URLs (photos found in the packs).
// logo: the team's logo as a data: URL, at the top left (none: the place is left empty, for one by hand).
// look: what the courts show (CourtLook). withIdx: the serve index too (the team's own: src/internal/README.md).
export function serveScoutHtml(r: ServeScout, photos: Record<string, string> = {}, logo?: string, look: CourtLook = COURT_LOOK, withIdx = false): string {
  const t = r.total, flat = look.shape?.persp === 0, drawn = { ...look, shape: serveSheetShape(look.shape) }, pages = sheetPages(r.servers)
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  const legend = (['float', 'jump'] as ServeType[]).map(k => `<span><i style="background:${(look.typeColors ?? TYPE_COLOR)[k]}"></i>${TYPE_NAMES[k]}</span>`).join('')
  const header = (k: number) => `<header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(r.name)}</h1><div class="sub">Serve scouting · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}${pages.length > 1 ? ` · ${k + 1}/${pages.length}` : ''}</div></div>`
    + `<table class="totals"><tr>${withIdx ? '<th>Idx</th>' : ''}<th>BP%</th><th>S=</th><th>Ace</th><th>TOTAL</th></tr><tr>${withIdx ? `<td>${serveIdx(t)}</td>` : ''}<td>${rate(t.brk, t.n)}</td><td>${rate(t.err, t.n)}</td><td${aceHot(t) ? ' class="ace"' : ''}>${rate(t.ace, t.n)}</td><td>${t.n}</td></tr></table>`
    + `<div class="legend">${legend}<span><i class="dot"></i>Ace</span><span><i class="cone"></i>Course</span><span><i class="short"></i>Short</span></div></header>`
  const page = (rows: (Server | null)[][], k: number) => `<div class="page">${header(k)}`
    + rows.map(row => `<section class="row ${flat ? 'flat' : 'deep'}">${[0, 1, 2, 3].map(i => card(row[i] ?? null, row[i] ? photos[row[i]!.key] : undefined, drawn, withIdx, false, 3)).join('')}</section>`).join('')
    + '<div class="spring"></div>'
    + `<footer>${withIdx ? 'Idx = serve index, (# × 1 + / × 0.752 + + × 0.455 + ! × 0.344 + - × 0.281) ÷ serves · ' : ''}BP% = serves whose rally was won · S= errors · Ace # · Short: zones 2 3 4 and the near half of 9 8 7 · Cone: where most serves of a kind go (the widest tenth each side left out)</footer></div>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>Serve scouting</title><style>${CSS}</style></head><body>${pages.map(page).join('')}</body></html>`
}

// The sheets' styles (the attack sheet, attackScoutHtml.ts, has them too).
export const CSS = `
@page { size: A4 portrait; margin: 8mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 8.5px/1.3 "Segoe UI", "Yu Gothic UI", "Hiragino Sans", Arial, sans-serif; color: #0F172A; background: #FFFFFF; }
.page { width: 194mm; height: 280mm; margin: 0 auto; padding: 1mm 0; display: flex; flex-direction: column; break-after: page; overflow: hidden; }
.page:last-child { break-after: auto; }
@media screen { body { background: #E2E8F0; padding: 1px 0; } .page { background: #FFFFFF; margin: 4mm auto; padding: 5mm 6mm; width: 206mm; height: 293mm; box-shadow: 0 1px 4px rgba(15, 23, 42, 0.2); } }
header { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #0F172A; padding-bottom: 3px; margin-bottom: 2px; }
.logo { width: 17mm; height: 15mm; flex: none; display: flex; align-items: center; justify-content: center; } .logo img { max-width: 100%; max-height: 100%; object-fit: contain; }
@media screen { .logo:empty { border: 1px dashed #CBD5E1; border-radius: 3px; } }
h1 { margin: 0; font-size: 22px; font-style: italic; letter-spacing: 0.5px; white-space: nowrap; } .sub { color: #475569; font-size: 9px; }
.totals { border-collapse: collapse; } .totals th { background: #0F172A; color: #FFFFFF; padding: 1px 8px; font-size: 9px; }
.totals td { text-align: center; font-size: 12px; font-weight: 700; padding: 1px 8px; border: 1px solid #CBD5E1; }
.legend { margin-left: auto; display: grid; grid-template-columns: auto auto auto; gap: 2px 8px; align-items: center; font-size: 8px; }
.legend i { display: inline-block; width: 16px; height: 3px; margin-right: 3px; vertical-align: middle; }
.legend i.dot { width: 7px; height: 7px; border-radius: 50%; background: #64748B; border: 1px solid #0F172A; }
.legend i.cone { width: 12px; height: 8px; background: rgba(220, 38, 38, 0.16); border: 1px solid rgba(220, 38, 38, 0.35); }
.legend i.short { width: 12px; height: 8px; background: #F1F5F9; border: 1px solid #94A3B8; }
.row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0 5mm; padding: 1.5mm 0; border-bottom: 1px solid #E2E8F0; }
.card { min-width: 0; } .card.empty { border: 1px dashed #E2E8F0; border-radius: 3px; }
.id { flex: none; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 1px; min-width: 9mm; }
.role { font-weight: 700; font-size: 11px; padding: 1px 5px; border-radius: 2px; line-height: 1.2; } .role.none { color: #94A3B8; }
.no { font-size: 17px; line-height: 1.05; } .name { display: block; font-weight: 700; font-size: 13.5px; line-height: 1.2; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
svg.court { display: block; width: 100%; height: auto; max-height: 30mm; margin: 1mm auto 0; }
.court-box { position: relative; } .court-box .n { position: absolute; top: 1mm; right: 0; font-size: 12px; font-weight: 700; color: #334155; text-align: right; line-height: 1; } .court-box .n em { display: block; font-style: normal; font-weight: 400; font-size: 7px; color: #64748B; }
svg.court[data-beyond] + .n { top: 0; padding: 1mm 0 1px 2px; background: #FFFFFF; }
.head { display: flex; gap: 5px; align-items: flex-end; }
.photo { width: 11mm; height: 14mm; object-fit: cover; object-position: top; border-radius: 2px; background: #F1F5F9; flex: none; }
.head-text { flex: 1; min-width: 0; padding-bottom: 2px; }
.stats { display: flex; justify-content: space-between; align-items: baseline; font-size: 8.5px; padding: 2px 0 1px; border-top: 1px solid #CBD5E1; border-bottom: 1px solid #CBD5E1; margin-top: 2px; white-space: nowrap; }
.stats b { font-size: 11px; } .stats b.neg { color: #DC2626; } .stats b.ace { color: #DC2626; } .stats .n { color: #64748B; }
.types { display: grid; gap: 1.5px; margin-top: 1mm; }
.type { border: 1.5px solid #CBD5E1; text-align: center; font-weight: 700; font-size: 10.5px; line-height: 1.3; min-height: 16px; } .type.none { border-color: transparent; }
.courses { display: grid; grid-template-columns: repeat(4, 1fr); font-size: 10.5px; text-align: center; margin-top: 2px; white-space: nowrap; }
.courses em { display: block; font-style: normal; color: #64748B; font-size: 7.5px; line-height: 1.2; } .courses .hot { color: #DC2626; font-weight: 700; }
.note { border-bottom: 1px solid #CBD5E1; min-height: 17px; font-size: 10px; line-height: 1.7; } .note.warn { font-weight: 700; }
.row.deep, .row.flat { padding: 1mm 0; } .row.deep svg.court { max-height: 40mm; } .row.deep .photo { width: 10.2mm; height: 13mm; }
.row.flat svg.court { max-height: 46mm; } .row.flat .photo { width: 9mm; height: 11.5mm; }
.row.flat .types { grid-template-columns: 1fr 1fr; min-height: 16px; } .row.flat .type.none { display: none; } .row.flat .type:has(+ .none) { grid-column: 1 / -1; }
.spring { flex: 1; }
footer { color: #64748B; font-size: 6.5px; margin-top: 2px; }
`
