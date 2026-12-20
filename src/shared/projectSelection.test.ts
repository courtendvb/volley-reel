import { expect, it } from 'vitest'
import type { Match } from './types'
import { dateSpan, distinctMatches, forSearch, selectedForTeam, toggleCandidates } from './projectSelection'

const match = (id: string, teams: string[], original?: string) => ({
  id, teams: teams.map(code => ({ code })), sourceVideoPath: 'C:/matches/' + id + '.mp4',
  date: '2026-10-10', rallyCut: original ? { sourceVideo: original } : undefined,
} as Match)
const a = match('a', ['AAA', 'BBB']), b = match('b', ['AAA', 'CCC'])
const cut = match('cut', ['AAA', 'BBB'], 'c:\\matches\\A.MP4')
const short = match('short', ['AAA', 'BBB'], a.sourceVideoPath)
const other = match('other', ['AAA', 'BBB'])
const ids = new Set(['a', 'b'])

it('keeps just shared matches when changing the team for a new project', () => {
  expect(selectedForTeam([a,b,other], ids, 'bbb', false)).toEqual(new Set(['a']))
  expect(selectedForTeam([a,b], ids, 'DDD', false).size).toBe(0)
  expect(selectedForTeam([a,b], ids, 'BBB', true)).toEqual(ids)
})
it('prefers the full recording and keeps other matches on the same date', () => {
  expect(distinctMatches([cut, other, a, short])).toEqual([other, a])
  expect(distinctMatches([short, cut])).toEqual([short])
  expect(distinctMatches([a, other])).toEqual([a, other])
})
it('falls back to a playable cut and respects explicit search selections', () => {
  expect(forSearch([a,cut,b], [], { a: ['video'] })).toEqual([cut,b])
  expect(forSearch([a,cut], ['cut'], {})).toEqual([cut])
  expect(forSearch([a,cut], ['a','cut'], {})).toEqual([a])
  expect(forSearch([a,cut], [], { a: ['dvw'] })).toEqual([cut])
})
it('reports only known date ranges without reordering the input', () => {
  expect(dateSpan(['2026-10-11','2026-10-10'])).toBe('2026-10-10 – 2026-10-11')
  expect(dateSpan(['2026-10-10'])).toBe('2026-10-10')
  expect(dateSpan([null,'2026-10-10'])).toBe('')
  expect(dateSpan([])).toBe('')
})

it('selects each source once and preserves manual choices outside the candidates', () => {
  const rows = [cut, a, b]
  expect(toggleCandidates(rows, new Set(), {})).toEqual(new Set(['a', 'b']))
  const selected = toggleCandidates(rows, new Set(['cut', 'other']), {})
  expect(selected).toEqual(new Set(['cut', 'b', 'other']))
  expect(toggleCandidates(rows, selected, {})).toEqual(new Set(['other']))
  expect(toggleCandidates(rows, new Set(), { a: ['video'] })).toEqual(new Set(['cut', 'b']))
})
