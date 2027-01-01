import { describe, expect, it } from 'vitest'
import type { CourtFit } from '../shared/courtGeometry'
import { matchCam, onPlane, shown } from './eyeCam'
import { END_WALL, wallsOf, withoutNet, wornBy } from './eyeHall'

const corners: CourtFit['corners'] = [{ x: 0.317, y: 0.344 }, { x: 0.69, y: 0.348 }, { x: 0.219, y: 0.916 }, { x: 0.792, y: 0.923 }]
const W = 320, H = 180, A = 16 / 9, cam = matchCam(corners, A, true)!
// A hall painted from its own geometry: a wooden floor with the lines, boards 5 m behind the end line and 3 m off the
// right sideline, and a dark net before it.
const paint = (net: boolean) => {
  const px = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = onPlane(cam, { x: (x + 0.5) / W, y: (y + 0.5) / H }, A, 2, 0), n = onPlane(cam, { x: (x + 0.5) / W, y: (y + 0.5) / H }, A, 1, 9)
    const line = p && p[0] > -0.1 && p[0] < 9.1 && p[1] > -0.1 && p[1] < 18.1 && [0, 6, 12, 18].some(v => Math.abs(p[1] - v) < 0.15)
    const c = !p || p[1] < -5 || p[0] > 12 ? [20, 24, 40] : line ? [250, 250, 250] : [200, 160, 110]
    const at = net && n && p && p[1] < 9 && n[0] > -0.4 && n[0] < 9.4 && n[2] > 1.45 && n[2] < 2.45 ? [40, 40, 40] : c
    px.set([...at, 255], (y * W + x) * 4)
  }
  return px
}

describe('the empty hall', () => {
  it('has the floor and its lines again where the net was', () => {
    const got = withoutNet(paint(true), W, H, cam, 2.43), want = paint(false)
    let far = 0, all = 0
    for (let i = 0; i < got.length; i += 4) { all++; if (Math.abs(got[i] - want[i]) > 60) far++ }
    expect(far / all).toBeLessThan(0.01)
    const mid = shown(cam, [4.5, 5, 0], A)!, i = (Math.floor(mid.y * H) * W + Math.floor(mid.x * W)) * 4
    expect(got[i]).toBeGreaterThan(180)
  })
  it('removes the photographed posts without changing the source frame', () => {
    const px = paint(false)
    const indices = [-1, 10].map(x => {
      const p = shown(cam, [x, 9, 0.55], A)!
      const i = (Math.floor(p.y * H) * W + Math.floor(p.x * W)) * 4
      px.fill(0, i, i + 3)
      return i
    })
    const got = withoutNet(px, W, H, cam, 2.43)
    for (const i of indices) {
      expect(px[i]).toBe(0)
      expect(got[i]).toBeGreaterThan(150)
    }
  })
  it('finds where the floor ends, and says none where it goes on', () => {
    const at = wallsOf(paint(false), W, H, cam)
    expect(at.end).toBeCloseTo(5, 0)
    expect(at.right).toBeCloseTo(3, 0)
    expect(at.left).toBeNull()
    const plain = new Uint8ClampedArray(W * H * 4).fill(150)
    expect(wallsOf(plain, W, H, cam).end).toBe(END_WALL)
  })
  it('reads what someone wears', () => {
    const px = new Uint8ClampedArray(100 * 100 * 4)
    for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) px.set(y < 47 ? [200, 100, 20, 255] : [20, 20, 60, 255], (y * 100 + x) * 4)
    const { shirt, shorts } = wornBy(px, 100, 100, [0.2, 0, 0.6, 1])
    expect([shirt, shorts]).toEqual(['#ea771b', '#1b1b49'])
  })
})
