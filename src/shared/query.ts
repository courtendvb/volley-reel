// The detailed search's condition rows: "a play like this is (not) in the same / previous / next play,
// possession or rally". Pure, as filter.ts is.
import type { Play } from './types'

// What one chip asks of a play; what is left out is "any".
export interface QueryTerm {
  skill?: string
  effect?: string
  combo?: string // attack combination or setter call
  start?: number // start zone
  end?: number // end zone
  target?: string // a set's target attacker as coded (F front, B back, C centre, P pipe, S setter)
}
export const TARGETS = ['F', 'B', 'C', 'P', 'S']
export type QueryUnit = 'play' | 'possession' | 'rally'
export interface QueryRow {
  terms: QueryTerm[] // one play must meet all of them
  not: boolean
  at: -1 | 0 | 1 // the previous, the same, the next unit
  unit: QueryUnit
  team: 'same' | 'opp' | 'any' // rallies only (a rally has both teams), relative to the listed play's team
}
export const EMPTY_ROW: QueryRow = { terms: [], not: false, at: 0, unit: 'possession', team: 'same' }

// What typed text can mean, the likeliest first; empty: it can't be read.
// A setter call with a target attacker after it is that set (KBF); combination codes as they are; else [skill][evaluation][zones or combination]: one digit is the end
// zone, two are start and end, 0 standing for any (A40: attacks from 4; A4: attacks to 4).
export function parseTerm(text: string, combos: readonly string[], calls: readonly string[] = []): QueryTerm[] {
  const s = text.normalize('NFKC').replace(/\s+/g, '').toUpperCase()
  const out: QueryTerm[] = []
  const set = /^E?([#+!\-/=])?([A-Z0-9]{2})([FBCPS])$/.exec(s)
  if (set && calls.includes(set[2])) out.push({ skill: 'E', ...(set[1] ? { effect: set[1] } : {}), combo: set[2], target: set[3] })
  if (combos.includes(s)) out.push({ combo: s })
  const m = /^([SREADBF])?([#+!\-/=])?(\d{1,2}|[A-Z][A-Z0-9])?$/.exec(s)
  if (!m || !s) return out
  const [, skill, effect, rest] = m
  const term: QueryTerm = { ...(skill ? { skill } : {}), ...(effect ? { effect } : {}) }
  if (rest && /^\d+$/.test(rest)) {
    const [start, end] = rest.length === 2 ? [Number(rest[0]), Number(rest[1])] : [0, Number(rest)]
    if (!start && !end) return out
    if (start) term.start = start
    if (end) term.end = end
  } else if (rest) {
    if (!skill || !combos.includes(rest)) return out
    term.combo = rest
  }
  out.push(term)
  return out
}

export function cleanQuery(x: unknown): QueryRow[] {
  if (!Array.isArray(x)) return []
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
  const zone = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 9 ? (v as number) : undefined)
  const term = (t: unknown): QueryTerm => {
    const o = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>
    const all = { skill: str(o.skill), effect: str(o.effect), combo: str(o.combo), start: zone(o.start), end: zone(o.end), target: TARGETS.includes(o.target as string) ? (o.target as string) : undefined }
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as QueryTerm
  }
  return x.filter(r => r && typeof r === 'object').map(r => ({
    terms: (Array.isArray(r.terms) ? r.terms : []).map(term).filter((t: QueryTerm) => Object.keys(t).length),
    not: r.not === true,
    at: r.at === -1 || r.at === 1 ? r.at : 0,
    unit: r.unit === 'play' || r.unit === 'rally' ? r.unit : 'possession',
    team: r.team === 'opp' || r.team === 'any' ? r.team : 'same',
  }))
}

interface Ref { matchId: string; play: Play; combo: string | null }

const meets = (r: Ref, t: QueryTerm) =>
  (!t.skill || r.play.skill === t.skill) && (!t.effect || r.play.effect === t.effect) && (!t.combo || r.combo === t.combo)
  && (!t.target || r.play.code.charAt(8).toUpperCase() === t.target)
  && (!t.start || r.play.startZone === t.start) && (!t.end || r.play.endZone === t.end)

// A play's place: its unit's number among those of its group (the rally for plays and possessions,
// the set for rallies).
interface Place { group: string; n: number }

// A freeball is not a play (dvw.ts), only a code in the `after` of the play before it: read back as one,
// for the rows to find and the units to count.
function freeballs(r: Ref): Ref[] {
  const out: Ref[] = []
  for (const c of r.play.after) {
    if (c[3] !== 'F') break
    const zone = (i: number) => Number(c[i]) || null
    out.push({ matchId: r.matchId, combo: null, play: { ...r.play, code: c, side: c[0] as Play['side'], skill: 'F', effect: c[5] ?? '', startZone: zone(9), endZone: zone(10), after: [] } })
  }
  return out
}

// The test the rows make of a play. `all` must hold whole matches in playing order, as units are read
// from it; the plays tested must be among them. Rows without terms ask nothing.
export function queryTest<T extends Ref>(all: readonly T[], rows: readonly QueryRow[]): (r: T) => boolean {
  const asked = rows.filter(r => r.terms.length)
  if (!asked.length) return () => true
  const contacts: readonly Ref[] = all.flatMap(r => [r, ...freeballs(r)])
  const places = new Map<Play, Record<QueryUnit, Place>>()
  const count = new Map<string, number>() // units so far in each group
  const last = new Map<string, Play>() // each rally's play before
  const rallyNo = new Map<string, number>()
  for (const { matchId, play: p } of contacts) {
    if (p.rallyId === null) continue
    const rally = `${matchId}|${p.rallyId}`, set = `${matchId}|${p.setNum}`
    if (!rallyNo.has(rally)) { const n = count.get(set) ?? 0; count.set(set, n + 1); rallyNo.set(rally, n) }
    const before = last.get(rally)
    last.set(rally, p)
    const n = before ? places.get(before)!.play.n + 1 : 0
    const turned = before && before.side !== p.side // a new possession when the ball changed sides
    const poss = before ? places.get(before)!.possession.n + (turned ? 1 : 0) : 0
    places.set(p, { play: { group: rally, n }, possession: { group: rally, n: poss }, rally: { group: set, n: rallyNo.get(rally)! } })
  }
  // For each row, the units holding a play that meets it, and by which sides.
  const found = asked.map(row => {
    const units = new Map<string, Set<string>>()
    for (const r of contacts) {
      const place = places.get(r.play)?.[row.unit]
      if (!place || !row.terms.every(t => meets(r, t))) continue
      const key = `${place.group}|${place.n}`
      units.set(key, (units.get(key) ?? new Set()).add(r.play.side))
    }
    return units
  })
  const size = new Map<string, number>() // how many units each group has, by kind
  for (const at of places.values()) for (const unit of ['play', 'possession', 'rally'] as const) {
    const k = `${unit}|${at[unit].group}`
    size.set(k, Math.max(size.get(k) ?? 0, at[unit].n + 1))
  }
  return r => asked.every((row, i) => {
    const here = places.get(r.play)?.[row.unit]
    if (!here) return false
    const n = here.n + row.at
    // No such unit (before a rally's first, after a set's last): neither a match nor a mismatch.
    if (n < 0 || n >= size.get(`${row.unit}|${here.group}`)!) return false
    const sides = found[i].get(`${here.group}|${n}`)
    const team = row.unit === 'rally' ? row.team : 'any'
    const hit = !!sides && (team === 'any' || [...sides].some(s => (s === r.play.side) === (team === 'same')))
    return hit !== row.not
  })
}
