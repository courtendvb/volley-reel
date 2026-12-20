// The small court's analysis mode: the searched plays as points on one court seen from the play's own
// team (its end line at the bottom, u across, v from its own end line up), and an area drawn on it that
// keeps the list to the plays whose point is inside. Pure, so it is unit-tested without the app.
import { placeColor, type SeasonPlace } from './seasonColors'
import { playClicks, setClickOf } from './court'
import { setBefore } from './setChart'
import type { ClickPoint, Play } from './types'

// Which points of a play: where it starts, where it ends, both (path: start and end together), or (an
// attack) where its set was given from.
export type PointKind = 'start' | 'end' | 'set' | 'path'

// The views a skill offers, the first one shown first. An attack: its direction (start and end) or where
// its set came from; a set: where it was set from or where it went; the rest: start and end together.
export function pointKinds(skill: string): PointKind[] {
  if (skill === 'A') return ['path', 'set']
  if (skill === 'E') return ['start', 'end']
  return ['path', 'end'] // the rest: start and end together, or only where it ended (a dig's point, without the line)
}

// How a point is drawn: its colour and shape (ring: an unfilled circle; crossSquare: a square with an X),
// big with a dark rim for a serve's ace.
export type MarkShape = 'circle' | 'triangle' | 'square' | 'ring' | 'crossSquare'
export interface Mark { color: string; shape: MarkShape; big?: boolean }
export interface AreaPoint { at: ClickPoint; rough?: boolean; mark: Mark; from?: boolean } // from: a path's start, drawn smaller

const GREY = '#94A3B8'
// An attack: the colour its result, the shape its hit (T tip a triangle, P a roll shot a square, the rest a circle).
const ATTACK_COLORS: Record<string, string> = { '#': '#0F172A', '+': '#22C55E', '!': '#22C55E', '-': '#EAB308', '=': '#EF4444', '/': '#991B1B' }
export function attackMark(attack: Pick<Play, 'code' | 'effect'>): Mark {
  const hit = attack.code.charAt(12).toUpperCase()
  return { color: ATTACK_COLORS[attack.effect] ?? GREY, shape: hit === 'T' ? 'triangle' : hit === 'P' ? 'square' : 'circle' }
}
// A serve, as the serve scout marks it: a jump serve red, a float yellow; an ace big with a dark rim.
export function serveMark(serve: Pick<Play, 'code' | 'effect'>): Mark {
  const c = serve.code.charAt(4).toUpperCase()
  return { color: c === 'Q' ? '#DC2626' : c === 'M' || c === 'H' ? '#EAB308' : GREY, shape: 'circle', ...(serve.effect === '#' ? { big: true } : {}) }
}
// A set: the colour where it went (Zone4 blue, Zone2 red, Zone1 scarlet, Zone3 the quick green, the pipe
// purple, the setter's own attack yellow), the shape what the attack after it did (a kill filled, a lost
// point a square with an X, the rest an unfilled ring).
const SET_PLACE_COLORS = { z4: '#2563EB', z2: '#EF4444', z1: '#991B1B', z3: '#16A34A', pipe: '#9333EA', dump: '#EAB308' }
export type SetPlace = keyof typeof SET_PLACE_COLORS
const SEASON_PLACE: Record<SetPlace, SeasonPlace> = { z4: 'left', z3: 'middle', z2: 'right', z1: 'right', pipe: 'pipe', dump: 'dump' }
const CODED_PLACE: Record<string, SetPlace> = { F: 'z4', C: 'z3', B: 'z2', P: 'pipe' }
export function setPlace(set: Pick<Play, 'code' | 'playerKey'>, attack: Pick<Play, 'startZone' | 'playerKey'> | null): SetPlace | null {
  if (attack?.playerKey === set.playerKey) return 'dump'
  const coded = CODED_PLACE[set.code.charAt(8).toUpperCase()]
  const z = attack?.startZone ?? null
  if (coded === 'z2') return z === 1 || z === 9 ? 'z1' : 'z2' // B: the right side, front or back
  if (coded) return coded
  return z === 4 || z === 5 || z === 7 ? 'z4' : z === 3 ? 'z3' : z === 2 ? 'z2' : z === 1 || z === 9 ? 'z1' : z === 8 || z === 6 ? 'pipe' : null
}
export function setMark(set: Play, plays: () => Play[]): Mark {
  const attack = attackAfter(plays(), set), place = setPlace(set, attack)
  const e = attack?.effect
  return { color: place ? placeColor(SEASON_PLACE[place], SET_PLACE_COLORS[place]) : GREY, shape: e === '#' ? 'circle' : e === '=' || e === '/' ? 'crossSquare' : 'ring' }
}
// The same team's next contact after a set, when it is an attack in the same rally.
function attackAfter(plays: Play[], set: Play): Play | null {
  for (let k = plays.indexOf(set) + 1; k > 0 && k < plays.length; k++) {
    const q = plays[k]
    if (q.rallyId !== set.rallyId || q.setNum !== set.setNum) return null
    if (q.side === set.side) return q.skill === 'A' ? q : null
  }
  return null
}
const markOf = (play: Play, plays: () => Play[]): Mark =>
  play.skill === 'A' ? attackMark(play) : play.skill === 'S' ? serveMark(play) : play.skill === 'E' ? setMark(play, plays) : { color: '#EF4444', shape: 'circle' }

// A play's point of that kind; null when the scout file has none (and no coded zone to stand for it).
// plays: the play's match, in order, to find the set before an attack.
export function pointOf(play: Play, kind: Exclude<PointKind, 'path'>, plays: () => Play[]): AreaPoint | null {
  if (kind === 'set') {
    if (play.skill !== 'A') return null
    const set = setBefore(plays(), play), p = set ? setClickOf(set) : null
    return p ? { ...p, mark: attackMark(play) } : null
  }
  if (play.skill === 'E' && kind === 'start') { const p = setClickOf(play); return p ? { ...p, mark: setMark(play, plays) } : null }
  const c = playClicks(play)
  const at = kind === 'start' ? c.start : c.end
  if (!at) return null
  return { at, ...((kind === 'start' ? c.startRough : c.endRough) ? { rough: true } : {}), mark: markOf(play, plays) }
}

// A play's points for a view: a path's start and end (either may be missing), else the one point.
export function pointsOf(play: Play, kind: PointKind, plays: () => Play[]): AreaPoint[] {
  if (kind !== 'path') { const p = pointOf(play, kind, plays); return p ? [p] : [] }
  const a = pointOf(play, 'start', plays), b = pointOf(play, 'end', plays)
  return [...(a ? [{ ...a, from: true }] : []), ...(b ? [b] : [])]
}

// An area drawn on the small court, for one kind of point (corners in any order).
export interface Area { kind: PointKind; u0: number; v0: number; u1: number; v1: number }

export function inArea(p: ClickPoint, a: Area): boolean {
  return p.u >= Math.min(a.u0, a.u1) && p.u <= Math.max(a.u0, a.u1) && p.v >= Math.min(a.v0, a.v1) && p.v <= Math.max(a.v0, a.v1)
}
// A play is in the area when any of its points is (a box on its own half takes where it started from,
// one on the other half where it went).
export const playInArea = (points: AreaPoint[], a: Area): boolean => points.some(p => inArea(p.at, a))

// The order the type letters are listed in (H M Q T U N O, as the scout codes them; none last).
const TYPE_ORDER = 'HMQTUNO'
export const typeRank = (code: string): number => { const i = code ? TYPE_ORDER.indexOf(code) : -1; return i < 0 ? (code ? 50 : 99) : i }

// Switches beside the court that take groups of the found plays off and on: by type (every skill), an
// attack's combination, a set's phase (after its own reception or in transition) and, after a reception,
// how that reception was evaluated. Only the values the found plays have get a switch.
export type GroupKey = 'type' | 'combo' | 'phase' | 'rec'
export interface ToggleItem { code: string; count: number; on: boolean }
export interface ToggleGroup { key: GroupKey; items: ToggleItem[] }
export type ToggleOff = Partial<Record<GroupKey, string[]>>
interface Tagged { tempo: string | null; combo: string | null; play: Pick<Play, 'phase' | 'recEffect'> }

export const groupsFor = (skill: string): GroupKey[] => (skill === 'A' ? ['type', 'combo', 'phase', 'rec'] : skill === 'E' ? ['type', 'phase', 'rec'] : ['type'])
// A play's value in a group ('' none); null: the group says nothing of it (a set in transition has no reception).
export function tagOf(key: GroupKey, r: Tagged): string | null {
  if (key === 'type') return r.tempo ?? ''
  if (key === 'combo') return r.combo ?? ''
  if (key === 'phase') return r.play.phase ?? ''
  return r.play.phase === 'r' ? r.play.recEffect ?? '' : null
}
const REC_ORDER = '#+!-/='
const rank = (key: GroupKey, code: string): number =>
  key === 'type' ? typeRank(code) : key === 'phase' ? (code === 'r' ? 0 : code === 't' ? 1 : 2) : key === 'rec' ? (code ? REC_ORDER.indexOf(code) : 99) : 0
export function toggleGroups(skill: string, refs: Tagged[], off: ToggleOff): ToggleGroup[] {
  return groupsFor(skill).map(key => {
    const n = new Map<string, number>()
    for (const r of refs) { const k = tagOf(key, r); if (k !== null) n.set(k, (n.get(k) ?? 0) + 1) }
    const items = [...n].map(([code, count]) => ({ code, count, on: !off[key]?.includes(code) }))
    // Combinations by how often they come (the most first), the rest in their own order.
    items.sort((a, b) => (key === 'combo' ? b.count - a.count || a.code.localeCompare(b.code) : rank(key, a.code) - rank(key, b.code)))
    return { key, items }
  }).filter(g => g.items.length > 0)
}
export function passesToggles(skill: string, r: Tagged, off: ToggleOff): boolean {
  return groupsFor(skill).every(key => { const k = tagOf(key, r); return k === null || !off[key]?.includes(k) })
}
// A press on a value: it alone stays on (the others go off); pressed again while it is the only one on, all
// come back. With more (Ctrl / Shift), it is added to or taken off the ones on instead.
export function pressed(all: string[], off: string[], code: string, more: boolean): string[] {
  const on = all.filter(c => !off.includes(c))
  if (more) { const next = on.includes(code) ? on.filter(c => c !== code) : [...on, code]; return next.length === 0 || next.length === all.length ? [] : all.filter(c => !next.includes(c)) }
  return on.length === 1 && on[0] === code ? [] : all.filter(c => c !== code)
}
export const anyOff = (off: ToggleOff): boolean => Object.values(off).some(v => v && v.length > 0)

// The skill the court shows: the one searched for, else the one most of the found plays are.
export function mainSkill(searched: string[], plays: Pick<Play, 'skill'>[]): string | null {
  if (searched.length === 1) return searched[0]
  const n = new Map<string, number>()
  for (const p of plays) if (!searched.length || searched.includes(p.skill)) n.set(p.skill, (n.get(p.skill) ?? 0) + 1)
  let best: string | null = null
  for (const [s, k] of n) if (best === null || k > n.get(best)!) best = s
  return best
}
