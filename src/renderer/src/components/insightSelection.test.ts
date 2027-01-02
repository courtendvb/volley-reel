import { expect, it } from 'vitest'
import { chosenInsights, sampleMatches } from './insightSelection'

it('keeps explicit picks across reranking without adding replacements', () => {
  const rows = Array.from({ length: 10 }, (_, n) => ({ key: String(n) }))
  expect(chosenInsights(rows, null)).toEqual(rows.slice(0, 8))
  expect(chosenInsights(rows, new Set())).toEqual([])
  expect(chosenInsights(rows.slice(1).reverse(), new Set(['0', '1', '9']))).toEqual([rows[9], rows[1]])
})

it('counts each match once across both outcomes', () => {
  const a = { matchId: 'a' }
  expect(sampleMatches({ refs: [a, a], others: [a, { matchId: 'b' }] })).toBe(2)
})
