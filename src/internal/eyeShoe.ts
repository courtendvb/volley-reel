// 打つ瞬間の目線 (チーム専用): a figure's shoe, one smooth surface of rounded pieces melted together. Made once for each foot, in the foot's own
// measure: x across it, y to the toes, z up, from the middle of the sole under the ankle.
import { ease, V, type V3 } from './eyeCam.ts'
import { colour } from './eyeMesh.ts'
import type { Solid } from './eyeBody.ts'

// A limb with round ends, squashed along `front`, cut off by planes, melted into those before it over `k` metres. mid: how thick at a third and at two thirds of its way.
interface Piece { a: V3; b: V3; ra: number; rb: number; k: number; mid?: [number, number]; flat?: number; front?: V3; cuts?: [V3, number][] }
type Field = (p: V3) => number
const EDGE = 0.013 // how round a cut's rim is
const both = (d: number, e: number) => { const m = EDGE - Math.abs(e - d); return Math.max(d, e) + (m > 0 ? m * m / EDGE * 0.25 : 0) }

const field = (pieces: Piece[]): Field => q => {
  let all = 1e3
  for (const { a, b, ra, rb, k, mid: [m1, m2] = [ra + (rb - ra) / 3, ra + (rb - ra) * 2 / 3], flat = 1, front = [0, 0, 1] as V3, cuts = [] } of pieces) {
    const d = V.sub(b, a), v = V.sub(q, a), h = Math.max(0, Math.min(1, V.dot(v, d) / V.dot(d, d)))
    let out = V.sub(v, V.mul(d, h))
    if (flat !== 1) out = V.add(out, V.mul(front, V.dot(out, front) * (1 / flat - 1)))
    const r = ra + h * ((18 * m1 - 11 * ra - 9 * m2 + 2 * rb) / 2 + h * ((18 * ra - 45 * m1 + 36 * m2 - 9 * rb) / 2 + h * (27 * m1 - 9 * ra - 27 * m2 + 9 * rb) / 2))
    let far = (V.len(out) - r) * flat
    for (const [n, c] of cuts) far = both(far, V.dot(q, n) - c)
    const m = k - Math.abs(far - all)
    all = Math.min(far, all) - (m > 0 ? m * m / k * 0.25 : 0)
  }
  return all
}

const SHOE = '#D5D9DE', SOLE = '#7E838A'
function shoe(out: 1 | -1, cell: number): Solid {
  const at = (x: number, y: number, z: number): V3 => [x * out, y, z], floor: [V3, number] = [[0, 0, -1], 0], collar = V.norm([0, 0.25, 1]), rim: [V3, number] = [[0, 0, 1], 0.024]
  const upper = field([
    { a: at(0, -0.052, 0.05), b: at(0, -0.012, 0.066), ra: 0.04, rb: 0.043, k: 0.03, cuts: [floor, [collar, V.dot(collar, [0, 0, 0.091])]] }, // heel and collar
    { a: at(0, 0.01, 0.052), b: at(0, 0.1, 0.03), ra: 0.043, rb: 0.041, k: 0.04, cuts: [floor] },
    { a: at(0.003, 0.1, 0.028), b: at(0, 0.158, 0.022), ra: 0.044, rb: 0.036, k: 0.03, flat: 0.72, cuts: [floor] },
  ])
  const sole = field([
    { a: at(0, -0.056, 0.014), b: at(0, 0.06, 0.014), ra: 0.046, rb: 0.046, k: 0.02, mid: [0.043, 0.041], cuts: [floor, rim] },
    { a: at(0, 0.06, 0.014), b: at(0, 0.158, 0.014), ra: 0.046, rb: 0.04, k: 0.02, mid: [0.049, 0.048], cuts: [floor, rim] },
  ])
  const v: number[] = [], index: number[] = []
  // A darker panel along its side, and dark where the foot goes in.
  const panel = ([, a, h]: V3) => 1 - 0.5 * Math.max(ease((0.026 - Math.abs(a + h * 0.7 - 0.07)) / 0.014) * ease((0.062 - h) / 0.012), ease((h - 0.083) / 0.008))
  for (const [f, paint, tint] of [[upper, SHOE, panel], [sole, SOLE, () => 1]] as [Field, string, (p: V3) => number][]) {
    const k = colour(paint), lo: V3 = [-0.07, -0.12, -0.02], n = [0.14, 0.34, 0.15].map(c => Math.ceil(c / cell) + 1), [nx, ny, nz] = n, step = [1, nx, nx * ny]
    const place = (x: number, y: number, z: number): V3 => [lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell], values = new Float32Array(nx * ny * nz), own = new Int32Array(nx * ny * nz).fill(-1)
    for (let z = 0, j = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, j++) values[j] = f(place(x, y, z))
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const j = (z * ny + y) * nx + x, sum = [0, 0, 0]
      let m = 0
      for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
        if (c >> a & 1) continue
        const i = j + (c & 1) + (c >> 1 & 1) * step[1] + (c >> 2) * step[2], p = values[i], q = values[i + step[a]]
        if (p < 0 === q < 0) continue
        for (let b = 0; b < 3; b++) sum[b] += (c >> b & 1) + (a === b ? p / (p - q) : 0)
        m++
      }
      if (!m) continue
      const p = place(x + sum[0] / m, y + sum[1] / m, z + sum[2] / m), e = 0.002, g = V.norm([0, 1, 2].map(a => { const d: V3 = [0, 0, 0]; d[a] = e; return f(V.add(p, d)) - f(V.sub(p, d)) }) as V3), t = tint(p)
      const shut = [[0.025, 0.9], [0.06, 0.6]].reduce((s, [d, w]) => { const q = V.add(p, V.mul(g, d)); return s + w * Math.max(0, Math.min(1, 1 - Math.min(upper(q), sole(q)) / d)) }, 0)
      own[j] = v.length / 10
      v.push(...p, ...g, k[0] * t, k[1] * t, k[2] * (1 - (1 - t) * 0.84), Math.max(0.12, 1 - shut * 0.62) * 0.99 + 4)
    }
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const j = (z * ny + y) * nx + x, here = values[j] < 0
      for (let a = 0; a < 3; a++) {
        if (values[j + step[a]] < 0 === here) continue
        const u = step[(a + 1) % 3], w = step[(a + 2) % 3], q = [own[j - u - w], own[j - w], own[j], own[j - u]]
        index.push(...(here ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]))
      }
    }
  }
  return { v: new Float32Array(v), i: new Uint32Array(index) }
}

const made = new Map<string, Solid>()
// out: which way the outside of the foot is, along x.
export function shoeOf(out: 1 | -1, cell: number): Solid {
  const key = `${out}/${cell}`
  let s = made.get(key)
  if (!s) made.set(key, s = shoe(out, cell))
  return s
}
