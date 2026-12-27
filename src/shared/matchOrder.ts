// The library's matches newest first, as the home screen lists them: by date, the latest at the top;
// matches of one day in the reverse of the library's order (its second match above its first); those
// without a date last. Pure.
import type { Match } from './types'

export function newestFirst<M extends Pick<Match, 'date'>>(ms: M[]): M[] {
  return ms.map((m, i) => ({ m, i }))
    .sort((a, b) => (b.m.date ?? '').localeCompare(a.m.date ?? '') || b.i - a.i)
    .map(x => x.m)
}

// The matches some plays come from, newest first.
export function matchesOf<M extends Pick<Match, 'date'>>(rows: { matchId: string }[], matches: Record<string, M>): (M & { id: string })[] {
  const ids = new Set(rows.map(r => r.matchId))
  return newestFirst(Object.entries(matches).filter(([id]) => ids.has(id)).map(([id, m]) => ({ ...m, id })))
}

// The ids of the newest matches back to one of them; null: every match (none given, or it is not there).
export function backTo(list: { id: string }[], since: string | undefined): Set<string> | null {
  const i = list.findIndex(m => m.id === since)
  return i < 0 ? null : new Set(list.slice(0, i + 1).map(m => m.id))
}
