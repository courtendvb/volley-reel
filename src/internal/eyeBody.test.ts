import { describe, expect, it } from 'vitest'
import { chestNumber, solid, type Solid } from './eyeBody'
import { V, type V3 } from './eyeCam'
import type { Figure } from './eyeShot'

const who: Figure = { hip: [4, 8, 0.95], neck: [4, 8, 1.5], head: [4, 8.02, 1.68], hands: [[3.75, 8.3, 2.1], [4.25, 8.3, 2.1]], feet: [[3.85, 8, 0], [4.15, 8, 0]], face: 1, shirt: '#2050C0', shorts: '#202020' }
const corner = (s: Solid, i: number): V3 => [s.v[i * 10], s.v[i * 10 + 1], s.v[i * 10 + 2]]
const corners = (s: Solid) => Array.from({ length: s.v.length / 10 }, (_, i) => corner(s, i))

describe('a figure as one smooth surface', () => {
  const body = solid(who, 0.012), all = corners(body)

  // The longest edge of what belongs to a body, metres.
  const longest = (s: Solid) => { let most = 0; for (let t = 0; t < s.i.length; t += 3) for (let k = 0; k < 3; k++) most = Math.max(most, V.len(V.sub(corner(s, s.i[t + k]), corner(s, s.i[t + (k + 1) % 3])))); return most }

  it('tears nowhere, with the arms up as with the body low', () => {
    expect(longest(body)).toBeLessThan(0.06)
    const low: Figure = { ...who, front: [0, 1, 0], hip: [4, 7.76, 0.64], neck: [4, 8.18, 1.05], head: [4, 8.26, 1.21], hands: [[3.85, 8.55, 0.7], [4.15, 8.55, 0.7]], feet: [[3.6, 8.05, 0], [4.4, 7.95, 0]], elbow: [[-0.25, -0.3, -0.6], [0.25, -0.3, -0.6]], reach: [[0.1, 1, -0.4], [-0.1, 1, -0.4]], palm: [[0.7, 0.2, 0.7], [-0.7, 0.2, 0.7]] }
    expect(longest(solid(low, 0.012))).toBeLessThan(0.07)
  })

  it('holds an arm straight that was given as long as it reaches', () => {
    // No corner of the forearm or the sleeve's end is far from the line from shoulder to wrist.
    const up: Figure = { ...who, hands: [[3.8, 8.1, 2.09], [4.2, 8.1, 2.09]], arm: [0.65, 0.65], elbow: [[-1, 0.2, 0], [1, 0.2, 0]] }, from: V3 = [4.17, 8, 1.53], way = V.norm(V.sub(up.hands[1], from))
    for (const p of corners(solid(up, 0.012, 1))) { const d = V.sub(p, from), a = V.dot(d, way); if (a > 0.25 && a < 0.55) expect(V.len(V.sub(d, V.mul(way, a)))).toBeLessThan(0.1) }
  })

  it('stands on the floor, as tall as it was given, with nothing broken', () => {
    expect(body.v.every(Number.isFinite)).toBe(true)
    let low = 9, high = 0, wide = 0
    for (const p of all) { low = Math.min(low, p[2]); high = Math.max(high, p[2]); wide = Math.max(wide, Math.abs(p[0] - 4)) }
    expect(low).toBeGreaterThan(-0.015)
    expect(high).toBeGreaterThan(2.2) // the fingers
    expect(wide).toBeLessThan(0.6)
  })

  it('has its hands where they were put', () => {
    for (const h of who.hands) expect(all.reduce((m, p) => Math.min(m, V.len(V.sub(p, h))), 9)).toBeLessThan(0.04)
  })

  it('hangs its toes in the air and sets its feet flat where it lands', () => {
    const up = (p: V3): V3 => [p[0], p[1], p[2] + 0.5], high: Figure = { ...who, hip: up(who.hip), neck: up(who.neck), head: up(who.head), hands: [up(who.hands[0]), up(who.hands[1])], feet: [up(who.feet[0]), up(who.feet[1])] }
    const lowest = (f: Figure) => corners(solid(f, 0.02)).reduce((m, p) => Math.min(m, p[2]), 9)
    expect(lowest(high)).toBeLessThan(0.46)
    expect(lowest({ ...high, air: 0 })).toBeGreaterThan(0.485)
  })

  it('wears its shirt over the skin, also with an arm up', () => {
    // Seen from outside, half way down the back and the chest, the first thing met is cloth.
    for (const way of [1, -1]) {
      let first = -Infinity, k = 0
      for (let i = 0; i < body.v.length; i += 10) { const [x, y, z] = [body.v[i], body.v[i + 1], body.v[i + 2]]; if (Math.abs(x - 4) < 0.08 && Math.abs(z - 1.25) < 0.05 && way * y > first) { first = way * y; k = body.v[i + 8] } }
      expect(k).toBeGreaterThan(0.5) // the shirt is blue
    }
  })

  it('looks outwards', () => {
    let out = 0, n = 0
    for (let t = 0; t < body.i.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => corner(body, body.i[t + k])), w = V.cross(V.sub(b, a), V.sub(c, a)), j = body.i[t] * 10
      if (V.len(w) < 1e-9) continue
      n++; if (V.dot(w, [body.v[j + 3], body.v[j + 4], body.v[j + 5]]) > 0) out++
    }
    expect(Math.max(out, n - out) / n).toBeGreaterThan(0.97)
  })

  it('is only the arm for the one it belongs to', () => {
    const arm = corners(solid(who, 0.012, 1))
    expect(arm.length).toBeGreaterThan(100)
    expect(arm.length).toBeLessThan(all.length / 2)
    for (const p of arm) { expect(p[0]).toBeGreaterThan(4); expect(p[2]).toBeGreaterThan(1.05) }
  })

  it('reads its number the right way round: on the chest as on the back from left to right, and upright', () => {
    // Who faces +y is seen from there with x to the right (as the court is drawn), and from behind with x to the left.
    for (const back of [false, true]) {
      const { v } = chestNumber(who, 0, 1, back), at = (u: number, w: number) => { let best = 9, p: V3 = [0, 0, 0]; for (let i = 0; i < v.length; i += 10) { const d = Math.hypot(v[i + 6] - u, v[i + 7] - w); if (d < best) { best = d; p = [v[i], v[i + 1], v[i + 2]] } } return p }
      expect((at(1, 0.5)[0] - at(0, 0.5)[0]) * (back ? -1 : 1)).toBeGreaterThan(0.18)
      expect(at(0.5, 0)[2] - at(0.5, 1)[2]).toBeGreaterThan(0.18)
    }
  })

  it('has its chest where it looks, whichever hand comes first', () => {
    const other: Figure = { ...who, face: -1, head: [4, 7.98, 1.68], hands: [[3.75, 7.7, 2.1], [4.25, 7.7, 2.1]] }, n = chestNumber(other, 0, 1)
    for (let i = 0; i < n.v.length; i += 10) { expect(n.v[i + 1]).toBeLessThan(8); expect(n.v[i + 4]).toBeLessThan(0) }
    for (const only of [0, 1] as const) for (const p of corners(solid(other, 0.012, only))) expect((p[0] - 4) * (only ? 1 : -1)).toBeGreaterThan(0)
  })

  it('carries its number on the chest, just off the shirt', () => {
    const n = corners(chestNumber(who, 0, 3))
    expect(n.length).toBeGreaterThan(50)
    for (const p of n) { expect(p[1]).toBeGreaterThan(8.05); expect(p[1]).toBeLessThan(8.25); expect(p[2]).toBeGreaterThan(1.0); expect(p[2]).toBeLessThan(1.5) }
  })
})

describe('what is printed and woven on a body', () => {
  it('stays at its own place of it in every pose, one place to a corner', () => {
    const low: Figure = { ...who, hands: [[3.8, 8.4, 1], [4.2, 8.4, 1]] }, up = solid(who, 0.012), down = solid(low, 0.012)
    expect(up.own!.length).toBe(up.v.length / 10 * 4)
    expect(down.own).toEqual(up.own)
    const arm = solid(who, 0.012, 1), xs = Array.from({ length: arm.own!.length / 4 }, (_, i) => arm.own![i * 4])
    expect(arm.own!.length).toBe(arm.v.length / 10 * 4)
    expect(xs.every(x => x > 0) || xs.every(x => x < 0)).toBe(true) // one side's alone
  })
})
