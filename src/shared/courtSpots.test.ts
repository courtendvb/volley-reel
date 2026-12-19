import { describe, expect, it } from 'vitest'
import { boardPlayers, boardColumn, boardSlide } from './board'
import { redoll, redollAll } from './courtDoll'
import { spotPlayers, spotsObject, spotsOf, spotsOnPicture } from './courtSpots'
import { courtCamera, courtCorners, type CourtView } from './reportBoard'
import type { ParsedDVW, Play } from './types'

const play = (over: object) => ({ side: '*', jersey: 7, playerKey: 'A', skill: 'A', effect: '#', rallyId: 0, setNum: 1, score: { home: 0, away: 0 }, startZone: 4, endZone: 5, startSub: null, endSub: null,
  code: '*07AH-~~~45C', startClick: { u: 0.1, v: 0.45 }, endClick: { u: 0.2, v: 0.9 }, ...over }) as unknown as Play
const match = (plays: Play[]) => ({
  teams: [{ code: 'hth', name: 'Hiroshima' }, { code: 'opp', name: 'Other' }],
  players: { '*7': { key: 'A', side: '*', jersey: 7, lastName: 'Tanaka', firstName: '' }, a9: { key: 'B', side: 'a', jersey: 9, lastName: 'Mori', firstName: '' } },
  rallies: [{ id: 0, wonBy: '*' }], plays,
}) as unknown as ParsedDVW
const d = match([play({}), play({ endClick: { u: 0.8, v: 0.7 } }), play({ side: 'a', jersey: 9, playerKey: 'B' }), play({ skill: 'S', endClick: { u: 0.5, v: 0.8 } })])

describe('a player\'s landings on a court drawing', () => {
  it('lists the players with landings, team by team', () => {
    expect(spotPlayers([d], 'A').map(p => [p.key, p.team, p.n])).toEqual([['A', 'HTH', 2], ['B', 'OPP', 1]])
    expect(spotPlayers([d], 'S').map(p => p.key)).toEqual(['A'])
  })
  it('puts them on the near half, the player at the far end', () => {
    const s = spotsOf([d], 'A', 'A', false)
    expect(s.at).toEqual([[0.8, 0.9], [expect.closeTo(0.2, 9), 0.7]])
    expect(s.heat).toBeUndefined()
    expect(spotsOf([d], 'A', 'A', true).heat).toBe(true)
  })
  it('lands where the court camera puts that floor spot', () => {
    const v: CourtView = { angle: 'tilt', range: 'full' }, cam = courtCamera(v)
    const a = spotsObject('x', courtCorners(v), { at: [[0.8, 0.9]] })
    const [q] = spotsOnPicture(a.kind === 'polygon' ? a.points : [], { at: [[0.8, 0.9]] })
    const want = cam.at([0.8 * 9, 0, 18 - 0.9 * 18])
    expect(q[0]).toBeCloseTo(want[0], 6); expect(q[1]).toBeCloseTo(want[1], 6)
  })
  it('stays on the court when dragged or seen another way', () => {
    const v: CourtView = { angle: 'tilt', range: 'full' }, a = spotsObject('x', courtCorners(v), { at: [[0.5, 0.8]] })
    const dragged = a.kind === 'polygon' ? { ...a, points: a.points.map(([x, y]) => [x + 0.1, y] as [number, number]) } : a
    expect(redoll(dragged, v)).toEqual(a)
    const w: CourtView = { angle: 'low', range: 'near', turn: 'left' }
    expect(redollAll([a], w)[0]).toEqual({ ...a, points: courtCorners(w).map(c => [c.x, c.y]) })
  })
})

describe('a court drawing slide', () => {
  it('draws the court, and with a player their landings and name', () => {
    const empty = boardSlide([], 'K', { split: false, drawing: { view: { angle: 'tilt', range: 'full' } } }, {})
    expect(empty.annotations.every(a => a.locked)).toBe(true)
    const p = boardColumn(boardPlayers([d], 'A')[0], null)!
    const made = boardSlide([p], 'K', { split: false, drawing: { view: { angle: 'tilt', range: 'full' }, spot: 'A', heat: true } }, {}).annotations
    expect(made[0].kind === 'polygon' && made[0].spots?.heat).toBe(true)
    expect(made.some(a => a.kind === 'text' && a.text === '#7 TANAKA')).toBe(true)
  })
})
