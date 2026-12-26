// ディフェンス, a report of the 分析 window.
// Pure: DefenceView.tsx draws it.
// Where the opponents' attacks ended: a point for the block, kept up, their own error or a kill; how the rally
// went on for those kept up; and the same for the first attack after their reception and the later ones, and split by
// the team's rotation, the attack type or the opponents' reception. And what the opponents set after each reception
// grade: the attack types of their first attack.
import { GRADES, other, rallyFacts, type RallyFact } from './analysis'
import type { Pin } from './analysisPick'
import { dateSpan } from './projectSelection'
import type { ReportMatch } from './report'
import type { ParsedDVW, Play, Side } from './types'

export type DefenceEnd = 'block' | 'kept' | 'error' | 'kill'
export const DEFENCE_ENDS: DefenceEnd[] = ['block', 'kept', 'error', 'kill'] // good to bad, as the bar runs
export type DefenceSplit = 'rotation' | 'type' | 'reception'
export const DEFENCE_SPLITS: DefenceSplit[] = ['rotation', 'type', 'reception']

// n: attacks by how they ended; pins: those attacks, by match (shown when a part of the bar is clicked).
// The kept-up attacks by how their rally went on: the team scored with its next attack, took the rally later, or lost it.
export type DefenceAfter = 'once' | 'later' | 'lost'
export const DEFENCE_AFTERS: DefenceAfter[] = ['once', 'later', 'lost']
export interface Tally { n: number; pin: Pin }
export interface DefenceLine {
  key: string; att: number; n: Record<DefenceEnd, number>; pins: Record<DefenceEnd, Pin>
  after: Record<DefenceAfter, Tally> // n.kept in its three parts (pin: the opponents' attacks)
}
// The attack types as their bar runs, quick first.
export const SET_TYPES = ['Q', 'T', 'M', 'U', 'F', 'H', 'O']
// The opponents' first attacks after a reception of one grade ('': of any), by attack type.
export interface SetLine { key: string; att: number; types: Record<string, Tally> }

export interface DefenceReport {
  total: DefenceLine
  reception: DefenceLine // the first attack after the opponents' reception
  transition: DefenceLine // every other one
  rows: Record<DefenceSplit, DefenceLine[]>
  sets: SetLine[] // '' first, then the grades that have an attack
}

const endOf = (p: Play): DefenceEnd => (p.effect === '#' ? 'kill' : p.effect === '=' ? 'error' : p.effect === '/' ? 'block' : 'kept')
const line = (key: string): DefenceLine => ({ key, att: 0, n: { block: 0, kept: 0, error: 0, kill: 0 }, pins: { block: {}, kept: {}, error: {}, kill: {} }, after: { once: { n: 0, pin: {} }, later: { n: 0, pin: {} }, lost: { n: 0, pin: {} } } })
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
  const total = line(''), reception = line('reception'), transition = line('transition')
  const maps: Record<DefenceSplit, Map<string, DefenceLine>> = { rotation: new Map(), type: new Map(), reception: new Map() }
  const sets = new Map<string, SetLine>()
  for (const m of list) {
    for (const f of rallyFacts(m.d)) {
      const attacks = f.plays.filter(p => p.skill === 'A')
      attacks.forEach((p, i) => {
        if (p.side !== other(m.side)) return
        const end = endOf(p), into = [total, p.phase === 'r' ? reception : transition]
        for (const split of DEFENCE_SPLITS) {
          const key = keyOf[split](p, f, m.side)
          if (key === null) continue
          const row = maps[split].get(key) ?? line(key)
          maps[split].set(key, row)
          into.push(row)
        }
        const type = keyOf.type(p, f, m.side)
        if (p.phase === 'r' && p.recEffect && type !== null) {
          for (const key of ['', p.recEffect]) {
            const set = sets.get(key) ?? { key, att: 0, types: {} }
            sets.set(key, set)
            const tally = (set.types[type] ??= { n: 0, pin: {} })
            set.att++; tally.n++; pinTo(tally.pin, m.id, p)
          }
        }
        const next = attacks[i + 1]
        const after: DefenceAfter = f.wonBy !== m.side ? 'lost' : next?.side === m.side && next.effect === '#' ? 'once' : 'later'
        for (const x of into) {
          x.att++; x.n[end]++; pinTo(x.pins[end], m.id, p)
          if (end === 'kept') { x.after[after].n++; pinTo(x.after[after].pin, m.id, p) }
        }
      })
    }
  }
  return {
    total, reception, transition,
    sets: ['', ...GRADES].flatMap(k => sets.get(k) ?? []),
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
export type DefenceAverage = DefenceReport & { matches: number; dates: string }
export function defenceAverage(matches: ParsedDVW[]): DefenceAverage {
  const used = matches.filter(d => !d.allHome && rallyFacts(d).some(f => f.plays.some(p => p.skill === 'A')))
  return { matches: used.length, dates: dateSpan(used.map(d => d.date)), ...defenceReport(used.flatMap(d => (['*', 'a'] as const).map((side): ReportMatch => ({ d, side, label: '' })))) }
}
