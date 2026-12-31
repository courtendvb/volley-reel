import { expect, it } from 'vitest'
import { faults } from './start-check-log.mjs'

const at = '2026-12-30T00:00:00.000Z'
it('finds nothing in a run that started and ended', () => { expect(faults(`${at} [start] 1.0.0 win32\n${at} [end] \n`)).toEqual([]) })
it('tells the errors, not the lines under them', () => {
  expect(faults(`${at} [start] 1.0.0\n${at} [page] TypeError: x\n        at y\n${at} [end] \n`)).toEqual(['error.log: [page] TypeError: x'])
})
it('tells a run that was cut short', () => { expect(faults(`${at} [start] 1.0.0\n`)).toEqual(['error.log: the run has no end']) })
