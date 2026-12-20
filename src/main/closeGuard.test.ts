import { afterEach, expect, it, vi } from 'vitest'
import { CloseGuard } from './closeGuard'

afterEach(() => { vi.useRealTimers() })

it('does not close on timeout or stale replies and ignores repeated clicks', () => {
  vi.useFakeTimers()
  const send = vi.fn(), finish = vi.fn()
  const guard = new CloseGuard(send, () => 'stay', finish)
  guard.request()
  guard.request()
  expect(send).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(15000)
  guard.request()
  guard.reply(1, true)
  expect(finish).not.toHaveBeenCalled()
  guard.reply(2, true)
  expect(finish).toHaveBeenCalledOnce()
})

it('requires a successful retry or explicit discard', () => {
  const finish = vi.fn()
  const guard = new CloseGuard(vi.fn(), vi.fn().mockReturnValueOnce('retry').mockReturnValueOnce('discard'), finish)
  guard.request()
  guard.reply(1, false)
  expect(finish).not.toHaveBeenCalled()
  guard.reply(2, false)
  expect(finish).toHaveBeenCalledOnce()
})
