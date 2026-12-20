import { describe, expect, it, vi } from 'vitest'
import { oneAtATime } from './modelThread.ts'

describe('oneAtATime', () => {
  it('lets only urgent items through while held, and the rest once it lets go', async () => {
    vi.useFakeTimers()
    try {
      let hold = true
      const order: string[] = []
      const send = oneAtATime(async (x: string) => { order.push(x); return x }, () => hold)
      const run = send('run'), shown = send('shown', true)
      await vi.advanceTimersByTimeAsync(2000)
      expect(order).toEqual(['shown'])
      hold = false
      await vi.advanceTimersByTimeAsync(600)
      expect(order).toEqual(['shown', 'run'])
      await expect(run).resolves.toBe('run')
      await expect(shown).resolves.toBe('shown')
    } finally { vi.useRealTimers() }
  })

  it('takes urgent items first and the rest in turn when not held', async () => {
    const order: number[] = []
    const send = oneAtATime(async (x: number) => { order.push(x) })
    await Promise.all([send(1), send(2), send(3, true)])
    expect(order).toEqual([1, 3, 2])
  })
})
