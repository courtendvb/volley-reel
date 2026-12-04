import { describe, expect, it } from 'vitest'
import { EMPTY_ROW, cleanQuery, parseTerm, queryTest, type QueryRow } from './query'
import type { Play } from './types'

let id = 0
const ref = (side: '*' | 'a', skill: string, rallyId: number, o: Partial<Play> = {}, combo: string | null = null) =>
  ({ matchId: 'm', combo, play: { id: id++, side, skill, code: '', effect: '+', setNum: 1, rallyId, startZone: null, endZone: null, after: [], ...o } as Play })

// Rally 0: serve | reception, KB set, attack from 4 | dig. Rally 1: serve | reception, K1 set, attack from 4.
const all = [
  ref('a', 'S', 0), ref('*', 'R', 0, { effect: '#' }), ref('*', 'E', 0, {}, 'KB'), ref('*', 'A', 0, { startZone: 4, endZone: 6 }), ref('a', 'D', 0),
  ref('a', 'S', 1), ref('*', 'R', 1), ref('*', 'E', 1, {}, 'K1'), ref('*', 'A', 1, { startZone: 4 }),
]
const found = (...rows: Partial<QueryRow>[]) => {
  const test = queryTest(all, rows.map(r => ({ ...EMPTY_ROW, ...r })))
  return all.map((r, i) => [r, i] as const).filter(([r]) => r.play.skill === 'A' && test(r)).map(([, i]) => i)
}

describe('parseTerm', () => {
  const read = (s: string) => parseTerm(s, ['KB', 'X5'])
  it('reads zones: two digits are start and end (0 any), one is the end', () => {
    expect(read('A40')).toEqual([{ skill: 'A', start: 4 }])
    expect(read('A4')).toEqual([{ skill: 'A', end: 4 }])
    expect(read('a45')).toEqual([{ skill: 'A', start: 4, end: 5 }])
    expect(read('Ａ４０')).toEqual([{ skill: 'A', start: 4 }])
  })
  it('reads combinations, skills and evaluations', () => {
    expect(read('kb')).toEqual([{ combo: 'KB' }])
    expect(read('R#')).toEqual([{ skill: 'R', effect: '#' }])
    expect(read('F')).toEqual([{ skill: 'F' }])
    expect(read('E#KB')).toEqual([{ skill: 'E', effect: '#', combo: 'KB' }])
  })
  it('reads a setter call with its target attacker', () => {
    expect(parseTerm('kbf', ['KB'], ['KB'])).toEqual([{ skill: 'E', combo: 'KB', target: 'F' }])
    expect(parseTerm('E#KBB', ['KB'], ['KB'])).toEqual([{ skill: 'E', effect: '#', combo: 'KB', target: 'B' }])
    expect(parseTerm('X5F', ['X5'], ['KB'])).toEqual([])
  })
  it('reads nothing from what it can not', () => {
    for (const s of ['', 'ZZ', 'A00', 'A123', 'EZZ']) expect(read(s)).toEqual([])
  })
})

describe('queryTest', () => {
  it('finds the attacks from 4 of a possession with the call', () => {
    expect(found({ terms: [{ combo: 'KB' }] }, { terms: [{ skill: 'A', start: 4 }], unit: 'play' })).toEqual([3])
    expect(found({ terms: [{ combo: 'KB' }], not: true })).toEqual([8])
  })
  it('looks at the previous and next unit, and takes neither answer where there is none', () => {
    expect(found({ terms: [{ skill: 'S' }], at: -1 })).toEqual([3, 8])
    expect(found({ terms: [{ skill: 'D' }], at: 1 })).toEqual([3])
    expect(found({ terms: [{ skill: 'D' }], at: 1, not: true })).toEqual([])
    expect(found({ terms: [{ combo: 'KB' }], at: -1, unit: 'play' })).toEqual([3])
  })
  it('looks at rallies, by team', () => {
    expect(found({ terms: [{ combo: 'KB' }], at: -1, unit: 'rally' })).toEqual([8])
    expect(found({ terms: [{ skill: 'S' }], unit: 'rally' })).toEqual([])
    expect(found({ terms: [{ skill: 'S' }], unit: 'rally', team: 'opp' })).toEqual([3, 8])
  })
  it('reads freeballs, in the possession of the team that took them', () => {
    const two = [ref('a', 'D', 0, { after: ['*05FH+'] }), ref('*', 'A', 0)]
    const test = (at: -1 | 0, unit: 'play' | 'possession') => queryTest(two, [{ ...EMPTY_ROW, at, unit, terms: [{ skill: 'F' }] }])(two[1])
    expect([test(0, 'possession'), test(-1, 'play'), test(-1, 'possession')]).toEqual([true, true, false])
  })
  it('splits a possession where the other team sent back a freeball', () => {
    const two = [ref('*', 'E', 0, { after: ['a05FH+'] }, 'KB'), ref('*', 'A', 0)]
    expect(queryTest(two, [{ ...EMPTY_ROW, terms: [{ combo: 'KB' }] }])(two[1])).toBe(false)
  })
})

describe('a set by its target attacker', () => {
  it('finds the attacks of a possession with that set', () => {
    const two = [ref('*', 'E', 0, { code: '*02EH#KBF' }, 'KB'), ref('*', 'A', 0)]
    const found = (target: string) => queryTest(two, [{ ...EMPTY_ROW, terms: [{ skill: 'E', combo: 'KB', target }] }])(two[1])
    expect([found('F'), found('B')]).toEqual([true, false])
  })
})

describe('cleanQuery', () => {
  it('reads back rows, anything broken as the default', () => {
    expect(cleanQuery([{ terms: [{ skill: 'A', start: 4, end: 'x' }, {}], at: 5, unit: 'x' }, 3])).toEqual([{ ...EMPTY_ROW, terms: [{ skill: 'A', start: 4 }] }])
    expect(cleanQuery('no')).toEqual([])
  })
})
