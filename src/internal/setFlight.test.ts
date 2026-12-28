import { describe, expect, it } from 'vitest'
import { shownAbove, type CourtFit } from '../shared/courtGeometry'
import { flightDepth, flightIn, type Seen } from './setFlight'
import { placeOf, PLACE_FRAMES, PLACE_H, PLACE_W, type Around, type Body } from './setPlace'

// A camera behind the near end line, a little up in the stands.
const corners: CourtFit['corners'] = [{ x: 0.3, y: 0.42 }, { x: 0.7, y: 0.42 }, { x: 0.13, y: 0.93 }, { x: 0.87, y: 0.93 }]
const at = (p: number[]) => { const q = shownAbove(corners, 1280, 720, p[0] / 9, p[1] / 18, p[2]); return { x: q.x * 1280, y: q.y * 720 } }

// The ball from a point at a speed, through real air, either way in time; metres, seconds.
function fly(from: number[], speed: number[], until: number): Seen[] {
  const out: Seen[] = [], way = Math.sign(until), h = 0.001 * way
  let p = [...from], v = [...speed]
  for (let i = 1; i * 0.001 <= Math.abs(until); i++) {
    const s = 0.034 * Math.hypot(...v)
    v = [v[0] - s * v[0] * h, v[1] - s * v[1] * h, v[2] - (9.81 + s * v[2]) * h]
    p = p.map((x, j) => x + v[j] * h)
    if (i % 33 === 0) out.push({ t: i * h, ...at(p) })
  }
  return way < 0 ? out.reverse() : out
}
// A pass from the back court to a set `off` metres off the net on the far side, and a high ball to the left.
const rally = (off: number) => ({ before: fly([5, 9 - off, 2.4], [1, 4, -4.5], -1), out: fly([5, 9 - off, 2.4], [-2.8, (off - 0.9) / 1.4, 8], 1.35) })

describe('how far off the net a set was, by the flight of the ball', () => {
  it('is told without seeing anyone', () => {
    for (const off of [0.8, 2.5, 4.5]) {
      const { before, out } = rally(off), got = flightDepth(corners, false, out, before, 1.4, false)!
      expect(Math.abs(got.off - off)).toBeLessThan(0.5)
      expect(got.sd).toBeLessThan(1)
    }
  })

  it('takes a few wrong detections', () => {
    const { before, out } = rally(2.5), off = out.map((o, i) => (i % 9 === 4 ? { ...o, x: o.x + 60, y: o.y - 40 } : o))
    expect(Math.abs(flightDepth(corners, false, off, before, 1.4, false)!.off - 2.5)).toBeLessThan(0.7)
  })

  it('is not told from too little', () => {
    const { before, out } = rally(2.5)
    expect(flightDepth(corners, false, out.slice(0, 3), before.slice(-3), 1.4, false)).toBeNull()
  })

  it('leaves out what came before the last touch', () => {
    const { before } = rally(2.5), first = before[0], earlier = Array.from({ length: 12 }, (_, i) => ({ t: first.t - (12 - i) * 0.033, x: first.x - (12 - i) * 25, y: first.y - (12 - i) * 20 }))
    const kept = flightIn([...earlier, ...before])
    expect(kept.length).toBeGreaterThan(20)
    expect(kept[0].t).toBeGreaterThan(-1.2)
  })
})

describe('the place of a set on the far side', () => {
  const RED = [30, 30, 200], BLUE = [200, 60, 30]
  const body = (off: number): Body => { const p = at([5, 9 - off, 0]), q = at([5, 9 - off, 1.95]); return { x0: p.x - 14, x1: p.x + 14, y1: p.y, y0: q.y, color: BLUE } }
  const ball = at([5, 6.5, 2.4])
  const s: Around = { side: 'a', near: false, ball: { x: ball.x / PLACE_W, y: ball.y / PLACE_H }, frames: Array.from({ length: PLACE_FRAMES }, () => [body(2.5)]) }

  it('is nudged by the flight, not ruled by it', () => {
    const shirts = { '*': RED, a: BLUE }, plain = placeOf({ corners, nearSet1: '*' }, s, shirts)!
    const by = (off: number, sd: number) => placeOf({ corners, nearSet1: '*' }, { ...s, flight: { off, sd } }, shirts)!
    expect(by(3.2, 0.2).off).toBeGreaterThan(plain.off)
    expect(Math.abs(by(8.5, 0.2).off - plain.off)).toBeLessThan(0.3) // far from all else: a flight gone wrong
    expect(Math.abs(by(3.2, 5).off - plain.off)).toBeLessThan(0.15) // it hardly knows
  })
})
