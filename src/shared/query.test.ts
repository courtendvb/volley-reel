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

describe('a player in the detailed search', () => {
  const players = [{ side: 'a' as const, jersey: 17, names: [] }, { side: '*' as const, jersey: 5, names: [] }]
  const read = (text: string) => parseTerm(text, ['PV', 'X5'], ['KB'], players)
  it('reads side and jersey, then the play, with the evaluation on either side of the combination', () => {
    expect(read('a17PV')[0]).toEqual({ side: 'a', jersey: 17, combo: 'PV' })
    expect(read('a17PV#')[0]).toEqual({ side: 'a', jersey: 17, combo: 'PV', effect: '#' })
    expect(read('a17A#PV')[0]).toEqual({ side: 'a', jersey: 17, skill: 'A', effect: '#', combo: 'PV' })
    expect(read('*5R=')[0]).toEqual({ side: '*', jersey: 5, skill: 'R', effect: '=' })
  })
  it('offers a17 as the player first and still as the zones, and only the zones without such a player', () => {
    expect(read('a17')).toEqual([{ side: 'a', jersey: 17 }, { skill: 'A', start: 1, end: 7 }])
    expect(read('a40')).toEqual([{ skill: 'A', start: 4 }])
  })

  it('reads a team alone before a code', () => {
    expect(read('aKBF')[0]).toEqual({ side: 'a', skill: 'E', combo: 'KB', target: 'F' })
    expect(read('*PV#')[0]).toEqual({ side: '*', combo: 'PV', effect: '#' })
    expect(read('aX5')).toEqual([{ side: 'a', combo: 'X5' }, { skill: 'A', combo: 'X5' }])
    expect(read('a#')).toEqual([{ skill: 'A', effect: '#' }])
  })

  it('reads several evaluations, and a rotation after a comma', () => {
    expect(read('a17PV#+')[0]).toEqual({ side: 'a', jersey: 17, combo: 'PV', effect: '#+' })
    expect(read('a17PV,Z1')[0]).toEqual({ side: 'a', jersey: 17, combo: 'PV', rot: [1] })
    expect(read('a17PV, *Z1')[0]).toEqual({ side: 'a', jersey: 17, combo: 'PV', rot: [1], rotSide: '*' })
    expect(read('aZ4')).toEqual([{ rot: [4], rotSide: 'a' }])
    expect(read('a17PVZ1')).toEqual([])
  })

  it('reads several rotations and parts split by semicolons, as DataVolley writes them', () => {
    const calls = ['KA', 'KB']
    expect(parseTerm('*KA;aZ165', calls, calls)[0]).toEqual({ side: '*', combo: 'KA', rot: [1, 6, 5], rotSide: 'a' })
    expect(parseTerm(';*Z12345', [], [])).toEqual([{ rot: [1, 2, 3, 4, 5], rotSide: '*' }])
    expect(read('aZ11')).toEqual([{ rot: [1], rotSide: 'a' }])
    expect(read('Z17')).toEqual([])
    expect(cleanQuery([{ terms: [{ rot: 3 }, { rot: [6, 6, 9] }] }])[0].terms).toEqual([{ rot: [3] }, { rot: [6] }])
  })

  it("asks the rotation of the team named, else of the play's own, and any of the evaluations", () => {
    const base = ref('a', 'A', 1, { effect: '#' })
    const theirs = { ...base, teamRole: 'opp' as const, ourRot: 4, oppRot: 1 }
    const keep = (t: object) => [theirs].filter(queryTest([theirs], [{ ...EMPTY_ROW, unit: 'play', terms: [t] }])).length
    expect([keep({ rot: [1] }), keep({ rot: [4] }), keep({ rot: [4], rotSide: '*' }), keep({ rot: [1], rotSide: '*' })]).toEqual([1, 0, 1, 0])
    expect([keep({ effect: '#+' }), keep({ effect: '=/' })]).toEqual([1, 0])
    expect([keep({ rot: [5, 6, 1] }), keep({ rot: [1, 2, 3, 5, 6], rotSide: '*' })]).toEqual([1, 0])
  })

  it('reads a ball type after the skill', () => {
    const p = [{ side: '*' as const, jersey: 80, names: [] }]
    expect(parseTerm('*80AH', [], [], p)).toEqual([{ side: '*', jersey: 80, skill: 'A', type: 'H' }])
    expect(read('AH#X5')).toEqual([{ skill: 'A', type: 'H', effect: '#', combo: 'X5' }])
    const high = ref('*', 'A', 1, { code: '*80AH#X5' }), quick = ref('*', 'A', 2, { code: '*80AQ#X1' })
    expect([high, quick].filter(queryTest([high, quick], [{ ...EMPTY_ROW, unit: 'play', terms: [{ skill: 'A', type: 'H' }] }]))).toEqual([high])
  })

  it('reads the reception a play came off after a comma', () => {
    const p = [{ side: '*' as const, jersey: 80, names: [] }]
    expect(parseTerm('*80A,R#+', [], [], p)[0]).toEqual({ side: '*', jersey: 80, skill: 'A', rec: '#+' })
    expect(read('R#')).toEqual([{ skill: 'R', effect: '#' }])
    const good = ref('*', 'A', 1, { phase: 'r', recEffect: '+' }), poor = ref('*', 'A', 2, { phase: 'r', recEffect: '-' }), later = ref('*', 'A', 3, { phase: 't', recEffect: '+' })
    const all = [good, poor, later]
    expect(all.filter(queryTest(all, [{ ...EMPTY_ROW, unit: 'play', terms: [{ skill: 'A', rec: '#+' }] }]))).toEqual([good])
  })

  it('takes the target team as * and the other as a, home or away', () => {
    const awayMatch = { ...ref('a', 'A', 1, { jersey: 17 }), teamRole: 'our' as const }
    const homeOpp = { ...ref('*', 'A', 2, { jersey: 17 }), teamRole: 'opp' as const }
    const find = (side: '*' | 'a') => [awayMatch, homeOpp].filter(queryTest([awayMatch, homeOpp], [{ ...EMPTY_ROW, unit: 'play', terms: [{ side, jersey: 17 }] }]))
    expect(find('*')).toEqual([awayMatch])
    expect(find('a')).toEqual([homeOpp])
  })

  it('finds only that player of that side', () => {
    const mine = ref('a', 'A', 1, { jersey: 17 }, 'PV'), other = ref('*', 'A', 2, { jersey: 17 }, 'PV')
    const keep = queryTest([mine, other], [{ ...EMPTY_ROW, unit: 'play', terms: [{ side: 'a', jersey: 17, combo: 'PV' }] }])
    expect([mine, other].filter(keep)).toEqual([mine])
  })
})
