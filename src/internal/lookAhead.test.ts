import { expect, it } from 'vitest'
import { lookAhead } from './lookAhead.ts'

const tick = () => new Promise(r => setTimeout(r, 0))

it('answers in order, with only the next ones under way', async () => {
  const log: string[] = [], got: [number, number][] = []
  for await (const x of lookAhead([1, 2, 3, 4], 1, async n => { log.push(`start ${n}`); await tick(); return n * 10 })) { log.push(`got ${x[0]}`); got.push(x) }
  expect(got).toEqual([[1, 10], [2, 20], [3, 30], [4, 40]])
  expect(log).toEqual(['start 1', 'start 2', 'got 1', 'start 3', 'got 2', 'start 4', 'got 3', 'got 4'])
})

it('tells of a failure in its turn and starts nothing more', async () => {
  const started: number[] = [], got: number[] = []
  const run = async () => { for await (const [n] of lookAhead([1, 2, 3, 4], 1, async n => { started.push(n); if (n === 2) throw new Error('two'); await tick(); return n })) got.push(n) }
  await expect(run()).rejects.toThrow('two')
  expect(got).toEqual([1])
  expect(started).toEqual([1, 2, 3])
})
