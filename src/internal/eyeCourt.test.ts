import { describe, expect, it } from 'vitest'
import type { CourtFit } from '../shared/courtGeometry'
import { matchCam, shown, type V3 } from './eyeCam'
import { courtAt, type Placed, type Spotted } from './eyeCourt'
import { facing } from './eyeShot'

const corners: CourtFit['corners'] = [{ x: 0.31719, y: 0.34444 }, { x: 0.68958, y: 0.34815 }, { x: 0.21946, y: 0.91630 }, { x: 0.79231, y: 0.92273 }]
const A = 16 / 9, cam = matchCam(corners, A, true)!, HIT = 12, N = 19, STEP = 0.1
const ORANGE = [30, 120, 220], WHITE = [230, 228, 225], GREEN = [60, 90, 30], RED = [40, 30, 150]
// Someone at (x, y), z off the floor, as they would be found in a frame.
const seen = (x: number, y: number, color: number[], z = 0, tall = 1.85, c = cam): Spotted => {
  const a = shown(c, [x - 0.3, y, z + tall], A)!, b = shown(c, [x + 0.3, y, z], A)!
  return { box: [a.x, a.y, b.x, b.y], color }
}
const film = (who: ((f: number) => Spotted | null)[]) => Array.from({ length: N }, (_, f) => who.flatMap(w => { const p = w(f); return p ? [p] : [] }))
const still = (x: number, y: number, color: number[]) => (f: number) => seen(x + 0.03 * Math.sin(f), y, color)
const far: [number, number, number[]][] = [[2, 3, ORANGE], [5, 2, ORANGE], [7, 4, GREEN], [6.5, 7, ORANGE]]
const own: [number, number, number[]][] = [[2, 13, WHITE], [4, 15.5, RED], [7, 12, WHITE], [8.2, 14, WHITE]]
const base = () => [...far, ...own].map(([x, y, c]) => still(x, y, c))
const near = (list: Placed[], x: number, y: number) => list.reduce((a, p) => (Math.hypot(p.foot[0] - x, p.foot[1] - y) < Math.hypot(a.foot[0] - x, a.foot[1] - y) ? p : a))
const run = (who: ((f: number) => Spotted | null)[], more = {}) => courtAt({ frames: film(who), hit: HIT, step: STEP, cam, aspect: A, taken: [], far: 4, own: 5, ...more })

describe('everybody on the court at the hit', () => {
  it('takes each team with its libero, and leaves the referees and the bench', () => {
    const got = run([...base(), still(4, 10.5, WHITE), () => seen(-1, 9, RED), () => seen(10.4, 9, WHITE), still(-2.5, 14, GREEN)])
    expect([got.far.length, got.own.length]).toEqual([4, 5])
    for (const [x, y] of far) { const p = near(got.far, x, y); expect(Math.hypot(p.foot[0] - x, p.foot[1] - y)).toBeLessThan(0.2) }
    for (const [x, y] of [...own, [4, 10.5]] as [number, number][]) { const p = near(got.own, x, y); expect(Math.hypot(p.foot[0] - x, p.foot[1] - y)).toBeLessThan(0.2) }
  })
  it('leaves out a coach beside the court in the colour of the team, and keeps the hitter waiting there', () => {
    const at = (x: number, trousers: number) => (f: number): Spotted => ({ ...seen(x + 0.15 * Math.sin(f / 2), 11 + f * 0.05, WHITE), trousers })
    const all = (who: (f: number) => Spotted | null) => run([...base(), who]), there = (x: number, got = all(at(x, 0.95))) => got.own.some(p => Math.abs(p.foot[0] - x) < 0.4)
    expect(there(-0.7)).toBe(false)
    expect(all(at(-0.7, 0.95)).beside).toHaveLength(1)
    expect(there(-0.7, all(at(-0.7, 0.4)))).toBe(true) // shorts and knee pads
    expect(there(0.6)).toBe(true) // black tights, on the court
    expect(there(-0.7, all(still(-0.7, 11, WHITE)))).toBe(true) // the legs not read
    expect(all(f => at(f > 5 && f < 10 ? -0.2 : -0.7, 0.95)(f)).beside).toHaveLength(1) // the feet behind somebody now and then
    expect(there(-0.7, all(f => at(-0.7, f % 2 ? 0.95 : 0.5)(f)))).toBe(true) // a runner's legs
  })
  it('puts someone in the air over where they left the floor', () => {
    const got = run([...base(), f => seen(4, 10.5, WHITE, f >= 9 && f <= 15 ? 0.7 * (1 - ((f - 12) / 4) ** 2) : 0)]), p = near(got.own, 4, 10.5)
    expect(Math.hypot(p.foot[0] - 4, p.foot[1] - 10.5)).toBeLessThan(0.4)
    expect(p.lift).toBeGreaterThan(0.3)
    expect(got.far.concat(got.own).filter(q => q.lift > 0).length).toBe(1)
  })
  it('knows where a runner behind someone else is, but makes up nobody in the open', () => {
    const runner = (f: number) => (f > 10 && f < 15 ? null : seen(3 + f * 0.2, 11.5, WHITE)), x = 3 + HIT * 0.2
    const hidden = run([...base(), runner, f => (f > 8 && f < 17 ? seen(x, 11.9, RED) : null)]), p = near(hidden.own, x, 11.5)
    expect(p.box).toBeNull()
    expect(Math.abs(p.foot[0] - x)).toBeLessThan(0.35)
    // Not found for a moment with nobody in front: still there. Gone for longer: nobody is made up.
    expect(Math.abs(near(run([...base(), runner]).own, x, 11.5).foot[0] - x)).toBeLessThan(0.35)
    expect(run([...base(), f => (f > 6 ? null : seen(3 + f * 0.2, 11.5, WHITE))]).own.length).toBe(4)
  })
  it('puts someone whose feet are behind another where their head says, not behind the end line', () => {
    const front = (f: number) => seen(f < 6 ? 5 : 2.1, 9.3, WHITE, 0, 1.95)
    const back = (f: number) => { const p = seen(2 + 0.02 * Math.sin(f), 6, ORANGE); return f < 6 ? p : { ...p, box: [p.box[0], p.box[1], p.box[2], Math.min(p.box[3], front(f).box[1] + 0.005)] as Spotted['box'] } }
    const p = near(run([...base().slice(1), back, front]).far, 2, 6)
    expect(back(HIT).box[3]).toBeLessThan(back(0).box[3] - 0.02)
    expect(Math.hypot(p.foot[0] - 2, p.foot[1] - 6)).toBeLessThan(0.7)
  })
  it('takes a libero dark like the other team, and the team by what most of them wear', () => {
    const DARK = [45, 60, 35], BLACK = [40, 35, 40], who: [number, number, number[]][] = [[2, 3, DARK], [5, 2, WHITE], [7, 4, WHITE], [6.5, 7, WHITE], [2, 13, BLACK], [4, 15.5, ORANGE], [7, 12, BLACK], [8.2, 14, BLACK]]
    const got = run(who.map(([x, y, c]) => still(x, y, c)))
    expect([got.far.length, got.own.length]).toEqual([4, 4])
    expect(Math.hypot(near(got.far, 2, 3).foot[0] - 2, near(got.far, 2, 3).foot[1] - 3)).toBeLessThan(0.2)
  })
  it('takes nobody from beside a post or behind the court', () => {
    const got = run([...base().filter((_, i) => i !== 3), f => seen(-1.1 + 0.15 * Math.sin(f), 9.3, WHITE), f => (f > 10 && f < 14 ? null : seen(0.1, -2.9, ORANGE))])
    for (const p of [...got.far, ...got.own]) { expect(p.foot[0]).toBeGreaterThan(-0.5); expect(p.foot[1]).toBeGreaterThan(-1) }
  })
  it('counts someone found twice once, and two who pass each other as two', () => {
    const twice = run([...base(), still(4, 10.5, WHITE), f => { const p = seen(4 + 0.03 * Math.sin(f), 10.5, WHITE), h = p.box[3] - p.box[1]; return { ...p, box: [p.box[0], p.box[1] + h * 0.1, p.box[2], p.box[3] - h * 0.12] } }])
    expect(twice.own.filter(p => Math.hypot(p.foot[0] - 4, p.foot[1] - 10.5) < 1.5).length).toBe(1)
    const passing = run([...base().slice(0, -1), f => seen(4 + (f - HIT) * 0.2, 11, WHITE), f => seen(4 - (f - HIT) * 0.2, 11.7, WHITE)])
    expect(passing.own.filter(p => Math.hypot(p.foot[0] - 4, p.foot[1] - 11.3) < 1).length).toBe(2)
  })
  it('leaves out a camera at the edge of the picture', () => {
    const got = run([...base(), f => ({ box: [0.4 + 0.004 * Math.sin(f), 0.93, 0.45 + 0.004 * Math.sin(f), 1], color: WHITE })])
    expect(got.own.length).toBe(4)
  })
  it('keeps a libero in the other team\'s colour on the side they stand on', () => {
    const got = run([...far, ...own.filter(o => o[2] !== RED), [4, 15.5, ORANGE] as [number, number, number[]]].map(([x, y, c]) => still(x, y, c))), p = near(got.own, 4, 15.5)
    expect(Math.hypot(p.foot[0] - 4, p.foot[1] - 15.5)).toBeLessThan(0.2)
    expect([got.far.length, got.own.length]).toEqual([4, 4])
  })
  it('puts nobody in both teams', () => {
    const got = run(base(), { far: 6, own: 6 }), boxes = [...got.far, ...got.own].map(p => String(p.box))
    expect(new Set(boxes).size).toBe(boxes.length)
  })
  it('does the same for a hitter on the far side', () => {
    const c = matchCam(corners, A, false)!, who = [...far, ...own].map(([x, y, k]) => (f: number) => seen(x + 0.03 * Math.sin(f), y, k, 0, 1.85, c))
    const got = courtAt({ frames: film(who), hit: HIT, step: STEP, cam: c, aspect: A, taken: [], far: 4, own: 5 })
    expect([got.far.length, got.own.length]).toEqual([4, 4])
  })
})

describe('which way they face', () => {
  it('is to the ball, a little to the net', () => {
    const ball: V3 = [1, 10, 3], d = facing([7, 3, 0], ball, -1), o = facing([4, 15, 0], ball, 1)
    expect(d[0]).toBeLessThan(-0.4); expect(d[1]).toBeGreaterThan(0.7)
    expect(o[0]).toBeLessThan(-0.2); expect(o[1]).toBeLessThan(-0.8)
  })
})
