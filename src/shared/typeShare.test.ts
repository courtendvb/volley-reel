import { describe, expect, it } from 'vitest'
import { DEFAULT_TYPE_RULES, cleanTypeRules, typeShares } from './typeShare'
import type { ParsedDVW, Play } from './types'

const play = (skill: string, code: string, jersey = 9): Play => ({ side: 'a', skill, jersey, code }) as Play
const att = (hit: string, type = 'Q') => play('A', `a09A${type}#PA~36B${hit}1`)
const serve = (type: string) => play('S', `a09S${type}-~~~15`)
const dvw = (plays: Play[]): ParsedDVW => ({ plays }) as ParsedDVW

describe('typeShares', () => {
  it('shares the player’s attacks by hit type and marks the play’s own', () => {
    const plays = [att('H'), att('H'), att('H'), att('P'), att('T'), att('~'), play('A', 'a07AQ#PA~36BT1', 7)]
    expect(typeShares(dvw(plays), plays[3], DEFAULT_TYPE_RULES)).toEqual([
      { label: 'H', value: '60%', count: '3/5', on: false }, { label: 'P', value: '20%', count: '1/5', on: true }, { label: 'T', value: '20%', count: '1/5', on: false },
    ])
  })
  it('shares how attacks were hit among those of the play’s own tempo, over every match', () => {
    const team = (plays: Play[]) => ({ teams: [{ code: 'HTH' }, { code: 'OPP' }], plays: plays.map(p => ({ ...p, playerKey: 'nine' })) }) as unknown as ParsedDVW
    const one = team([att('H', 'Q'), att('P', 'Q'), att('H', 'H')]), two = team([att('H', 'Q'), att('H', 'Q'), att('T', 'H')])
    const counts = (p: Play) => typeShares(one, p, DEFAULT_TYPE_RULES, [one, two])!.map(s => s.count)
    expect(counts(one.plays[0])).toEqual(['3/4', '1/4', '0/4'])
    expect(counts(one.plays[2])).toEqual(['1/2', '0/2', '1/2'])
  })
  it('reads serves as SQ and SM', () => {
    const plays = [serve('Q'), serve('M'), serve('M'), serve('M')]
    expect(typeShares(dvw(plays), plays[0], DEFAULT_TYPE_RULES)!.map(s => [s.label, s.value, s.on])).toEqual([['SPIN', '25%', true], ['FLOAT', '75%', false]])
  })
  it('follows the computer’s own labels and codes', () => {
    const rules = { ...DEFAULT_TYPE_RULES, attackBy: 'type' as const, attack: [{ label: 'QUICK', codes: 'Q, M' }, { label: 'HIGH', codes: 'h' }] }
    const plays = [att('H', 'Q'), att('H', 'M'), att('H', 'H'), att('H', 'H')]
    expect(typeShares(dvw(plays), plays[2], rules)!.map(s => [s.label, s.value, s.on])).toEqual([['QUICK', '50%', false], ['HIGH', '50%', true]])
  })
  it('shows nothing for other skills, or with no listed code', () => {
    expect(typeShares(dvw([]), play('R', 'a09RQ#'), DEFAULT_TYPE_RULES)).toBeNull()
    expect(typeShares(dvw([att('~')]), att('~'), DEFAULT_TYPE_RULES)).toBeNull()
  })
  it('keeps the usual rows for what was never saved', () => {
    expect(cleanTypeRules(null)).toEqual(DEFAULT_TYPE_RULES)
    expect(cleanTypeRules({ serve: [] }).serve).toEqual([])
  })
})
