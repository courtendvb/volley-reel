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
const LOW: ReadonlySet<string> = new Set(['errors', 'serveErr']) // the lower the better

export const FACTOR_MIN_SETS = 10 // with fewer, one set moves everything: no r
const MISSING_RALLIES = 3 // a set whose file lacks more rallies than this was not scouted through

type Share = [n: number, of: number]
type Shares = Record<FactorId | SplitId, Share>
const value = ([n, of]: Share) => (of ? n / of : null)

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

interface SetCase { won: boolean; own: Shares; opp: Shares }
function setCases(list: ReportMatch[]): SetCase[] {
  return list.flatMap(({ d, side }) => {
    if (d.allHome) return []
    const facts = rallyFacts(d)
    return (matchResult(d)?.sets ?? []).flatMap((score, i): SetCase[] => {
      const mine = facts.filter(f => f.set === i + 1)
      if (!setOver(score, i) || Math.abs(score[0] + score[1] - mine.length) > MISSING_RALLIES) return []
      return [{ won: (score[0] > score[1]) === (side === '*'), own: setShares(mine, side), opp: setShares(mine, other(side)) }]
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
export type WinFactorsAverage = Omit<WinFactors, 'won'> & { matches: number; dates: string }
export function winFactorsAverage(matches: ParsedDVW[]): WinFactorsAverage {
  const used = matches.filter(d => setCases([{ d, side: '*', label: '' }]).length)
  const { sets, factors, splits } = winFactors(used.flatMap(d => (['*', 'a'] as const).map((side): ReportMatch => ({ d, side, label: '' }))))
  return { matches: used.length, dates: dateSpan(used.map(d => d.date)), sets: sets / 2, factors, splits }
}
