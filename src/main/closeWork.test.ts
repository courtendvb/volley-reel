import { expect, it, vi } from 'vitest'
import { CloseQuestion, stopWork } from './closeWork'

it('closes without a question when nothing is being written', async () => {
  const ask = vi.fn(), go = vi.fn()
  await new CloseQuestion(() => false, ask, go).request()
  expect(ask).not.toHaveBeenCalled()
  expect(go).toHaveBeenCalledOnce()
})

it('stays open unless the user stops the export, and asks once at a time', async () => {
  let answer = (_: boolean) => {}
  const ask = vi.fn(() => new Promise<boolean>(r => { answer = r })), go = vi.fn()
  const q = new CloseQuestion(() => true, ask, go)
  const first = q.request()
  await q.request()
  expect(ask).toHaveBeenCalledOnce()
  answer(false)
  await first
  expect(go).not.toHaveBeenCalled()
  const second = q.request()
  answer(true)
  await second
  expect(go).toHaveBeenCalledOnce()
})

it('waits for stopped work to clear up, but not forever', async () => {
  let on = true
  const cancel = vi.fn(() => { setTimeout(() => { on = false }, 80) }), idle = vi.fn()
  await stopWork([{ running: () => on, cancel }, { running: () => false, cancel: idle }])
  expect(on).toBe(false)
  expect(cancel).toHaveBeenCalledOnce()
  expect(idle).not.toHaveBeenCalled()
  await stopWork([{ running: () => true, cancel: () => {} }], 60)
})
