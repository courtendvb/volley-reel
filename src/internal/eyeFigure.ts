// 打つ瞬間の目線 (チーム専用): the figures' body, held the way a Figure says. Its shape is made beforehand (scripts/eye-figure.mjs, from
// MakeHuman's public-domain body); here its bones are placed, and the skin and the cloth on them go along.
import file from './eyeFigure.bin?inline'
import { ease, V, type V3 } from './eyeCam.ts'
import { joint } from './eyeMesh.ts'
import type { Figure } from './eyeShot.ts'

// A part of it as made: corners (three numbers each, metres, as it stands at rest), their bones (four each), quads, and who is next to whom.
export interface Part {
  n: number; rest: Float64Array; bone: Uint8Array; weight: Float64Array; quads: Uint16Array; shown: number // shown: the first so many quads
  keep: Float64Array; off: Float64Array // how far inside the cloth's edge, how far off the skin
  face: Float64Array | null // four each: how much it is face, and which way that looks
  from: Uint32Array; near: Uint16Array // the corners next to i: near[from[i]] .. near[from[i + 1]]
  own: Float64Array // what smoothing takes away from it at rest, as seen from its own surface
}
export type PartName = 'skin' | 'shirt' | 'shorts' | 'pads' | 'socks' | 'hair'
interface Body { names: string[]; J: Record<string, V3>; T: Record<string, V3>; parts: Record<PartName, Part> }

const MUSH = 14 // how often the bent surface is smoothed
let body: Body | null = null
export function figureBody(): Body {
  if (body) return body
  const raw = atob(file.slice(file.indexOf(',') + 1)), bytes = Uint8Array.from(raw, c => c.charCodeAt(0)), long = new DataView(bytes.buffer).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + long))) as { names: string[]; heads: V3[]; tails: V3[]; parts: { name: PartName; corners: number; quads: number; shown: number; face: boolean }[] }
  let at = 4 + long
  const take = (size: number) => { const o = at; at += size + (4 - size % 4) % 4; return o }
  const parts = Object.fromEntries(head.parts.map(({ name, corners: n, quads, shown, face }): [PartName, Part] => {
    const p = new Int16Array(bytes.buffer, take(n * 6), n * 3), w = new Uint8Array(bytes.buffer, take(n * 8), n * 8), lie = new Int16Array(bytes.buffer, take(n * 4), n * 2), q = new Uint16Array(bytes.buffer, take(quads * 8), quads * 4)
    const f = face ? Float64Array.from(new Int8Array(bytes.buffer, take(n * 4), n * 4), c => c / 127) : null
    const bone = new Uint8Array(n * 4), weight = new Float64Array(n * 4), next = Array.from({ length: n }, () => new Set<number>())
    for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < 4; k++) { bone[i * 4 + k] = w[i * 8 + k * 2]; sum += w[i * 8 + k * 2 + 1] } for (let k = 0; k < 4; k++) weight[i * 4 + k] = w[i * 8 + k * 2 + 1] / sum }
    for (let i = 0; i < q.length; i += 4) for (let k = 0; k < 4; k++) { next[q[i + k]].add(q[i + (k + 1) % 4]); next[q[i + (k + 1) % 4]].add(q[i + k]) }
    const from = new Uint32Array(n + 1); next.forEach((s, i) => { from[i + 1] = from[i] + s.size })
    const part: Part = { n, rest: Float64Array.from(p, c => c / 20000), bone, weight, quads: q, shown, keep: Float64Array.from({ length: n }, (_, i) => lie[i * 2] / 1e5), off: Float64Array.from({ length: n }, (_, i) => lie[i * 2 + 1] / 1e5), face: f, from, near: Uint16Array.from(next.flatMap(s => [...s])), own: new Float64Array(n * 3) }
    const r = part.rest.map(c => c * SIZE), soft = relax(part, r, MUSH), fr = frames(part, soft)
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) part.own[i * 3 + a] += fr[i * 9 + a * 3 + c] * (r[i * 3 + c] - soft[i * 3 + c])
    return [name, part]
  })) as Record<PartName, Part>
  const named = (l: V3[]) => Object.fromEntries(head.names.map((n, i) => [n, l[i]]))
  return (body = { names: head.names, J: named(head.heads), T: named(head.tails), parts })
}
export const SIZE = 0.9865 // what it is scaled by: its arm is 0.585 m, shoulder to wrist

// --- surfaces as rows of numbers
export function relax(m: Pick<Part, 'n' | 'from' | 'near'>, p: Float64Array, times: number, much = 0.5): Float64Array {
  let a = Float64Array.from(p), b = new Float64Array(p.length)
  for (let t = 0; t < times; t++) {
    for (let i = 0; i < m.n; i++) {
      let x = 0, y = 0, z = 0
      const from = m.from[i], to = m.from[i + 1], k = much / Math.max(1, to - from), l = 1 - much
      for (let j = from; j < to; j++) { const o = m.near[j] * 3; x += a[o]; y += a[o + 1]; z += a[o + 2] }
      const o = i * 3
      b[o] = a[o] * l + x * k; b[o + 1] = a[o + 1] * l + y * k; b[o + 2] = a[o + 2] * l + z * k
    }
    [a, b] = [b, a]
  }
  return a
}
// Which way each corner looks. sides: how many corners a face has.
export function normals(p: Float64Array, faces: ArrayLike<number>, sides: 3 | 4): Float64Array {
  const n = new Float64Array(p.length)
  for (let f = 0; f < faces.length; f += sides) {
    const a = faces[f] * 3, b = faces[f + 1] * 3, c = faces[f + 2] * 3, d = (sides === 4 ? faces[f + 3] : faces[f]) * 3, e = b
    const ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2], vx = p[d] - p[e], vy = p[d + 1] - p[e + 1], vz = p[d + 2] - p[e + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (let k = 0; k < sides; k++) { const o = faces[f + k] * 3; n[o] += x; n[o + 1] += y; n[o + 2] += z }
  }
  for (let o = 0; o < n.length; o += 3) { const l = Math.hypot(n[o], n[o + 1], n[o + 2]) || 1; n[o] /= l; n[o + 1] /= l; n[o + 2] /= l }
  return n
}
// Nine numbers to a corner: along its surface to the first one next to it, across that, and out of it.
function frames(m: Part, p: Float64Array): Float64Array {
  const n = normals(p, m.quads, 4), out = new Float64Array(m.n * 9)
  for (let i = 0; i < m.n; i++) {
    const o = i * 3, q = m.near[m.from[i]] * 3, nx = n[o], ny = n[o + 1], nz = n[o + 2]
    let x = p[q] - p[o], y = p[q + 1] - p[o + 1], z = p[q + 2] - p[o + 2]
    const d = x * nx + y * ny + z * nz; x -= nx * d; y -= ny * d; z -= nz * d
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l
    out.set([x, y, z, ny * z - nz * y, nz * x - nx * z, nx * y - ny * x, nx, ny, nz], i * 9)
  }
  return out
}

// --- the bones, placed
type M3 = [V3, V3, V3] // its columns
const mul = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]]
const over = (a: M3, b: M3): M3 => [mul(a, b[0]), mul(a, b[1]), mul(a, b[2])]
const square = (v: V3, n: V3) => V.norm(V.sub(v, V.mul(n, V.dot(v, n)))) // what of v is square to n
const frame = (axis: V3, ref: V3): M3 => { const a = V.norm(axis), r = square(ref, a); return [r, V.cross(a, r), a] }
const turn = (from: M3, to: M3): M3 => over(to, [[from[0][0], from[1][0], from[2][0]], [from[0][1], from[1][1], from[2][1]], [from[0][2], from[1][2], from[2][2]]])
const spin = (axis: V3, a: number, v: V3): V3 => { const c = Math.cos(a), s = Math.sin(a); return V.add(V.add(V.mul(v, c), V.mul(V.cross(axis, v), s)), V.mul(axis, V.dot(axis, v) * (1 - c))) }
const spun = (axis: V3, a: number, m: M3) => m.map(c => spin(axis, a, c)) as M3
const ONE: M3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const swing = (from: V3, to: V3): M3 => { const a = V.norm(from), b = V.norm(to), x = V.cross(a, b), l = V.len(x); return l < 1e-6 ? ONE : spun(V.mul(x, 1 / l), Math.atan2(l, V.dot(a, b)), ONE) }
const about = (axis: V3, a: V3, b: V3) => { const p = square(a, axis), q = square(b, axis); return Math.atan2(V.dot(V.cross(p, q), axis), V.dot(p, q)) }
const mean = (a: V3, b: V3) => V.mix(a, b, 0.5)

// R: how it is turned from rest; long: how much longer than made, along axis; twist: turned round itself besides, from nothing at its start to all of it at its end.
interface Bone { at: V3; from: V3; R: M3; axis: V3; long: number; len: number; twist: number }
// feet: where the sole is under the ankle; sides: which of the body's own sides the Figure's first and second hand and foot are.
export interface Held { bones: Bone[]; feet: { at: V3; toes: V3; top: V3 }[]; sides: ['_l' | '_r', '_l' | '_r'] }
const LIMB: Record<string, string> = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' }

export function hold(o: Figure): Held {
  const { names, J, T } = figureBody(), up: V3 = [0, 0, 1], wide = o.wide ?? ([1, 0, 0] as V3), front: V3 = o.front ?? [0, o.face, 0]
  const to = (p: V3, ...by: [V3, number][]) => by.reduce((q, [d, n]) => V.add(q, V.mul(d, n)), p)
  const bones: Record<string, Bone> = {}, feet: Held['feet'] = []
  // A Figure's `wide` runs from its first hand to its second, to either side of it: the body's own way is the one that has its chest in front.
  const swapped = V.dot(V.cross(up, wide), front) < 0, right = swapped ? V.mul(wide, -1) : wide, sides: Held['sides'] = swapped ? ['_r', '_l'] : ['_l', '_r']
  const set = (b: string, at: V3, R: M3, axis: V3 = [0, 1, 0], long = 1, twist = 0) => { bones[b] = { at, from: J[b], R, axis, long, len: 1, twist } }
  // The trunk: as long as from hip to neck, turned from the hips (they tip less) to the shoulders.
  const level = V.norm([right[0], right[1], right[2] * 0.3]), spine = V.norm(V.sub(o.neck, o.hip)), hip0 = mean(J.thigh_l, J.thigh_r), neck0 = J.neck_01, long0 = V.len(V.sub(neck0, hip0)), spine0 = V.norm(V.sub(neck0, hip0)), rest = frame(spine0, [-1, 0, 0])
  const tall = V.len(V.sub(o.neck, o.hip)) / long0, trunk = (k: number) => turn(rest, frame(spine, V.norm(V.mix(level, right, k))))
  const inTrunk = (p: V3) => { const d = V.sub(p, hip0), a = V.dot(d, spine0); return to(o.hip, [spine, a * tall], [mul(trunk(ease(a / long0)), V.sub(d, V.mul(spine0, a))), SIZE]) }
  for (const [b, k] of [['Root', 0], ['pelvis', 0], ['spine_01', 0.25], ['spine_02', 0.6], ['spine_03', 1]] as const) set(b, inTrunk(J[b]), trunk(k), spine0, tall / SIZE)
  // The head is level and looks where the body faces.
  const look = frame(to(up, [spine, 0.25]), square(V.cross(front, up), up)), chest = frame(spine, right), neck = inTrunk(neck0), nape = V.norm(to(V.mul(look[2], 0.6), [chest[2], 0.5], [front, 0.12]))
  set('neck_01', neck, turn(frame(V.sub(J.head, neck0), [-1, 0, 0]), frame(nape, V.add(look[0], chest[0]))))
  set('head', to(neck, [nape, V.len(V.sub(J.head, neck0)) * SIZE]), turn(frame([0, 1, 0], [-1, 0, 0]), look))
  for (const i of [0, 1] as const) {
    const q = sides[i], s = i ? 1 : -1, h = o.hands[i], C = bones.spine_03.R
    // An arm that goes up takes its shoulder along, and so does one that reaches far.
    const u0 = V.sub(J['lowerarm' + q], J['upperarm' + q]), f0 = V.sub(J['hand' + q], J['lowerarm' + q]), l1 = V.len(u0) * SIZE, l2 = V.len(f0) * SIZE
    const sh0 = inTrunk(J['upperarm' + q]), collar = inTrunk(J['clavicle' + q]), raised = ease((V.dot(V.norm(V.sub(h, sh0)), spine) + 0.25) / 1.1), sh1 = to(sh0, [spine, 0.045 * raised], [wide, -s * 0.022 * raised])
    const sh = to(sh1, [V.norm(V.sub(h, sh1)), Math.max(0, Math.min(0.05, V.len(V.sub(h, sh1)) - l1 - l2))]), c0 = V.sub(J['upperarm' + q], J['clavicle' + q])
    const clav = over(swing(mul(C, c0), V.sub(sh, collar)), C)
    set('clavicle' + q, collar, clav, V.norm(c0), V.len(V.sub(sh, collar)) / V.len(c0) / SIZE)
    // arm: given for who holds it straight.
    const far = V.len(V.sub(h, sh)), k = o.arm && o.arm[i] < V.len(V.sub(h, to(o.neck, [wide, s * 0.18], [up, -0.05]))) * 1.01 ? Math.max(0.84, Math.min(1.16, far * 1.002 / (l1 + l2))) : Math.max(1, Math.min(1.16, far * 1.002 / (l1 + l2)))
    const pole: V3 = o.elbow ? o.elbow[i] : to(V.mul(wide, s * 0.8), [front, -0.2], [up, -0.35]), el = joint(sh, h, l1 * k, l2 * k, pole), ax = V.norm(V.sub(el, sh)), fx = V.norm(V.sub(h, el))
    // The upper arm turns its elbow to where that bends, the more surely the more it does.
    const A = over(swing(mul(clav, u0), ax), clav), bend = V.sub(el, V.mix(sh, h, 0.5)), want = V.mix(square(pole, ax), V.len(bend) > 1e-6 ? V.norm(bend) : pole, ease(V.len(bend) / 0.05)), tw = about(ax, mul(A, square([0, 0, -1], V.norm(u0))), want)
    set('upperarm' + q, sh, A, V.norm(u0), k, tw)
    const d = V.norm(o.reach ? o.reach[i] : V.sub(h, el)), across = V.norm(o.palm ? o.palm[i] : V.mul(wide, -s)), d0 = V.sub(J['middle_01' + q], J['hand' + q]), across0 = V.sub(J['index_01' + q], J['pinky_01' + q])
    const A1 = spun(ax, tw, A), B = over(swing(mul(A1, f0), fx), A1), hand = turn(frame(d0, across0), frame(d, across))
    set('lowerarm' + q, el, B, V.norm(f0), k, about(fx, mul(B, across0), across))
    set('hand' + q, h, hand)
    // Hands held up are open, their fingers spread and nearly straight; others are at ease.
    const open = ease((d[2] - 0.1) / 0.5), flat = V.norm(V.cross(mul(hand, d0), mul(hand, across0))), hinge0 = V.norm(across0)
    for (const [n, f] of ['thumb', 'index', 'middle', 'ring', 'pinky'].entries()) {
      let R = n ? spun(flat, (2.3 - n) * 0.09 * open * (q === '_r' ? -1 : 1), hand) : hand, at = to(h, [mul(hand, V.sub(J[f + '_01' + q], J['hand' + q])), SIZE])
      for (const m of ['_01', '_02', '_03']) {
        const next = m === '_03' ? T[f + m + q] : J[f + (m === '_01' ? '_02' : '_03') + q], bone = V.sub(next, J[f + m + q])
        if (n && open) { const hinge = mul(R, hinge0), way = V.norm(mul(R, bone)); R = spun(hinge, Math.asin(Math.max(-1, Math.min(1, V.dot(way, flat)))) * (V.dot(V.cross(hinge, way), flat) > 0 ? -0.6 : 0.6) * open, R) }
        set(f + m + q, at, R)
        at = to(at, [mul(R, bone), SIZE])
      }
    }
    // The leg. In the air the foot hangs, its toes down.
    const t0 = V.sub(J['calf' + q], J['thigh' + q]), s0 = V.sub(J['foot' + q], J['calf' + q]), n1 = V.len(t0) * SIZE, n2 = V.len(s0) * SIZE, foot = o.feet[i], ankle = to(foot, [up, 0.085]), hip = inTrunk(J['thigh' + q]), pelvis = bones.pelvis.R
    const g = Math.max(1, V.len(V.sub(ankle, hip)) / (n1 + n2 - 0.004)), knee = joint(hip, ankle, n1 * g, n2 * g, to(front, [wide, s * 0.12])), tx = V.norm(V.sub(knee, hip)), Th = over(swing(mul(pelvis, t0), tx), pelvis), out = V.sub(knee, V.mix(hip, ankle, 0.5))
    const kn = about(tx, mul(Th, square([0, 0, 1], V.norm(t0))), V.mix(front, V.len(out) > 1e-6 ? V.norm(out) : front, ease(V.len(out) / 0.06))), K0 = spun(tx, kn, Th)
    set('thigh' + q, hip, Th, V.norm(t0), g, kn)
    set('calf' + q, knee, over(swing(mul(K0, s0), V.sub(ankle, knee)), K0), V.norm(s0), g)
    const hang = Math.max(0, Math.min(1, (o.air ?? foot[2]) / 0.3)) * 0.85, toes = to(V.mul(front, Math.cos(hang)), [up, -Math.sin(hang)]), top = to(V.mul(up, Math.cos(hang)), [front, Math.sin(hang)]), F = turn(frame([0, 0, 1], [0, 1, 0]), frame(toes, top))
    set('foot' + q, ankle, F); set('ball' + q, to(ankle, [mul(F, V.sub(J['ball' + q], J['foot' + q])), SIZE]), F)
    feet.push({ at: to(ankle, [top, -0.085]), toes, top })
  }
  for (const [b, x] of Object.entries(bones)) { const kid = LIMB[b.slice(0, -2)]; if (kid) x.len = V.len(V.sub(J[kid + b.slice(-2)], J[b])) }
  return { bones: names.map(n => bones[n] ?? bones.pelvis), feet, sides }
}

// A part carried along by the bones. Where it bends it is smoothed, and its own small shapes are put back after, so that no joint caves in or tears.
export function carried(m: Part, { bones }: Held): Float64Array {
  // Each bone as twelve numbers: where a corner goes before its bone's own twist.
  const M = bones.map(({ at, from, R, axis, long }) => {
    const c = ONE.map(e => V.mul(mul(R, V.add(e, V.mul(axis, V.dot(e, axis) * (long - 1)))), SIZE)) as M3
    return [...c[0], ...c[1], ...c[2], ...V.sub(at, mul(c, from))]
  }), ways = bones.map(b => V.norm(mul(b.R, b.axis)))
  const p = new Float64Array(m.n * 3)
  for (let i = 0; i < m.n; i++) {
    const x = m.rest[i * 3], y = m.rest[i * 3 + 1], z = m.rest[i * 3 + 2]
    let X = 0, Y = 0, Z = 0
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = m.weight[k]; if (!w) continue
      const b = bones[m.bone[k]], t = M[m.bone[k]]
      let u = t[0] * x + t[3] * y + t[6] * z + t[9], v = t[1] * x + t[4] * y + t[7] * z + t[10], q = t[2] * x + t[5] * y + t[8] * z + t[11]
      if (b.twist) {
        const along = ((x - b.from[0]) * b.axis[0] + (y - b.from[1]) * b.axis[1] + (z - b.from[2]) * b.axis[2]) / b.len, a = b.twist * ease(along * 0.9 + 0.05)
        const [ax, ay, az] = ways[m.bone[k]], dx = u - b.at[0], dy = v - b.at[1], dz = q - b.at[2], c = Math.cos(a), s = Math.sin(a), d = (ax * dx + ay * dy + az * dz) * (1 - c)
        u = b.at[0] + dx * c + (ay * dz - az * dy) * s + ax * d; v = b.at[1] + dy * c + (az * dx - ax * dz) * s + ay * d; q = b.at[2] + dz * c + (ax * dy - ay * dx) * s + az * d
      }
      X += u * w; Y += v * w; Z += q * w
    }
    p[i * 3] = X; p[i * 3 + 1] = Y; p[i * 3 + 2] = Z
  }
  const soft = relax(m, p, MUSH), fr = frames(m, soft)
  for (let i = 0; i < m.n; i++) for (let c = 0; c < 3; c++) soft[i * 3 + c] += fr[i * 9 + c] * m.own[i * 3] + fr[i * 9 + 3 + c] * m.own[i * 3 + 1] + fr[i * 9 + 6 + c] * m.own[i * 3 + 2]
  return soft
}
export const faceWay = ({ bones }: Held, v: V3): V3 => mul(bones[figureBody().names.indexOf('head')].R, v)
