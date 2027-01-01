// 打つ瞬間の目線 (チーム専用): the shapes the scene is made of, as triangles for the graphics card: the ball,
// the net and what holds it (the figures: eyeBody.ts). Ten numbers to a corner: place, normal, colour.
import { V, type V3 } from './eyeCam.ts'

export type Colour = [number, number, number, number]
export type Mesh = number[]
export const colour = (h: string, a = 1): Colour => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, a]

const put = (m: Mesh, p: V3, n: V3, k: Colour) => { m.push(p[0], p[1], p[2], n[0], n[1], n[2], k[0], k[1], k[2], k[3]) }
export function quad(m: Mesh, a: V3, b: V3, c: V3, d: V3, n: V3, k: Colour): void { for (const p of [a, b, c, a, c, d]) put(m, p, n, k) }

// A limb: a cone with round ends. fine: how many sides.
function limb(m: Mesh, a: V3, b: V3, ra: number, rb: number, k: Colour, fine: number): void {
  const N = fine, RN = Math.max(3, fine >> 2), axis = V.norm(V.sub(b, a)), u = V.norm(V.cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), w = V.cross(axis, u)
  const rings: [V3, number, number][] = []
  for (let i = 0; i <= RN; i++) rings.push([a, ra, (i / RN - 1) * Math.PI / 2])
  for (let i = 0; i <= RN; i++) rings.push([b, rb, i / RN * Math.PI / 2])
  const row = ([c, r, q]: [V3, number, number]) => Array.from({ length: N + 1 }, (_, j): [V3, V3] => {
    const h = j / N * 2 * Math.PI, d = V.add(V.mul(V.add(V.mul(u, Math.cos(h)), V.mul(w, Math.sin(h))), Math.cos(q)), V.mul(axis, Math.sin(q)))
    return [V.add(c, V.mul(d, r)), d]
  })
  let last = row(rings[0])
  for (let i = 1; i < rings.length; i++) {
    const now = row(rings[i])
    for (let j = 0; j < N; j++) for (const [p, n] of [last[j], last[j + 1], now[j + 1], last[j], now[j + 1], now[j]]) put(m, p, n, k)
    last = now
  }
}

// The joint between two ends, bent the way of `to`.
export function joint(a: V3, b: V3, l1: number, l2: number, to: V3): V3 {
  const d = V.sub(b, a), L = Math.min(V.len(d), l1 + l2 - 0.002), x = V.norm(d), k = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
  return V.add(V.add(a, V.mul(x, k)), V.mul(V.norm(V.sub(to, V.mul(x, V.dot(to, x)))), Math.sqrt(Math.max(0, l1 * l1 - k * k))))
}

export const BALL = 0.105 // metres
export const ball = (m: Mesh, at: V3, fine: number): void => limb(m, at, V.add(at, [0, 0, 0.0002]), BALL, BALL, [1, 1, 1, 1], fine * 4) // its panels are the shader's

// The normal scales inversely to the shape. Keep the ball's panel coordinates on the original sphere.
export function ballScale(squash: number) {
  const amount = squash > 0.02 ? squash : 0
  const axial = 1 - 0.15 * amount, radial = 1 + 0.065 * amount
  return { axial, radial, compression: radial / axial - 1 }
}

// The net's bands and antennas; the mesh itself is one sheet, drawn by its own shader.
export function tapes(m: Mesh, net: number, fine: number): void {
  const white = colour('#F4F4F2'), low = net - 1
  const band = (x0: number, x1: number, z0: number, z1: number, d = 0.006) => {
    for (const y of [9 - d, 9 + d]) quad(m, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, y > 9 ? 1 : -1, 0], white)
    quad(m, [x0, 9 - d, z1], [x1, 9 - d, z1], [x1, 9 + d, z1], [x0, 9 + d, z1], [0, 0, 1], white)
  }
  band(-0.35, 9.35, net - 0.07, net)
  band(-0.35, 9.35, low, low + 0.05)
  for (const x of [0, 9]) {
    band(x - 0.025, x + 0.025, low + 0.05, net - 0.07, 0.008)
    // Connect both tapes to the post beyond the sideline, leaving the antenna clear.
    const sign = x ? 1 : -1, post = x + sign, edge = x + sign * 0.35
    band(edge - 0.008, edge + 0.008, low, net)
    const pad = colour('#192941'), steel = colour('#A2ACB5')
    limb(m, [post, 9, 0.115], [post, 9, 1.91], 0.115, 0.115, pad, fine)
    limb(m, [post, 9, 1.94], [post, 9, net + 0.08], 0.043, 0.043, steel, fine)
    for (const z of [net - 0.035, low + 0.025]) {
      limb(m, [edge, 9, z], [post, 9, z], 0.007, 0.007, white, 8)
      limb(m, [post, 9, z - 0.02], [post, 9, z + 0.02], z < 2 ? 0.119 : 0.05, z < 2 ? 0.119 : 0.05, pad, fine)
    }
    const a = x ? x + 0.03 : -0.03
    for (let i = 0; i < 18; i++) limb(m, [a, 9.02, low + i * 0.1], [a, 9.02, low + 0.1 + i * 0.1], 0.006, 0.006, colour(i % 2 ? '#F4F4F2' : '#D8232A'), Math.max(6, fine >> 1))
  }
}
