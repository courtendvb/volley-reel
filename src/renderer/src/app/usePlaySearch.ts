import { forSearch } from '../../../shared/projectSelection'
import { queryPlayers } from '../../../shared/query'
// The left list: every match's plays as search rows, the ones in scope (the picked matches, or all
// when none is picked, in the chosen match order), and what the filter leaves of them. Matches only
// the scenes still use (sceneMatches) get rows, labels and an order too, for their clips, but are
// never in scope: the list searches the project's own matches.
import { useMemo } from 'react'
import type { Pin } from '../../../shared/analysisPick'
import { applyFilter, buildRefs, detailOptions, listPeople, type PlayFilter, type PlayRef } from '../../../shared/filter'
import type { Match, ParsedDVW, ProjectInfo } from '../../../shared/types'
import { labelMatches } from './appState'

export function usePlaySearch(project: ProjectInfo | null, dvws: Record<string, ParsedDVW>, matchIds: string[], matchOrder: 'old' | 'new', filter: PlayFilter, sceneMatches: Match[] = [], pin: Pin | null = null) {
  const settings = project?.settings
  const refsByMatch = useMemo(() => {
    const out: Record<string, PlayRef[]> = {}
    if (settings) for (const m of [...project!.matches, ...sceneMatches]) if (dvws[m.id]) out[m.id] = buildRefs(m.id, dvws[m.id], settings, m.court)
    return out
  }, [dvws, settings, project, sceneMatches])

  const searched = useMemo(() => forSearch(
    (project?.matches ?? []).filter(m => refsByMatch[m.id]), matchIds, project?.missing ?? {}
  ), [matchIds, refsByMatch, project])
  const scopeRefs = useMemo(() => (matchOrder === 'new' ? [...searched].reverse() : searched)
    .flatMap(m => refsByMatch[m.id] ?? []), [searched, refsByMatch, matchOrder])
  // A number of the 分析 window that names its plays (shared/analysisPick.ts): only those plays, on top of the filter.
  const pinned = useMemo(() => (pin ? Object.fromEntries(Object.entries(pin).map(([m, ids]) => [m, new Set(ids)])) : null), [pin])
  const results = useMemo(() => {
    const found = applyFilter(scopeRefs, filter)
    return pinned ? found.filter(r => pinned[r.matchId]?.has(r.play.id)) : found
  }, [scopeRefs, filter, pinned])
  // Plays a correction took out, in the matches in scope, as the filter would show them (the list shows them faded).
  const deletedResults = useMemo(() => {
    if (!settings) return []
    const ms = searched.filter(m => dvws[m.id]?.deleted?.length)
    const found = applyFilter(ms.flatMap(m => buildRefs(m.id, { ...dvws[m.id], plays: dvws[m.id].deleted! }, settings, m.court)), filter)
    // The query's rows read whole matches, which these plays alone are not: with rows, none are shown.
    return pinned || filter.query.some(q => q.terms.length) ? [] : found // a pin names plays of the file; the ones a correction took out are not among them
  }, [dvws, settings, searched, filter, pinned])
  const people = useMemo(() => listPeople(scopeRefs), [scopeRefs])
  // Detailed search choices: those found in the plays in scope (of the chosen skills, when any).
  const ownDetails = useMemo(() => detailOptions(filter.skills.length ? scopeRefs.filter(r => filter.skills.includes(r.play.skill)) : scopeRefs), [scopeRefs, filter.skills])
  // The query's rows offer every combination and call, whatever the chosen skills.
  const allCombos = useMemo(() => detailOptions(scopeRefs).combos, [scopeRefs])
  const setCalls = useMemo(() => detailOptions(scopeRefs.filter(r => r.play.skill === 'E')).combos.map(c => c.code), [scopeRefs])
  const players = useMemo(() => queryPlayers(scopeRefs), [scopeRefs])
  const details = useMemo(() => ({ ...ownDetails, allCombos, setCalls, players }), [ownDetails, allCombos, setCalls, players])
  const teamFilterLimited = useMemo(() => scopeRefs.some(r => r.teamRole === null), [scopeRefs])
  const dirUnknown = useMemo(() => scopeRefs.filter(r => r.dir === null).length, [scopeRefs])
  // Where each match comes in the play list (old or new matches first): clips without a marker, and
  // clips just marked, go in this order too, so the scene reads like the list it was picked from.
  const matchRank = useMemo(() => {
    const ms = project?.matches ?? [] // oldest first
    const list = [...(matchOrder === 'new' ? [...ms].reverse() : ms), ...sceneMatches] // a scene's other matches after them
    return Object.fromEntries(list.map((m, i) => [m.id, String(i).padStart(4, '0')]))
  }, [project, matchOrder, sceneMatches])
  const matchLabels = useMemo(() => labelMatches([...(project?.matches ?? []), ...sceneMatches], settings?.ourTeamCodes ?? []), [project, settings, sceneMatches])

  return { refsByMatch, scopeRefs, results, deletedResults, people, details, teamFilterLimited, dirUnknown, matchRank, matchLabels }
}
