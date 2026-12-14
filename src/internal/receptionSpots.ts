// レセプション位置 (チーム専用): where the three passers of the receiving team stand as a serve is hit.
// The picture only says where people are (receptionDetect.ts). Which of the six are the three is worked
// out here: the libero (the odd shirt out) and the two outside hitters on court. Numbers are not read off
// the picture: each outside starts from where the scout says that rotation's outside took serves (left to
// right only), and is then settled on where the players themselves keep being.
import { nearSide, type CourtFit } from '../shared/courtGeometry.ts'
import type { ParsedDVW, Play, Player, PlayerRole, ServeMark, Side } from '../shared/types'

export const COURT_W = 9, HALF_L = 9
export const DELAY_SEC = 0.5 // after the scout's serve time, meant to be just before the hit
const GAP = 2.8 // metres usually between neighbouring passers; only a nudge when telling them apart

export const SLOTS = ['F', 'L', 'B'] as const // the front-row outside, the libero, the back-row outside
export type Slot = (typeof SLOTS)[number]

// x: metres from the receiving team's own left sideline; d: from the net.
export interface Spot { x: number; d: number }
export interface Dot extends Spot { box: [number, number, number, number]; libero?: true } // box: 0..1 of the picture
export interface ReceptionRow { fp: string; at: number; near: boolean; six: Dot[] }
export interface ReceptionState { rows: ReceptionRow[]; running: { matchId: string; done: number; total: number } | null }
export type ReceptionEvent =
  | { kind: 'row'; matchId: string; done: number; total: number; row: ReceptionRow }
  | { kind: 'end'; matchId: string; error?: string }

// A serve, as far as the scout file tells it. side: the receiving team's.
export interface ServeTarget {
  fp: string; playId: number; at: number; near: boolean; side: Side; rotation: number | null
  outsides: { jersey: number; front: boolean }[]
  receiver: Slot | null; ball: Spot | null
}

export function receptionTargets(dvw: ParsedDVW, court: CourtFit, offsetSec: number, roles?: Record<string, PlayerRole>, marks?: Record<string, ServeMark>): ServeTarget[] {
  const players = Object.values(dvw.players)
  const roleOf = (p: Player) => roles?.[p.key] ?? p.role
  return dvw.plays.flatMap((s): ServeTarget[] => {
    if (s.skill !== 'S') return []
    const side: Side = s.side === '*' ? 'a' : '*'
    // The outsides on court; the lineups list both teams, a key only ever being one team's.
    const outs = (row: string[] | undefined, front: boolean) => players.filter(p => p.side === side && row?.includes(p.key) && roleOf(p) === 'OH').map(p => ({ jersey: p.jersey, front }))
    const outsides = [...outs(s.front, true), ...outs(s.back, false)]
    const r: Play | undefined = dvw.plays.find(p => p.id > s.id && p.rallyId === s.rallyId && p.skill === 'R' && p.side === side)
    const who = r ? players.find(p => p.side === side && p.jersey === r.jersey) : undefined
    const out = who ? outsides.find(o => o.jersey === who.jersey) : undefined
    const receiver: Slot | null = out ? (out.front ? 'F' : 'B') : who && (who.libero || roleOf(who) === 'L') ? 'L' : null
    return [{
      fp: s.fingerprint, playId: s.id, side, outsides, receiver,
      at: Math.round((marks?.[s.fingerprint]?.hit ?? s.time + offsetSec + DELAY_SEC) * 1000) / 1000, // a hit marked by hand is the moment itself
      near: nearSide(court, s) === side,
      rotation: side === '*' ? s.homeRot : s.awayRot,
      // A reception's clicks are the serve's, seen from the receiving side: its end is where the ball came.
      ball: r?.endClick ? { x: r.endClick.u * COURT_W, d: (0.5 - r.endClick.v) * 2 * HALF_L } : null,
    }]
  })
}

export type Three = Record<Slot, Dot>

const median = (v: number[]) => { const s = [...v].sort((i, j) => i - j); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }
export const centre = (list: Spot[]): Spot | null => (list.length ? { x: median(list.map(p => p.x)), d: median(list.map(p => p.d)) } : null)
type Template = Record<Slot, Spot | null>
const templateOf = (of: (s: Slot) => Spot[]): Template => ({ F: centre(of('F')), L: centre(of('L')), B: centre(of('B')) })

function pickThree(six: Dot[], template: Template): Three | null {
  const libero = six.find(p => p.libero)
  if (!libero) return null
  const rest = six.filter(p => p !== libero)
  // The three stand about as deep as each other, so of the template only the left to right is gone by:
  // where a ball arrived says little about depth, and a middle standing in front would pass for an outside.
  const unlikely = (p: Dot, q: Spot | null) => (q ? (p.x - q.x) ** 2 : 9) + (p.d - libero.d) ** 2
  let best: Three | null = null, cost = Infinity
  for (const F of rest) for (const B of rest) {
    if (F === B) continue
    const xs = [F.x, libero.x, B.x].sort((i, j) => i - j)
    const c = unlikely(F, template.F) + unlikely(B, template.B) + 0.3 * ((xs[1] - xs[0] - GAP) ** 2 + (xs[2] - xs[1] - GAP) ** 2)
    if (c < cost) { cost = c; best = { F, L: libero, B } }
  }
  return best
}

// The three of every serve read, by the serve's fingerprint. A rotation (a team with its setter at a
// position) is settled together.
export function settle(targets: ServeTarget[], rows: ReceptionRow[]): Map<string, Three> {
  const seen = new Map(rows.map(r => [r.fp, r]))
  const out = new Map<string, Three>()
  const groups = new Map<string, { k: ServeTarget; row: ReceptionRow }[]>()
  for (const k of targets) {
    const row = seen.get(k.fp)
    if (!row || k.outsides.filter(o => o.front).length !== 1 || k.outsides.length !== 2) continue
    const key = `${k.side}-${k.rotation}`
    groups.set(key, [...(groups.get(key) ?? []), { k, row }])
  }
  for (const group of groups.values()) {
    const put = (fp: string, three: Three | null) => { if (three) out.set(fp, three) }
    // Where the scout says each of the three took this rotation's serves (not the serve being decided).
    for (const { k, row } of group) put(k.fp, pickThree(row.six, templateOf(s => group.flatMap(o => (o.k !== k && o.k.receiver === s && o.k.ball ? [o.k.ball] : [])))))
    for (let round = 0; round < 5; round++) { // then settle on where the players keep being
      const template = templateOf(s => group.flatMap(o => { const t = out.get(o.k.fp); return t ? [t[s]] : [] }))
      for (const { k, row } of group) put(k.fp, pickThree(row.six, template))
    }
  }
  return out
}

export interface Formation {
  n: number
  at: Record<Slot, Spot>
  numbers: Record<Slot, string> // all who were there, the most often first ('L' for the libero)
  order: Slot[] // left to right
  gaps: [number, number] // metres between neighbours, left pair first (the median of the serves')
}

export function formation(list: { k: ServeTarget; three: Three }[]): Formation | null {
  if (!list.length) return null
  const at = templateOf(s => list.map(o => o.three[s])) as Record<Slot, Spot>
  const order = [...SLOTS].sort((p, q) => at[p].x - at[q].x)
  const gap = (p: Slot, q: Slot) => median(list.map(o => Math.hypot(o.three[p].x - o.three[q].x, o.three[p].d - o.three[q].d)))
  const numbers = (front: boolean) => {
    const count = new Map<number, number>()
    for (const o of list) for (const p of o.k.outsides) if (p.front === front) count.set(p.jersey, (count.get(p.jersey) ?? 0) + 1)
    return [...count].sort((p, q) => q[1] - p[1]).map(([n]) => n).join('/')
  }
  return { n: list.length, at, order, numbers: { F: numbers(true), L: 'L', B: numbers(false) }, gaps: [gap(order[0], order[1]), gap(order[1], order[2])] }
}
