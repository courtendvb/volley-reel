import { expect, it, vi } from 'vitest'
import { PendingWrites, flushChecks } from './pendingWrites'

it('waits for every save and blocks leaving when one fails', async () => {
  let finish!: () => void
  const slow = new Promise<boolean>(resolve => { finish = () => resolve(true) })
  const done = vi.fn()
  const pending = flushChecks([Promise.resolve(false), slow]).then(done)
  await Promise.resolve()
  expect(done).not.toHaveBeenCalled()
  finish()
  await pending
  expect(done).toHaveBeenCalledWith(false)
  expect(await flushChecks([Promise.reject(Error('disk full'))])).toBe(false)
})

it('keeps different matches, coalesces changes and retries a failed write', async () => {
  const error = vi.fn(), writes = new PendingWrites(error)
  const old = vi.fn(), a = vi.fn().mockRejectedValueOnce(Error('disk full')).mockResolvedValue(undefined), b = vi.fn()
  writes.schedule('look:a', 400, old)
  writes.schedule('look:b', 400, b)
  writes.schedule('look:a', 400, a)
  expect(await writes.flush()).toBe(false)
  expect(error).toHaveBeenCalledOnce()
  expect(await writes.flush()).toBe(true)
  expect(old).not.toHaveBeenCalled()
  expect(b).toHaveBeenCalledOnce()
  expect(a).toHaveBeenCalledTimes(2)
})

it('waits for a running write and serializes later edits to the same match', async () => {
  const writes = new PendingWrites(vi.fn())
  let finish!: () => void
  const started = new Promise<void>(resolve => {
    writes.schedule('hit', 0, () => new Promise<void>(done => { finish = done; resolve() }))
  })
  await started
  const next = vi.fn()
  writes.schedule('touch', 200, next)
  const leaving = writes.flush()
  await Promise.resolve()
  expect(next).not.toHaveBeenCalled()
  finish()
  expect(await leaving).toBe(true)
  expect(next).toHaveBeenCalledOnce()
})

it('writes the latest match edit at the first deadline even during continuous edits', async () => {
  vi.useFakeTimers()
  try {
    const writes = new PendingWrites(vi.fn()), saved = vi.fn()
    for (let i = 0; i < 8; i++) {
      writes.schedule('look:a', 400, async () => saved(i))
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(saved.mock.calls).toEqual([[3], [7]])
    expect(writes.dirty).toBe(false)
  } finally { vi.useRealTimers() }
})
