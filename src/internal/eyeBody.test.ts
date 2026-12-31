import { describe, expect, it } from 'vitest'
import { chestNumber, solid, type Solid } from './eyeBody'
import { V, type V3 } from './eyeCam'
import type { Figure } from './eyeShot'

const who: Figure = { hip: [4, 8, 0.95], neck: [4, 8, 1.5], head: [4, 8.02, 1.68], hands: [[3.75, 8.3, 2.1], [4.25, 8.3, 2.1]], feet: [[3.85, 8, 0], [4.15, 8, 0]], face: 1, shirt: '#2050C0', shorts: '#202020' }
const corner = (s: Solid, i: number): V3 => [s.v[i * 10], s.v[i * 10 + 1], s.v[i * 10 + 2]]
const corners = (s: Solid) => Array.from({ length: s.v.length / 10 }, (_, i) => corner(s, i))

describe('a figure as one smooth surface', () => {
  const body = solid(who, 0.02), all = corners(body)

  it('has no hole: every edge is shared by triangles that run along it both ways', () => {
    const edges = new Map<string, number>()
    for (let t = 0; t < body.i.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = body.i[t + k], b = body.i[t + (k + 1) % 3], key = a < b ? `${a}/${b}` : `${b}/${a}`
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
    }
    expect([...edges.values()].filter(n => n !== 0)).toHaveLength(0)
  })

  it('stands on the floor, as tall as it was given, with nothing broken', () => {
    expect(body.v.every(Number.isFinite)).toBe(true)
    expect(Math.min(...all.map(p => p[2]))).toBeGreaterThan(-0.015)
    expect(Math.max(...all.map(p => p[2]))).toBeGreaterThan(2.2) // the fingers
    for (const p of all) expect(Math.abs(p[0] - 4)).toBeLessThan(0.6)
  })

  it('has its hands where they were put', () => {
    for (const h of who.hands) expect(Math.min(...all.map(p => V.len(V.sub(p, h))))).toBeLessThan(0.04)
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
    const arm = corners(solid(who, 0.02, 1))
    expect(arm.length).toBeGreaterThan(100)
    expect(arm.length).toBeLessThan(all.length / 2)
    for (const p of arm) { expect(p[0]).toBeGreaterThan(4); expect(p[2]).toBeGreaterThan(1.1) }
  })

  it('carries its number on the chest, just off the shirt', () => {
    const n = corners(chestNumber(who, 0, 3))
    expect(n.length).toBeGreaterThan(50)
    for (const p of n) { expect(p[1]).toBeGreaterThan(8.05); expect(p[1]).toBeLessThan(8.25); expect(p[2]).toBeGreaterThan(1.0); expect(p[2]).toBeLessThan(1.5) }
  })
})
