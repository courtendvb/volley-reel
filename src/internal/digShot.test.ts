import { describe, expect, it } from 'vitest'
import { digFrame, digFrames, digOf, followDigger, riseOf, type DigIn } from './digShot.ts'
import { matchCam, shown, V, type V3 } from './eyeCam.ts'
import type { Spotted } from './eyeCourt.ts'
import type { Move } from './eyePlace.ts'
import { eyeScene, type EyeScene } from './eyeShot.ts'

// A match camera behind the near end, and an attack from that end into a block of two.
const corners = [{ x: 0.3, y: 0.3 }, { x: 0.7, y: 0.3 }, { x: 0.9, y: 0.85 }, { x: 0.1, y: 0.85 }]
const aspect = 16 / 9, cam = matchCam(corners as never, aspect, true)!
const pix = (p: V3) => { const { x, y } = shown(cam, p, aspect)!; return { x, y } }
const scene = (touched = false, moves: Move[] = []): EyeScene => eyeScene({
  moves,
  corners: corners as never, aspect, near: true, net: 2.43, depth: 1.1, end: { x: 0.5, y: 0.15, z: 0.7 }, touched, people: [], ball: pix([3, 10.1, 3.1]),
  hands: ([[2.3, 8.75, 2.75], [2.65, 8.75, 2.75], [3.3, 8.75, 2.75], [3.65, 8.75, 2.75]] as V3[]).map(pix),
})!
const box = (x: number, y: number, tall = 1.5): Spotted => { const a = pix([x, y, tall]), b = pix([x, y, 0]); return { box: [a.x - 0.012, a.y, a.x + 0.012, b.y], color: [40, 130, 220] } as Spotted }
const input = (o: Partial<DigIn> = {}): DigIn => ({ sec: 0.4, at: pix([4.5, 3, 0.9]), heads: [], rise: null, touched: false, ...o })

it('leaves room above the ball when zooming in on the block', () => {
  const s = scene(), d = digOf(s, input())
  const p = shown(d.cam(0, 0, 1.65), d.ball(0), aspect)!
  expect(p.y).toBeGreaterThan(0.16)
  expect(p.y).toBeLessThan(0.5)
})

describe('followDigger', () => {
  const frames = [-4, -3, -2, -1, 0, 1, 2].map(n => [box(4.5 + n * 0.1, 2.5), box(7.5, 3), box(1, 5), box(3, 11, 1.8)])
  it('takes the one the ball is on, and follows them back to the hit', () => {
    const heads = followDigger(scene(), { frames, hit: 4, step: 0.1 }, 0.4, pix([4.5, 2.9, 0.8]))
    expect(heads.map(h => h.sec.toFixed(1))).toEqual(['0.0', '0.1', '0.2', '0.3', '0.4', '0.5', '0.6'])
    expect(heads[0].foot[0]).toBeCloseTo(4.1, 1)
    expect(heads[4].foot[0]).toBeCloseTo(4.5, 1)
  })
  it('goes over a frame they were not found in', () => {
    const gap = frames.map((f, i) => (i === 2 ? f.slice(1) : f))
    expect(followDigger(scene(), { frames: gap, hit: 4, step: 0.1 }, 0.4, pix([4.5, 2.9, 0.8]))[0].foot[0]).toBeCloseTo(4.1, 1)
  })
  it('takes nobody when the ball is far from all', () => {
    expect(followDigger(scene(), { frames: [[box(1, 5)]], hit: 0, step: 0.1 }, 0.4, pix([8, 1, 0.8]))).toEqual([])
  })
})

describe('riseOf', () => {
  it('reads how the set comes, past a ball that is not it', () => {
    const s = scene(), at = (sec: number) => pix([s.ball[0] + 3 * sec, s.ball[1], s.ball[2] - 2 * sec - 4.905 * sec * sec])
    const ball = [-8, -7, -6, -5, -4, -3, -2, -1].map(n => ({ sec: n / 30, at: [{ x: 0.9, y: 0.1, sure: 0.9 }, { ...at(n / 30), sure: 0.8 }] }))
    const v = riseOf(s, ball)!
    expect(v[0]).toBeCloseTo(3, 1)
    expect(v[2]).toBeCloseTo(-2, 1)
  })
  it('says nothing of too few places', () => { expect(riseOf(scene(), [{ sec: -0.1, at: [] }])).toBeNull() })
})

describe('digOf', () => {
  it.each([[-0.5, 2], [0.6, -2.5], [-1.1, 3.5]] as [number, number][])('takes the eyes and the ball along when the digger is put elsewhere by hand: %f, %f', (dx, dy) => {
    const s = scene(false, [{ side: -1, from: null, to: [4.5, 3] }]), heads = [0, 0.2, 0.4].map(sec => ({ sec, at: pix([4.5, 3.34, 1.4]), foot: [4.5, 3, 0] as V3 }))
    const read = digOf(s, input({ heads })), f = s.far[0], by = (v: V3): V3 => [v[0] + dx, v[1] + dy, v[2]]
    expect(read.mine).toBe(0)
    const there = { ...f, head: by(f.head), neck: by(f.neck), hip: by(f.hip), feet: [by(f.feet[0]), by(f.feet[1])] as [V3, V3], moved: { by: 0, off: [dx, dy] as [number, number] } }
    const put = digOf({ ...s, far: [there] }, input({ heads }))
    expect(put.mine).toBe(read.mine)
    const d = V.sub(put.eye(0), read.eye(0))
    expect(Math.hypot(d[0] - dx, d[1] - dy)).toBeLessThan(0.15) // the face turns to the hitter
    expect(d[2]).toBeCloseTo(0, 5)
    // And the ball comes to their arms there: as far before them as it was, as high, and as near the hands.
    const off = (g: typeof read) => { const p = V.sub(g.ball(g.sec), g.eye(g.sec)); return [Math.hypot(p[0], p[1]), p[2], ...g.arms(g.sec).hands.map(h => V.len(V.sub(h, g.ball(g.sec))))] }
    off(put).forEach((v, i) => expect(v).toBeCloseTo(off(read)[i], 1))
  })
  it('brings the ball from the hit to the arms, over the net', () => {
    const s = scene(), d = digOf(s, input())
    expect(V.len(V.sub(d.ball(0), s.ball))).toBeLessThan(0.01)
    const end = d.ball(d.sec), e = d.eye(d.sec)
    expect(Math.hypot(end[0] - e[0], end[1] - e[1])).toBeLessThan(0.9)
    for (let t = 0; t < d.sec; t += 0.005) { const p = d.ball(t); if (Math.abs(p[1] - 9) < 0.15) expect(p[2]).toBeGreaterThan(s.net + 0.1) }
  })
  it('stops by a hand only where the scout has a touch', () => {
    const free = digOf(scene(), input()), s = scene(true), d = digOf(s, input({ touched: true }))
    expect(free.touch).toBe(0)
    expect(d.touch).toBeGreaterThan(0.02)
    expect(Math.min(...s.blockers.flatMap(b => b.hands).map(h => V.len(V.sub(h, d.ball(d.touch)))))).toBeLessThan(0.1)
  })
  it('takes the hand of the one the scout says touched it', () => {
    const s = scene(true)
    for (const by of [0, 1]) { const d = digOf(s, input({ touched: true, by })); expect(Math.min(...s.blockers[by].hands.map(h => V.len(V.sub(h, d.ball(d.touch)))))).toBeLessThan(0.1) }
  })
  it('never jumps: the ball and the eyes move a little from one moment to the next', () => {
    for (const touched of [false, true]) {
      const d = digOf(scene(touched), input({ touched }))
      for (let t = -d.lead; t < d.sec; t += 0.002) { expect(V.len(V.sub(d.ball(t + 0.002), d.ball(t)))).toBeLessThan(0.16); expect(V.len(V.sub(d.eye(t + 0.002), d.eye(t)))).toBeLessThan(0.03) }
    }
  })
  it('lets those in the air down to the floor and no further', () => {
    const s = scene(), c = digOf(s, input({ sec: 1 })).cast(1)
    c.blocks.forEach((f, i) => expect(c.down.get(f)).toBeLessThanOrEqual(Math.max(0, s.blockers[i].figure.feet[0][2]) + 1e-6))
  })
})

describe('digFrame', () => {
  for (const touched of [false, true]) it(`goes through the video in order${touched ? ', with a touch' : ''}`, () => {
    const d = digOf(scene(touched), input({ touched })), n = digFrames(d, 30), all = Array.from({ length: n }, (_, i) => digFrame(i, d, 30)), eyes = all.flatMap(f => (f.kind === 'eyes' ? [f] : []))
    expect(all[0].kind).toBe('real')
    expect(all[n - 1].kind).toBe('real')
    expect(n).toBeGreaterThan(400)
    expect(eyes.some(f => f.hot)).toBe(touched)
    const slow = eyes.slice(-60)
    slow.slice(1).forEach((f, i) => expect(f.sec).toBeGreaterThanOrEqual(slow[i].sec - 1e-9)) // never back again
    expect(eyes.at(-1)!.sec).toBeCloseTo(d.sec + 0.02, 2)
  })
})
