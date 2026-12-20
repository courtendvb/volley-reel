import type { Match, MissingFiles } from './types'

const key = (path: string) => (path || '').replace(/\\/g, '/').toLowerCase()
const source = (m: Match) => key(m.rallyCut?.sourceVideo || m.sourceVideoPath)
export const playsFor = (m: Match, code: string) =>
  !code || m.teams.some(team => team.code.toUpperCase() === code.toUpperCase())

// Only a cut's recorded source establishes a relationship. Dates and opponents are not unique.
export function distinctMatches(matches: Match[], missing: MissingFiles = {}): Match[] {
  const sources = new Set(matches.filter(m => m.rallyCut?.sourceVideo).map(source))
  const best = new Map<string, Match>()
  const rank = (m: Match) => (missing[m.id]?.includes('dvw') ? 4 : 0) +
    (missing[m.id]?.includes('video') ? 2 : 0) + (m.rallyCut ? 1 : 0)
  for (const m of matches) {
    const k = source(m)
    if (!k || !sources.has(k)) continue
    const prev = best.get(k)
    if (!prev || rank(m) < rank(prev)) best.set(k, m)
  }
  return matches.filter(m => !best.has(source(m)) || best.get(source(m)) === m)
}

export function selectedForTeam(matches: Match[], selected: Set<string>, code: string, editing: boolean) {
  if (editing) return selected
  return new Set(matches.filter(m => selected.has(m.id) && playsFor(m, code)).map(m => m.id))
}

export function forSearch(matches: Match[], ids: string[], missing: MissingFiles) {
  const wanted = new Set(ids)
  return distinctMatches(matches.filter(m => !wanted.size || wanted.has(m.id)), missing)
}

// Add one version for each remaining match without replacing an explicitly chosen cut.
export function toggleCandidates(matches: Match[], selected: Set<string>, missing: MissingFiles) {
  const next = new Set(selected)
  const chosen = matches.filter(m => selected.has(m.id))
  const covered = new Set(chosen.map(source))
  const sources = new Set(matches.filter(m => m.rallyCut?.sourceVideo).map(source))
  const add = distinctMatches(matches, missing).filter(m =>
    !selected.has(m.id) && !(sources.has(source(m)) && covered.has(source(m))))
  if (add.length) {
    for (const m of add) next.add(m.id)
  } else {
    for (const m of matches) next.delete(m.id)
  }
  return next
}

export function dateSpan(dates: (string | null)[]) {
  if (!dates.length || dates.some(d => !d)) return ''
  const sorted = dates.filter((d): d is string => !!d).sort()
  const first = sorted[0], last = sorted[sorted.length - 1]
  return first === last ? first : first + ' – ' + last
}
