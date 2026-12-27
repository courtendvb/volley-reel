import { describe, expect, it } from 'vitest'
import type { ParsedDVW, Play, Rally, Side } from './types'
import { correlation, FACTOR_MIN_SETS, factorRank, RANK_MIN_MATCHES, winFactors, winFactorsAverage, type TeamFactors } from './winFactors'

// A match of 25–n sets. Each set's winner takes 25 rallies with a kill off a # reception; the loser's points are the
// winner's serve errors. The losing side attacks once in each rally it loses, dug.
function match(sets: { won: Side; lost: number }[], more: Partial<ParsedDVW> = {}): ParsedDVW {
  const plays: Play[] = [], rallies: Rally[] = []
  const add = (setNum: number, side: Side, skill: string, effect: string, phase: 'r' | 't' | null) =>
    plays.push({ id: plays.length, side, skill, effect, phase, setNum, rallyId: rallies.length, code: '', recEffect: '#', homeRot: 1, awayRot: 1 } as unknown as Play)
  sets.forEach(({ won, lost }, i) => {
    const l: Side = won === '*' ? 'a' : '*'
    const point = (by: Side) => rallies.push({ id: rallies.length, setNum: i + 1, wonBy: by } as Rally)
    for (let k = 0; k < 25; k++) { add(i + 1, l, 'S', '-', null); add(i + 1, won, 'R', '#', null); add(i + 1, won, 'A', '-', 'r'); add(i + 1, l, 'A', '-', 't'); add(i + 1, won, 'A', '#', 't'); point(won) }
    for (let k = 0; k < lost; k++) { add(i + 1, won, 'S', '=', null); point(l) }
  })
  return { date: '2026-11-01', teams: [{ code: 'HTH', name: '' }, { code: 'OPP', name: '' }], players: {}, plays, rallies, allHome: false, codeNames: {}, setScores: sets.map(s => (s.won === '*' ? [25, s.lost] : [s.lost, 25])), ...more } as unknown as ParsedDVW
}
const two = match([{ won: '*', lost: 15 }, { won: 'a', lost: 20 }])
const many = Array.from({ length: 6 }, () => ({ d: two, side: '*' as const, label: '' }))
const of = (r: ReturnType<typeof winFactors>, id: string) => r.factors.find(f => f.id === id)!

describe('the winning factors', () => {
  it('counts the sets won, and those won when ahead in a number', () => {
    const r = winFactors(many)
    expect([r.sets, r.won]).toEqual([12, 6])
    expect(of(r, 'attackEff')).toMatchObject({ r: 1, ownR: 1, oppR: 1, ahead: { sets: 6, won: 6 }, own: { won: .5, lost: 0 }, opp: { won: 0, lost: .5 } })
    expect(r.splits.map(s => s.id)).toEqual(['sideOut', 'break'])
  })
  it('turns a number that is better low, so plus still means better', () => {
    // Here the winners made all the serve errors: being better at it went with losing.
    const x = of(winFactors(many), 'errors')
    expect(x.low).toBe(true)
    expect(x.r).toBeLessThan(-.9)
    expect(x.ahead).toEqual({ sets: 6, won: 0 })
  })
  it('puts the closest first and those that cannot be told last', () => {
    const r = winFactors(many)
    expect(r.factors[0].r).toBe(1)
    expect(r.factors.at(-1)!.r).toBeNull() // no blocks at all, for one
    expect(of(r, 'block')).toMatchObject({ r: null, ahead: { sets: 0, won: 0 } })
  })
  it('gives no r with few sets, or with sets only won', () => {
    expect(of(winFactors(many.slice(0, 2)), 'attackEff')).toMatchObject({ r: null, ahead: { sets: 2, won: 2 } })
    const won = match(Array.from({ length: 3 }, () => ({ won: '*' as const, lost: 15 })))
    const r = winFactors(Array.from({ length: FACTOR_MIN_SETS }, () => ({ d: won, side: '*' as const, label: '' })))
    expect(of(r, 'attackEff')).toMatchObject({ r: null, own: { lost: null } })
  })
  it('leaves out unfinished sets, half-scouted sets and files that cannot tell the teams apart', () => {
    const one = (d: ParsedDVW) => winFactors([{ d, side: '*', label: '' }]).sets
    expect(one(match([{ won: '*', lost: 15 }], { setScores: [[20, 15]] }))).toBe(0)
    expect(one(match([{ won: '*', lost: 15 }], { setScores: [[25, 23]] }))).toBe(0)
    expect(one({ ...two, allHome: true })).toBe(0)
  })
  it('takes both teams for the all-team average', () => {
    const a = winFactorsAverage([...many.map(m => m.d), { ...two, allHome: true }])
    expect(a).toMatchObject({ matches: 6, sets: 12 })
    const x = a.factors.find(f => f.id === 'attackEff')!
    expect(x.ahead).toEqual({ sets: 12, won: 12 })
    expect(x.ownR).toBeCloseTo(x.oppR!)
  })
  it('adds up each team over its matches', () => {
    const { teams } = winFactorsAverage(many.map(m => m.d))
    expect(teams.map(x => [x.code, x.matches, x.shares.kill])).toEqual([['HTH', 6, [150, 450]], ['OPP', 6, [150, 450]]])
  })
  it('places a team among those with enough matches', () => {
    const team = (code: string, kills: number, matches = RANK_MIN_MATCHES) => ({ code, matches, shares: Object.fromEntries(['attackEff', 'kill', 'firstKill', 'transEff', 'errors', 'block', 'serveErr', 'ace', 'reception', 'sideOut', 'break'].map(id => [id, [kills, 100]])) }) as unknown as TeamFactors
    const teams = [team('A', 60), team('HTH', 50), team('B', 50), team('C', 40), team('FEW', 90, RANK_MIN_MATCHES - 1)]
    expect(factorRank(teams, ['hth'], 'kill')).toMatchObject({ place: 2, matches: 5, order: [{ code: 'A', place: 1 }, { place: 2 }, { place: 2 }, { code: 'C', place: 4 }] })
    expect(factorRank(teams, ['HTH'], 'errors')?.place).toBe(2) // the fewest errors first: behind C, level with B
    expect(factorRank(teams, ['A'], 'errors')?.place).toBe(4)
    // Two codes of one team count as one, enough matches together.
    expect(factorRank([team('A', 60), team('B', 50), team('H1', 70, 3), team('H2', 70, 2)], ['H1', 'H2'], 'kill')).toMatchObject({ place: 1, matches: 5 })
    expect(factorRank(teams, ['FEW'], 'kill')).toBeNull()
    expect(factorRank(teams, ['NONE'], 'kill')).toBeNull()
    expect(factorRank(teams.slice(0, 2), ['HTH'], 'kill')).toBeNull()
  })
  it('works out r', () => {
    expect(correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1)
    expect(correlation([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1)
    expect(correlation([1, 1, 1], [1, 2, 3])).toBeNull()
  })
})
