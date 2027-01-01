// 打つ瞬間の目線 (チーム専用): a figure as smooth surfaces: skin, shirt, shorts, hair, pads and shoes, each one body of
// rounded pieces melted together, so that no joint shows. Plain on purpose: no face, nobody in particular.
import { V, type V3 } from './eyeCam.ts'
import { colour, joint } from './eyeMesh.ts'
import type { Figure } from './eyeShot.ts'

export interface Solid { v: Float32Array; i: Uint32Array } // ten numbers to a corner, as a Mesh has; the last: how open it lies (0..1), and 2 more for skin, 4 for what shines

// A piece: a cone with round ends, squashed along `front`, cut off by planes, bitten by a ball, melted into those before it over `k` metres.
interface Piece { a: V3; b: V3; ra: number; rb: number; k: number; flat?: number; front?: V3; cuts?: [V3, number][]; bite?: [V3, number] }
type Field = (x: number, y: number, z: number) => number

const WIDTH = 26
function field(pieces: Piece[], rough = 0, wave = 19): Field {
  // All the numbers in one row: this runs millions of times.
  const n = pieces.length, w = new Float64Array(n * WIDTH)
  pieces.forEach((p, i) => {
    const d = V.sub(p.b, p.a), [c0, c1] = p.cuts ?? []
    w.set([...p.a, ...d, 1 / Math.max(1e-9, V.dot(d, d)), p.ra, p.rb - p.ra, p.k, p.flat ?? 1, ...(p.front ?? [0, 1, 0]), ...(c0 ? [...c0[0], c0[1]] : [0, 0, 0, 1e3]), ...(c1 ? [...c1[0], c1[1]] : [0, 0, 0, 1e3]), ...(p.bite ? [...p.bite[0], p.bite[1]] : [0, 0, 0, -1])], i * WIDTH)
  })
  return (x, y, z) => {
    let all = 1e3
    for (let i = 0, o = 0; i < n; i++, o += WIDTH) {
      const X = x - w[o], Y = y - w[o + 1], Z = z - w[o + 2], t = (X * w[o + 3] + Y * w[o + 4] + Z * w[o + 5]) * w[o + 6], h = t < 0 ? 0 : t > 1 ? 1 : t, flat = w[o + 10], k = w[o + 9]
      let dx = X - w[o + 3] * h, dy = Y - w[o + 4] * h, dz = Z - w[o + 5] * h
      if (flat !== 1) { const s = (dx * w[o + 11] + dy * w[o + 12] + dz * w[o + 13]) * (1 / flat - 1); dx += w[o + 11] * s; dy += w[o + 12] * s; dz += w[o + 13] * s }
      let d = (Math.sqrt(dx * dx + dy * dy + dz * dz) - w[o + 7] - w[o + 8] * h) * flat
      const c0 = x * w[o + 14] + y * w[o + 15] + z * w[o + 16] - w[o + 17], c1 = x * w[o + 18] + y * w[o + 19] + z * w[o + 20] - w[o + 21]
      if (c0 > d) d = c0
      if (c1 > d) d = c1
      if (w[o + 25] > 0) { const bx = x - w[o + 22], by = y - w[o + 23], bz = z - w[o + 24], b = w[o + 25] - Math.sqrt(bx * bx + by * by + bz * bz); if (b > d) d = b }
      const m = k - Math.abs(d - all)
      all = (d < all ? d : all) - (m > 0 ? m * m / k * 0.25 : 0)
    }
    if (rough && all < 0.06) { // folds: long and shallow, running more down than across
      const u = x * wave + Math.sin(z * wave * 0.45 + y * 5) * 1.3, q = y * wave + Math.sin(z * wave * 0.38 + x * 6) * 1.2
      all += rough * (Math.sin(u + 1.7 * Math.sin(q * 0.7)) * 0.6 + Math.sin(q * 1.3 + z * wave * 0.5) * 0.4)
    }
    return all
  }
}

function boxOf(pieces: Piece[], more: number): [V3, V3] {
  const lo: V3 = [1e3, 1e3, 1e3], hi: V3 = [-1e3, -1e3, -1e3]
  for (const p of pieces) for (const [c, r] of [[p.a, p.ra], [p.b, p.rb]] as const) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] - r - more); hi[i] = Math.max(hi[i], c[i] + r + more) }
  return [lo, hi]
}

class Build {
  v: number[] = []
  i: number[] = []

  // The surface where f is 0, in cells of `cell` metres. open: how far everything is from a point, for the light that gets there.
  add(f: Field, [from, to]: [V3, V3], cell: number, k: number[], shine: number, open: Field): void {
    const lo = from.map(c => c - cell * 1.5), hi = to.map(c => c + cell * 1.5) // room for the surface to close
    const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n, at = new Float32Array(nx * ny * nz).fill(1), B = 6
    // Only the blocks the surface can pass through are worked out.
    for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
      const mid = f(lo[0] + (bx + B / 2) * cell, lo[1] + (by + B / 2) * cell, lo[2] + (bz + B / 2) * cell), far = Math.abs(mid) > B * cell * 0.9 + 0.02
      for (let z = bz; z < Math.min(nz, bz + B); z++) for (let y = by; y < Math.min(ny, by + B); y++) for (let x = bx, j = (z * ny + y) * nx + bx; x < Math.min(nx, bx + B); x++, j++) {
        at[j] = far ? mid : f(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell)
      }
    }
    const own = new Int32Array(nx * ny * nz).fill(-1), step = [1, nx, nx * ny], e = cell * 0.6
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const j = (z * ny + y) * nx + x
      let inside = 0
      for (let c = 0; c < 8; c++) if (at[j + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny] < 0) inside++
      if (!inside || inside === 8) continue
      let sx = 0, sy = 0, sz = 0, m = 0
      for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
        if (c >> a & 1) continue
        const p = at[j + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny], q = at[j + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny + step[a]]
        if (p < 0 === q < 0) continue
        const t = p / (p - q)
        sx += (c & 1) + (a === 0 ? t : 0); sy += (c >> 1 & 1) + (a === 1 ? t : 0); sz += (c >> 2) + (a === 2 ? t : 0); m++
      }
      const px = lo[0] + (x + sx / m) * cell, py = lo[1] + (y + sy / m) * cell, pz = lo[2] + (z + sz / m) * cell
      const g = V.norm([f(px + e, py, pz) - f(px - e, py, pz), f(px, py + e, pz) - f(px, py - e, pz), f(px, py, pz + e) - f(px, py, pz - e)])
      let shut = 0
      for (const [d, w] of [[0.025, 0.9], [0.06, 0.6], [0.13, 0.4]]) shut += w * Math.max(0, Math.min(1, 1 - open(px + g[0] * d, py + g[1] * d, pz + g[2] * d) / d))
      own[j] = this.v.length / 10
      this.v.push(px, py, pz, g[0], g[1], g[2], k[0], k[1], k[2], Math.max(0.12, 1 - shut * 0.62) * 0.99 + shine * 2)
    }
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const j = (z * ny + y) * nx + x, here = at[j] < 0
      for (let a = 0; a < 3; a++) {
        if (at[j + step[a]] < 0 === here) continue
        const u = step[(a + 1) % 3], w = step[(a + 2) % 3], q = [own[j - u - w], own[j - w], own[j], own[j - u]]
        if (q.some(c => c < 0)) continue
        this.i.push(...(here ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]))
      }
    }
  }

  done(): Solid { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) } }
}

const FOLD = 0.0065 // metres: how deep the cloth's folds are
const SKIN = '#D29A76', HAIR = '#1D1815', PAD = '#1A1B1F', SHOE = '#E6E8EA', SOLE = '#8E9399'

// The pieces of a figure by what they are made of. only: just this arm (0 or 1), as its owner sees it.
function pieces(o: Figure, only?: 0 | 1) {
  const wide = o.wide ?? ([1, 0, 0] as V3), front: V3 = o.front ?? [0, o.face, 0], up: V3 = [0, 0, 1]
  const to = (p: V3, ...by: [V3, number][]) => by.reduce((q, [d, n]) => V.add(q, V.mul(d, n)), p)
  const skin: Piece[] = [], shirt: Piece[] = [], shorts: Piece[] = [], hair: Piece[] = [], pads: Piece[] = [], shoes: Piece[] = [], soles: Piece[] = [], palms: Piece[][] = []
  const one = (list: Piece[], a: V3, b: V3, ra: number, rb: number, k: number, more: Partial<Piece> = {}) => { list.push({ a, b, ra, rb, k, ...more }) }
  const end = (n: V3, p: V3): [V3, number] => [n, V.dot(n, p)] // cut off past p, the way of n
  const shoulders = [-1, 1].map(s => to(o.neck, [wide, s * 0.18], [up, -0.05])), hips = [-1, 1].map(s => to(o.hip, [wide, s * 0.095]))
  const spine = V.norm(V.sub(o.neck, o.hip))

  if (only === undefined) {
    one(skin, to(o.neck, [spine, -0.07]), V.mix(o.neck, o.head, 0.55), 0.056, 0.054, 0.03)
    one(skin, to(o.head, [up, 0.026], [front, -0.012]), to(o.head, [up, 0.03], [front, 0.012]), 0.091, 0.088, 0.03)
    one(skin, to(o.head, [up, -0.02], [front, 0.012]), to(o.head, [up, -0.077], [front, 0.03]), 0.078, 0.05, 0.03)
    for (const s of [-1, 1]) one(skin, to(o.head, [wide, s * 0.088], [up, 0.006]), to(o.head, [wide, s * 0.084], [up, -0.026]), 0.016, 0.011, 0.012)
    one(hair, to(o.head, [up, 0.032], [front, -0.022]), to(o.head, [up, 0.044], [front, 0.004]), 0.1, 0.098, 0.02, { bite: [to(o.head, [front, 0.092], [up, -0.058]), 0.112], cuts: [end([0, 0, -1], to(o.head, [up, -0.066]))] })
    one(hair, to(o.head, [up, 0.085], [front, 0.02]), to(o.head, [up, 0.092], [front, -0.03]), 0.05, 0.052, 0.04)

    const waist = V.mix(o.hip, o.neck, 0.36), chest = V.mix(o.hip, o.neck, 0.72), hem = end(V.mul(spine, -1), to(o.hip, [spine, -0.035]))
    one(shirt, chest, waist, 0.168, 0.15, 0.05, { flat: 0.68, front, cuts: [hem] })
    one(shirt, waist, to(o.hip, [spine, -0.06]), 0.15, 0.176, 0.05, { flat: 0.8, front, cuts: [hem] })
    one(shirt, to(hips[0], [spine, 0.03]), to(hips[1], [spine, 0.03]), 0.119, 0.119, 0.05, { flat: 0.96, front, cuts: [hem] }) // over the shorts
    for (const s of [0, 1]) {
      one(shirt, to(o.neck, [up, -0.055]), shoulders[s], 0.062, 0.066, 0.05, { flat: 0.95, front })
      one(shirt, to(chest, [wide, (s * 2 - 1) * 0.075], [front, 0.045], [up, 0.02]), to(chest, [wide, (s * 2 - 1) * 0.06], [front, 0.045]), 0.062, 0.062, 0.07)
    }
    one(shirt, to(o.neck, [up, -0.02], [front, 0.006]), to(o.neck, [up, 0.004], [front, 0.002]), 0.078, 0.072, 0.02, { cuts: [end(up, to(o.neck, [up, 0.012]))] })
    one(shorts, hips[0], hips[1], 0.106, 0.106, 0.04, { flat: 0.88, front })
    one(shorts, to(o.hip, [spine, 0.02]), to(o.hip, [spine, 0.05]), 0.138, 0.136, 0.05, { flat: 0.8, front })
  }
  for (const i of only === undefined ? [0, 1] : [only]) {
    const s = i ? 1 : -1, h = o.hands[i], sh = shoulders[i], long = o.arm?.[i] ?? 0.58, el = joint(sh, h, long * 0.516, long * 0.484, o.elbow ? o.elbow[i] : to(V.mul(wide, s * 0.8), [front, -0.2], [up, -0.35]))
    const down = V.norm(V.sub(el, sh)), on = V.norm(V.sub(h, el)), sleeve = V.mix(sh, el, 0.56)
    one(shirt, sh, sleeve, 0.071, 0.067, 0.045, { cuts: [end(down, sleeve)] })
    one(skin, sh, V.mix(sh, el, 0.45), 0.05, 0.0475, 0.02)
    one(skin, V.mix(sh, el, 0.45), el, 0.0475, 0.0375, 0.004)
    one(skin, el, V.mix(el, h, 0.27), 0.0375, 0.0405, 0.004)
    one(skin, V.mix(el, h, 0.27), h, 0.0405, 0.0265, 0.004)
    // The hand: open, a palm and five fingers a little bent.
    const list: Piece[] = [], d = V.norm(o.reach ? o.reach[i] : V.sub(h, el)), side = V.norm(o.palm ? o.palm[i] : V.mul(wide, -s)), flat = V.norm(V.cross(d, side)), curl = V.mul(flat, V.dot(flat, front) > 0 ? 1 : -1)
    one(list, to(h, [on, -0.09]), h, 0.0327, 0.0265, 0.02)
    one(list, h, to(h, [d, 0.03]), 0.027, 0.032, 0.02, { flat: 0.62, front: flat })
    one(list, to(h, [d, 0.045], [side, -0.016]), to(h, [d, 0.045], [side, 0.016]), 0.0335, 0.0335, 0.02, { flat: 0.42, front: flat })
    for (const [off, long, spread] of [[-0.0345, 0.084, -0.3], [-0.012, 0.099, -0.09], [0.012, 0.097, 0.09], [0.034, 0.078, 0.27]]) {
      const root = to(h, [d, 0.072], [side, off]), way = V.norm(V.add(d, V.mul(side, spread))), knuckle = to(root, [way, long * 0.55], [curl, 0.003])
      one(list, root, knuckle, 0.0108, 0.0096, 0.008)
      one(list, knuckle, to(knuckle, [way, long * 0.5], [curl, 0.01]), 0.0096, 0.008, 0.004)
    }
    const thumb = to(h, [d, 0.03], [side, 0.03]), bend = to(thumb, [d, 0.026], [side, 0.034])
    one(list, thumb, bend, 0.0155, 0.0125, 0.018)
    one(list, bend, to(bend, [d, 0.026], [side, 0.016]), 0.0125, 0.0095, 0.006)
    palms.push(list)
    if (only !== undefined) continue

    const foot = o.feet[i], ankle = to(foot, [up, 0.085]), knee = joint(hips[i], ankle, 0.47, 0.46, to(front, [wide, s * 0.12]))
    const thigh = V.norm(V.sub(knee, hips[i])), shin = V.norm(V.sub(ankle, knee)), leg = V.mix(hips[i], knee, 0.64), back = V.norm(V.sub(V.mul(front, -1), V.mul(shin, -V.dot(front, shin))))
    one(shorts, hips[i], leg, 0.1, 0.099, 0.04, { cuts: [end(thigh, leg)] })
    one(skin, hips[i], V.mix(hips[i], knee, 0.5), 0.086, 0.078, 0.02)
    one(skin, V.mix(hips[i], knee, 0.5), knee, 0.078, 0.053, 0.004)
    one(skin, knee, ankle, 0.053, 0.035, 0.004)
    one(skin, to(V.mix(knee, ankle, 0.22), [back, 0.018]), to(V.mix(knee, ankle, 0.46), [back, 0.012]), 0.05, 0.043, 0.04)
    one(pads, to(knee, [thigh, -0.085]), knee, 0.072, 0.067, 0.02, { cuts: [end(V.mul(thigh, -1), to(knee, [thigh, -0.08]))] })
    one(pads, knee, to(knee, [shin, 0.09]), 0.067, 0.062, 0.02, { cuts: [end(shin, to(knee, [shin, 0.085]))] })
    one(pads, to(knee, [front, 0.016]), to(knee, [front, 0.016], [shin, 0.03]), 0.06, 0.056, 0.03)
    const floor = end([0, 0, -1], foot), sock = V.mix(ankle, knee, 0.27)
    one(shoes, ankle, V.mix(ankle, knee, 0.3), 0.042, 0.049, 0.02, { cuts: [end(V.mul(shin, -1), sock)] })
    one(shoes, to(foot, [front, -0.055], [up, 0.05]), to(foot, [front, 0.03], [up, 0.055]), 0.045, 0.044, 0.03, { cuts: [floor] })
    one(shoes, to(foot, [front, 0.03], [up, 0.045]), to(foot, [front, 0.145], [up, 0.03]), 0.046, 0.037, 0.04, { cuts: [floor] })
    const rim = end(up, to(foot, [up, 0.022]))
    one(soles, to(foot, [front, -0.055], [up, 0.025]), to(foot, [front, 0.15], [up, 0.025]), 0.049, 0.045, 0.02, { cuts: [floor, rim] })
  }
  return { skin, shirt, shorts, hair, pads, shoes, soles, palms }
}

// cell: how fine, in metres; the hands are cut finer.
export function solid(o: Figure, cell: number, only?: 0 | 1): Solid {
  const p = pieces(o, only), b = new Build(), rgb = (h: string) => colour(h).slice(0, 3), small = Math.max(0.0042, cell * 0.5)
  const shirt = field(p.shirt, FOLD), shorts = field(p.shorts, FOLD, 21), rest = field([...p.skin, ...p.hair, ...p.pads, ...p.shoes]), hands = p.palms.map(l => ({ f: field(l), box: boxOf(l, 0.012) }))
  const near = ([lo, hi]: [V3, V3], x: number, y: number, z: number) => x > lo[0] - 0.2 && x < hi[0] + 0.2 && y > lo[1] - 0.2 && y < hi[1] + 0.2 && z > lo[2] - 0.2 && z < hi[2] + 0.2
  const open: Field = (x, y, z) => {
    let d = Math.min(rest(x, y, z), p.shirt.length ? shirt(x, y, z) : 1, p.shorts.length ? shorts(x, y, z) : 1)
    for (const h of hands) if (near(h.box, x, y, z)) d = Math.min(d, h.f(x, y, z))
    return d
  }
  b.add(field(p.skin), boxOf(p.skin, 0.03), cell, rgb(SKIN), 1, open)
  for (const h of hands) b.add(h.f, h.box, small, rgb(SKIN), 1, open)
  b.add(shirt, boxOf(p.shirt, 0.035), cell, rgb(o.shirt), 0, open)
  if (only !== undefined) return b.done()
  b.add(shorts, boxOf(p.shorts, 0.035), cell, rgb(o.shorts), 0, open)
  b.add(field(p.hair, 0.0034, 62), boxOf(p.hair, 0.02), Math.min(cell, 0.009), rgb(HAIR), 0, open)
  b.add(field(p.pads), boxOf(p.pads, 0.02), cell, rgb(PAD), 0, open)
  b.add(field(p.shoes), boxOf(p.shoes, 0.02), Math.min(cell, 0.01), rgb(SHOE), 2, open)
  b.add(field(p.soles), boxOf(p.soles, 0.02), Math.min(cell, 0.009), rgb(SOLE), 2, open)
  return b.done()
}

// A number laid on the chest: the cell i of n in the numbers' picture; the corner's colour carries the place in it.
export function chestNumber(o: Figure, i: number, n: number, back = false): Solid {
  const shirt = field(pieces(o).shirt, FOLD), ahead: V3 = o.front ?? [0, o.face, 0], front: V3 = back ? V.mul(ahead, -1) : ahead, wide = V.norm(V.cross(front, [0, 0, 1])), across = V.mul(wide, V.dot(V.cross(front, wide), [0, 0, 1]) > 0 ? -1 : 1)
  const spine = V.norm(V.sub(o.neck, o.hip)), mid = V.mix(o.neck, o.hip, 0.34), N = 14, v: number[] = [], at: number[] = []
  for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) {
    let p = V.add(V.add(mid, V.mul(front, 0.4)), V.add(V.mul(across, (c / N - 0.5) * 0.25), V.mul(spine, (0.5 - r / N) * 0.25)))
    for (let k = 0; k < 40; k++) { const d = shirt(...p) - 0.003; if (Math.abs(d) < 0.0004) break; p = V.add(p, V.mul(front, -d)) }
    const e = 0.006, g = V.norm([shirt(p[0] + e, p[1], p[2]) - shirt(p[0] - e, p[1], p[2]), shirt(p[0], p[1] + e, p[2]) - shirt(p[0], p[1] - e, p[2]), shirt(p[0], p[1], p[2] + e) - shirt(p[0], p[1], p[2] - e)])
    v.push(...p, ...g, (i + c / N) / n, r / N, 1, 1)
    if (r < N && c < N) { const j = r * (N + 1) + c; at.push(j, j + 1, j + N + 2, j, j + N + 2, j + N + 1) }
  }
  return { v: new Float32Array(v), i: new Uint32Array(at) }
}
