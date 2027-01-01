import { expect, it } from 'vitest'
import { fullRows } from './modelRows'

it('puts each row back in its place and leaves the rest at 0', () => {
  const all = fullRows(Float32Array.of(3, 1, 2, 3, 4, 0.5, 0.75, 8399, 5, 6, 7, 8, 1, 1), 640)
  expect(all.length).toBe(8400 * 85)
  expect([...all.subarray(3 * 85, 3 * 85 + 7)]).toEqual([1, 2, 3, 4, 0.5, 0.75, 0])
  expect([...all.subarray(8399 * 85, 8399 * 85 + 6)]).toEqual([5, 6, 7, 8, 1, 1])
  expect(all.reduce((n, v) => n + +(v !== 0), 0)).toBe(12)
})
