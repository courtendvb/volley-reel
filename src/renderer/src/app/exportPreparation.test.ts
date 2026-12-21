import { expect, it } from 'vitest'
import { ExportPreparation } from './exportPreparation'
it('does not hand off a job that was cancelled while drawing its layers', () => {
  const p = new ExportPreparation(), first = p.begin()!
  expect(p.begin()).toBeNull()
  expect(p.cancel()).toBe(true)
  expect(first.aborted).toBe(true)
  expect(p.finish(first)).toBe(false)
})
it('does not let a stale cancelled preparation finish or cancel a later job', () => {
  const p = new ExportPreparation(), first = p.begin()!
  p.cancel()
  const second = p.begin()!
  expect(p.finish(first)).toBe(false)
  expect(second.aborted).toBe(false)
  expect(p.finish(second)).toBe(true)
  expect(p.cancel()).toBe(false) // main now owns cancellation
})
