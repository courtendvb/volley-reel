import { expect, it, vi } from 'vitest'
import { commitSettingsFlow, hasVisibleModal } from './settingsWorkflow'
it('blocks editor shortcuts only when at least one modal is visible', () => {
  const element = (length: number) => ({ getClientRects: () => ({ length }) })
  expect(hasVisibleModal([])).toBe(false)
  expect(hasVisibleModal([element(0)])).toBe(false)
  expect(hasVisibleModal([element(0), element(1)])).toBe(true)
})
it('saves project settings before language reload and does not reload when save fails', async () => {
  const order: string[] = []
  expect(await commitSettingsFlow(async () => { order.push('save') }, async () => { order.push('reload'); return true })).toBe(true)
  expect(order).toEqual(['save', 'reload'])
  const reload = vi.fn(async () => true)
  await expect(commitSettingsFlow(async () => { throw new Error('failed') }, reload)).rejects.toThrow('failed')
  expect(reload).not.toHaveBeenCalled()
})
it('keeps the language switch unsuccessful if flushing pending edits is refused', async () => {
  expect(await commitSettingsFlow(async () => {}, async () => false)).toBe(false)
})
