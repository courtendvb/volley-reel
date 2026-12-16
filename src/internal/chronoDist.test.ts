import { describe, expect, it } from 'vitest'
import { callTable, chronoDist } from './chronoDist'
import type { ReportMatch } from '../shared/report'
import type { ParsedDVW, Play } from '../shared/types'

const play = (o: Partial<Play>): Play => ({ id: 0, fingerprint: '', code: '', time: 0, side: '*', jersey: 1, playerKey: '', skill: 'S', effect: '', setNum: 1, setsBefore: { home: 0, away: 0 }, score: { home: 3, away: 2 }, homeRot: 4, awayRot: 1, startZone: null, endZone: null, startSub: null, endSub: null, rallyId: 1, before: [], after: [], phase: null, ...o })

describe('chronoDist', () => {
  it('lists a set and its attack with the call and the hitter', () => {
    const plays = [
      play({ id: 1, skill: 'R', effect: '+', endZone: 6, jersey: 7, phase: null }),
      play({ id: 2, skill: 'E', code: '*05EH#KA', jersey: 5, phase: 'r', recEffect: '+' }),
      play({ id: 3, skill: 'A', code: '*09AH#V5', jersey: 9, effect: '#', phase: 'r', recEffect: '+' }),
    ]
    const d = { plays, players: {}, codeNames: { V5: 'Quick' }, teams: [{ code: 'AAA' }, { code: 'BBB' }], rallies: [] } as unknown as ParsedDVW
    const [r, ...rest] = chronoDist([{ id: 'm1', d, side: '*', label: 'x' } as ReportMatch])
    expect(rest).toHaveLength(0)
    expect(r).toMatchObject({ set: 1, score: '3-2', rot: 4, phase: 'r', rec: '+', recZone: 6, setter: '#5', call: 'KA', combo: 'V5', hitter: '#9', hitterJersey: 9, effect: '#' })
    expect(r.plays).toEqual({ m1: [2, 3] })
  })

  it('counts where each call\'s sets went, by the coded target attacker', () => {
    const mk = (id: number, tgt: string) => [
      play({ id, skill: 'E', code: `*05EH#KA${tgt}`, jersey: 5, playerKey: '*5', phase: 'r', recEffect: '+', rallyId: id }),
      play({ id: id + 1, skill: 'A', code: '*09AH#V5', jersey: 9, playerKey: '*9', effect: '#', phase: 'r', recEffect: '+', rallyId: id }),
    ]
    const plays = [...mk(1, 'B'), ...mk(3, 'B'), ...mk(5, 'C')]
    const d = { plays, players: {}, codeNames: {}, teams: [{ code: 'AAA' }, { code: 'BBB' }], rallies: [] } as unknown as ParsedDVW
    const rows = chronoDist([{ id: 'm1', d, side: '*', label: 'x' } as ReportMatch])
    expect(rows.map(r => r.target)).toEqual(['right', 'right', 'middle'])
    expect(callTable(rows)).toEqual([{ call: 'KA', n: 3, by: { left: 0, middle: 1, right: 2, pipe: 0, dump: 0 } }])
  })
})
