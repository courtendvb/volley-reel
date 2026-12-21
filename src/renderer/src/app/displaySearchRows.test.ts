import { expect, it } from 'vitest'
import type { PlayRef } from '../../../shared/filter'
import { displaySearchRows } from './displaySearchRows'
const row = (matchId: string, line: number, deleted = false) => ({ matchId, play: { line, deleted } } as PlayRef)
it('places deleted rows back in their source order without modifying live search results', () => {
  const live = [row('B', 1), row('B', 3), row('A', 2)]
  const gone = [row('B', 2, true), row('C', 4, true)]
  expect(displaySearchRows(live, gone, { C: '0000', B: '0001', A: '0002' })).toEqual([gone[1], live[0], gone[0], live[1], live[2]])
  expect(live).toHaveLength(3)
})
it('keeps the original result array if there are no deleted rows', () => {
  const rows = [row('A', 1)]
  expect(displaySearchRows(rows, [], {})).toBe(rows)
})
