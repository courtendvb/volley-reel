import { describe, expect, it } from 'vitest'
import { byCall, byHitter, byPass, byPlace, efficiencyOf, inBox, keptRows, playersOn, playsOf, setRows, spotOf, tally } from './setDist'
import type { ReportMatch } from '../shared/report'
import type { Play } from '../shared/types'

let rally = 0
// A reception, the setter's set (from a click) and the attack after it.
const sideOut = (rec: string, setter: number, u: number, v: number, attacker: number, start: number, effect: string): Partial<Play>[] => {
  const r = ++rally, base = { side: 'a' as const, rallyId: r, phase: 'r' as const, code: 'a00EH+' }
  return [
    { ...base, skill: 'R', jersey: 7, playerKey: 'p7', effect: rec, endClick: { u: attacker === 9 ? 0.2 : 0.8, v: 0.1 } },
    { ...base, skill: 'E', jersey: setter, playerKey: `p${setter}`, effect: '+', recEffect: rec, startClick: { u, v }, homeRot: 1, awayRot: 2 },
    { ...base, skill: 'A', jersey: attacker, playerKey: `p${attacker}`, effect, startZone: start, recEffect: rec },
  ]
}
const dump = (jersey: number): Partial<Play> => ({ side: 'a', rallyId: ++rally, skill: 'A', jersey, playerKey: `p${jersey}`, effect: '#', phase: 't', code: 'a00AH#', startZone: 2 })

const match = (plays: Partial<Play>[]): ReportMatch => ({
  id: 'm1', side: 'a', label: 'm1',
  d: {
    players: { a1: { key: 'p1', side: 'a', jersey: 1, firstName: 'A', lastName: 'Setter', role: 'S' }, a5: { key: 'p5', side: 'a', jersey: 5, firstName: 'O', lastName: 'H', role: 'OH' } },
    plays: plays.map((p, i) => ({ id: i, setNum: 1, score: { home: 0, away: 0 }, ...p })),
  },
}) as unknown as ReportMatch

const m = match([
  ...sideOut('#', 1, 0.5, 0.45, 5, 4, '#'),
  ...sideOut('#', 1, 0.7, 0.45, 5, 4, '='),
  ...sideOut('+', 1, 0.5, 0.2, 9, 2, '/'),
  dump(1),
  dump(5), // a hitter's first-ball attack is no dump
])
const rows = setRows([m])

describe('set distribution report', () => {
  it('takes every set with its attack, and the setters\' dumps only', () => {
    expect(rows.map(r => r.place)).toEqual(['left', 'left', 'right', 'dump'])
    expect(rows[0].setter).toBe('#1 A Setter')
    expect(rows[0].hitter).toBe('#5 O H')
  })
  it('places a click on the half: the net at 0', () => {
    expect(spotOf({ u: 0.5, v: 0.45 })).toEqual({ x: 0.5, y: expect.closeTo(0.1) })
    expect(spotOf({ u: 0.5, v: 0.9 })).toBeNull()
  })
  it('picks the sets inside a dragged box', () => {
    expect(inBox(rows, { x: 0.6, y: 0.3 }, { x: 0.4, y: 0 }).map(r => r.place)).toEqual(['left'])
  })
  it('crosses with where the reception was taken', () => {
    expect(inBox(rows, { x: 0, y: 0 }, { x: 0.5, y: 1 }, 'rec').map(r => r.place)).toEqual(['right'])
    expect(rows[3].rec).toBeNull() // a dump in transition
  })
  it('keeps to the conditions', () => {
    expect(keptRows(rows, [m], { filter: { recs: ['#'] } })).toHaveLength(2)
    expect(keptRows(rows, [m], { setter: 'p5' })).toHaveLength(0)
    expect(keptRows(rows, [m], { sets: [2] })).toHaveLength(0)
    expect(keptRows(rows, [m], { matches: ['m1', 'm2'] })).toHaveLength(4)
    expect(keptRows(rows, [m], { matches: ['m2'] })).toHaveLength(0)
  })
  it('keeps to the score and to who was on the court', () => {
    const side = (key: string, s: string, jersey: number, role: string) => ({ key, side: s, jersey, firstName: '', lastName: key, role })
    const plays = sideOut('#', 1, 0.5, 0.45, 5, 4, '#').map(p => ({ ...p, score: { home: 20, away: 17 }, front: ['x4', 'p5', 'p9'], back: ['p1'] }))
    const d = match([...plays, ...sideOut('#', 1, 0.5, 0.45, 5, 4, '#')])
    d.d.players = { ...d.d.players, a9: side('p9', 'a', 9, 'MB'), h4: side('x4', '*', 4, 'OH') } as never
    const two = setRows([d])
    expect(two.map(r => [r.points, r.diff])).toEqual([[17, -3], [0, 0]])
    expect(keptRows(two, [d], { points: [10, 25] })).toHaveLength(1)
    expect(keptRows(two, [d], { diff: [0, 5] })).toHaveLength(1)
    expect(keptRows(two, [d], { who: { fOH: 'p5', fMB: 'p9', bS: 'p1', oOH: 'x4' } })).toHaveLength(1)
    expect(keptRows(two, [d], { who: { fMB: 'p5' } })).toHaveLength(0)
    expect(playersOn(two).oOH).toEqual([{ key: 'x4', name: '#4 x4' }])
  })
  it('groups by the setter call, those with none last', () => {
    const coded = (call: string) => sideOut('#', 1, 0.5, 0.45, 5, 4, '#').map(p => (p.skill === 'E' ? { ...p, code: `a01EH+${call}` } : p))
    const two = setRows([match([...coded('~~'), ...coded('K1'), ...coded('KA'), ...coded('KA')])])
    expect(byCall(two).map(c => [c.call, c.rows.length])).toEqual([['KA', 2], ['K1', 1], ['', 1]])
  })
  it('counts by place and hitter, with efficiency', () => {
    const left = byPlace(rows)[0]
    expect([left.tally.k.length, left.tally.e.length, left.tally.b.length, left.tally.all.length]).toEqual([1, 1, 0, 2])
    expect(efficiencyOf(left.tally)).toBe(0)
    expect(efficiencyOf(tally([]))).toBeNull()
    expect(byHitter(rows).map(x => [x.place, x.key])).toEqual([['left', 'p5'], ['right', 'p9'], ['dump', 'p1']])
  })
  it('splits by the pass and gives the plays of a number', () => {
    const [perfect, good, middling] = byPass(rows)
    expect([perfect.all.length, good.all.length, middling.all.length]).toEqual([2, 1, 0])
    expect(perfect.places.left).toHaveLength(2)
    expect(playsOf(good.all)).toEqual({ m1: [7, 8] })
  })
})
