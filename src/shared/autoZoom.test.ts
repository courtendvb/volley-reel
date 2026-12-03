import { describe, expect, it } from 'vitest'
import { FULL_VIEW, cleanZoomBefore, cleanZoomSec, cleanZoomScale, zoomAmount, zoomFilter, zoomKeys, zoomShot, zoomView } from './autoZoom'
import { DEFAULT_CORNERS, homography, project, shownAbove } from './courtGeometry'

const fit = { corners: DEFAULT_CORNERS }
const flight = { startSec: 10, sec: 1.2 }
const zones = (start: { x: number; y: number } | null, end: { x: number; y: number } | null) => ({ start: null, end: null, points: { start, end } })

describe('zoomShot', () => {
  it('follows the hitter of a serve or attack, at the hit', () => {
    const s = zoomShot({ skill: 'A' }, zones({ x: 0.5, y: 0.6 }, { x: 0.2, y: 0.1 }), fit, flight, 1280, 720)!
    expect(s.sec).toBe(10)
    expect(s.at.x).toBeCloseTo(0.5, 1)
  })
  it('follows the receiver of a reception, at the touch that ends the flight', () => {
    const s = zoomShot({ skill: 'R', shotCode: 'SQ' }, zones({ x: 0.5, y: 0.0 }, { x: 0.2, y: 0.9 }), fit, flight, 1280, 720)!
    expect(s.sec).toBeCloseTo(11.2)
    expect(s.at.x).toBeLessThan(0.4) // the receiver's side, not the server's
  })
  it('raises the point from the floor to the body', () => {
    const s = zoomShot({ skill: 'D' }, zones(null, { x: 0.5, y: 0.9 }), fit, flight, 1280, 720)!
    expect(s.at.y).toBeLessThan(project(homography(DEFAULT_CORNERS), 0.5, 0.9).y - 0.02) // above where the feet show
  })
  it('looks 0.3 m higher at a set or an attack on the near half only', () => {
    const y = (skill: string, v: number) => zoomShot({ skill }, zones({ x: 0.5, y: v }, null), fit, flight, 1280, 720)!.at.y
    const body = (z: number, v: number) => shownAbove(DEFAULT_CORNERS, 1280, 720, 0.5, v, z).y
    expect(y('E', 0.8)).toBeCloseTo(body(1.3, 0.8), 6)
    expect(y('A', 0.8)).toBeCloseTo(body(1.9, 0.8), 6)
    expect(y('E', 0.2)).toBeCloseTo(body(1, 0.2), 6) // the far half is as before
    expect(y('S', 0.8)).toBeCloseTo(body(1, 0.8), 6) // so is a serve
  })
  it('has none without a place or for another kind of play', () => {
    expect(zoomShot({ skill: 'A' }, zones(null, { x: 0.5, y: 0.5 }), fit, flight, 1280, 720)).toBeNull()
    expect(zoomShot({ skill: 'F' }, zones({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }), fit, flight, 1280, 720)).toBeNull()
    expect(zoomShot({ skill: 'S' }, null, fit, flight, 1280, 720)).toBeNull()
  })
})

describe('zoomAmount', () => {
  const keys = zoomKeys({ at: { x: 0.5, y: 0.5 }, sec: 20 })
  it('closes in, holds over the touch and opens out', () => {
    expect(keys.map(k => +k.toFixed(3))).toEqual([19.2, 19.8, 20.2, 20.8]) // the usual: 0.8 s before, 1.6 s long
    expect(zoomAmount(keys, 19)).toBe(0)
    expect(zoomAmount(keys, 19.5)).toBeCloseTo(0.5)
    expect(zoomAmount(keys, 20)).toBe(1)
    expect(zoomAmount(keys, 20.5)).toBeCloseTo(0.5)
    expect(zoomAmount(keys, 21)).toBe(0)
  })
  it('eases in and out', () => {
    expect(zoomAmount(keys, 19.3)).toBeLessThan(0.1)
    expect(zoomAmount(keys, 19.7)).toBeGreaterThan(0.9)
  })
})

describe('zoomKeys with a timing of its own', () => {
  const shot = { at: { x: 0.5, y: 0.5 }, sec: 20 }
  it('starts that many seconds before the touch and lasts that long', () => {
    const k = zoomKeys(shot, { zoomBefore: 1.5, zoomSec: 3 })
    expect(k[0]).toBeCloseTo(18.5)
    expect(k[3]).toBeCloseTo(21.5)
    expect(k[1] - k[0]).toBeCloseTo(0.6) // the ramp at most 0.6 s
  })
  it('keeps a short one ramping in and out without a hold longer than it', () => {
    const k = zoomKeys(shot, { zoomSec: 0.8 })
    expect(k[1] - k[0]).toBeCloseTo(0.3)
    expect(k[2]).toBeGreaterThanOrEqual(k[1])
  })
  it('can start after the touch', () => expect(zoomKeys(shot, { zoomBefore: -0.5 })[0]).toBeCloseTo(20.5))
  it('keeps the settings in range', () => {
    expect(cleanZoomBefore(9)).toBe(3)
    expect(cleanZoomSec(0.1)).toBe(0.6)
    expect(cleanZoomSec('2')).toBeUndefined()
  })
})

describe('zoomView', () => {
  it('is the whole picture at no amount', () => expect(zoomView({ x: 0.3, y: 0.3 }, 0)).toEqual(FULL_VIEW))
  it('centres on the player at the scale', () => {
    const v = zoomView({ x: 0.5, y: 0.5 }, 1, 2)
    expect(v).toEqual({ x: 0.25, y: 0.25, size: 0.5 })
  })
  it('keeps inside the picture near an edge', () => {
    const v = zoomView({ x: 0.95, y: 0.02 }, 1, 2)
    expect(v.x).toBeCloseTo(0.5)
    expect(v.y).toBe(0)
  })
})

describe('zoomFilter', () => {
  it('is a perspective filter worked out every frame from the clip\'s first frame', () => {
    const f = zoomFilter({ x: 0.5, y: 0.5 }, [1, 1.6, 2, 2.6], 1.8, 30)
    expect(f.startsWith('perspective=x0=\'')).toBe(true)
    expect(f).toContain('(in-1)/30.0000')
    expect(f).toContain(':eval=frame')
    expect(f.split("'").length).toBe(17) // eight quoted corners, no stray quote
  })
})

describe('cleanZoomScale', () => {
  it('keeps the scale in range', () => {
    expect(cleanZoomScale(1.84)).toBe(1.8)
    expect(cleanZoomScale(9)).toBe(3)
    expect(cleanZoomScale('2')).toBeUndefined()
  })
})
