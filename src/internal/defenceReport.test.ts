import { describe, expect, it } from 'vitest'
import type { ParsedDVW, Play } from '../shared/types'
import { defenceAverage, defenceReport } from './defenceReport'

let id = 0
const attack = (side: '*' | 'a', effect: string, rallyId: number, extra: Partial<Play> = {}) =>
  ({ id: ++id, skill: 'A', side, effect, code: `${side}09AH${effect}`, rallyId, homeRot: rallyId, awayRot: 6, phase: 'r', recEffect: '#', ...extra }) as unknown as Play
const match = (plays: Play[], rallies: number): ParsedDVW =>
  ({ plays, rallies: Array.from({ length: rallies }, (_, i) => ({ id: i + 1, setNum: 1, wonBy: '*' })) }) as unknown as ParsedDVW

describe('the defence report', () => {
  const dug = attack('a', '-', 1), counter = attack('*', '#', 1, { phase: 't', recEffect: undefined })
  const recycled = attack('a', '!', 2), again = attack('a', '#', 2, { phase: 't', recEffect: undefined, code: 'a09AQ#' })
  const d = match([dug, counter, recycled, again, attack('a', '=', 2, { recEffect: '-' }), attack('a', '/', 2)], 2)
  const r = defenceReport([{ id: 'm', d, side: '*', label: 'x' }])
  it('counts how each of the opponents\' attacks ended, not the team\'s own', () => {
    expect(r.total.att).toBe(5)
    expect(r.total.n).toEqual({ block: 1, kept: 2, error: 1, kill: 1 })
    expect(r.total.pins.kill).toEqual({ m: [again.id] })
  })
  it('counts a kept-up attack as countered only when the team attacks next', () => {
    expect(r.counter).toEqual({ n: 1, pin: { m: [counter.id] } }) // the recycled one went back to the opponents
    expect(r.scored).toEqual({ n: 1, pin: { m: [counter.id] } })
  })
  it('splits by the team\'s own rotation, the attack type and the opponents\' reception', () => {
    const rows = (k: keyof typeof r.rows) => r.rows[k].map(x => [x.key, x.att])
    expect(rows('rotation')).toEqual([['1', 1], ['2', 4]])
    expect(rows('type')).toEqual([['H', 4], ['Q', 1]])
    expect(rows('reception')).toEqual([['#', 3], ['-', 1], ['trans', 1]])
    expect(defenceReport([{ id: 'm', d, side: 'a', label: 'x' }]).rows.rotation.map(x => x.key)).toEqual(['6'])
  })
  it('averages both teams over every match, row by row', () => {
    const a = defenceAverage([d])
    expect(a.total).toMatchObject({ att: 6, n: { block: 1, kept: 2, error: 1, kill: 2 } })
    expect([a.counter.n, a.scored.n]).toEqual([1, 1])
    expect(a.rows.rotation.map(x => [x.key, x.att])).toEqual([['1', 1], ['2', 4], ['6', 1]]) // the away team defended in its rotation 6
    expect(a.total.pins.kill).toEqual({}) // nothing to click
    expect(a.matches).toBe(1)
    const span = defenceAverage([{ ...d, date: '2026-11-08' }, { ...d, date: '2026-10-25' }, { ...match([], 1), date: '2025-01-01' }]).dates
    expect(span).toContain('2026-10-25')
    expect(span).toContain('2026-11-08')
    expect(span).not.toContain('2025') // a match not used does not stretch the period
    expect(defenceAverage([{ ...d, allHome: true }])).toMatchObject({ matches: 0, total: { att: 0 } })
    expect(defenceAverage([d, { ...d, allHome: true }, match([], 1), { ...d }]).matches).toBe(2) // only those with attacks it can use
  })
})
