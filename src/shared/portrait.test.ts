import { describe, expect, it } from 'vitest'
import { cleanPad, courtBounds, PORTRAIT_PAD, portraitCrop, portraitCropFilter, portraitCropGeometry, portraitFilter, portraitSize } from './portrait'

describe('portrait export', () => {
  it('makes a 9:16 frame as wide as the picture is high', () => {
    expect(portraitSize(720)).toEqual({ width: 720, height: 1280 })
    expect(portraitSize(1080)).toEqual({ width: 1080, height: 1920 })
  })
  it('keeps the whole picture at the frame width, centred over a blurred copy', () => {
    const f = portraitFilter('a', 'b', 1280, 720)
    expect(f).toContain('[a]split=2')
    expect(f).toContain('scale=720:406') // 16:9 at 720 wide, kept whole
    expect(f).toContain('crop=720:1280')
    expect(f).toContain('overlay=0:(H-h)/2')
    expect(f.endsWith('[b]')).toBe(true)
  })
  it('keeps even sizes for any source shape', () => {
    expect(portraitFilter('a', 'b', 1920, 1080)).toContain('scale=1080:608')
    expect(portraitFilter('a', 'b', 1440, 1080)).toContain('scale=1080:810')
  })
})

describe('portrait crop to the court', () => {
  // A court seen from behind: far line short and high, near line wide and low.
  const corners = [{ x: 0.32, y: 0.3 }, { x: 0.68, y: 0.3 }, { x: 0.1, y: 0.85 }, { x: 0.9, y: 0.85 }]
  it('boxes the four corners', () => {
    const b = courtBounds(corners)
    expect(b.x).toBeCloseTo(0.1); expect(b.y).toBeCloseTo(0.3); expect(b.w).toBeCloseTo(0.8); expect(b.h).toBeCloseTo(0.55)
  })
  it('adds the most room above, little at the sides and below', () => {
    const c = portraitCrop(corners, 1280, 720)!
    expect(c.y).toBeCloseTo(0.3 - 0.18 * 0.55, 3)
    expect(c.y + c.h).toBeCloseTo(0.85 + 0.04 * 0.55, 3)
    expect(c.x).toBeCloseTo(0.1 - 0.04 * 0.8, 3)
    expect(c.w).toBeCloseTo(0.8 * 1.08, 3)
  })
  it('shows a small court larger than the whole picture does', () => {
    const small = [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.3, y: 0.7 }, { x: 0.7, y: 0.7 }]
    const c = portraitCrop(small, 1280, 720)!
    expect(1 / c.w).toBeGreaterThan(1.3)
  })
  it('slides the crop back inside the picture when it hangs out', () => {
    const edge = [{ x: 0.5, y: 0.02 }, { x: 0.8, y: 0.02 }, { x: 0.55, y: 0.5 }, { x: 0.98, y: 0.5 }]
    const c = portraitCrop(edge, 1280, 720)!
    expect(c.y).toBeGreaterThanOrEqual(0); expect(c.x).toBeGreaterThanOrEqual(0)
    expect(c.x + c.w).toBeLessThanOrEqual(1 + 1e-9); expect(c.y + c.h).toBeLessThanOrEqual(1 + 1e-9)
  })
  it('never takes more than the picture, and widens a crop too tall for the frame', () => {
    const tall = [{ x: 0.45, y: 0.0 }, { x: 0.55, y: 0.0 }, { x: 0.45, y: 1 }, { x: 0.55, y: 1 }]
    const c = portraitCrop(tall, 1280, 720)!
    expect(c.h).toBeLessThanOrEqual(1); expect(c.w).toBeLessThanOrEqual(1)
    // at its width it fills no more than the frame's height
    expect((c.h * 720 * 720) / (c.w * 1280)).toBeLessThanOrEqual(1280 + 1)
  })
  it('gives nothing for corners that make no box', () => {
    expect(portraitCrop([{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }], 1280, 720)).toBeNull()
    expect(portraitCrop([{ x: NaN, y: 0 }, ...corners.slice(1)], 1280, 720)).toBeNull()
  })
  it('keeps a saved pad in range', () => {
    expect(cleanPad(undefined)).toEqual(PORTRAIT_PAD)
    expect(cleanPad({ top: 9, side: -1, bottom: NaN })).toEqual({ top: 0.5, side: 0, bottom: PORTRAIT_PAD.bottom })
  })
  it('lays the cut at the frame width, centred, with screen layers above it', () => {
    const g = portraitCropGeometry({ x: 0.1, y: 0.2, w: 0.8, h: 0.6 }, 1280, 720)
    expect(g).toMatchObject({ PW: 720, PH: 1280, w: 1024, h: 432, x: 128, y: 144, fgH: 304 })
    expect(g.top).toBe(488)
    expect(g.screenH).toBe(406)
    expect(g.screenY).toBe(82)
  })
  it('puts a screen layer at the very top when the band is short', () => {
    expect(portraitCropGeometry({ x: 0.3, y: 0, w: 0.4, h: 1 }, 1280, 720).screenY).toBe(0)
  })
  it('builds a filter ending in the label, as even sizes', () => {
    const f = portraitCropFilter('a', 'b', { x: 0.1, y: 0.2, w: 0.8, h: 0.6 }, 1280, 720)
    expect(f).toContain('[a]crop=1024:432:128:144,scale=720:304')
    expect(f).toContain('overlay=0:488')
    expect(f.endsWith('[b]')).toBe(true)
  })
})
