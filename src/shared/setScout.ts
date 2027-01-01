// Where a team's setters sent the ball after the team's reception (the pipe, Zone2/1, the quick,
// Zone4), by how good the pass was (#, +, !) and by what the middle called: the set part of a player's
// sheet (playerSheet.ts). The place a set went is set distribution's own (setTarget, setChart.ts); the
// setter's own attacks count in the sets but in no place. Pure: no files, no DOM.
import { attackOfContact, setTarget, setterCall, type SetTarget } from './setChart'
import type { ParsedDVW, Player, PlayerRole } from './types'

// The places on the sheet, in its order (the setter's own attacks are counted, not shown).
export type SetPlace = 'pipe' | 'right' | 'middle' | 'left'
export const SET_PLACES: SetPlace[] = ['pipe', 'right', 'middle', 'left']
export const PLACE_NAMES: Record<SetPlace, string> = { pipe: 'Pipe', right: 'Zone2/1', middle: 'Quick', left: 'Zone4' }
export interface SetDist { n: number; by: Record<SetPlace, number> }

export const zeroDist = (): SetDist => ({ n: 0, by: { pipe: 0, right: 0, middle: 0, left: 0 } })
export const addSet = (d: SetDist, t: SetTarget) => { d.n++; if (t !== 'dump') d.by[t]++ }
// A place's share of the sets; and the place set to most (null: none yet).
export const share = (d: SetDist, p: SetPlace) => (d.n ? d.by[p] / d.n : 0)
export const mostSet = (d: SetDist): SetPlace | null => (d.n ? SET_PLACES.reduce((a, b) => (d.by[b] > d.by[a] ? b : a)) : null)

export interface SetCounts {
  key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null
  total: SetDist // every set they gave after their team's reception
  passes: Record<string, SetDist> // by the pass (#, +, !)
  calls: Record<string, SetDist> // by the setter call
  rots: Record<number, Record<string, SetDist>> // by the rotation (the setter's place, 1–6), then the pass
}

// The setter a part shows: the one chosen, by player key (null: no sets of theirs here), or whoever set most.
export const setterOf = (sets: SetCounts[], chosen?: string): SetCounts | null =>
  (chosen ? sets.find(s => s.key === chosen) : [...sets].sort((a, b) => b.total.n - a.total.n)[0]) ?? null

// Everyone of the team (by its code) who set in the reception phase over these matches, by player key.
export function setCounts(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}): SetCounts[] {
  const by = new Map<string, SetCounts>()
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    const roster = Object.values(d.players).filter(p => p.side === side)
    d.plays.forEach((p, k) => {
      if (p.skill !== 'E' || p.side !== side || p.phase !== 'r') return
      const attack = attackOfContact(d.plays, k)
      const target = attack && setTarget(attack, p.playerKey, p)
      if (!target) return
      const pl = roster.find(r => r.jersey === p.jersey)
      const key = p.playerKey || pl?.key || `${side}${p.jersey}`
      let s = by.get(key)
      if (!s) {
        s = { key, jersey: p.jersey, name: pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : '', role: null, player: pl ?? null, total: zeroDist(), passes: {}, calls: {}, rots: {} }
        by.set(key, s)
      }
      s.jersey = p.jersey
      if (pl) s.player = pl
      s.role = roles[key] ?? pl?.role ?? s.role
      addSet(s.total, target)
      if (p.recEffect) addSet((s.passes[p.recEffect] ??= zeroDist()), target)
      const rot = side === '*' ? p.homeRot : p.awayRot
      if (rot) addSet(((s.rots[rot] ??= {})[p.recEffect ?? ''] ??= zeroDist()), target)
      const call = setterCall(p)
      if (call) addSet((s.calls[call] ??= zeroDist()), target)
    })
  }
  return [...by.values()]
}
