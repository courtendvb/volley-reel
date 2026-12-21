import type { PlayRef } from '../../../shared/filter'

// A line in a scout file remains identifiable after correction, even if play IDs shift.
const key = (r: PlayRef) => JSON.stringify([r.matchId, r.play.line, r.play.inserted ?? null])
type Direction = 1 | -1
export type QuickAdvance = { from: string; candidates: string[]; dir: Direction; read?: boolean; court?: boolean }
const editable = (r: PlayRef) => !r.play.deleted && r.play.line !== undefined

export function planQuickAdvance(rows: PlayRef[], from: PlayRef, dir: Direction, court = false): QuickAdvance {
  const index = rows.findIndex(r => editable(r) && r.matchId === from.matchId && r.play.id === from.play.id)
  const candidates = index < 0 ? [] : dir === 1 ? rows.slice(index + 1) : rows.slice(0, index).reverse()
  return { from: key(from), candidates: candidates.filter(editable).map(key), dir, court }
}

export function nextCorrectedPlay(rows: PlayRef[], advance: QuickAdvance): PlayRef | undefined {
  const live = rows.filter(editable)
  const index = live.findIndex(r => key(r) === advance.from)
  if (index >= 0) return live[index + advance.dir]
  // The edited play may no longer meet the active filter. Continue to the nearest surviving
  // neighbour from the list before the save instead of waiting indefinitely or jumping to row 1.
  const byKey = new Map(live.map(r => [key(r), r]))
  for (const candidate of advance.candidates) {
    const next = byKey.get(candidate)
    if (next) return next
  }
}
