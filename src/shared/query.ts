// The detailed search's condition rows: "a play like this is (not) in the same / previous / next play,
// possession or rally". Pure, as filter.ts is.
import type { Play } from './types'

// What one chip asks of a play; what is left out is "any".
export interface QueryTerm {
  side?: Play['side'] // a player: '*' the target team or 'a' the other one (sideOf), with the jersey
  jersey?: number
  skill?: string
  rec?: string // played off a reception with one of these evaluations (the reception phase, as the filter has it)
  type?: string // the code's ball type, after the skill (H high, M, Q, T, U, N, O)
  effect?: string // one evaluation or several, any of which will do (#+)
  rot?: number[] // rotations, any of which will do: the zone the setter is in (Z1, Z165)
  rotSide?: Play['side'] // whose rotation ('*' the target team, 'a' the other); left out: the play's own team's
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

// A player some searched match has: what a typed jersey can name.
export interface QueryPlayer { side: Play['side']; jersey: number; names: string[] }

// What typed text can mean, the likeliest first; empty: it can't be read.
// A player first: * (the target team) or a (the other one), whichever side of the match they played, the jersey,
// then anything below or nothing (a17PV, a17A#PV, *5R=, a17). "A17" is also an attack from 1 to 7, so both are
// offered, the player first; only a jersey some searched match has (`players`) is read as a player.
// A team alone goes before anything that starts with a letter (aKBF, *PV). Where the whole text is itself a code,
// or reads as an attack (AX5), that is offered too.
// After a comma or a semicolon (as DataVolley writes it), Z1 to Z6 is a rotation: the play's own team's (a17PV,Z1),
// or the named team's whoever played (a17PV,*Z1). Several digits are any of those rotations (aZ165; *Z12345: all
// but Z6). It can also stand alone (aZ1).
// After a comma, R with evaluations beside another play is the reception it was played off (*80A,R#+).
// A setter call with a target attacker after it is that set (KBF); combination codes as they are; else
// [skill][evaluations][zones or combination], where evaluations may also come last (PV#) and any of several will
// do (PV#+). A ball type goes right after the skill (AH: a high ball attack, AH#X5): one digit is the end zone, two are start and end, 0 standing for any (A40: attacks from 4; A4: to 4).
export function parseTerm(text: string, combos: readonly string[], calls: readonly string[] = [], players: readonly QueryPlayer[] = []): QueryTerm[] {
  const parts = text.normalize('NFKC').replace(/\s+/g, '').toUpperCase().split(/[,、;]/).filter(Boolean)
  const isRot = (p: string) => /^[*A]?Z[1-6]+$/.test(p)
  const rots = parts.filter(isRot), others = parts.filter(p => !isRot(p))
  const isRec = (p: string) => /^R[#+!\-/=]+$/.test(p)
  const rec = others.length > 1 ? others.find(isRec) : undefined
  const plays = rec ? others.filter(p => p !== rec) : others
  if (rots.length > 1 || plays.length > 1) return []
  const read = plays.length ? readWho(plays[0], combos, calls, players) : []
  const whole = rec ? read.map(t => ({ ...t, rec: rec.slice(1) })) : read
  if (!rots.length) return whole
  const m = /^([*A])?Z([1-6]+)$/.exec(rots[0])!
  const rot = { rot: [...new Set(m[2])].map(Number), ...(m[1] ? { rotSide: m[1] === '*' ? '*' as const : 'a' as const } : {}) }
  // A combination or call may itself be named like a rotation: that is offered first.
  const named = !plays.length && combos.includes(rots[0]) ? [{ combo: rots[0] }] : []
  return plays.length ? whole.map(t => ({ ...t, ...rot })) : [...named, rot]
}

// A play, with the player or team that made it before it.
function readWho(s: string, combos: readonly string[], calls: readonly string[], players: readonly QueryPlayer[]): QueryTerm[] {
  const out: QueryTerm[] = []
  const who = /^([*A])(\d{1,2})(.*)$/.exec(s)
  if (who) {
    const side = who[1] === '*' ? '*' as const : 'a' as const, jersey = Number(who[2]), rest = who[3]
    if (players.some(p => p.side === side && p.jersey === jersey)) {
      out.push(...(rest ? readPlay(rest, combos, calls) : [{}]).map(t => ({ side, jersey, ...t })))
    }
  }
  const whole = readPlay(s, combos, calls)
  const team = /^([*A])([A-Z].*)$/.exec(s)
  if (!team) return [...out, ...whole]
  const side = team[1] === '*' ? '*' as const : 'a' as const
  const sided = readPlay(team[2], combos, calls).map(t => ({ side, ...t }))
  return combos.includes(s) || calls.includes(s.slice(0, 2)) ? [...whole, ...sided] : [...sided, ...whole]
}

// The readings of what is not a player, with an evaluation allowed at the end too.
function readPlay(s: string, combos: readonly string[], calls: readonly string[]): QueryTerm[] {
  const out = readTerm(s, combos, calls)
  const last = /^(.+?)([#+!\-/=]+)$/.exec(s)
  if (!out.length && last) return readTerm(last[1], combos, calls).filter(t => !t.effect).map(t => ({ ...t, effect: last[2] }))
  return out
}

function readTerm(s: string, combos: readonly string[], calls: readonly string[]): QueryTerm[] {
  const out: QueryTerm[] = []
  const set = /^E?([#+!\-/=]+)?([A-Z0-9]{2})([FBCPS])$/.exec(s)
  if (set && calls.includes(set[2])) out.push({ skill: 'E', ...(set[1] ? { effect: set[1] } : {}), combo: set[2], target: set[3] })
  if (combos.includes(s)) out.push({ combo: s })
  const m = /^([SREADBF])?([#+!\-/=]+)?(\d{1,2}|[A-Z][A-Z0-9])?$/.exec(s)
  const typed = /^([SREADBF])([HMQTUNO])([#+!\-/=]+)?(\d{1,2}|[A-Z][A-Z0-9])?$/.exec(s)
  for (const [skill, type, effect, rest] of [m && [m[1], undefined, m[2], m[3]], typed?.slice(1)].filter(x => !!x && !!s) as (string | undefined)[][]) {
    const term = readChoice(skill, type, effect, rest, combos)
    if (term) out.push(term)
  }
  return out
}

function readChoice(skill: string | undefined, type: string | undefined, effect: string | undefined, rest: string | undefined, combos: readonly string[]): QueryTerm | null {
  const term: QueryTerm = { ...(skill ? { skill } : {}), ...(type ? { type } : {}), ...(effect ? { effect } : {}) }
  if (rest && /^\d+$/.test(rest)) {
    const [start, end] = rest.length === 2 ? [Number(rest[0]), Number(rest[1])] : [0, Number(rest)]
    if (!start && !end) return null
    if (start) term.start = start
    if (end) term.end = end
  } else if (rest) {
    if (!skill || !combos.includes(rest)) return null
    term.combo = rest
  }
  return term
}

export function cleanQuery(x: unknown): QueryRow[] {
  if (!Array.isArray(x)) return []
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
  const zone = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 9 ? (v as number) : undefined)
  const term = (t: unknown): QueryTerm => {
    const o = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>
    const all = { skill: str(o.skill), type: str(o.type), rec: str(o.rec), effect: str(o.effect), combo: str(o.combo), start: zone(o.start), end: zone(o.end), target: TARGETS.includes(o.target as string) ? (o.target as string) : undefined }
    const jersey = Number.isInteger(o.jersey) && (o.jersey as number) >= 0 ? (o.jersey as number) : undefined
    const side = o.side === '*' || o.side === 'a' ? o.side : undefined
    // One number before several rotations could be asked.
    const rots = (Array.isArray(o.rot) ? o.rot : [o.rot]).filter(v => Number.isInteger(v) && v >= 1 && v <= 6) as number[]
    const rot = rots.length ? [...new Set(rots)] : undefined
    const rotSide = rot && (o.rotSide === '*' || o.rotSide === 'a') ? o.rotSide : undefined
    Object.assign(all, side ? { side, jersey } : {}, { rot, rotSide })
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

export const namesPlayer = (row: QueryRow) => row.terms.some(t => t.side)

interface Ref { matchId: string; play: Play; combo: string | null; teamRole?: 'our' | 'opp' | null; ourRot?: number | null; oppRot?: number | null }

// The side a typed player is looked for on: the target team counts as home ('*') and its opponent as away ('a'),
// whichever the DVW has them as. Where the target team isn't known, the DVW's own side.
export const sideOf = (r: { play: Play; teamRole?: 'our' | 'opp' | null }): Play['side'] =>
  r.teamRole === 'our' ? '*' : r.teamRole === 'opp' ? 'a' : r.play.side

const meets = (r: Ref, t: QueryTerm) =>
  (!t.side || sideOf(r) === t.side) && (!t.rot || t.rot.includes(((t.rotSide ?? sideOf(r)) === '*' ? r.ourRot : r.oppRot) ?? 0)) && (t.jersey === undefined || r.play.jersey === t.jersey)
  && (!t.skill || r.play.skill === t.skill) && (!t.rec || (r.play.phase === 'r' && !!r.play.recEffect && t.rec.includes(r.play.recEffect))) && (!t.type || r.play.code.charAt(4).toUpperCase() === t.type) && (!t.effect || (!!r.play.effect && t.effect.includes(r.play.effect))) && (!t.combo || r.combo === t.combo)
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
    const other = c[0] !== r.play.side && r.teamRole ? (r.teamRole === 'our' ? 'opp' : 'our') : r.teamRole
    out.push({ matchId: r.matchId, combo: null, teamRole: other, ourRot: r.ourRot, oppRot: r.oppRot, play: { ...r.play, code: c, side: c[0] as Play['side'], jersey: Number(c.slice(1, 3)), skill: 'F', effect: c[5] ?? '', startZone: zone(9), endZone: zone(10), after: [] } })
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
    const team = row.unit === 'rally' && !namesPlayer(row) ? row.team : 'any' // a named player already says which team
    const hit = !!sides && (team === 'any' || [...sides].some(s => (s === r.play.side) === (team === 'same')))
    return hit !== row.not
  })
}

// The players of the searched plays, by side (sideOf) and jersey: one jersey can be several people over the matches.
export function queryPlayers(refs: readonly { play: Play; name: string; teamRole?: 'our' | 'opp' | null }[]): QueryPlayer[] {
  const by = new Map<string, QueryPlayer>()
  for (const r of refs) {
    const side = sideOf(r), { jersey } = r.play, { name } = r, key = `${side}${jersey}`
    const p = by.get(key) ?? { side, jersey, names: [] }
    if (name && !p.names.includes(name)) p.names.push(name)
    by.set(key, p)
  }
  return [...by.values()]
}
