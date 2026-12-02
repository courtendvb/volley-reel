import { describe, expect, it } from 'vitest'
import { STROBE_COUNT, STROBE_HOLD_SEC, STROBE_KEY, backgroundTimes, keyAlpha, keyed, medianBackground, stampsShown, strobeShot } from './strobe'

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
