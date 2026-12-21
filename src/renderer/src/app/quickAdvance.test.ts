import { expect, it } from 'vitest'
import type { PlayRef } from '../../../shared/filter'
import { nextCorrectedPlay, planQuickAdvance } from './quickAdvance'
const row = (id: number, line: number, matchId = 'm', inserted?: string) => ({ matchId, play: { id, line, inserted } } as PlayRef)
it('continues when the edited play is filtered out, using stable lines rather than changed play IDs', () => {
  const rows = [row(0, 10), row(1, 11), row(2, 12), row(3, 13)]
  const advance = planQuickAdvance(rows, rows[1], 1)
  expect(nextCorrectedPlay([row(0, 10), row(1, 13)], advance)).toEqual(row(1, 13))
})
it('continues backwards across matches and does not confuse inserted plays with their parent line', () => {
  const rows = [row(0, 10), row(1, 10, 'm', 'new'), row(0, 10, 'other')]
  const advance = planQuickAdvance(rows, rows[2], -1)
  expect(nextCorrectedPlay(rows.slice(0, 2), advance)).toEqual(rows[1])
})
it('returns nothing at the end or for an unknown selection', () => {
  const rows = [row(0, 10)]
  expect(nextCorrectedPlay(rows, planQuickAdvance(rows, rows[0], 1))).toBeUndefined()
  expect(nextCorrectedPlay(rows, planQuickAdvance(rows, row(99, 20), 1))).toBeUndefined()
})
