import { describe, expect, it } from 'vitest'
import { GHOST_HOLD_SEC, TRAIL, ghostArea, ghostOn, ghostShot } from './afterimage'
import { DEFAULT_CORNERS, homography, project } from './courtGeometry'

const flight = { startSec: 10, sec: 1.2 }
const zones = (start: { x: number; y: number } | null, end: { x: number; y: number } | null) => ({ start: null, end: null, points: { start, end } })

describe('ghostShot', () => {
  it('shows a reception from the serve to just after the touch, around the receiver', () => {
    const g = ghostShot({ skill: 'R' }, zones({ x: 0.5, y: 0 }, { x: 0.3, y: 0.85 }), flight)!
    expect(g).toEqual({ at: { x: 0.3, y: 0.85 }, refSec: 10, touchSec: 11.2, endSec: 11.2 + GHOST_HOLD_SEC })
  })
  it('shows an attack from the set\'s release, around the hitter', () => {
    const g = ghostShot({ skill: 'A' }, zones({ x: 0.2, y: 0.45 }, { x: 0.7, y: 0.1 }), flight, 1.3)!
    expect(g.at).toEqual({ x: 0.2, y: 0.45 })
    expect(g.refSec).toBeCloseTo(8.7)
    expect(g.endSec).toBeCloseTo(10 + GHOST_HOLD_SEC)
  })
  it('takes a second for a set it cannot find', () => {
    expect(ghostShot({ skill: 'A' }, zones({ x: 0.2, y: 0.45 }, null), flight)!.refSec).toBe(9)
  })
  it('has none for other plays or without a place', () => {
    expect(ghostShot({ skill: 'S' }, zones({ x: 0.5, y: 0 }, { x: 0.5, y: 0.8 }), flight)).toBeNull()
    expect(ghostShot({ skill: 'D' }, zones({ x: 0.5, y: 0 }, null), flight)).toBeNull()
  })
})

describe('ghostOn', () => {
  const g = { refSec: 10, endSec: 12 }
  it('is on from the earlier moment to the end', () => {
    expect(ghostOn(g, 9.99)).toBe(false)
    expect(ghostOn(g, 10)).toBe(true)
    expect(ghostOn(g, 12)).toBe(false)
  })
})

describe('TRAIL', () => {
  it('goes oldest first, fainter the older, and leaves the picture about half its weight', () => {
    for (let i = 1; i < TRAIL.length; i++) {
      expect(TRAIL[i].delay).toBeLessThan(TRAIL[i - 1].delay)
      expect(TRAIL[i].alpha).toBeGreaterThan(TRAIL[i - 1].alpha)
    }
    const kept = TRAIL.reduce((k, e) => k * (1 - e.alpha), 1)
    expect(kept).toBeGreaterThan(0.4)
    expect(kept).toBeLessThan(0.6)
  })
})

describe('ghostArea', () => {
  it('rings the player on the floor and rises up the picture with the body', () => {
    const rings = ghostArea(DEFAULT_CORNERS, 1280, 720, { x: 0.5, y: 0.8 })
    const feet = project(homography(DEFAULT_CORNERS), 0.5, 0.8)
    const mid = (r: { x: number; y: number }[]) => r.reduce((s, p) => s + p.y, 0) / r.length
    expect(Math.abs(mid(rings[0]) - feet.y)).toBeLessThan(0.03)
    expect(mid(rings[rings.length - 1])).toBeLessThan(mid(rings[0]) - 0.05)
  })
})
