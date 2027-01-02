import type { Insight } from '../../../shared/insights'

export function chosenInsights<T extends Pick<Insight, 'key'>>(items: T[], manual: ReadonlySet<string> | null): T[] {
  return manual === null ? items.slice(0, 8) : items.filter(i => manual.has(i.key))
}

export function sampleMatches(i: { refs: { matchId: string }[]; others: { matchId: string }[] }): number {
  const ids = new Set(i.refs.map(r => r.matchId))
  for (const r of i.others) ids.add(r.matchId)
  return ids.size
}
