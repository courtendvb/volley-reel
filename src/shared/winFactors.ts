// 勝利の要因, a report of the 分析 window: which numbers go with winning a set.
// Pure: WinFactorsView.tsx draws it.
// Each finished set is one case. A factor's r is how closely the team's lead over its opponents in that number, set by
// set, goes with winning the set (the correlation, -1 to 1), turned so that plus always means "better at it, won more".
// It says what goes together, not what causes what.
import { other, rallyFacts, type RallyFact } from './analysis'
import { matchResult, setOver } from './matchResult'
import { dateSpan } from './projectSelection'
import type { ReportMatch } from './report'
import type { ParsedDVW, Play, Side } from './types'

export type FactorId = 'attackEff' | 'kill' | 'firstKill' | 'transEff' | 'errors' | 'block' | 'serveErr' | 'ace' | 'reception'
// Side-out and break point are the set's points themselves, only split by who served: the team ahead in them all but
// always wins, so they are kept out of the ranking.
export type SplitId = 'sideOut' | 'break'
export const FACTORS: FactorId[] = ['attackEff', 'kill', 'firstKill', 'transEff', 'errors', 'block', 'serveErr', 'ace', 'reception']
export const SPLITS: SplitId[] = ['sideOut', 'break']
export const LOW: ReadonlySet<string> = new Set(['errors', 'serveErr']) // the lower the better

export const FACTOR_MIN_SETS = 10 // with fewer, one set moves everything: no r
const MISSING_RALLIES = 3 // a set whose file lacks more rallies than this was not scouted through

export type Share = [n: number, of: number]
type Shares = Record<FactorId | SplitId, Share>
export const value = ([n, of]: Share) => (of ? n / of : null)

function setShares(facts: readonly RallyFact[], s: Side): Shares {
  const plays = facts.flatMap(f => f.plays).filter(p => p.side === s)
  const count = (ps: Play[], effects: string) => ps.filter(p => effects.includes(p.effect)).length
  const of = (skill: string) => plays.filter(p => p.skill === skill)
  const attacks = of('A'), trans = attacks.filter(p => p.phase === 't'), serves = of('S'), recs = of('R')
  const eff = (ps: Play[]): Share => [count(ps, '#') - count(ps, '=/'), ps.length]
  const served = facts.filter(f => f.server === s), received = facts.filter(f => f.server === other(s)), passed = received.filter(f => f.rec[s])
  return {
    attackEff: eff(attacks), kill: [count(attacks, '#'), attacks.length], transEff: eff(trans),
    firstKill: [passed.filter(f => f.first[s]?.effect === '#').length, passed.length],
    errors: [count(serves, '=') + count(recs, '=') + count(attacks, '=/'), facts.length],
    block: [count(of('B'), '#'), facts.length],
    serveErr: [count(serves, '='), serves.length], ace: [count(serves, '#'), serves.length],
    reception: [count(recs, '#+'), recs.length],
    sideOut: [received.filter(f => f.wonBy === s).length, received.length],
    break: [served.filter(f => f.wonBy === s).length, served.length],
  }
}

// One finished set of the team: m and set say which, facts are its rallies, score is the team's points first.
export interface SetCase { m: ReportMatch; set: number; score: [number, number]; facts: RallyFact[]; won: boolean; own: Shares; opp: Shares }
export function setCases(list: ReportMatch[]): SetCase[] {
  return list.flatMap(m => {
    const { d, side } = m
    if (d.allHome) return []
    const facts = rallyFacts(d)
    return (matchResult(d)?.sets ?? []).flatMap((score, i): SetCase[] => {
      const mine = facts.filter(f => f.set === i + 1)
      if (!setOver(score, i) || Math.abs(score[0] + score[1] - mine.length) > MISSING_RALLIES) return []
      return [{ m, set: i + 1, score: side === '*' ? score : [score[1], score[0]], facts: mine, won: (score[0] > score[1]) === (side === '*'), own: setShares(mine, side), opp: setShares(mine, other(side)) }]
    })
  })
}

// Pearson's r; null when either side never varies.
export function correlation(xs: number[], ys: number[]): number | null {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n
  let xy = 0, xx = 0, yy = 0
  xs.forEach((x, i) => { xy += (x - mx) * (ys[i] - my); xx += (x - mx) ** 2; yy += (ys[i] - my) ** 2 })
  return xx > 1e-12 && yy > 1e-12 ? xy / Math.sqrt(xx * yy) : null
}

export interface FactorLine<Id = FactorId> {
  id: Id; low: boolean // low: the lower the better
  r: number | null; ownR: number | null; oppR: number | null // the lead over the opponents; the team's number alone; the opponents' alone (plus: holding them down went with winning)
  ahead: { sets: number; won: number } // the sets the team was better in (level ones are in neither)
  own: { won: number | null; lost: number | null }; opp: { won: number | null; lost: number | null } // the number over all the sets won, and lost
}
export interface WinFactors { sets: number; won: number; factors: FactorLine[]; splits: FactorLine<SplitId>[] } // factors: the closest to winning first

export function winFactors(list: ReportMatch[]): WinFactors {
  const cases = setCases(list)
  const line = <Id extends FactorId | SplitId>(id: Id): FactorLine<Id> => {
    const low = LOW.has(id), sign = low ? -1 : 1
    const both = cases.flatMap(c => {
      const own = value(c.own[id]), opp = value(c.opp[id])
      return own === null || opp === null ? [] : [{ own, opp, won: c.won, lead: sign * (own - opp) }]
    })
    const y = both.map(c => +c.won), r = (xs: number[]) => (both.length < FACTOR_MIN_SETS ? null : correlation(xs, y))
    const ahead = both.filter(c => c.lead > 1e-9)
    const pooled = (who: 'own' | 'opp', won: boolean) => value(cases.filter(c => c.won === won).reduce<Share>((t, c) => [t[0] + c[who][id][0], t[1] + c[who][id][1]], [0, 0]))
    return {
      id, low, r: r(both.map(c => c.lead)), ownR: r(both.map(c => sign * c.own)), oppR: r(both.map(c => -sign * c.opp)),
      ahead: { sets: ahead.length, won: ahead.filter(c => c.won).length },
      own: { won: pooled('own', true), lost: pooled('own', false) }, opp: { won: pooled('opp', true), lost: pooled('opp', false) },
    }
  }
  return {
    sets: cases.length, won: cases.filter(c => c.won).length,
    factors: FACTORS.map(id => line(id)).sort((a, b) => (b.r ?? -2) - (a.r ?? -2)),
    splits: SPLITS.map(id => line(id)),
  }
}

// Every team: both teams of each match, so each set counts once as won and once as lost.
// matches, sets: how many were used; dates: their first and last day.
export type WinFactorsAverage = Omit<WinFactors, 'won'> & { matches: number; dates: string; teams: TeamFactors[] }
export function winFactorsAverage(matches: ParsedDVW[]): WinFactorsAverage {
  const used = matches.filter(d => setCases([{ d, side: '*', label: '' }]).length)
  const { sets, factors, splits } = winFactors(used.flatMap(d => (['*', 'a'] as const).map((side): ReportMatch => ({ d, side, label: '' }))))
  return { matches: used.length, dates: dateSpan(used.map(d => d.date)), sets: sets / 2, factors, splits, teams: teamFactors(used) }
}

// ---- where a team stands ------------------------------------------------------------------------
// Each team's numbers over all its finished sets, and its place among the teams in one of them.
export interface TeamFactors { code: string; matches: number; shares: Shares }
export const RANK_MIN_MATCHES = 5 // a team with fewer is not ranked: a match or two says little
export const RANK_MIN_TEAMS = 3 // a place among fewer says nothing

const addShares = (a: Shares, b: Shares) => Object.fromEntries([...FACTORS, ...SPLITS].map(id => [id, [a[id][0] + b[id][0], a[id][1] + b[id][1]]])) as Shares

function teamFactors(matches: ParsedDVW[]): TeamFactors[] {
  const teams = new Map<string, TeamFactors>()
  for (const d of matches) for (const [i, side] of (['*', 'a'] as const).entries()) {
    const code = d.teams[i]?.code.toUpperCase()
    if (!code) continue
    const shares = setCases([{ d, side, label: '' }]).map(c => c.own).reduce(addShares)
    const had = teams.get(code)
    teams.set(code, { code, matches: (had?.matches ?? 0) + 1, shares: had ? addShares(had.shares, shares) : shares })
  }
  return [...teams.values()]
}

export interface FactorRank { place: number; matches: number; order: { place: number; code: string; matches: number; value: number }[] } // matches: the team's; order: every ranked team, the best first
// codes: the target team's, which count as one team (shown by the first). null: it can't be ranked.
export function factorRank(teams: TeamFactors[], codes: string[], id: FactorId | SplitId): FactorRank | null {
  const names = codes.map(c => c.toUpperCase()), mine = teams.filter(x => names.includes(x.code))
  if (!mine.length) return null
  const us: TeamFactors = { code: names[0], matches: mine.reduce((n, x) => n + x.matches, 0), shares: mine.map(x => x.shares).reduce(addShares) }
  const sign = LOW.has(id) ? 1 : -1
  const line = [us, ...teams.filter(x => !mine.includes(x))].flatMap(x => {
    const v = value(x.shares[id])
    return v === null || x.matches < RANK_MIN_MATCHES ? [] : [{ code: x.code, matches: x.matches, value: v }]
  }).sort((a, b) => sign * (a.value - b.value))
  const order = line.map(x => ({ ...x, place: 1 + line.filter(y => sign * (y.value - x.value) < 0).length })) // level teams share a place
  const own = order.find(x => x.code === us.code)
  return own && order.length >= RANK_MIN_TEAMS ? { place: own.place, matches: own.matches, order } : null
}
