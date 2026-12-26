import { describe, expect, it } from 'vitest'
import type { ParsedDVW, Play } from './types'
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
  it('counts a point at once only when the team attacks next and scores', () => {
    expect(r.total.after.once).toEqual({ n: 1, pin: { m: [dug.id] } })
    expect(r.total.after.later).toEqual({ n: 1, pin: { m: [recycled.id] } }) // went back to the opponents, the rally won later
  })
  it('tells a point at once from a rally won in the end', () => {
    // Rally 1: kept up, the counter kept up by them, kept up again, then their error. Rally 2: the same, lost.
    const t = { phase: 't' as const, recEffect: undefined }
    const rally = (n: number, last: string) => [attack('a', '-', n), attack('*', '-', n, t), attack('a', '-', n, t), attack('a', last, n, t)]
    const plays = [...rally(1, '='), ...rally(2, '#')]
    const long = match(plays, 2)
    long.rallies[1].wonBy = 'a'
    const x = defenceReport([{ id: 'm', d: long, side: '*', label: 'x' }])
    expect(x.total.n.kept).toBe(4)
    expect(x.total.after).toEqual({ once: { n: 0, pin: {} }, later: { n: 2, pin: { m: [plays[0].id, plays[2].id] } }, lost: { n: 2, pin: { m: [plays[4].id, plays[6].id] } } })
    expect([x.reception.att, x.reception.after.later.n, x.transition.att, x.transition.after.later.n]).toEqual([2, 1, 4, 1])
    expect(x.rows.rotation.map(y => [y.after.later.n, y.after.lost.n])).toEqual([[2, 0], [0, 2]])
  })
  it('splits by the team\'s own rotation, the attack type and the opponents\' reception', () => {
    const rows = (k: keyof typeof r.rows) => r.rows[k].map(x => [x.key, x.att])
    expect(rows('rotation')).toEqual([['1', 1], ['2', 4]])
    expect(rows('type')).toEqual([['H', 4], ['Q', 1]])
    expect(rows('reception')).toEqual([['#', 3], ['-', 1], ['trans', 1]])
    expect(defenceReport([{ id: 'm', d, side: 'a', label: 'x' }]).rows.rotation.map(x => x.key)).toEqual(['6'])
  })
  it('counts what the opponents set after each reception grade, not the transition attacks', () => {
    expect(r.sets.map(x => [x.key, x.att, x.types.H?.n])).toEqual([['', 4, 4], ['#', 3, 3], ['-', 1, 1]])
    expect(r.sets[1].types.H.pin).toEqual({ m: [dug.id, recycled.id, r.total.pins.block.m[0]] })
    expect(r.sets[1].types.Q).toBeUndefined()
  })
  it('averages both teams over every match, row by row', () => {
    const a = defenceAverage([d])
    expect(a.total).toMatchObject({ att: 6, n: { block: 1, kept: 2, error: 1, kill: 2 } })
    expect(a.total.after.once.n).toBe(1)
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
