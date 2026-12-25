// Which season a match of the library is in (Match.season, a season's id: codeTable.ts). A match gets it by
// itself, from the projects that list it or its year and teams, or by hand in the library's list. Pure.
import type { Match } from './types'

// A volleyball season runs from summer to summer: a date's season is the year it began (July on).
export const seasonYear = (date: string | null): number | null => {
  const m = date && /^(\d{4})-(\d{2})/.exec(date)
  return m ? (+m[2] >= 7 ? +m[1] : +m[1] - 1) : null
}

// The match's season among those there are; undefined: none, or one that has been deleted.
export const seasonOfMatch = <S extends { id: string }>(m: Pick<Match, 'season'>, seasons: S[]): S | undefined => (m.season ? seasons.find(s => s.id === m.season) : undefined)

export interface SeasonProject { matchIds: string[]; season: string }
// The seasons to give the matches that have none picked by hand, by match id: the season of the projects that list it,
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
    const now = seasonOfMatch(m, seasons)
    return m.season === '' || (now && (!m.seasonAuto || set.has(now.id))) || set.size !== 1 ? [] : [[id, [...set][0]]]
  }))
}

export const seasonName = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, '0')}`
const yearInName = (name: string) => { const m = /20\d\d/.exec(name); return m ? +m[0] : null }

// The season a match belongs in, by its year: among the seasons with matches of that year, the one its teams
// play most in, then the fullest; else one named after the year; else the only one with neither matches nor a
// year in its name (just made). undefined: there is none yet, or the match has no date.
export function seasonFor(m: Match, matches: Match[], seasons: { id: string; name: string }[]): string | undefined {
  const year = seasonYear(m.date)
  if (year === null) return undefined
  const teams = new Set(m.teams.map(x => x.code.toUpperCase()))
  const used = seasons.map(s => {
    const own = matches.filter(x => x.season === s.id), same = own.filter(x => seasonYear(x.date) === year)
    return { s, own: own.length, same: same.length, met: same.filter(x => x.teams.some(y => teams.has(y.code.toUpperCase()))).length }
  })
  const best = used.filter(u => u.same).sort((a, b) => b.met - a.met || b.same - a.same)[0]
  if (best) return best.s.id
  const named = seasons.find(s => yearInName(s.name) === year)
  if (named) return named.id
  const blank = used.filter(u => !u.own && yearInName(u.s.name) === null)
  return blank.length === 1 ? blank[0].s.id : undefined
}

// The season most of these matches are in (as many in two: the latest match's); a new project starts with it.
export function mainSeason<S extends { id: string }>(matches: Match[], seasons: S[]): S | undefined {
  const count = new Map<S, number>()
  for (const m of [...matches].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))) { const s = seasonOfMatch(m, seasons); if (s) count.set(s, (count.get(s) ?? 0) + 1) }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
}
