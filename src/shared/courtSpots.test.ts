import { describe, expect, it } from 'vitest'
import { boardPlayers, boardColumn, boardSlide } from './board'
import { onCourt, redoll, redollAll } from './courtDoll'
import { linesOnPicture, spotPlayers, spotsObject, spotsOf, spotsOnPicture } from './courtSpots'
import { courtCamera, courtCorners, courtLines, courtRoof, type CourtView } from './reportBoard'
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
    const s = spotsOf([d], 'A', 'A', 'dots')
    expect(s.at).toEqual([[0.8, 0.9], [expect.closeTo(0.2, 9), 0.7]])
    expect(s.heat).toBeUndefined()
    expect(spotsOf([d], 'A', 'A', 'heat').heat).toBe(true)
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

describe('attacks as lines from where they were hit', () => {
  const lines = (over: object[]) => spotsOf([match(over.map(play))], 'A', 'A', 'lines')
  it('keeps where each was hit, how high, and how it came off', () => {
    const s = lines([{}, { effect: '=' }, { effect: '/' }, { effect: '-' }])
    expect(s.from![0]).toEqual([0.9, 0.45]); expect(s.at[0]).toEqual([0.8, 0.9])
    expect(s.z).toBe(3.15); expect(s.how).toBe('KLLP')
    expect(lines([{ startClick: null, startZone: null, code: '*07AH-' }]).from).toEqual([null])
  })
  it('starts in the air over the hit and ends on the landing, wherever the court is seen from', () => {
    const s = lines([{}])
    for (const v of [{ angle: 'eye', range: 'full', zoom: 1.35, pan: [0.1, 0.2] }, { angle: 'low', range: 'near', turn: 'left' }, { angle: 'top', range: 'full', tall: 0.4 }] as CourtView[]) {
      const cam = courtCamera(v), a = spotsObject('x', courtCorners(v), s, courtRoof(v)), [l] = linesOnPicture('points' in a ? a.points : [], s)
      const hit = cam.at([0.9 * 9, 3.15, 18 - 0.45 * 18]), land = cam.at([0.8 * 9, 0, 18 - 0.9 * 18])
      expect(l![0][0]).toBeCloseTo(hit[0], 6); expect(l![0][1]).toBeCloseTo(hit[1], 6)
      expect(l!.at(-1)![0]).toBeCloseTo(land[0], 6); expect(l!.at(-1)![1]).toBeCloseTo(land[1], 6)
      expect(redollAll([a], v)[0]).toEqual(a)
    }
  })
  it('passes over the net from the back row', () => {
    const v: CourtView = { angle: 'eye', range: 'full' }, s = lines([{ startClick: { u: 0.5, v: 0.3 }, endClick: { u: 0.5, v: 0.7 } }])
    const a = spotsObject('x', courtCorners(v), s, courtRoof(v)), l = linesOnPicture('points' in a ? a.points : [], s)[0]!
    expect(l[8][1]).toBeLessThan(courtCamera(v).at([4.5, 2.43, 9])[1]) // half way, at the net: above its top
  })
  it('is drawn over the net and under who stands on the near side', () => {
    const v: CourtView = { angle: 'tilt', range: 'full' }, a = spotsObject('x', courtCorners(v), lines([{}]), courtRoof(v))
    const text = { id: 't', kind: 'text' } as never
    const order = onCourt(courtLines(v), [text, a]).map(o => o.id)
    expect(order.indexOf('x')).toBeGreaterThan(order.indexOf('court-net-top')); expect(order.indexOf('x')).toBeLessThan(order.indexOf('t'))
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
