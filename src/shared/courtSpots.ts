// A player's serves or attacks on a court drawing (a report's or a data slide's): where they landed, as
// a heatmap or as dots on the floor. The object keeps the landings on the court and is drawn on its four
// corners (its points), which are put back on the court whenever the court is drawn again.
import type { Annotation } from './annotation'
import { HEAT_SUB_SIGMA_M, HEAT_ZONE_SIGMA_M, drawHeat, homography, playClicks, project, type CourtFit, type Ctx } from './court'
import type { ParsedDVW, Play } from './types'

export type SpotSkill = 'S' | 'A'
// at: on the court, across (0 left) and along (0 the far end line), as 0..1, the player's own team at the
// far end, so the landings are on the near half; rough: how far (m) a landing only known by its zone spreads;
// size: a dot's radius, in pixels of a picture 720 high (DOT_SIZE when unset).
export interface Spots { at: [number, number][]; rough?: number[]; heat?: boolean; size?: number }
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
export const spotsOf = (dvws: ParsedDVW[], key: string, skill: SpotSkill, heat: boolean): Spots =>
  spotsFrom(dvws.flatMap(d => d.plays.filter(p => p.skill === skill && p.playerKey === key)), heat)
export function spotsFrom(plays: Play[], heat: boolean): Spots {
  const at: [number, number][] = [], rough: number[] = []
  for (const [i, p] of plays.entries()) {
    const c = playClicks(p)
    if (!c.end) continue
    let u = c.end.u, v = c.end.v
    if (c.endRough && !heat) { const r = 0.04 * Math.sqrt((i % 7) + 0.5), a = i * 2.39996; u += (r * Math.cos(a)) / 2; v += (r * Math.sin(a)) / 4 }
    at.push([1 - u, v]) // seen from the far end, where the player's team stands
    rough.push(c.endRough ? (p.endSub ? HEAT_SUB_SIGMA_M : HEAT_ZONE_SIGMA_M) : 0)
  }
  return { at, ...(heat ? { heat: true, ...(rough.some(Boolean) ? { rough } : {}) } : {}) }
}

type Corners = [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }]
export const HEAT_FILL = '#DC2626', DOT_FILL = '#2563EB'
// The object, on a court whose corners (far left, far right, near left, near right) are given.
export function spotsObject(id: string, corners: Corners, spots: Spots): Annotation {
  return {
    id, kind: 'polygon', color: '#FFFFFF', width: 2, points: corners.map(c => [c.x, c.y] as [number, number]), spots,
    fill: spots.heat ? HEAT_FILL : DOT_FILL, fillOpacity: spots.heat ? 0.6 : 1,
  }
}
export const isSpots = (a: Annotation | undefined): boolean => a?.kind === 'polygon' && !!a.spots
// Its four corners put back on the court (dragging it leaves it where it was).
export const respot = (a: Annotation, corners: Corners): Annotation =>
  (a.kind === 'polygon' && a.spots ? { ...a, points: corners.map(c => [c.x, c.y] as [number, number]) } : a)

const fitOf = (pts: [number, number][]): CourtFit => ({ corners: pts.map(([x, y]) => ({ x, y })) as CourtFit['corners'], nearSet1: '*' })
// Where the landings are on the picture, as 0..1.
export function spotsOnPicture(pts: [number, number][], spots: Spots): [number, number][] {
  if (pts.length !== 4) return []
  const h = homography(fitOf(pts).corners)
  return spots.at.map(([x, y]) => { const q = project(h, x, y); return [q.x, q.y] })
}

// The heatmap at the fill's opacity, or the dots in the fill with an outline; s: the picture's scale (1 at 720 high).
export function drawSpots(ctx: Ctx, pts: [number, number][], spots: Spots, fill: string, opacity: number, edge: string, width: number, W: number, H: number, s: number): void {
  if (pts.length !== 4 || !spots.at.length) return
  if (spots.heat) { drawHeat(ctx, W, H, { fit: fitOf(pts), points: spots.at.map(([x, y]) => ({ x, y })), ...(spots.rough ? { rough: spots.rough } : {}) }, opacity); return }
  const r = (spots.size ?? DOT_SIZE) * s
  ctx.save()
  ctx.globalAlpha *= opacity
  ctx.fillStyle = fill; ctx.strokeStyle = edge; ctx.lineWidth = Math.max(1, width * s)
  for (const [x, y] of spotsOnPicture(pts, spots)) { ctx.beginPath(); ctx.arc(x * W, y * H, r, 0, Math.PI * 2); ctx.fill(); if (width > 0) ctx.stroke() }
  ctx.restore()
}
