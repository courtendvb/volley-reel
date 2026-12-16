// A season's positions and roster fixes (library.ts), kept as what differs from the library's own, one
// player at a time, so that what a season has not changed goes on following the library. A name is the
// player's in every season: it is always kept in the library's. Pure.
import { cleanRosterEdits, type RosterEdits, type RosterName } from './rosterEdits'
import { cleanRoles } from './roles'
import type { PlayerRole } from './types'

type Roles = Record<string, PlayerRole>
export interface SeasonRoles { set: Roles; cleared: string[] } // cleared: the library's position does not apply
export interface SeasonRoster { added: Record<string, RosterName>; dropped: string[]; removed: string[]; restored: string[] } // dropped, restored: the library's added and removed ones undone here

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && !!k) : [])
export const cleanSeasonRoles = (v: unknown): SeasonRoles => {
  const o = (v ?? {}) as Record<string, unknown>
  return { set: cleanRoles(o.set) ?? {}, cleared: strings(o.cleared) }
}
export const cleanSeasonRoster = (v: unknown): SeasonRoster => {
  const o = (v ?? {}) as Record<string, unknown>
  return { added: cleanRosterEdits({ added: o.added }).added ?? {}, dropped: strings(o.dropped), removed: strings(o.removed), restored: strings(o.restored) }
}

export function seasonRoles(own: Roles, season: SeasonRoles): Roles {
  const out = { ...own }
  for (const k of season.cleared) delete out[k]
  return { ...out, ...season.set }
}
// The positions as they should now read, as differences from the library's.
export function rolesDiff(own: Roles, next: Roles): SeasonRoles {
  return { set: Object.fromEntries(Object.entries(next).filter(([k, r]) => own[k] !== r)), cleared: Object.keys(own).filter(k => !next[k]) }
}

export function seasonRoster(own: RosterEdits, season: SeasonRoster): RosterEdits {
  const added = { ...own.added }
  for (const k of season.dropped) delete added[k]
  Object.assign(added, season.added)
  const restored = new Set(season.restored)
  return cleanRosterEdits({ names: own.names, added, removed: [...(own.removed ?? []).filter(k => !restored.has(k)), ...season.removed] })
}
// The fixes as they should now read: the library's own as they become (names), and the season's differences.
export function rosterDiff(own: RosterEdits, next: RosterEdits): { own: RosterEdits; season: SeasonRoster } {
  const mine = own.added ?? {}, after = next.added ?? {}, gone = new Set(own.removed), now = new Set(next.removed)
  const added = { ...mine }
  for (const [k, n] of Object.entries(after)) if (added[k]) added[k] = n
  return {
    own: cleanRosterEdits({ names: next.names, added, removed: own.removed }),
    season: {
      added: Object.fromEntries(Object.entries(after).filter(([k]) => !mine[k])),
      dropped: Object.keys(mine).filter(k => !after[k]),
      removed: [...now].filter(k => !gone.has(k)),
      restored: [...gone].filter(k => !now.has(k)),
    },
  }
}
