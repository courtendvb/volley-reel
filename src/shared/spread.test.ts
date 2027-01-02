import { describe, expect, it } from 'vitest'
import type { ReportMatch } from './report'
import { binOf, density, dotLanes, playerSpreads, quantile, rallySets, spreadGroups, spreadScale, summarize } from './spread'
import type { ParsedDVW, Play, Rally, Side } from './types'

// A match of 25–n sets: the winner kills in every rally it takes, after the loser's dug attack; the loser's points are
// the winner's serve errors.
function match(id: string, sets: { won: Side; lost: number }[]): ReportMatch {
  const plays: Play[] = [], rallies: Rally[] = []
  const add = (setNum: number, side: Side, skill: string, effect: string, phase: 'r' | 't' | null) =>
    plays.push({ id: plays.length, side, skill, effect, phase, setNum, rallyId: rallies.length, code: '', jersey: 7, playerKey: `${side}7` } as unknown as Play)
  sets.forEach(({ won, lost }, i) => {
    const l: Side = won === '*' ? 'a' : '*'
    const point = (by: Side) => rallies.push({ id: rallies.length, setNum: i + 1, wonBy: by } as Rally)
    for (let k = 0; k < 25; k++) { add(i + 1, l, 'S', '-', null); add(i + 1, won, 'R', '#', null); add(i + 1, l, 'A', '-', 't'); add(i + 1, won, 'A', '#', 't'); point(won) }
    for (let k = 0; k < lost; k++) { add(i + 1, won, 'S', '=', null); point(l) }
  })
  const d = { date: '2026-11-01', teams: [{ code: 'HTH', name: '' }, { code: 'OPP', name: '' }], players: {}, plays, rallies, allHome: false, codeNames: {}, setScores: sets.map(s => (s.won === '*' ? [25, s.lost] : [s.lost, 25])) }
  return { id, d: d as unknown as ParsedDVW, side: '*', label: id }
}

describe('the figures of a spread', () => {
  it('takes quartiles between two values', () => {
    expect([0, .25, .5, 1].map(q => quantile([1, 2, 3, 4], q))).toEqual([1, 1.75, 2.5, 4])
    expect(quantile([7], .5)).toBe(7)
  })
  it('stops the whiskers at the last value near the box', () => {
    expect(summarize([10, 1, 2, 3, 4, 5, 100])).toMatchObject({ n: 7, min: 1, q1: 2.5, median: 4, q3: 7.5, max: 100, low: 1, high: 10 })
    expect(summarize([2, 4])!.sd).toBeCloseTo(Math.SQRT2)
    expect(summarize([3])).toMatchObject({ n: 1, sd: 0, low: 3, high: 3 })
    expect(summarize([])).toBeNull()
  })
  it('draws the violin thickest where the values are, within the data', () => {
    const v = [1, 5, 5, 5, 6, 9], line = density(v, summarize(v)!)
    expect([line[0].v, line.at(-1)!.v]).toEqual([1, 9])
    const top = line.find(x => x.w === 1)!
    expect(top.v).toBeGreaterThan(4.5)
    expect(top.v).toBeLessThan(6)
  })
  it('draws no violin for values all the same', () => expect(density([2, 2, 2], summarize([2, 2, 2])!)).toEqual([]))
  it('still draws one when the middle half is one value', () => expect(density([0, 2, 2, 2, 2, 2, 5], summarize([0, 2, 2, 2, 2, 2, 5])!)).toHaveLength(61))
})

describe('the bars', () => {
  it('picks a round width, and puts each value in the bar it starts', () => {
    const s = spreadScale([-.12, .29, .3, .54, ...Array<number>(200).fill(.3)])
    expect(s).toMatchObject({ step: .05, bins: 14 })
    expect(s.from).toBeCloseTo(-.15)
    expect([-.12, .29, .3, .54].map(v => binOf(s, v))).toEqual([0, 8, 9, 13])
  })
  it('makes the bars wider when there are few values', () => expect(spreadScale([-.12, .54])).toMatchObject({ step: .1, from: -.2, bins: 8 }))
  it('takes the width from the values counted, and the room from all of them', () => expect(spreadScale([0, .14], [0, .14, .3])).toMatchObject({ step: .02, from: 0, bins: 16 }))
  it('keeps 100% in the last bar', () => {
    const s = spreadScale([.5, 1, ...Array<number>(200).fill(.7)])
    expect(s).toMatchObject({ step: .05, from: .5, bins: 10 })
    expect(binOf(s, 1)).toBe(9)
  })
  it('has one bar when every value is the same', () => {
    for (const v of [0, .5, 1]) expect(binOf(spreadScale([v, v]), v)).toBe(0)
    expect(spreadScale([0, 0]).bins).toBe(1)
  })
  it('goes on past 1 for a mean', () => {
    const s = spreadScale([.7, 1.62], [.7, 1.62], 'mean')
    expect(s).toMatchObject({ step: .2, bins: 6 })
    expect(s.from).toBeCloseTo(.6)
  })
  it('gives each whole number its own bar', () => {
    const s = spreadScale([0, 2, 20], [0, 2, 20], 'count')
    expect(s).toMatchObject({ step: 1, from: -.5, bins: 21 })
    expect([0, 2, 20].map(v => binOf(s, v))).toEqual([0, 2, 20])
  })
})

describe('the dots', () => {
  it('puts equal and near values on lines of their own', () => {
    expect(dotLanes([50, 50, 10, 53], 8, 4)).toEqual([0, 1, 0, 2])
    expect(dotLanes([10, 30, 50], 8, 4)).toEqual([0, 0, 0])
  })
  it('spreads more equal values than lines over all the lines', () => expect(new Set(dotLanes(Array<number>(9).fill(5), 8, 4)).size).toBe(4))
})

describe('the values by set and rally', () => {
  const list = [match('m1', [{ won: '*', lost: 15 }, { won: 'a', lost: 20 }])]
  it('splits the sets won and lost, with the opponents in the same sets', () => {
    const g = spreadGroups(list, 'kill')
    expect(g.map(x => [x.key, x.points.map(p => p.v)])).toEqual([['won', [1]], ['lost', [0]], ['opp', [0, 1]]])
    expect(g[0].points[0]).toMatchObject({ share: [25, 25], set: 1, score: [25, 15] })
    expect(g[1].points[0].score).toEqual([20, 25])
    expect(g[0].points[0].plays).toHaveLength(25)
  })
  it('names as many plays as the share is out of', () => {
    for (const id of ['attackEff', 'kill', 'transEff', 'firstKill', 'serveErr', 'ace', 'reception'] as const) {
      for (const g of spreadGroups(list, id)) for (const p of g.points) expect([id, p.plays.length]).toEqual([id, p.share![1]])
    }
    for (const id of ['errors', 'block'] as const) for (const g of spreadGroups(list, id)) for (const p of g.points) expect([id, p.plays.length]).toEqual([id, p.share![0]])
  })
  it('leaves out a set that was not finished', () => {
    const m = match('m1', [{ won: '*', lost: 15 }])
    m.d.setScores = [[20, 15]]
    expect(spreadGroups([m], 'kill')).toEqual([])
  })
  it('counts the attacks of each rally', () => {
    const g = spreadGroups(list, 'rally')
    expect(g.map(x => [x.key, x.points.length])).toEqual([['won', 45], ['lost', 40]])
    expect(g[0].points.filter(p => p.v === 2)).toHaveLength(25) // the rest are serve errors
    expect(g[0].points.filter(p => p.v === 0)).toHaveLength(20)
  })
  it('names one play a rally, its serve', () => {
    for (const g of spreadGroups(list, 'rally')) for (const p of g.points) expect(p.plays.map(i => list[0].d.plays[i].skill)).toEqual(['S'])
  })
  it('averages the attacks of a set over its rallies', () => {
    const g = rallySets(list)
    expect(g.map(x => [x.key, x.points.map(p => p.share)])).toEqual([['won', [[50, 40]]], ['lost', [[50, 45]]]])
    expect(g[0].points[0]).toMatchObject({ v: 1.25, set: 1, score: [25, 15] })
    expect(g[0].points[0].plays).toHaveLength(50)
  })
})

describe('the values by player', () => {
  const five = Array.from({ length: 5 }, (_, i) => match(`m${i}`, [{ won: '*', lost: 15 }]))
  it('has a value a match, for players with enough matches', () => {
    const [x, ...more] = playerSpreads(five, 'kill')
    expect(more).toEqual([])
    expect(x.points.map(p => [p.v, p.set])).toEqual(Array(5).fill([1, null]))
    expect(playerSpreads(five.slice(1), 'kill')).toEqual([])
  })
  it('skips the numbers no player has', () => expect(playerSpreads(five, 'sideOut')).toEqual([]))
  it('takes the position set by hand', () => expect(playerSpreads(five, 'kill', { '*7': 'MB' })[0].role).toBe('MB'))
})
