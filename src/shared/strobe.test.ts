import { describe, expect, it } from 'vitest'
import { BALL_MARGIN_SEC, BALL_MAX, BALL_MIN, ballPathShot, STROBE_COUNT, STROBE_HOLD_SEC, STROBE_KEY, backgroundTimes, keyAlpha, keyed, medianBackground, setPathShot, stampsShown, strobeShot } from './strobe'
import { STRIKE_HEIGHTS } from './court'
import { DEFAULT_CORNERS } from './courtGeometry'
import type { Play } from './types'

const shot = strobeShot({ at: { x: 0.5, y: 0.5 }, refSec: 10, touchSec: 11, endSec: 11.5 })

// RGBA pixels from RGB triples, opaque.
const px = (...rgb: number[]) => Uint8ClampedArray.from(rgb.flatMap((v, i) => (i % 3 === 2 ? [v, 255] : [v])))

describe('strobeShot', () => {
  it('steps evenly from the earlier moment to the touch and holds after it', () => {
    expect(shot.stamps).toHaveLength(STROBE_COUNT)
    expect(shot.stamps[0]).toBe(10)
    expect(shot.stamps[STROBE_COUNT - 1]).toBe(11)
    expect(shot.endSec).toBe(11 + STROBE_HOLD_SEC)
  })
  it('shows the copies already passed, none after the end', () => {
    expect(stampsShown(shot, 9.9)).toBe(0)
    expect(stampsShown(shot, 10.5)).toBe(3)
    expect(stampsShown(shot, 11.1)).toBe(STROBE_COUNT)
    expect(stampsShown(shot, shot.endSec)).toBe(0)
  })
  it('takes the floor from frames across the whole stretch', () => {
    const ts = backgroundTimes(shot)
    expect(ts[0]).toBeLessThan(shot.refSec)
    expect(ts[ts.length - 1]).toBe(shot.endSec)
  })
})

describe('medianBackground', () => {
  it('keeps the floor where the player is in fewer than half of the frames', () => {
    const floor = px(100, 100, 100), player = px(20, 30, 200)
    expect([...medianBackground([floor, player, floor, floor, player])]).toEqual([100, 100, 100, 255])
  })
})

describe('keyAlpha', () => {
  const bg = px(100, 100, 100, 100, 100, 100, 100, 100, 100)
  it('keeps what differs from the floor, softly, and nothing that matches', () => {
    const frame = px(100, 100, 100, 100 + STROBE_KEY * 1.5, 100 + STROBE_KEY * 1.5, 100 + STROBE_KEY * 1.5, 0, 0, 0)
    const a = keyAlpha(frame, bg)
    expect(a[0]).toBe(0)
    expect(a[1]).toBeGreaterThan(100)
    expect(a[1]).toBeLessThan(160)
    expect(a[2]).toBe(255)
  })
  it('keeps to the area', () => {
    const frame = px(0, 0, 0, 0, 0, 0, 0, 0, 0)
    expect([...keyAlpha(frame, bg, [255, 128, 0])]).toEqual([255, 128, 0])
  })
  it('makes the copy: the colour with that alpha', () => {
    expect([...keyed(px(1, 2, 3), [77])]).toEqual([1, 2, 3, 77])
  })
})

describe('setPathShot', () => {
  const base = { setNum: 1, score: { home: 0, away: 0 }, setsBefore: { home: 0, away: 0 }, side: '*', rallyId: 1, startZone: null, endZone: null, startSub: null, endSub: null, effect: '#', time: 100 }
  const set = { ...base, id: 1, skill: 'E', code: '*06EH#', startClick: { u: 0.6, v: 0.45 }, endClick: { u: 0.1, v: 0.4 } } as unknown as Play
  const attack = { ...base, id: 2, skill: 'A', code: '*12AH#', startClick: { u: 0.1, v: 0.4 }, endClick: { u: 0.5, v: 0.9 } } as unknown as Play
  const fit = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
  it('follows the set from the setter\'s hands up and down to the hit, over its flight and a margin', () => {
    const s = setPathShot(set, [set, attack], fit, 0)!
    expect(s.area.kind).toBe('path')
    const path = s.area.kind === 'path' ? s.area.path : []
    expect(path[0].z).toBeCloseTo(STRIKE_HEIGHTS.set)
    expect(path[path.length - 1].z).toBeCloseTo(STRIKE_HEIGHTS.attack)
    expect(Math.max(...path.map(p => p.z))).toBeGreaterThan(STRIKE_HEIGHTS.attack) // a high ball rises above both
    expect(s.stamps.length).toBeGreaterThanOrEqual(BALL_MIN)
    expect(s.stamps.length).toBeLessThanOrEqual(BALL_MAX)
    expect(s.stamps[0]).toBeCloseTo(100 - BALL_MARGIN_SEC)
    expect(s.endSec).toBeGreaterThan(s.touchSec)
  })
  it('takes the set before a selected attack', () => {
    expect(setPathShot(attack, [set, attack], fit, 0)?.refSec).toBeCloseTo(100 - BALL_MARGIN_SEC)
  })
  it('has none for another play or an attack without a set', () => {
    expect(setPathShot({ ...attack, skill: 'S' } as Play, [attack], fit, 0)).toBeNull()
    expect(setPathShot(attack, [attack], fit, 0)).toBeNull()
  })
})

describe('ballPathShot', () => {
  const base = { setNum: 1, score: { home: 0, away: 0 }, setsBefore: { home: 0, away: 0 }, side: '*', rallyId: 1, startZone: null, endZone: null, startSub: null, endSub: null, effect: '-', time: 200 }
  const serve = { ...base, id: 1, skill: 'S', code: '*09SQ-', startClick: { u: 0.5, v: -0.05 }, endClick: { u: 0.3, v: 0.8 } } as unknown as Play
  const fit = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
  it('follows a serve from the hit, high, down to where it went, over its flight', () => {
    const s = ballPathShot(serve, [serve], fit, 0, { startSec: 200, sec: 1 })!
    const path = s.area.kind === 'path' ? s.area.path : []
    expect(path[0].z).toBeCloseTo(STRIKE_HEIGHTS.jumpServe)
    expect(path[path.length - 1].z).toBeCloseTo(0)
    expect(s.refSec).toBeCloseTo(200 - BALL_MARGIN_SEC)
    expect(s.touchSec).toBeCloseTo(201 + BALL_MARGIN_SEC)
  })
  it('takes an unmarked serve as landing at the time of its reception', () => {
    const rec = { ...serve, id: 2, skill: 'R', code: 'a14RQ+', shotCode: '*09SQ-', startClick: { u: 0.5, v: -0.05 }, endClick: { u: 0.3, v: 0.8 } } as unknown as Play
    const s = ballPathShot(serve, [serve, rec], fit, 0)!
    expect(s.touchSec).toBeCloseTo(200 + BALL_MARGIN_SEC) // the reception at 200 ends the flight
    expect(s.refSec).toBeLessThan(200 - 0.5 - BALL_MARGIN_SEC)
  })
  it('has none for a block', () => {
    expect(ballPathShot({ ...serve, skill: 'B' } as Play, [serve], fit, 0)).toBeNull()
  })
})
