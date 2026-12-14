import { describe, expect, it } from 'vitest'
import { DEFAULT_CORNERS, type CourtFit } from '../shared/courtGeometry.ts'
import type { ParsedDVW, Play, Player, PlayerRole } from '../shared/types'
import { blockTargets, defenderX } from './blockSpots.ts'

const court: CourtFit = { corners: DEFAULT_CORNERS, nearSet1: '*' }
const player = (side: '*' | 'a', jersey: number, role: PlayerRole): Player => ({ key: `${side}${jersey}k`, side, jersey, lastName: `P${jersey}`, firstName: '', role })
// Home's front row at P2, P3, P4: a setter, a middle, an outside hitter.
const players = [player('*', 1, 'S'), player('*', 2, 'MB'), player('*', 3, 'OH'), player('a', 4, 'OH')]
const attack = (blockers: string, extra: Partial<Play> = {}): Play => ({
  fingerprint: `f${blockers}`, id: 1, code: `a04AH#V5~49~H${blockers}`, side: 'a', jersey: 4, skill: 'A', setNum: 1, score: { home: 0, away: 0 }, time: 100,
  homeRot: 3, awayRot: 2, front: ['*1k', '*2k', '*3k', 'a4k', 'a5k', 'a6k'], ...extra,
} as Play)
const dvw = (plays: Play[]) => ({ players: Object.fromEntries(players.map(p => [`${p.side}${p.jersey}`, p])), plays }) as unknown as ParsedDVW

describe('ブロック位置の対象', () => {
  it('takes attacks with two or three blockers, not one, none or a hole block', () => {
    const found = blockTargets(dvw([attack('0'), attack('1'), attack('2'), attack('3'), attack('4')]), court, 5)
    expect(found.map(k => k.blockers)).toEqual([2, 3])
    expect(found[0].time).toBe(105)
  })
  it('reads the defending front row from its own left: P4, P3, P2', () => {
    const [k] = blockTargets(dvw([attack('3')]), court, 0)
    expect(k.front?.map(x => x.jersey)).toEqual([3, 2, 1])
    expect(k.front?.map(x => x.unsure)).toEqual([false, false, false])
    expect(k.near).toBe(true)
  })
  it('marks the ends unsure with the setter at P1, and gives no order without one of each position', () => {
    expect(blockTargets(dvw([attack('3', { homeRot: 1 })]), court, 0)[0].front?.map(x => x.unsure)).toEqual([true, false, true])
    expect(blockTargets(dvw([attack('3')]), court, 0, { '*1k': 'OH' })[0].front).toBeNull()
  })
  it("turns the camera's metres into the defending side's", () => {
    expect(defenderX({ near: true }, { across: 2 })).toBe(2)
    expect(defenderX({ near: false }, { across: 2 })).toBe(7)
  })
})
