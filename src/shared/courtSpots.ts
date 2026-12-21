// A player's serves or attacks on a court drawing (a report's or a data slide's): where they landed, as
// a heatmap or as dots on the floor, or an attack's whole way: a line from where it was hit, in the air, to there. The object keeps the landings on the court and is drawn on its four
// corners (its points), which are put back on the court whenever the court is drawn again.
import type { Annotation } from './annotation'
import { HEAT_SUB_SIGMA_M, HEAT_ZONE_SIGMA_M, drawHeat, flightZ, getStrikeHeights, homography, playClicks, project, type CourtFit, type Ctx } from './court'
import { BOX_Z } from './reportBoard'
import type { ParsedDVW, Play } from './types'

export type SpotSkill = 'S' | 'A'
// at: on the court, across (0 left) and along (0 the far end line), as 0..1, the player's own team at the
// far end, so the landings are on the near half; rough: how far (m) a landing only known by its zone spreads;
// size: a dot's radius, in pixels of a picture 720 high (DOT_SIZE when unset).
// from: where each was hit, across and along the same way (null: not known, its dot alone), z: how high (m), and
// how: how each came off (K kill, L error or blocked, P the rest): drawn as lines.
export interface Spots { at: [number, number][]; rough?: number[]; heat?: boolean; size?: number; from?: ([number, number] | null)[]; z?: number; how?: string }
export type SpotLook = 'heat' | 'dots' | 'lines'
export const DOT_SIZE = 5

export interface SpotPlayer { key: string; team: string; teamName: string; name: string; n: number }
// The players with serves or attacks that landed somewhere, team by team, the most first.
export function spotPlayers(dvws: ParsedDVW[], skill: SpotSkill): SpotPlayer[] {
  const out = new Map<string, SpotPlayer>()
  for (const d of dvws) for (const p of d.plays) {
    if (p.skill !== skill || !playClicks(p).end) continue
    const who = d.players[`${p.side}${p.jersey}`], tm = d.teams[p.side === '*' ? 0 : 1]
    if (!who || !tm) continue
    const had = out.get(p.playerKey) ?? { key: p.playerKey, team: tm.code.toUpperCase(), teamName: tm.name, name: `#${who.jersey} ${who.lastName}`, n: 0 }
    had.n++
    out.set(p.playerKey, had)
  }
  return [...out.values()].sort((a, b) => a.team.localeCompare(b.team) || b.n - a.n)
}

// Where one player's serves or attacks landed, over every match given. A landing known only by its zone:
// for a heatmap spread over it, as a dot put a little apart from the others in it, so they can be told apart.
export const spotsOf = (dvws: ParsedDVW[], key: string, skill: SpotSkill, look: SpotLook): Spots =>
  spotsFrom(dvws.flatMap(d => d.plays.filter(p => p.skill === skill && p.playerKey === key)), look)
export function spotsFrom(plays: Play[], look: SpotLook): Spots {
  const at: [number, number][] = [], rough: number[] = [], from: ([number, number] | null)[] = [], heat = look === 'heat'
  let how = ''
  for (const [i, p] of plays.entries()) {
    const c = playClicks(p)
    if (!c.end) continue
    let u = c.end.u, v = c.end.v
    const r = 0.04 * Math.sqrt((i % 7) + 0.5), a = i * 2.39996, du = (r * Math.cos(a)) / 2, dv = (r * Math.sin(a)) / 4
    if (c.endRough && !heat) { u += du; v += dv }
    at.push([1 - u, v]) // seen from the far end, where the player's team stands
    rough.push(c.endRough ? (p.endSub ? HEAT_SUB_SIGMA_M : HEAT_ZONE_SIGMA_M) : 0)
    from.push(c.start ? [1 - c.start.u - (c.startRough ? du : 0), c.start.v + (c.startRough ? dv : 0)] : null)
    how += p.effect === '#' ? 'K' : p.effect === '=' || p.effect === '/' ? 'L' : 'P'
  }
  if (look === 'lines') return { at, from, how, z: getStrikeHeights().attack }
  return { at, ...(heat ? { heat: true, ...(rough.some(Boolean) ? { rough } : {}) } : {}) }
}

type Corners = [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }]
export const HEAT_FILL = '#DC2626', DOT_FILL = '#2563EB'
const HOW_FILL: Record<string, string> = { K: '#DC2626', L: '#475569', P: DOT_FILL } // as the attack charts (attackScout.ts RESULT_COLOR)
// The object, on a court whose corners (far left, far right, near left, near right) are given; roof: the same
// corners BOX_Z above the floor, which say where a point in the air is on the picture (lines only). Lines
// have no fill of their own: each is coloured by how it came off, until one is chosen for them all.
export function spotsObject(id: string, corners: Corners, spots: Spots, roof?: Corners): Annotation {
  return {
    id, kind: 'polygon', color: '#FFFFFF', width: 2, points: pointsOf(spots, corners, roof), spots,
    ...(spots.from ? {} : { fill: spots.heat ? HEAT_FILL : DOT_FILL }), fillOpacity: spots.heat ? 0.6 : 1,
  }
}
const pointsOf = (spots: Spots, corners: Corners, roof?: Corners) => [...corners, ...(spots.from ? roof ?? [] : [])].map(c => [c.x, c.y] as [number, number])
export const isSpots = (a: Annotation | undefined): boolean => a?.kind === 'polygon' && !!a.spots
// Its four corners put back on the court (dragging it leaves it where it was).
export const respot = (a: Annotation, corners: Corners, roof?: Corners): Annotation =>
  (a.kind === 'polygon' && a.spots ? { ...a, points: pointsOf(a.spots, corners, roof) } : a)

const fitOf = (pts: [number, number][]): CourtFit => ({ corners: pts.slice(0, 4).map(([x, y]) => ({ x, y })) as CourtFit['corners'], nearSet1: '*' })
// Where a point over the floor (z metres up) is on the picture, from the floor's corners and the roof's: the
// two planes are seen by one camera, so what is between them is found between their projections, once these
// are to the same scale (what they share, the ways across and along).
function overFloor(pts: [number, number][]): ((x: number, y: number, z: number) => [number, number]) | null {
  if (pts.length !== 8) return null
  const f = homography(fitOf(pts).corners), r = homography(fitOf(pts.slice(4)).corners)
  const ways = (h: typeof f) => [h.a, h.b, h.d, h.e, h.g, h.h], A = ways(f), B = ways(r)
  const k = A.reduce((s, q, i) => s + q * B[i], 0) / B.reduce((s, q) => s + q * q, 0)
  return (x, y, z) => {
    const t = z / BOX_Z, mix = (p: number, q: number) => (1 - t) * p + t * k * q
    const w = mix(f.g * x + f.h * y + 1, r.g * x + r.h * y + 1)
    return [mix(f.a * x + f.b * y + f.c, r.a * x + r.b * y + r.c) / w, mix(f.d * x + f.e * y + f.f, r.d * x + r.e * y + r.f) / w]
  }
}
// Each line's points on the picture, from the hit to the landing; an attack from far off the net clears it, as
// the flights on a video do (flightZ).
export function linesOnPicture(pts: [number, number][], spots: Spots): ([number, number][] | null)[] {
  const over = spots.from ? overFloor(pts) : null
  if (!over) return []
  return spots.at.map(([x, y], i) => {
    const o = spots.from![i]
    if (!o) return null
    const path = { start: { x: o[0], y: o[1] }, end: { x, y }, startZ: spots.z ?? 0 }
    return Array.from({ length: LINE_STEPS + 1 }, (_, n) => { const s = n / LINE_STEPS; return over(o[0] + (x - o[0]) * s, o[1] + (y - o[1]) * s, flightZ(path, s)) })
  })
}
const LINE_STEPS = 16
// Everything drawn of them, for picking them on the picture.
export const spotsReach = (pts: [number, number][], spots: Spots): [number, number][] => [...spotsOnPicture(pts, spots), ...linesOnPicture(pts, spots).flatMap(l => l ?? [])]
// Where the landings are on the picture, as 0..1.
export function spotsOnPicture(pts: [number, number][], spots: Spots): [number, number][] {
  if (pts.length !== 4 && pts.length !== 8) return []
  const h = homography(fitOf(pts).corners)
  return spots.at.map(([x, y]) => { const q = project(h, x, y); return [q.x, q.y] })
}

// The heatmap at the fill's opacity, or the dots in the fill with an outline; s: the picture's scale (1 at 720 high).
// Lines: the more there are the thinner and fainter, so where most went shows; the kills over the others.
export function drawSpots(ctx: Ctx, pts: [number, number][], spots: Spots, fill: string | undefined, opacity: number, edge: string, width: number, W: number, H: number, s: number): void {
  if ((pts.length !== 4 && pts.length !== 8) || !spots.at.length) return
  if (spots.heat) { drawHeat(ctx, W, H, { fit: fitOf(pts), points: spots.at.map(([x, y]) => ({ x, y })), ...(spots.rough ? { rough: spots.rough } : {}) }, opacity); return }
  const r = (spots.size ?? DOT_SIZE) * s
  ctx.save()
  ctx.globalAlpha *= opacity
  if (spots.from) {
    const lines = linesOnPicture(pts, spots), ends = spotsOnPicture(pts, spots), n = lines.length, base = ctx.globalAlpha
    const order = ends.map((_, i) => i).sort((a, b) => Number(spots.how?.[a] === 'K') - Number(spots.how?.[b] === 'K'))
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    for (const i of order) {
      const line = lines[i], color = fill ?? HOW_FILL[spots.how?.[i] ?? 'P'] ?? DOT_FILL
      ctx.strokeStyle = color; ctx.fillStyle = color
      if (line) {
        ctx.globalAlpha = base * (n > 120 ? 0.35 : n > 40 ? 0.55 : n > 15 ? 0.8 : 0.95); ctx.lineWidth = (n > 120 ? 1.5 : n > 40 ? 2 : n > 15 ? 2.8 : 3.5) * s
        ctx.beginPath(); line.forEach(([x, y], k) => (k ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H))); ctx.stroke()
      }
    }
    ctx.globalAlpha = base; ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.75, width * s * 0.5)
    for (const i of order) {
      ctx.fillStyle = fill ?? HOW_FILL[spots.how?.[i] ?? 'P'] ?? DOT_FILL
      ctx.beginPath(); ctx.arc(ends[i][0] * W, ends[i][1] * H, r * (n > 40 ? 0.8 : 1.1), 0, Math.PI * 2); ctx.fill(); if (width > 0) ctx.stroke()
    }
    ctx.restore()
    return
  }
  ctx.fillStyle = fill ?? DOT_FILL; ctx.strokeStyle = edge; ctx.lineWidth = Math.max(1, width * s)
  for (const [x, y] of spotsOnPicture(pts, spots)) { ctx.beginPath(); ctx.arc(x * W, y * H, r, 0, Math.PI * 2); ctx.fill(); if (width > 0) ctx.stroke() }
  ctx.restore()
}
