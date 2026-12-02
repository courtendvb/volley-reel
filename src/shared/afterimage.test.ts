import { describe, expect, it } from 'vitest'
import { GHOST_FADE_SEC, GHOST_HOLD_SEC, ghostAlpha, ghostArea, ghostShot } from './afterimage'
import { DEFAULT_CORNERS, homography, project } from './courtGeometry'

const flight = { startSec: 10, sec: 1.2 }
const zones = (start: { x: number; y: number } | null, end: { x: number; y: number } | null) => ({ start: null, end: null, points: { start, end } })

describe('ghostShot', () => {
  it('shows a reception from the serve to just after the touch, around the receiver', () => {
    const g = ghostShot({ skill: 'R' }, zones({ x: 0.5, y: 0 }, { x: 0.3, y: 0.85 }), flight)!
    expect(g).toEqual({ at: { x: 0.3, y: 0.85 }, refSec: 10, endSec: 11.2 + GHOST_HOLD_SEC })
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

describe('ghostAlpha', () => {
  const g = { refSec: 10, endSec: 12 }
  it('is off before the earlier moment and after the end', () => {
    expect(ghostAlpha(g, 9.99)).toBe(0)
    expect(ghostAlpha(g, 12)).toBe(0)
  })
  it('is full from the earlier moment and fades at the end', () => {
    expect(ghostAlpha(g, 10)).toBe(1)
    expect(ghostAlpha(g, 12 - GHOST_FADE_SEC / 2)).toBeCloseTo(0.5)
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
