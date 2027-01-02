// データの分布, a report of the 分析 window: how a number spreads from set to set — which values come up often, where the
// middle half lies, which sets fell outside. Pure: SpreadView.tsx draws it.
// Most numbers have one value a set (winFactors.ts setCases: finished sets only); the length of a rally has one a rally.
import { other, playerName, type RallyFact } from './analysis'
import type { ReportMatch } from './report'
import { ROLES } from './roles'
import type { Play, PlayerRole, Side } from './types'
import { setCases, value, type FactorId, type Share, type SplitId } from './winFactors'

export type SpreadId = FactorId | SplitId | 'rally' // rally: the attacks in a rally, by both teams

// One value, and the plays it was counted from (ids in the match m).
export interface SpreadPoint { v: number; share: Share | null; match: ReportMatch; set: number | null; score: [number, number] | null; plays: number[] } // share: what v is made of; set: null for a whole match
export interface SpreadSummary { n: number; min: number; q1: number; median: number; q3: number; max: number; low: number; high: number; mean: number; sd: number } // low, high: the whiskers' ends; sd: of a sample (0 for one value)
export interface SpreadGroup<K extends string = string> { key: K; points: SpreadPoint[]; sum: SpreadSummary }

// ---- the figures ----------------------------------------------------------------------------------
// The value a share q of the way through sorted values, between two when it falls there (as Excel's QUARTILE.INC).
export function quantile(sorted: number[], q: number): number {
  const at = (sorted.length - 1) * q, i = Math.floor(at)
  return sorted[i] + ((sorted[i + 1] ?? sorted[i]) - sorted[i]) * (at - i)
}

// The whiskers reach the furthest values within one and a half boxes of the box (Tukey's).
export function summarize(values: number[]): SpreadSummary | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b), n = s.length
  const q1 = quantile(s, .25), q3 = quantile(s, .75), reach = 1.5 * (q3 - q1) + 1e-9
  const mean = s.reduce((a, b) => a + b, 0) / n
  return {
    n, min: s[0], q1, median: quantile(s, .5), q3, max: s[n - 1], low: s.find(v => v >= q1 - reach)!, high: s.findLast(v => v <= q3 + reach)!,
    mean, sd: n > 1 ? Math.sqrt(s.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) : 0,
  }
}

// The violin: how thick the values lie at each of `steps` + 1 places from the smallest to the largest, 1 at the thickest.
// It stops at the ends of the data, so it never shows a value nobody had.
export function density(values: number[], sum: SpreadSummary, steps = 60): { v: number; w: number }[] {
  const iqr = (sum.q3 - sum.q1) / 1.34, spread = iqr > 0 ? Math.min(sum.sd, iqr) : sum.sd
  const h = .9 * spread * sum.n ** -.2
  if (!(h > 0) || sum.max <= sum.min) return []
  const at = Array.from({ length: steps + 1 }, (_, i) => sum.min + ((sum.max - sum.min) * i) / steps)
  const counts = new Map<number, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  const raw = at.map(x => [...counts].reduce((a, [v, n]) => a + n * Math.exp(-.5 * ((x - v) / h) ** 2), 0))
  const top = Math.max(...raw)
  return at.map((v, i) => ({ v, w: raw[i] / top }))
}

// The histogram's bars: the finest round width that keeps the counted values in few enough bars to pile up (3 × the cube
// root of how many there are, within 8–16). all: the values drawn under the bars too, which the scale also has room for.
const maxBins = (n: number) => Math.min(16, Math.max(8, Math.ceil(3 * Math.cbrt(n))))
const STEPS = [1, 2, 5, 10, 20, 50] // in points of a percent
// share: a percent, 0–1 (an efficiency can be under 0); count: whole numbers, each with a bar of its own, centred on it; mean: any other number.
export type SpreadKind = 'share' | 'count' | 'mean'
export interface Scale { step: number; from: number; bins: number; kind: SpreadKind } // bin i: from + i × step up to the next
export function spreadScale(counted: number[], all: number[] = counted, kind: SpreadKind = 'share'): Scale {
  const ends = (vs: number[]): [number, number] => vs.reduce<[number, number]>(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity])
  const [min, max] = ends(all)
  if (kind === 'count') return { step: 1, from: min - .5, bins: max - min + 1, kind }
  const bars = (s: number, [lo, hi]: [number, number]) => {
    const a = Math.floor((lo * 100) / s + 1e-9), b = Math.floor((hi * 100) / s + 1e-9)
    // 100% closes the bar below it instead of opening one past the end.
    return { from: (a * s) / 100, bins: Math.max(1, b - a + (kind === 'share' && hi >= 1 - 1e-9 ? 0 : 1)) }
  }
  const step = STEPS.find(s => bars(s, ends(counted)).bins <= maxBins(counted.length)) ?? STEPS[STEPS.length - 1]
  return { step: step / 100, ...bars(step, [min, max]), kind }
}
export const binOf = (s: Scale, v: number) => Math.max(0, Math.min(s.bins - 1, Math.floor((v - s.from) / s.step + 1e-9)))

// Which of `lanes` lines each dot goes on, so that dots nearer than `gap` don't hide each other: the first line with room,
// or when all are full there, the one whose last dot is the furthest back.
export function dotLanes(xs: number[], gap: number, lanes: number): number[] {
  const last = Array<number>(lanes).fill(-Infinity), out = Array<number>(xs.length).fill(0)
  for (const i of xs.map((_, k) => k).sort((a, b) => xs[a] - xs[b])) {
    const free = last.findIndex(x => xs[i] - x >= gap), k = free >= 0 ? free : last.indexOf(Math.min(...last))
    out[i] = k
    last[k] = xs[i]
  }
  return out
}

// ---- the values -----------------------------------------------------------------------------------
// The plays a set's number was counted from: what its share is out of, or for the errors and block points, those themselves.
function playsOf(id: FactorId | SplitId, facts: readonly RallyFact[], s: Side): Play[] {
  const mine = (ok: (p: Play) => boolean) => facts.flatMap(f => f.plays.filter(p => p.side === s && ok(p)))
  switch (id) {
    case 'attackEff': case 'kill': return mine(p => p.skill === 'A')
    case 'transEff': return mine(p => p.skill === 'A' && p.phase === 't')
    case 'firstKill': return facts.flatMap(f => (f.server === other(s) && f.rec[s] ? [f.rec[s]!] : []))
    case 'errors': return mine(p => (p.effect === '=' && 'SRA'.includes(p.skill)) || (p.skill === 'A' && p.effect === '/'))
    case 'block': return mine(p => p.skill === 'B' && p.effect === '#')
    case 'serveErr': case 'ace': return mine(p => p.skill === 'S')
    case 'reception': return mine(p => p.skill === 'R')
    case 'sideOut': return facts.filter(f => f.server === other(s)).flatMap(f => f.plays)
    case 'break': return facts.filter(f => f.server === s).flatMap(f => f.plays)
  }
}

const group = <K extends string>(key: K, points: SpreadPoint[]): SpreadGroup<K>[] => {
  const sum = summarize(points.map(p => p.v))
  return sum ? [{ key, points, sum }] : []
}

// By set: those won, those lost and the opponents' in the same sets. By rally: those won and lost (both teams are in
// each, so the opponents have none of their own); its play is the serve, one a rally. A group with no values is left out.
export type SpreadKey = 'won' | 'lost' | 'opp'
export function spreadGroups(list: ReportMatch[], id: SpreadId): SpreadGroup<SpreadKey>[] {
  const cases = setCases(list)
  if (id === 'rally') {
    const rallies = (won: boolean) => cases.flatMap(c => c.facts.filter(f => (f.wonBy === c.m.side) === won).map((f): SpreadPoint => (
      { v: f.plays.filter(p => p.skill === 'A').length, share: null, match: c.m, set: c.set, score: c.score, plays: f.plays.filter((p, i, ps) => p === (ps.find(x => x.skill === 'S') ?? ps[0])).map(p => p.id) })))
    return [...group('won', rallies(true)), ...group('lost', rallies(false))]
  }
  const sets = (who: 'own' | 'opp', won?: boolean) => cases.flatMap((c): SpreadPoint[] => {
    const v = value(c[who][id])
    if (v === null || (won !== undefined && c.won !== won)) return []
    return [{ v, share: c[who][id], match: c.m, set: c.set, score: c.score, plays: playsOf(id, c.facts, who === 'own' ? c.m.side : other(c.m.side)).map(p => p.id) }]
  })
  return [...group('won', sets('own', true)), ...group('lost', sets('own', false)), ...group('opp', sets('opp'))]
}

// The attacks a rally had on average, set by set. Most rallies have one attack, so the rallies' own quartiles are all 1 and
// say nothing: it is the sets that spread.
export function rallySets(list: ReportMatch[]): SpreadGroup<SpreadKey>[] {
  const cases = setCases(list), of = (won: boolean) => cases.filter(c => c.won === won).flatMap((c): SpreadPoint[] => {
    const attacks = c.facts.flatMap(f => f.plays.filter(p => p.skill === 'A'))
    return c.facts.length ? [{ v: attacks.length / c.facts.length, share: [attacks.length, c.facts.length], match: c.m, set: c.set, score: c.score, plays: attacks.map(p => p.id) }] : []
  })
  return [...group('won', of(true)), ...group('lost', of(false))]
}

// By player, match by match: a set has too few of one player's plays to tell. Only matches with PLAYER_MIN_PLAYS of them
// count, and only players with PLAYER_MIN_MATCHES such matches. By position, the busiest first in each.
export const PLAYER_MIN_PLAYS = 5
export const PLAYER_MIN_MATCHES = 5
const PLAYER_SHARES: Partial<Record<SpreadId, { ok: (p: Play) => boolean; n: (p: Play) => number }>> = {
  attackEff: { ok: p => p.skill === 'A', n: p => (p.effect === '#' ? 1 : p.effect === '=' || p.effect === '/' ? -1 : 0) },
  transEff: { ok: p => p.skill === 'A' && p.phase === 't', n: p => (p.effect === '#' ? 1 : p.effect === '=' || p.effect === '/' ? -1 : 0) },
  kill: { ok: p => p.skill === 'A', n: p => +(p.effect === '#') },
  serveErr: { ok: p => p.skill === 'S', n: p => +(p.effect === '=') },
  ace: { ok: p => p.skill === 'S', n: p => +(p.effect === '#') },
  reception: { ok: p => p.skill === 'R', n: p => +(p.effect === '#' || p.effect === '+') },
}
export const byPlayer = (id: SpreadId) => !!PLAYER_SHARES[id]
export interface PlayerSpread extends SpreadGroup { name: string; role: PlayerRole | null }
export function playerSpreads(list: ReportMatch[], id: SpreadId, roles?: Record<string, PlayerRole>): PlayerSpread[] {
  const how = PLAYER_SHARES[id]
  if (!how) return []
  const players = new Map<string, { name: string; role: PlayerRole | null; total: number; points: SpreadPoint[] }>()
  for (const m of list) {
    if (m.d.allHome) continue
    const match = new Map<string, Play[]>()
    for (const p of m.d.plays) if (p.side === m.side && p.playerKey && how.ok(p)) match.set(p.playerKey, [...(match.get(p.playerKey) ?? []), p])
    for (const [key, plays] of match) {
      const x = players.get(key) ?? { name: '', role: roles?.[key] ?? null, total: 0, points: [] }
      players.set(key, x)
      x.name = playerName(m.d, plays[0]) // the latest match's number
      x.role ??= m.d.players[`${m.side}${plays[0].jersey}`]?.role ?? null
      x.total += plays.length
      if (plays.length < PLAYER_MIN_PLAYS) continue
      const share: Share = [plays.reduce((a, p) => a + how.n(p), 0), plays.length]
      x.points.push({ v: share[0] / share[1], share, match: m, set: null, score: null, plays: plays.map(p => p.id) })
    }
  }
  const place = (r: PlayerRole | null) => (r ? ROLES.indexOf(r) : ROLES.length)
  return [...players].filter(([, x]) => x.points.length >= PLAYER_MIN_MATCHES)
    .sort(([, a], [, b]) => place(a.role) - place(b.role) || b.total - a.total)
    .map(([key, x]) => ({ key, name: x.name, role: x.role, points: x.points, sum: summarize(x.points.map(p => p.v))! }))
}
