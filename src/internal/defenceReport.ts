// ディフェンス, a report of the 分析 window (the team's own, for the accounts allowed it: shared/analysis.ts ANALYSIS_REPORTS).
// Pure: DefenceView.tsx draws it.
// Where the opponents' attacks ended: a point for the block, kept up, their own error or a kill; what the team
// made of those kept up; and the same split by the team's rotation, the attack type or the opponents' reception.
import { GRADES, other, rallyFacts, type RallyFact } from '../shared/analysis'
import type { Pin } from '../shared/analysisPick'
import { dateSpan } from '../shared/projectSelection'
import type { ReportMatch } from '../shared/report'
import type { ParsedDVW, Play, Side } from '../shared/types'

export type DefenceEnd = 'block' | 'kept' | 'error' | 'kill'
export const DEFENCE_ENDS: DefenceEnd[] = ['block', 'kept', 'error', 'kill'] // good to bad, as the bar runs
export type DefenceSplit = 'rotation' | 'type' | 'reception'
export const DEFENCE_SPLITS: DefenceSplit[] = ['rotation', 'type', 'reception']

// n: attacks by how they ended; pins: those attacks, by match (shown when a part of the bar is clicked).
export interface DefenceLine { key: string; att: number; n: Record<DefenceEnd, number>; pins: Record<DefenceEnd, Pin> }
export interface DefenceReport {
  total: DefenceLine
  counter: { n: number; pin: Pin } // of the kept-up attacks, those the team attacked next after
  scored: { n: number; pin: Pin } // of those, the attack a kill
  rows: Record<DefenceSplit, DefenceLine[]>
}

const endOf = (p: Play): DefenceEnd => (p.effect === '#' ? 'kill' : p.effect === '=' ? 'error' : p.effect === '/' ? 'block' : 'kept')
const line = (key: string): DefenceLine => ({ key, att: 0, n: { block: 0, kept: 0, error: 0, kill: 0 }, pins: { block: {}, kept: {}, error: {}, kill: {} } })
const pinTo = (pin: Pin, m: string | undefined, p: Play) => { if (m) (pin[m] ??= []).push(p.id) }

// The key of an attack in each split; null: not known, left out of that split.
const TRANSITION = 'trans'
const keyOf: Record<DefenceSplit, (p: Play, f: RallyFact, s: Side) => string | null> = {
  rotation: (_p, f, s) => (f.rot[s] ? String(f.rot[s]) : null),
  type: p => (/[A-Z]/.test(p.code.charAt(4)) ? p.code.charAt(4) : null),
  reception: p => (p.phase === 't' ? TRANSITION : p.phase === 'r' && p.recEffect ? p.recEffect : null),
}
const RECEPTIONS: string[] = [...GRADES, TRANSITION]

export function defenceReport(list: ReportMatch[]): DefenceReport {
  const total = line(''), counter = { n: 0, pin: {} as Pin }, scored = { n: 0, pin: {} as Pin }
  const maps: Record<DefenceSplit, Map<string, DefenceLine>> = { rotation: new Map(), type: new Map(), reception: new Map() }
  for (const m of list) {
    for (const f of rallyFacts(m.d)) {
      const attacks = f.plays.filter(p => p.skill === 'A')
      attacks.forEach((p, i) => {
        if (p.side !== other(m.side)) return
        const end = endOf(p), into = [total]
        for (const split of DEFENCE_SPLITS) {
          const key = keyOf[split](p, f, m.side)
          if (key === null) continue
          const row = maps[split].get(key) ?? line(key)
          maps[split].set(key, row)
          into.push(row)
        }
        for (const x of into) { x.att++; x.n[end]++; pinTo(x.pins[end], m.id, p) }
        const next = attacks[i + 1]
        if (end !== 'kept' || next?.side !== m.side) return
        counter.n++; pinTo(counter.pin, m.id, next)
        if (next.effect === '#') { scored.n++; pinTo(scored.pin, m.id, next) }
      })
    }
  }
  return {
    total, counter, scored,
    rows: {
      rotation: [...maps.rotation.values()].sort((a, b) => Number(a.key) - Number(b.key)),
      type: [...maps.type.values()].sort((a, b) => b.att - a.att),
      reception: [...maps.reception.values()].sort((a, b) => RECEPTIONS.indexOf(a.key) - RECEPTIONS.indexOf(b.key)),
    },
  }
}

// The all-team average: the same report of both teams in every match given, so each number of the team's has the one
// of its own row (rotation 4 against every team's rotation 4). No match ids: its attacks are not shown in the list.
// A match with every play coded as the home team can't tell the sides apart, and is left out,
// and so is one with no attack in it: matches is how many were used, dates their first and last day ('' when one has no date).
export function defenceAverage(matches: ParsedDVW[]): DefenceReport & { matches: number; dates: string } {
  const used = matches.filter(d => !d.allHome && rallyFacts(d).some(f => f.plays.some(p => p.skill === 'A')))
  return { matches: used.length, dates: dateSpan(used.map(d => d.date)), ...defenceReport(used.flatMap(d => (['*', 'a'] as const).map((side): ReportMatch => ({ d, side, label: '' })))) }
}
