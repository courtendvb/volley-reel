// Which season a match of the library is in (Match.season, a season's id: codeTable.ts). A match gets it by
// itself from the projects that list it, or by hand in the library's list. Pure.
import type { Match } from './types'

// A volleyball season runs from summer to summer: a date's season is the year it began (July on).
export const seasonYear = (date: string | null): number | null => {
  const m = date && /^(\d{4})-(\d{2})/.exec(date)
  return m ? (+m[2] >= 7 ? +m[1] : +m[1] - 1) : null
}

// The match's season among those there are; undefined: none, or one that has been deleted.
export const seasonOfMatch = <S extends { id: string }>(m: Pick<Match, 'season'>, seasons: S[]): S | undefined => (m.season ? seasons.find(s => s.id === m.season) : undefined)

export interface SeasonProject { matchIds: string[]; season: string }
// The seasons to give the matches that have none yet, by match id: the season of the projects that list it,
// when they agree. A match from another year than a project's latest is not taken to be in its season, nor is
// one with no date. One set to none by hand ('') is left as it is.
export function seasonsFromProjects(matches: Match[], projects: SeasonProject[], seasons: { id: string }[]): Record<string, string> {
  const byId = new Map(matches.map(m => [m.id, m])), found = new Map<string, Set<string>>()
  for (const p of projects) {
    if (!seasons.some(s => s.id === p.season)) continue
    const own = p.matchIds.flatMap(id => byId.get(id) ?? [])
    const latest = Math.max(...own.map(m => seasonYear(m.date) ?? -Infinity))
    for (const m of own) if (seasonYear(m.date) === latest) found.set(m.id, (found.get(m.id) ?? new Set()).add(p.season))
  }
  return Object.fromEntries([...found].flatMap(([id, set]) => {
    const m = byId.get(id)!
    return m.season === '' || seasonOfMatch(m, seasons) || set.size !== 1 ? [] : [[id, [...set][0]]]
  }))
}
