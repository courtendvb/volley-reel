// A setter scouting sheet: one team's setters over the chosen matches, with their set distribution in
// the reception phase (where each set went: the pipe, Zone2/1, the quick, Zone4), split by how good the
// pass was (#, +, and ! as the middling pass), by what the middle called (A or B quick), and by where
// the setter set from (the option area: SHORT and LONG on either side of the option zone, at the net
// and a row back). The place a set went is set distribution's own (setTarget, shared/setChart.ts); the
// setter's own attacks count in the sets but in no place. Pure: no files, no DOM. setterScoutHtml draws it.
import { attackOfContact, setTarget, setterCall, type SetTarget } from '../shared/setChart'
import type { ParsedDVW, Play, Player, PlayerRole } from '../shared/types'

// The places on the sheet, in its order (the setter's own attacks are counted, not shown).
export type SetPlace = 'pipe' | 'right' | 'middle' | 'left'
export const SET_PLACES: SetPlace[] = ['pipe', 'right', 'middle', 'left']
export const PLACE_NAMES: Record<SetPlace, string> = { pipe: 'Pipe', right: 'Zone2/1', middle: 'Quick', left: 'Zone4' }
export interface SetDist { n: number; by: Record<SetPlace, number> }

// The passes the sheet splits by: perfect, good, and the middling one (!).
export const PASSES = [{ id: '#', label: '# pass' }, { id: '+', label: '+ pass' }, { id: '!', label: 'M.pass' }] as const
// The middle's calls it splits by (the setter call, the code's seventh and eighth characters).
export const CALLS = [{ id: 'KA', label: 'CALL A' }, { id: 'KB', label: 'CALL B' }] as const

// Where the setter set from (the zone the set is coded with): the option zone (zone 3, the middle of
// the net), SHORT on the side the setter comes in from (zone 2 at the net, 9 a row back), LONG on the
// other (zone 4 at the net, 7 a row back). Anywhere else (8, the back row, not coded): no area.
// A setter who sets few quicks off a good pass (+, NARROW_AT or less of them) has half the option
// zone: half as deep, its half by the net (sub-zones B and C); sets from zone 3's half away from the
// net (A and D) are then in no area.
export type OptionArea = 'option' | 'short1' | 'long1' | 'short2' | 'long2'
export const OPTION_AREAS: OptionArea[] = ['short1', 'option', 'long1', 'short2', 'long2']
export const AREA_ZONE: Record<OptionArea, number> = { option: 3, short1: 2, long1: 4, short2: 9, long2: 7 }
export const AREA_NAMES: Record<OptionArea, string> = { option: 'OPTION ZONE', short1: 'SHORT / 1st tempo', long1: 'LONG', short2: 'SHORT', long2: 'LONG' }
// A side area (zones 2 and 9, 4 and 7) by where its sets went: SHORT when more went to the attacker on
// its own side (Zone2/1 from zones 2 and 9, Zone4 from 4 and 7) than across to the other, else LONG;
// with how clearly (0: as many each way, 1: all one way). The quick and the pipe don't count. null:
// the option zone, or no sets to either side.
const NEAR: Partial<Record<OptionArea, [SetPlace, SetPlace]>> = { short1: ['right', 'left'], short2: ['right', 'left'], long1: ['left', 'right'], long2: ['left', 'right'] }
export function distance(a: OptionArea, d: SetDist): { kind: 'short' | 'long'; clear: number } | null {
  const sides = NEAR[a]
  if (!sides) return null
  const near = d.by[sides[0]], far = d.by[sides[1]]
  return near + far ? { kind: near >= far ? 'short' : 'long', clear: Math.abs(near - far) / (near + far) } : null
}
// An area's name on the court: the option zone's; a side area's by where its sets went (by the net,
// a SHORT is the 1st tempo's too); with no sets to either side, the zone.
export function areaName(a: OptionArea, d: SetDist): string {
  const k = distance(a, d)
  if (a === 'option') return AREA_NAMES.option
  if (!k) return `Zone ${AREA_ZONE[a]}`
  return k.kind === 'long' ? 'LONG' : a === 'short1' || a === 'long1' ? 'SHORT / 1st tempo' : 'SHORT'
}
export const NARROW_AT = 0.28
export const areaOf = (zone: number | null, sub: string | null = null, narrow = false): OptionArea | null =>
  zone === 3 && narrow && (sub === 'A' || sub === 'D') ? null : OPTION_AREAS.find(a => AREA_ZONE[a] === zone) ?? null

export interface Setter {
  key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null
  total: SetDist // every set they gave after their team's reception
  passes: Record<string, SetDist> // by the pass (#, +, !)
  calls: Record<string, SetDist> // by the middle's call (KA, KB)
  areas: Record<OptionArea, SetDist> // by where they set from
  narrow: boolean // half the option zone: the quick off a + pass NARROW_AT or less
}
export interface SetterScout { code: string; name: string; matches: number; dates: string[]; setters: Setter[] }

const zero = (): SetDist => ({ n: 0, by: { pipe: 0, right: 0, middle: 0, left: 0 } })
const noAreas = (): Record<OptionArea, SetDist> => ({ option: zero(), short1: zero(), long1: zero(), short2: zero(), long2: zero() })
const add = (d: SetDist, t: SetTarget) => { d.n++; if (t !== 'dump') d.by[t]++ }
// A place's share of the sets; and the place set to most (null: none yet).
export const share = (d: SetDist, p: SetPlace) => (d.n ? d.by[p] / d.n : 0)
export const mostSet = (d: SetDist): SetPlace | null => (d.n ? SET_PLACES.reduce((a, b) => (d.by[b] > d.by[a] ? b : a)) : null)

// The team's setters over these matches (the team by its code): everyone who set in the reception
// phase, the setters (by position) first, most sets first. roles: positions set by hand, by player key.
export function setterScout(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}): SetterScout | null {
  const by = new Map<string, Setter>(), dates = new Set<string>(), from = new Map<string, { zone: number | null; sub: string | null; target: SetTarget }[]>()
  let name = '', matches = 0
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    matches++; name ||= d.teams[i].name || d.teams[i].code
    if (d.date) dates.add(d.date)
    const roster = Object.values(d.players).filter(p => p.side === side)
    d.plays.forEach((p: Play, k) => {
      if (p.skill !== 'E' || p.side !== side || p.phase !== 'r') return
      const attack = attackOfContact(d.plays, k)
      if (!attack) return
      const target = setTarget(attack, p.playerKey, p)
      if (!target) return
      const pl = roster.find(r => r.jersey === p.jersey)
      const key = p.playerKey || pl?.key || `${side}${p.jersey}`
      let s = by.get(key)
      if (!s) {
        s = { key, jersey: p.jersey, name: pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : '', role: null, player: pl ?? null, total: zero(), passes: {}, calls: {}, areas: noAreas(), narrow: false }
        by.set(key, s)
      }
      if (pl) s.player = pl
      s.role = roles[key] ?? pl?.role ?? s.role
      add(s.total, target)
      const rec = p.recEffect ?? ''
      if (PASSES.some(x => x.id === rec)) add((s.passes[rec] ??= zero()), target)
      const call = setterCall(p)
      if (CALLS.some(x => x.id === call)) add((s.calls[call] ??= zero()), target)
      from.set(key, [...(from.get(key) ?? []), { zone: p.endZone, sub: p.endSub?.toUpperCase() ?? null, target }])
    })
  }
  if (!matches) return null
  // The option area once the quick off a + pass is known.
  for (const s of by.values()) {
    const good = s.passes['+']
    s.narrow = !!good?.n && share(good, 'middle') <= NARROW_AT
    s.areas = noAreas()
    for (const f of from.get(s.key) ?? []) { const a = areaOf(f.zone, f.sub, s.narrow); if (a) add(s.areas[a], f.target) }
  }
  const setters = [...by.values()].sort((a, b) => Number(b.role === 'S') - Number(a.role === 'S') || b.total.n - a.total.n)
  return { code: code.toUpperCase(), name, matches, dates: [...dates].sort(), setters }
}

// The setters the sheet shows: those playing setter (else whoever set most), two to a page.
export const SETTERS_PER_PAGE = 2
export function setterPages(list: Setter[]): Setter[][] {
  const s = list.filter(x => x.role === 'S' && x.total.n > 0)
  const shown = s.length ? s : list.filter(x => x.total.n > 0).slice(0, 2)
  const pages: Setter[][] = []
  for (let i = 0; i < shown.length; i += SETTERS_PER_PAGE) pages.push(shown.slice(i, i + SETTERS_PER_PAGE))
  return pages
}
