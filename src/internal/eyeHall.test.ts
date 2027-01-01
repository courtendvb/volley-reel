import { describe, expect, it } from 'vitest'
import type { CourtFit } from '../shared/courtGeometry'
import { matchCam, onPlane, shown } from './eyeCam'
import { BOARDS, boardsSeen, END_WALL, HALL_R, standsOf, wallsOf, withoutNet, wornBy } from './eyeHall'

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

describe('the stands for the sides never seen', () => {
  it('takes pieces that the picture shows whole, with more beside them, from either end', () => {
    for (const near of [true, false]) {
      const c = near ? cam : matchCam(corners, A, false)!, got = standsOf(c, A, near, 6.4)
      expect(got.pieces % 4).toBe(0)
      expect(got.pieces).toBeGreaterThan(0)
      expect(got.y).toBe(near ? -6.4 : 24.4)
      expect(Math.PI * HALL_R / got.pieces * 1.6).toBeLessThan(got.wide)
      for (const side of [-1, 1]) {
        const p = shown(c, [4.5 + side * got.wide, got.y, 1], A)!
        expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(1)
      }
      expect(shown(c, [4.5, got.y, got.high], A)!.y).toBeGreaterThan(0)
    }
  })
  it('leaves them out where the picture ends at the court', () => {
    const low = matchCam([{ x: 0.2, y: 0.02 }, { x: 0.8, y: 0.02 }, { x: 0.05, y: 0.98 }, { x: 0.95, y: 0.98 }], A, true)!
    expect(standsOf(low, A, true, 7).pieces).toBe(0)
  })
  it('tells how high the boards before them are', () => {
    const px = paint(false)
    expect(wallsOf(px, W, H, cam).top).toBe(BOARDS) // all one colour up there
    const end = wallsOf(px, W, H, cam).end
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = onPlane(cam, { x: (x + 0.5) / W, y: (y + 0.5) / H }, A, 1, -end)
      if (p && p[2] > 0 && p[2] < 1.2) px.set([230, 230, 230], (y * W + x) * 4)
    }
    expect(Math.abs(wallsOf(px, W, H, cam).top - 1.2)).toBeLessThan(0.15)
  })
  it('knows how far the boards at a side are in the picture', () => {
    const [from, to] = boardsSeen(cam, A, 12)!
    for (const y of [from, to]) for (const z of [0, 0.95]) { const p = shown(cam, [12, y, z], A)!; expect(p.x).toBeLessThan(1); expect(p.y).toBeLessThan(1) }
    expect(to - from).toBeGreaterThan(5)
    expect(boardsSeen(cam, A, 40)).toBeNull()
  })
})
