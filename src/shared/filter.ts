// Play search across matches (design §3.2, §3.3). Pure, so it is unit-tested without the app.
import { displayName } from './dvw'
import { cleanQuery, queryTest, type QueryRow } from './query'
import { playDirection, type CourtFit, type PlayDir } from './court'
import { bandOf, type ScoreBand } from './setChart'
import type { ParsedDVW, Play, ProjectSettings, Side, Team } from './types'

type TeamRole = 'our' | 'opp'

export interface PlayRef {
  matchId: string
  play: Play
  teamRole: TeamRole | null // null: all-home input, or neither team is ours
  side: Side | null // null: all-home input, where the team can't be known
  teamCode: string
  personKey: string // the DataVolley player key (home/away and the "-a" suffix already merged)
  name: string
  ourRot: number | null // our team's rotation at the play (home's when our side can't be known)
  oppRot: number | null // the other team's rotation
  tempo: string | null // the type letter (H, M, Q, T, U, N, O)
  combo: string | null // attack combination (attacks) or setter call (sets), e.g. "X5", "K1"
  comboName: string | null // its name from the file's tables, e.g. "QUICK TEMPO A"
  hit: string | null // attacks: H hard, P soft, T tip
  dir: PlayDir | null // which way the ball goes on screen (court.ts playDirection); null: no fitted court, or not known
}

// Any one of these players (of either team) on court: anywhere, in the front row or in the back row.
// No players yet: no condition.
export interface CourtCond { players: string[]; row: 'court' | 'front' | 'back' }
export const EMPTY_COURT: CourtCond = { players: [], row: 'court' }

export interface PlayFilter {
  team: 'all' | TeamRole // the project's target team or its opponents, whichever side they played
  dir: 'all' | PlayDir // up the screen or down it; plays whose way isn't known are left out
  persons: string[] // empty = any
  skills: string[] // empty = any
  effects: string[]
  sets: number[]
  scores: ScoreBand[] // how far the set had come: the leading team's points before the rally, so both teams' plays of a rally go together
  rots: number[] // our team's rotation
  oppRots: number[] // the opponent's rotation
  court: CourtCond[] // who is on court at the play: every one of these must hold
  startZones: number[] // empty = any
  endZones: number[]
  tempos: string[] // detailed search
  combos: string[]
  hits: string[]
  phase: 'all' | 'reception' | 'transition' // dvw.ts phaseOf; serves are neither
  recEffects: string[] // with the reception phase: how the reception was evaluated
  prevSkills: string[] // the contact just before in the rally (F: freeball)
  prevEffects: string[]
  prevTeam: 'any' | 'same' | 'opp' // relative to the play's own team
  nextSkills: string[] // the contact just after, the same way
  nextEffects: string[]
  nextTeam: 'any' | 'same' | 'opp'
  query: QueryRow[] // the detailed search's rows (query.ts), all of which must hold
}

export const EMPTY_FILTER: PlayFilter = {
  team: 'all', dir: 'all', persons: [], skills: [], effects: [], sets: [], scores: [], rots: [], oppRots: [], court: [], startZones: [], endZones: [], tempos: [], combos: [], hits: [],
  phase: 'all', recEffects: [], prevSkills: [], prevEffects: [], prevTeam: 'any',
  nextSkills: [], nextEffects: [], nextTeam: 'any', query: [],
}

// Search conditions kept under a name in the project, to put back with one click.
export interface SavedFilter {
  id: string
  name: string
  filter: PlayFilter
}

// A filter read back from project.json: each condition takes the shape it has in EMPTY_FILTER, and
// anything missing or of the wrong kind falls back to "any" (also for conditions added later).
const CHOICES: Partial<Record<keyof PlayFilter, readonly string[]>> = {
  team: ['all', 'our', 'opp'], dir: ['all', 'up', 'down'], phase: ['all', 'reception', 'transition'], prevTeam: ['any', 'same', 'opp'], nextTeam: ['any', 'same', 'opp'],
}
const NUMBERS = new Set<keyof PlayFilter>(['sets', 'rots', 'oppRots', 'startZones', 'endZones'])

// Before there were rows, the players picked had to be in that row all together: one row each now.
// Older still (frontPlayers), only the front row could be asked for.
function cleanCourt(o: Record<string, unknown>): CourtCond[] {
  const row = (v: unknown): CourtCond['row'] => (v === 'front' || v === 'back' ? v : 'court')
  const keys = (v: unknown) => (Array.isArray(v) ? v.filter((e): e is string => typeof e === 'string' && e !== '') : [])
  if (Array.isArray(o.court)) return o.court.map(c => ({ players: keys(c?.players), row: row(c?.row) })).filter(c => c.players.length)
  if ('courtPlayers' in o) return keys(o.courtPlayers).map(k => ({ players: [k], row: row(o.courtRow) }))
  return keys(o.frontPlayers).map(k => ({ players: [k], row: 'front' }))
}

export function cleanFilter(x: unknown): PlayFilter {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  const ok = (k: keyof PlayFilter, v: unknown) => (NUMBERS.has(k) ? Number.isInteger(v) : typeof v === 'string' && v !== '')
  const out: Record<string, unknown> = {}
  for (const [key, empty] of Object.entries(EMPTY_FILTER)) {
    const k = key as keyof PlayFilter, v = o[k]
    out[k] = k === 'query' ? cleanQuery(v)
      : k === 'court' ? cleanCourt(o)
      : CHOICES[k] ? (CHOICES[k]!.includes(v as string) ? v : empty)
      : Array.isArray(empty) ? (Array.isArray(v) ? v.filter(e => ok(k, e)) : [])
      : typeof empty === 'boolean' ? v === true
      : ok(k, v) ? v : null
  }
  if (typeof o.person === 'string' && o.person) out.persons = [o.person] // saved when one player could be picked
  if (Number.isInteger(o.startZone)) out.startZones = [o.startZone] // saved when one zone could be picked
  if (Number.isInteger(o.endZone)) out.endZones = [o.endZone]
  return out as unknown as PlayFilter
}

export function cleanSavedFilters(x: unknown): SavedFilter[] {
  if (!Array.isArray(x)) return []
  return x.filter(s => s && typeof s === 'object' && typeof s.id === 'string' && typeof s.name === 'string' && s.name.trim())
    .map(s => ({ id: s.id, name: s.name.trim(), filter: cleanFilter(s.filter) }))
}

// A saved condition naming players (選手 or コート上の選手) only means something for their team, so it
// stays in its project; the others are shared by every project (kept in the library).
export const namesPlayers = (f: PlayFilter): boolean => f.persons.length > 0 || f.court.some(c => c.players.length > 0)
export function splitSavedFilters(list: SavedFilter[]): { shared: SavedFilter[]; own: SavedFilter[] } {
  return { shared: list.filter(s => !namesPlayers(s.filter)), own: list.filter(s => namesPlayers(s.filter)) }
}

// Same conditions, whatever order the chips were picked in (or the court rows added).
export function sameFilter(a: PlayFilter, b: PlayFilter): boolean {
  const flat = (f: PlayFilter) => { const c = cleanFilter(f); return { ...c, court: c.court.map(r => JSON.stringify([r.row, [...r.players].sort()])) } }
  const key = (f: PlayFilter) => JSON.stringify(Object.entries(flat(f)).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v]))
  return key(a) === key(b)
}

// The parts of a scout code after the skill and effect: *07AQ#X5~36BH1 → tempo Q, combo X5, hit H.
function codeDetail(code: string, skill: string): { tempo: string | null; combo: string | null; hit: string | null } {
  const at = (i: number) => { const ch = code[i]; return ch && ch !== '~' ? ch : null }
  const combo = code.slice(6, 8)
  return {
    tempo: at(4),
    combo: (skill === 'A' || skill === 'E') && /^[A-Z0-9]{2}$/i.test(combo) ? combo.toUpperCase() : null,
    hit: skill === 'A' ? at(12) : null,
  }
}

// Which side is ours in this match. Scrimmages (both codes ours) count the home side.
export function ourSide(teams: [Team, Team], codes: string[]): Side | null {
  if (codes.includes(teams[0].code)) return '*'
  if (codes.includes(teams[1].code)) return 'a'
  return null
}

// court: the match's fitted court, for which way each play goes on screen.
export function buildRefs(matchId: string, dvw: ParsedDVW, settings: ProjectSettings, court?: CourtFit | null): PlayRef[] {
  const our = dvw.allHome ? null : ourSide(dvw.teams, settings.ourTeamCodes)
  // Rotations by team, not by who made the play. Where our side can't be known, home counts as ours
  // (all-home input scouts the home team).
  const ourHome = our !== 'a'
  return dvw.plays.map(p => ({
    matchId,
    play: p,
    teamRole: dvw.allHome || our === null ? null : p.side === our ? 'our' : 'opp',
    side: dvw.allHome ? null : p.side,
    teamCode: dvw.allHome ? '—' : (p.side === '*' ? dvw.teams[0] : dvw.teams[1]).code,
    personKey: p.playerKey,
    name: displayName(dvw.players, p.side, p.jersey),
    ourRot: ourHome ? p.homeRot : p.awayRot,
    oppRot: ourHome ? p.awayRot : p.homeRot,
    ...detailOf(p.code, p.skill, dvw.codeNames ?? {}),
    dir: court && !dvw.allHome ? playDirection(p, court) : null,
  }))
}

// Whether a play carries a correction of its scout file (codeEdit.ts): its code, its clicks, or put in by hand.
export const isCorrected = (p: Play): boolean => !!(p.original || p.moved || p.inserted)

// The list with plays taken out (shown faded) put back where the file had them: before the first row of the same
// match whose line comes after.
export function withDeleted(refs: PlayRef[], gone: PlayRef[]): PlayRef[] {
  if (!gone.length) return refs
  const out = [...refs]
  for (const g of gone) {
    const at = out.findIndex(r => r.matchId === g.matchId && (r.play.line ?? -1) > (g.play.line ?? -1))
    if (at >= 0) out.splice(at, 0, g)
    else { const last = out.map(r => r.matchId).lastIndexOf(g.matchId); out.splice(last >= 0 ? last + 1 : out.length, 0, g) }
  }
  return out
}

function detailOf(code: string, skill: string, names: Record<string, string>) {
  const d = codeDetail(code, skill)
  return { ...d, comboName: d.combo ? names[d.combo] ?? null : null }
}

// What the detailed search can offer for these plays, most used first.
export function detailOptions(refs: PlayRef[]): { tempos: string[]; hits: string[]; combos: { code: string; name: string | null; n: number }[] } {
  const tempos = new Set<string>(), hits = new Set<string>()
  const combos = new Map<string, { code: string; name: string | null; n: number }>()
  for (const r of refs) {
    if (r.tempo) tempos.add(r.tempo)
    if (r.hit) hits.add(r.hit)
    if (r.combo) {
      const e = combos.get(r.combo) ?? { code: r.combo, name: r.comboName, n: 0 }
      e.n++; if (!e.name) e.name = r.comboName
      combos.set(r.combo, e)
    }
  }
  return { tempos: [...tempos], hits: [...hits], combos: [...combos.values()].sort((a, b) => b.n - a.n || a.code.localeCompare(b.code)) }
}

// Plays whose team can't be known (all-home input, or neither team is the target) stay in for a
// team filter rather than vanish.
// all: the whole matches `refs` come from, when `refs` is only some of their plays (the query's rows
// look at the plays around).
export function applyFilter(refs: PlayRef[], f: PlayFilter, all: PlayRef[] = refs): PlayRef[] {
  const asked = queryTest(all, f.query ?? [])
  const court = (f.court ?? []).filter(c => c.players.length)
  const holds = (p: Play, c: CourtCond) => c.players.some(k => (c.row !== 'back' && p.front?.includes(k)) || (c.row !== 'front' && p.back?.includes(k)))
  return refs.filter(r => {
    if (!asked(r)) return false
    const p = r.play
    if (f.team !== 'all' && r.teamRole !== null && r.teamRole !== f.team) return false
    if (f.dir && f.dir !== 'all' && r.dir !== f.dir) return false
    if (f.persons?.length && !f.persons.includes(r.personKey)) return false
    if (f.skills.length && !f.skills.includes(p.skill)) return false
    if (f.effects.length && !f.effects.includes(p.effect)) return false
    if (f.sets.length && !f.sets.includes(p.setNum)) return false
    if (f.scores?.length && !f.scores.includes(bandOf(Math.max(p.score.home, p.score.away)))) return false
    if (f.rots.length && (r.ourRot === null || !f.rots.includes(r.ourRot))) return false
    if (f.oppRots?.length && (r.oppRot === null || !f.oppRots.includes(r.oppRot))) return false
    if (!court.every(c => holds(p, c))) return false
    if (f.startZones?.length && (p.startZone === null || !f.startZones.includes(p.startZone))) return false
    if (f.tempos?.length && (!r.tempo || !f.tempos.includes(r.tempo))) return false
    if (f.combos?.length && (!r.combo || !f.combos.includes(r.combo))) return false
    if (f.hits?.length && (!r.hit || !f.hits.includes(r.hit))) return false
    if (f.endZones?.length && (p.endZone === null || !f.endZones.includes(p.endZone))) return false
    if (f.phase && f.phase !== 'all' && p.phase !== f.phase[0]) return false
    if (f.recEffects?.length && (!p.recEffect || !f.recEffects.includes(p.recEffect))) return false
    return nearMatches(r, r.play.before, f.prevSkills, f.prevEffects, f.prevTeam)
      && nearMatches(r, r.play.after, f.nextSkills, f.nextEffects, f.nextTeam)
  })
}

// The contact next to a play (codes from p.before or p.after). The team's own set is looked past
// (the reception or dig an attack came from, the attack a reception led to) unless the set itself
// is what is asked for.
function nearCode(p: Play, codes: string[], skills: string[]): string | null {
  const [c, d] = codes
  return (!skills.includes('E') && c?.[3] === 'E' && c[0] === p.side ? d : c) ?? null
}

// With no condition anything passes; otherwise a play with nothing there (a serve has nothing
// before, a rally's last play nothing after) fails. All-home plays pass the team condition, as with
// the team filter.
function nearMatches(r: PlayRef, codes: string[], skills: string[] = [], effects: string[] = [], team: string = 'any'): boolean {
  if (!skills.length && !effects.length && team === 'any') return true
  const c = nearCode(r.play, codes, skills)
  if (!c) return false
  if (skills.length && !skills.includes(c[3])) return false
  if (effects.length && !effects.includes(c[5])) return false
  return team === 'any' || r.side === null || (c[0] === r.side) === (team === 'same')
}

export interface Person {
  key: string
  name: string
  jerseys: number[]
  teamCodes: string[]
  teamRole: TeamRole | null
  plays: number
}

// People appearing in `refs`, ours first, then by jersey.
export function listPeople(refs: PlayRef[]): Person[] {
  const map = new Map<string, Person>()
  for (const r of refs) {
    let p = map.get(r.personKey)
    if (!p) { p = { key: r.personKey, name: r.name, jerseys: [], teamCodes: [], teamRole: r.teamRole, plays: 0 }; map.set(r.personKey, p) }
    p.plays++
    if (!p.jerseys.includes(r.play.jersey)) p.jerseys.push(r.play.jersey)
    if (r.teamCode !== '—' && !p.teamCodes.includes(r.teamCode)) p.teamCodes.push(r.teamCode)
    if (r.teamRole === 'our') p.teamRole = 'our'
  }
  const rank = (p: Person) => (p.teamRole === 'our' ? 0 : p.teamRole === null ? 1 : 2)
  return [...map.values()].sort((a, b) => rank(a) - rank(b) || a.jerseys[0] - b.jerseys[0] || a.name.localeCompare(b.name))
}
