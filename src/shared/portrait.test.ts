import { describe, expect, it } from 'vitest'
import { portraitFilter, portraitSize } from './portrait'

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
