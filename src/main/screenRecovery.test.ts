import { expect, it, vi } from 'vitest'
import { ScreenRecovery } from './screenRecovery'

const setup = (answer: 'reload' | 'quit') => {
  let now = 0
  const reload = vi.fn(), quit = vi.fn(), ask = vi.fn(async () => answer)
  return { r: new ScreenRecovery(reload, ask, quit, () => now, 1000), reload, quit, ask, at: (t: number) => { now = t } }
}

it('loads the page again by itself, and asks once it keeps dying', async () => {
  const s = setup('reload')
  await s.r.gone(); await s.r.gone()
  expect([s.reload.mock.calls.length, s.ask.mock.calls.length]).toEqual([2, 0])
  await s.r.gone()
  expect([s.reload.mock.calls.length, s.ask.mock.calls.length]).toEqual([3, 1])
  await s.r.gone() // the user chose to go on: counted anew
  expect(s.ask).toHaveBeenCalledTimes(1)
})
it('does not count the ones long ago', async () => {
  const s = setup('quit')
  for (const t of [0, 2000, 4000, 6000]) { s.at(t); await s.r.gone() }
  expect(s.ask).not.toHaveBeenCalled()
  expect(s.reload).toHaveBeenCalledTimes(4)
})
it('quits when asked to', async () => {
  const s = setup('quit')
  await s.r.gone(); await s.r.gone(); await s.r.gone()
  expect(s.quit).toHaveBeenCalledTimes(1)
  expect(s.reload).toHaveBeenCalledTimes(2)
})
