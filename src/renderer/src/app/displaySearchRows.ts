import type { PlayRef } from '../../../shared/filter'

// Deleted scout rows are shown only in the list, not in playback or bulk additions.
// Their original source line puts them back where they can be restored by the user.
export function displaySearchRows(live: PlayRef[], deleted: PlayRef[], matchRank: Record<string, string>): PlayRef[] {
  if (!deleted.length) return live
  const byMatch = new Map<string, PlayRef[]>()
  for (const row of [...live, ...deleted]) {
    const group = byMatch.get(row.matchId) ?? []
    group.push(row)
    byMatch.set(row.matchId, group)
  }
  return [...byMatch.entries()]
    .sort(([a], [b]) => Number(matchRank[a] ?? Infinity) - Number(matchRank[b] ?? Infinity))
    .flatMap(([, rows]) => rows.some(r => r.play.deleted)
      ? rows.sort((a, b) => (a.play.line ?? Infinity) - (b.play.line ?? Infinity) || Number(!!b.play.deleted) - Number(!!a.play.deleted))
      : rows)
}
