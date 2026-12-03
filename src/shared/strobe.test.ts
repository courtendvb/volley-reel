import { describe, expect, it } from 'vitest'
import { BALL_COUNT, BALL_MARGIN_SEC, KEY_MIN, NOISE_TIMES, STROBE_KEY, grow, keysOf, keyAlpha, keyed, medianBackground, setPathShot, stampsShown } from './strobe'
import { STRIKE_HEIGHTS } from './court'
import { DEFAULT_CORNERS } from './courtGeometry'
import type { Play } from './types'

// RGBA pixels from RGB triples, opaque.
const px = (...rgb: number[]) => Uint8ClampedArray.from(rgb.flatMap((v, i) => (i % 3 === 2 ? [v, 255] : [v])))

describe('stampsShown', () => {
  const shot = { stamps: [10, 10.5, 11], refSec: 10, endSec: 12 }
  it('shows the copies already passed, none after the end', () => {
    expect(stampsShown(shot, 9.9)).toBe(0)
    expect(stampsShown(shot, 10.6)).toBe(2)
    expect(stampsShown(shot, 11.5)).toBe(3)
    expect(stampsShown(shot, 12)).toBe(0)
  })
})

describe('medianBackground', () => {
  it('keeps the floor where something moving is in fewer than half of the frames', () => {
    const floor = px(100, 100, 100), ball = px(20, 30, 200)
    expect([...medianBackground([floor, ball, floor, floor, ball])]).toEqual([100, 100, 100, 255])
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
  it('keeps a yellow ball on a bright floor of nearly the same light', () => {
    const floor = px(225, 225, 225), ball = px(245, 215, 120) // the light within the key of the floor's, the colour not
    expect(Math.abs(0.299 * 20 + 0.587 * -10 + 0.114 * -105)).toBeLessThan(STROBE_KEY)
    expect(keyAlpha(ball, floor)[0]).toBe(255)
  })
  it('leaves a grey of nearly the same light', () => {
    expect(keyAlpha(px(232, 232, 232), px(225, 225, 225))[0]).toBe(0)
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
  const attack = { ...base, id: 2, skill: 'A', code: '*12AH#', time: 101, startClick: { u: 0.1, v: 0.4 }, endClick: { u: 0.5, v: 0.9 } } as unknown as Play
  const fit = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
  it('follows the set from the setter\'s hands up and down to the hit, over its flight and a margin', () => {
    const s = setPathShot(set, [set, attack], fit, 0)!
    const path = s.path
    expect(path[0].z).toBeCloseTo(STRIKE_HEIGHTS.set)
    expect(path[path.length - 1].z).toBeCloseTo(STRIKE_HEIGHTS.attack)
    expect(Math.max(...path.map(p => p.z))).toBeGreaterThan(STRIKE_HEIGHTS.attack) // a high ball rises above both
    expect(s.stamps).toHaveLength(BALL_COUNT)
    expect(s.touchSec).toBeCloseTo(101 + BALL_MARGIN_SEC) // the set arrives at the attack's time
    expect(s.stamps[0]).toBeLessThan(101 - 0.5 - BALL_MARGIN_SEC)
    expect(s.endSec).toBeGreaterThan(s.touchSec)
  })
  it('takes the set before a selected attack', () => {
    expect(setPathShot(attack, [set, attack], fit, 0)?.touchSec).toBeCloseTo(101 + BALL_MARGIN_SEC)
  })
  it('times a set with no attack after it from its own time', () => {
    expect(setPathShot(set, [set], fit, 0)?.refSec).toBeCloseTo(100 - BALL_MARGIN_SEC)
  })
  it('goes by the selected play\'s time fixed by hand', () => {
    expect(setPathShot(set, [set, attack], fit, 0, 98)?.refSec).toBeCloseTo(98 - BALL_MARGIN_SEC) // where the set left
    expect(setPathShot(attack, [set, attack], fit, 0, 103)?.touchSec).toBeCloseTo(103 + BALL_MARGIN_SEC) // when it arrived
  })
  it('has none for another play or an attack without a set', () => {
    expect(setPathShot({ ...attack, skill: 'S' } as Play, [attack], fit, 0)).toBeNull()
    expect(setPathShot(attack, [attack], fit, 0)).toBeNull()
  })
})

describe('keysOf', () => {
  it('keys a still floor low and a flickering one high', () => {
    const still = Array.from({ length: 9 }, () => px(200, 200, 200, 50, 50, 50))
    const flicker = still.map((f, i) => Uint8ClampedArray.from([...f.slice(0, 4), ...(i % 2 ? [90, 90, 90, 255] : [50, 50, 50, 255])]))
    const bg = medianBackground(flicker), k = keysOf(flicker, bg)
    expect(k[0]).toBe(KEY_MIN)
    expect(k[1]).toBeGreaterThanOrEqual(NOISE_TIMES * 20)
  })
  it('lets a ball close to a still bright floor show where one key for all would lose it', () => {
    const floor = px(230, 230, 230), ball = px(240, 235, 205) // 15 or so apart
    expect(keyAlpha(ball, floor)[0]).toBe(0)
    expect(keyAlpha(ball, floor, null, [KEY_MIN])[0]).toBeGreaterThan(0)
  })
})

describe('grow', () => {
  it('spreads each alpha to its neighbours', () => {
    expect([...grow([0, 0, 0, 0, 200, 0, 0, 0, 0], 3, 3)]).toEqual(Array(9).fill(200))
    expect([...grow([0, 0, 0, 0], 2, 2)]).toEqual([0, 0, 0, 0])
  })
})
