// 打つ瞬間の目線 (チーム専用): a figure as triangles: skin, shirt, shorts, hair, knee pads, socks and shoes on the body of eyeFigure.ts.
// Plain on purpose: a mannequin's face, nobody in particular.
import { ease, V, type V3 } from './eyeCam.ts'
import { carried, faceWay, figureBody, hold, normals, relax, SIZE, type Held, type Part, type PartName } from './eyeFigure.ts'
import { colour } from './eyeMesh.ts'
import { shoeOf } from './eyeShoe.ts'
import type { Figure } from './eyeShot.ts'

export interface Solid { v: Float32Array; i: Uint32Array; own?: Int16Array } // ten numbers to a corner, as a Mesh has; the last: how open it lies (0..1), and 2 more for skin, 4 for what shines, 6 for hair. own: see `places`

const SKIN = '#D29A76', HAIR = '#1D1815', PAD = '#1A1B1F', SOCK = '#EEEFED'
// slack: how little the cloth follows the body; fold: how deep its folds are, metres, and wave how many; hem: sewn double this far up.
const CLOTH = {
  shirt: { slack: 60, fold: 0.0085, wave: 19, hem: 0.02, fine: 2 }, shorts: { slack: 14, fold: 0.006, wave: 21, hem: 0.02, fine: 2 },
  pads: { slack: 3, fold: 0, wave: 0, hem: 0, fine: 1 }, socks: { slack: 3, fold: 0.0008, wave: 40, hem: 0, fine: 1 }, hair: { slack: 5, fold: 0.0022, wave: 120, hem: 0, fine: 1 },
} as const
const WORN = Object.keys(CLOTH) as (keyof typeof CLOTH)[]

// --- a part made finer: every quad in four, rounded (Catmull-Clark), and cut along the cloth's edge. All of that is the same for every pose, so each
// corner is kept as so much of this and that corner of the part.
interface Fine {
  n: number; from: Uint32Array; of: Uint16Array; much: Float32Array; tris: Uint32Array
  keep: Float32Array; fold: Float32Array; arm: Float32Array // arm: 1 on the left one's, 2 on the right one's
  rim: Uint32Array; rimTris: Uint32Array // the edge turned in: the corners along it, and the strip (even: the edge, odd: inside)
}
type Mix = Map<number, number>
const mixed = (l: [Mix, number][]): Mix => { const m: Mix = new Map(); for (const [x, k] of l) for (const [i, w] of x) m.set(i, (m.get(i) ?? 0) + w * k); return m }
function finer(at: Mix[], quads: number[][]): { at: Mix[]; quads: number[][] } {
  const out = [...at], edges = new Map<number, { at: number; mids: number[]; ends: [number, number] }>(), mids = quads.map(q => out.push(mixed(q.map(i => [at[i], 0.25]))) - 1), key = (a: number, b: number) => Math.min(a, b) * 65536 + Math.max(a, b)
  quads.forEach((q, n) => q.forEach((a, k) => { const b = q[(k + 1) % 4], e = edges.get(key(a, b)); if (e) e.mids.push(mids[n]); else edges.set(key(a, b), { at: 0, mids: [mids[n]], ends: [a, b] }) }))
  const by = at.map(() => ({ mids: [] as number[], next: [] as number[], rim: [] as number[] }))
  for (const e of edges.values()) {
    const [a, b] = e.ends, two = e.mids.length === 2
    e.at = out.push(mixed(two ? [[at[a], 0.25], [at[b], 0.25], [out[e.mids[0]], 0.25], [out[e.mids[1]], 0.25]] : [[at[a], 0.5], [at[b], 0.5]])) - 1
    for (const [i, j] of [[a, b], [b, a]]) { by[i].next.push(j); if (!two) by[i].rim.push(j) }
  }
  quads.forEach((q, n) => q.forEach(i => by[i].mids.push(mids[n])))
  by.forEach(({ mids: m, next, rim }, i) => {
    const n = m.length
    if (rim.length === 2) out[i] = mixed([[at[i], 0.75], [at[rim[0]], 0.125], [at[rim[1]], 0.125]])
    else if (n && !rim.length) out[i] = mixed([[at[i], (n - 3) / n + 1 / n], ...m.map((j): [Mix, number] => [out[j], 1 / n / n]), ...next.map((j): [Mix, number] => [at[j], 1 / n / n])])
  })
  const mid = (a: number, b: number) => edges.get(key(a, b))!.at
  return { at: out, quads: quads.flatMap((q, n) => q.map((a, k) => [a, mid(a, q[(k + 1) % 4]), mids[n], mid(q[(k + 3) % 4], a)])) }
}

// Folds: long and shallow, running more down than across.
const ripple = (x: number, y: number, z: number, wave: number) => {
  const u = x * wave + Math.sin(y * wave * 0.45 + z * 5) * 1.3, q = z * wave + Math.sin(y * wave * 0.38 + x * 6) * 1.2
  return Math.abs(Math.sin(u * 0.62 + 1.7 * Math.sin(q * 0.5) + y * wave * 0.3)) * 1.3 - 0.8 + Math.sin(q * 1.3 + y * wave * 0.5) * 0.4
}

const fines = new Map<string, Fine>()
function fine(name: PartName, times: number): Fine {
  const key = `${name}/${times}`, had = fines.get(key)
  if (had) return had
  const { names, J, parts } = figureBody(), m = parts[name], cloth = name === 'skin' ? null : CLOTH[name], hipY = J.thigh_l[1]
  let s = { at: Array.from({ length: m.n }, (_, i): Mix => new Map([[i, 1]])), quads: Array.from({ length: m.shown }, (_, f) => [...m.quads.subarray(f * 4, f * 4 + 4)]) }
  for (let t = 0; t < times; t++) s = finer(s.at, s.quads)
  const read = (x: Mix, v: (i: number) => number) => { let sum = 0; for (const [i, w] of x) sum += v(i) * w; return sum }
  // Cut where `keep` falls under 0.
  const at = s.at, keep = at.map(x => (cloth ? read(x, i => m.keep[i]) : 1)), tris: number[][] = [], cuts = new Map<string, number>()
  const between = (a: number, b: number) => { const k = a < b ? `${a}/${b}` : `${b}/${a}`; let n = cuts.get(k); if (n === undefined) { const t = keep[a] / (keep[a] - keep[b]); n = at.push(mixed([[at[a], 1 - t], [at[b], t]])) - 1; keep.push(0); cuts.set(k, n) } return n }
  for (const q of s.quads) for (const t of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
    const inn = t.map(i => keep[i] > 0), n = inn.filter(Boolean).length
    if (n === 3) tris.push(t)
    if (!n || n === 3) continue
    const k = inn.indexOf(n === 1), [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], ab = between(a, b), ac = between(a, c)
    if (n === 1) tris.push([a, ab, ac]); else tris.push([ab, b, c], [ab, c, ac])
  }
  // Only the corners still in use.
  const now = new Map<number, number>(), used: number[] = [], own = (i: number) => { let n = now.get(i); if (n === undefined) { n = used.length; now.set(i, n); used.push(i) } return n }
  const list = tris.map(t => t.map(own)), open = new Map<string, [number, number]>(), rims = new Map<number, number>(), strip: number[] = []
  if (cloth) for (const t of list) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], e = a < b ? `${a}/${b}` : `${b}/${a}`; if (open.has(e)) open.delete(e); else open.set(e, [a, b]) }
  const rim = (i: number) => { let n = rims.get(i); if (n === undefined) { n = rims.size; rims.set(i, n) } return n * 2 }
  for (const [a, b] of open.values()) { const p = rim(a), q = rim(b); strip.push(q, p, p + 1, q, p + 1, q + 1) }
  const from = new Uint32Array(used.length + 1), of: number[] = [], much: number[] = []
  used.forEach((i, n) => { for (const [j, w] of at[i]) { of.push(j); much.push(w) } from[n + 1] = of.length })
  const limb = (side: string) => { const on = names.map(b => b.endsWith(side) && /arm|hand|thumb|index|middle|ring|pinky/.test(b)); return (i: number) => { let w = 0; for (let k = i * 4; k < i * 4 + 4; k++) if (on[m.bone[k]]) w += m.weight[k]; return w } }, left = limb('_l'), right = limb('_r')
  const made: Fine = {
    n: used.length, from, of: Uint16Array.from(of), much: Float32Array.from(much), tris: Uint32Array.from(list.flat()), keep: Float32Array.from(used, i => keep[i]),
    fold: Float32Array.from(used, i => {
      if (!cloth?.fold) return 0
      const [x, y, z] = [0, 1, 2].map(c => read(at[i], j => m.rest[j * 3 + c])), h = y - hipY
      return cloth.fold * (ripple(x, h, z, cloth.wave) + 0.3 * ripple(z + 0.3, h, x, cloth.wave * 2.1)) * (name === 'shirt' ? 1 - 0.5 * ease((h - 0.3) / 0.12) : 1)
    }),
    arm: Float32Array.from(used, i => (read(at[i], left) > 0.5 ? 1 : read(at[i], right) > 0.5 ? 2 : 0)), rim: Uint32Array.from(rims.keys()), rimTris: Uint32Array.from(strip),
  }
  fines.set(key, made)
  return made
}
// What the corners of a part have, for the finer ones.
function spread(f: Fine, v: ArrayLike<number>, size: number): Float64Array {
  const out = new Float64Array(f.n * size)
  for (let i = 0; i < f.n; i++) for (let k = f.from[i]; k < f.from[i + 1]; k++) { const w = f.much[k], j = f.of[k] * size, o = i * size; for (let c = 0; c < size; c++) out[o + c] += v[j + c] * w }
  return out
}

// --- one pose: every part's corners, and how open each lies
interface Dressed { held: Held; at: Record<PartName, Float64Array>; open?: Record<PartName, Float64Array> }
const worn = new WeakMap<Figure, Dressed>(), sleeves = new WeakMap<Figure, Dressed>()

// Cloth hangs from where it touches: smoother than the body under it, but never under its skin.
function hung(m: Part, body: Float64Array, slack: number): Float64Array {
  const out = relax(m, body, slack), n = normals(relax(m, body, Math.min(8, slack)), m.quads, 4)
  for (let o = 0, i = 0; i < m.n; i++, o += 3) {
    const d = m.off[i] - (out[o] - body[o]) * n[o] - (out[o + 1] - body[o + 1]) * n[o + 1] - (out[o + 2] - body[o + 2]) * n[o + 2]
    if (d > 0) for (let c = 0; c < 3; c++) out[o + c] += n[o + c] * d
  }
  return relax(m, out, 3, 0.4)
}
// The shirt goes over the shorts.
function over(m: Part, p: Float64Array, under: Part, q: Float64Array, below: number): void {
  const n = normals(q, under.quads, 4), GAP = 0.011
  for (let i = 0; i < m.n; i++) {
    if (m.rest[i * 3 + 1] > below) continue
    let near = 0.01, at = -1
    for (let j = 0; j < under.n; j++) { const d = (p[i * 3] - q[j * 3]) ** 2 + (p[i * 3 + 1] - q[j * 3 + 1]) ** 2 + (p[i * 3 + 2] - q[j * 3 + 2]) ** 2; if (d < near) { near = d; at = j } }
    if (at < 0) continue
    let d = GAP
    for (let c = 0; c < 3; c++) d -= (p[i * 3 + c] - q[at * 3 + c]) * n[at * 3 + c]
    if (d > 0) for (let c = 0; c < 3; c++) p[i * 3 + c] += n[at * 3 + c] * d
  }
}

// How much of the light gets to each corner: less the closer something else is, looked for a little way off the surface.
const CELL = 0.03, REACH = [[0.035, 0.7], [0.09, 0.75]] as const
function opened(list: { m: Part; p: Float64Array; solid: (i: number) => boolean; seen?: (i: number) => boolean }[]): Float64Array[] {
  let count = 0
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const { m, p } of list) { count += m.n; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]) } }
  const size = lo.map((c, i) => Math.ceil((hi[i] - c) / CELL) + 1), first = new Int32Array(size[0] * size[1] * size[2]).fill(-1), next = new Int32Array(count), at = new Float64Array(count * 3)
  let n = 0
  for (const { m, p, solid } of list) for (let i = 0; i < m.n; i++) {
    if (!solid(i)) continue
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], c = (Math.floor((z - lo[2]) / CELL) * size[1] + Math.floor((y - lo[1]) / CELL)) * size[0] + Math.floor((x - lo[0]) / CELL)
    at[n * 3] = x; at[n * 3 + 1] = y; at[n * 3 + 2] = z; next[n] = first[c]; first[c] = n++
  }
  const nearest = (x: number, y: number, z: number, r: number) => {
    let best = r * r
    const X = x - lo[0], Y = y - lo[1], Z = z - lo[2], [nx, ny, nz] = size
    for (let c = Math.max(0, Math.floor((Z - r) / CELL)); c <= Math.min(nz - 1, Math.floor((Z + r) / CELL)); c++) {
      const dz = Math.max(0, c * CELL - Z, Z - (c + 1) * CELL)
      for (let b = Math.max(0, Math.floor((Y - r) / CELL)); b <= Math.min(ny - 1, Math.floor((Y + r) / CELL)); b++) {
        const dy = Math.max(0, b * CELL - Y, Y - (b + 1) * CELL), far = dz * dz + dy * dy
        if (far >= best) continue
        for (let a = Math.max(0, Math.floor((X - r) / CELL)); a <= Math.min(nx - 1, Math.floor((X + r) / CELL)); a++) {
          const dx = Math.max(0, a * CELL - X, X - (a + 1) * CELL)
          if (far + dx * dx >= best) continue
          for (let j = first[(c * ny + b) * nx + a]; j >= 0; j = next[j]) { const d = (at[j * 3] - x) ** 2 + (at[j * 3 + 1] - y) ** 2 + (at[j * 3 + 2] - z) ** 2; if (d < best) best = d }
        }
      }
    }
    return Math.sqrt(best)
  }
  return list.map(({ m, p, solid, seen }) => {
    const nn = normals(p, m.quads, 4), out = new Float64Array(m.n).fill(1)
    for (let i = 0; i < m.n; i++) {
      if (!solid(i) || (seen && !seen(i))) continue
      let shut = 0
      for (const [r, w] of REACH) shut += w * Math.max(0, 1 - 1.08 * nearest(p[i * 3] + nn[i * 3] * r, p[i * 3 + 1] + nn[i * 3 + 1] * r, p[i * 3 + 2] + nn[i * 3 + 2] * r, r) / r)
      out[i] = Math.max(0.12, 1 - shut * 0.75)
    }
    return relax(m, Float64Array.from({ length: m.n * 3 }, (_, i) => out[Math.floor(i / 3)]), 1).filter((_, i) => i % 3 === 0)
  })
}

// arms: nothing but the skin and the shirt, for someone who sees only their own arms.
function dress(f: Figure, arms = false): Dressed {
  const had = worn.get(f) ?? (arms ? sleeves.get(f) : undefined)
  if (had) return had
  const { parts, J } = figureBody(), held = hold(f), at = { skin: carried(parts.skin, held) } as Dressed['at']
  for (const name of arms ? (['shirt'] as const) : WORN) at[name] = hung(parts[name], carried(parts[name], held), CLOTH[name].slack)
  const low = J.thigh_l[1] + 0.13
  if (!arms) for (const times of [4, 1]) {
    over(parts.shirt, at.shirt, parts.shorts, at.shorts, low)
    const soft = relax(parts.shirt, at.shirt, times)
    for (let i = 0; i < soft.length; i++) if (parts.shirt.rest[i - i % 3 + 1] < low) at.shirt[i] = soft[i]
  }
  const made: Dressed = { held, at }
  ;(arms ? sleeves : worn).set(f, made)
  return made
}
// How open each corner lies. rough: for one of many poses in a preview, as it was for the first one with its arms alike (finding it is most of the work).
const alike = new Map<string, Record<PartName, Float64Array>>()
function light(f: Figure, d: Dressed, arms: boolean, rough: boolean): Record<PartName, Float64Array> {
  const key = `${arms}/${f.hands.map(h => h[2] > f.neck[2])}`, had = d.open ?? (rough ? alike.get(key) : undefined)
  if (had) return had
  const { parts, names } = figureBody(), skin = parts.skin, shown = new Uint8Array(skin.n); for (let i = 0; i < skin.shown * 4; i++) shown[skin.quads[i]] = 1
  const limb = names.map(b => /arm|hand|thumb|index|middle|ring|pinky/.test(b)), onArm = (m: Part) => (i: number) => { for (let k = i * 4; k < i * 4 + 4; k++) if (limb[m.bone[k]] && m.weight[k] > 0.1) return true; return false }
  const list = (Object.keys(d.at) as PartName[]), open = opened(list.map(name => ({ m: parts[name], p: d.at[name], solid: name === 'skin' ? i => !!shown[i] : i => parts[name].keep[i] > -0.012, ...(arms ? { seen: onArm(parts[name]) } : {}) })))
  const made = Object.fromEntries(list.map((name, i) => [name, open[i]])) as Record<PartName, Float64Array>
  if (rough) alike.set(key, made); else d.open = made
  return made
}

// Where each corner is on the body at rest (half metres) and how far from the cloth's edge (tenths), four to a corner, its rim's after them: the
// same in every pose, so what the drawing puts on the cloth and the skin goes along with them.
const placed = new Map<string, Int16Array>()
function places(name: PartName, times: number): Int16Array {
  const key = `${name}/${times}`, had = placed.get(key)
  if (had) return had
  const f = fine(name, times), at = spread(f, figureBody().parts[name].rest, 3), out = new Int16Array((f.n + f.rim.length * 2) * 4), whole = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)
  const set = (to: number, i: number, off: number) => { for (let c = 0; c < 3; c++) out[to * 4 + c] = whole(at[i * 3 + c] * SIZE / 2); out[to * 4 + 3] = whole(off * 10) }
  for (let i = 0; i < f.n; i++) set(i, i, name === 'skin' ? 0.1 : f.keep[i])
  f.rim.forEach((i, r) => { set(f.n + r * 2, i, 0); set(f.n + r * 2 + 1, i, 0) })
  placed.set(key, out)
  return out
}

// The finer surface of one part in that pose.
function surface(name: PartName, d: Dressed, times: number): { f: Fine; p: Float64Array; n: Float64Array } {
  const f = fine(name, times), p = spread(f, d.at[name], 3)
  let n: Float64Array
  if (name === 'skin') n = normals(p, f.tris, 3)
  else {
    // At an edge the cut leaves slivers, which say nothing of which way the cloth looks: there as the cloth does before it is cut.
    const way = spread(f, normals(d.at[name], figureBody().parts[name].quads, 4), 3)
    for (let o = 0; o < way.length; o += 3) { const l = Math.hypot(way[o], way[o + 1], way[o + 2]) || 1; for (let c = 0; c < 3; c++) { way[o + c] /= l; p[o + c] += way[o + c] * f.fold[o / 3] } }
    n = normals(p, f.tris, 3)
    for (const i of f.rim) for (let c = 0; c < 3; c++) n[i * 3 + c] = way[i * 3 + c]
  }
  const { face } = figureBody().parts[name]
  if (face) { // the face is shaded as the one smooth sheet it was made from
    const k = spread(f, face, 4)
    for (let i = 0; i < f.n; i++) {
      const w = k[i * 4]; if (w < 0.01) continue
      const a = faceWay(d.held, V.norm([k[i * 4 + 1], k[i * 4 + 2], k[i * 4 + 3]])), g = V.norm([0, 1, 2].map(c => n[i * 3 + c] * (1 - w) + a[c] * w) as V3)
      n.set(g, i * 3)
    }
  }
  return { f, p, n }
}

// cell: how fine, in metres. only: just this arm (0 or 1), as its owner sees it.
export function solid(o: Figure, cell: number, only?: 0 | 1): Solid {
  const arms = only !== undefined, d = dress(o, arms), open = light(o, d, arms, cell >= 0.03), rough = cell > 0.03, close = cell < 0.016, bits: Solid[] = []
  const add = (name: PartName, paint: string, kind: number) => {
    const times = rough ? (name === 'skin' ? 0 : 1) : name === 'skin' ? (close ? 1 : 0) : close ? CLOTH[name].fine : 1, { f, p, n } = surface(name, d, times), lit = spread(f, open[name], 1), k = colour(paint), hem = name === 'skin' ? 0 : CLOTH[name].hem
    const out = new Float32Array((f.n + f.rim.length * 2) * 10)
    for (let i = 0; i < f.n; i++) { const t = f.keep[i] < hem ? 0.86 : 1, q = i * 10; for (let c = 0; c < 3; c++) { out[q + c] = p[i * 3 + c]; out[q + 3 + c] = n[i * 3 + c]; out[q + 6 + c] = k[c] * t } out[q + 9] = Math.max(0.12, Math.min(1, lit[i])) * 0.99 + kind * 2 }
    f.rim.forEach((i, r) => { for (const inn of [0, 1]) { const q = (f.n + r * 2 + inn) * 10; for (let c = 0; c < 3; c++) { out[q + c] = p[i * 3 + c] - n[i * 3 + c] * 0.011 * inn; out[q + 3 + c] = n[i * 3 + c]; out[q + 6 + c] = k[c] * 0.55 } out[q + 9] = 0.6 + kind * 2 } })
    let list = [f.tris, f.rimTris.map(i => i + f.n)]
    if (only !== undefined) { const on = (i: number) => f.arm[i < f.n ? i : f.rim[(i - f.n) >> 1]] === (d.held.sides[only] === '_l' ? 1 : 2); list = list.map(l => { const some: number[] = []; for (let t = 0; t < l.length; t += 3) if (on(l[t]) && on(l[t + 1]) && on(l[t + 2])) some.push(l[t], l[t + 1], l[t + 2]); return Uint32Array.from(some) }) }
    const i = new Uint32Array(list[0].length + list[1].length); i.set(list[0]); i.set(list[1], list[0].length)
    const own = places(name, times)
    bits.push(only === undefined ? { v: out, i, own } : packed(out, i, own))
  }
  add('skin', SKIN, 1); add('shirt', o.shirt, 0)
  if (only === undefined) {
    add('shorts', o.shorts, 0); add('hair', HAIR, 3); add('pads', PAD, 0); add('socks', SOCK, 0)
    d.held.feet.forEach(({ at, toes, top }, i) => {
      const s = shoeOf(d.held.sides[i] === '_r' ? 1 : -1, close ? 0.009 : 0.014), x = V.cross(toes, top), w = s.v.slice()
      for (let q = 0; q < w.length; q += 10) for (const [b, from] of [[q, at], [q + 3, [0, 0, 0]]] as [number, V3][]) { const [a, c, e] = [w[b], w[b + 1], w[b + 2]]; for (let j = 0; j < 3; j++) w[b + j] = from[j] + x[j] * a + toes[j] * c + top[j] * e }
      bits.push({ v: w, i: s.i })
    })
  }
  const long = bits.reduce((a, b) => a + b.v.length, 0), all = { v: new Float32Array(long), i: new Uint32Array(bits.reduce((a, b) => a + b.i.length, 0)), own: new Int16Array(long / 10 * 4) }
  let a = 0, b = 0
  for (const s of bits) { all.v.set(s.v, a); if (s.own) all.own.set(s.own, a / 10 * 4); for (let k = 0; k < s.i.length; k++) all.i[b + k] = s.i[k] + a / 10; a += s.v.length; b += s.i.length }
  return all
}
// Only the corners its triangles use.
function packed(v: Float32Array, i: Uint32Array, from: Int16Array): Solid {
  const now = new Map<number, number>(), at = i.map(k => { let n = now.get(k); if (n === undefined) { n = now.size; now.set(k, n) } return n }), out = new Float32Array(now.size * 10), own = new Int16Array(now.size * 4)
  for (const [k, n] of now) { out.set(v.subarray(k * 10, k * 10 + 10), n * 10); own.set(from.subarray(k * 4, k * 4 + 4), n * 4) }
  return { v: out, i: at, own }
}

// A number printed on the shirt: the cell i of n in the numbers' picture; the corner's colour carries the place in it. It goes along with the cloth:
// each of its corners is a place on one of the shirt's triangles. An arm that goes up draws the cloth together, so how much of the cloth it takes is
// measured, for a number as wide and as high in every pose.
const GRID = 24, WIDE = 0.25
const prints = new Map<string, { t: number; w: V3 }[]>()
function print(back: boolean, top: number, low: number, sy: number): { t: number; w: V3 }[] {
  const key = `${back}/${top}/${low}/${sy}`, had = prints.get(key)
  if (had) return had
  const { parts, J } = figureBody(), f = fine('shirt', 2), p = spread(f, parts.shirt.rest, 3), hip = J.thigh_l[1], midY = J.neck_01[1] + (hip - J.neck_01[1]) * 0.34, side = back ? -1 : 1
  // The court is drawn with x to the right and y away from the hitter's end, a mirror of the body's own measure: so is the number.
  const dy = -WIDE / SIZE * sy / GRID, y0 = midY - dy * GRID / 2, made = Array.from({ length: (GRID + 1) ** 2 }, () => ({ t: 0, w: [1, 0, 0] as V3 })), z = new Float64Array(made.length).fill(-1e9)
  for (let t = 0; t < f.tris.length; t += 3) {
    const [a, b, c] = [f.tris[t] * 3, f.tris[t + 1] * 3, f.tris[t + 2] * 3], d = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a])
    if (Math.abs(d) < 1e-12) continue
    const rows = [a, b, c].map(q => (p[q + 1] - y0) / dy)
    for (let r = Math.max(0, Math.ceil(Math.min(...rows))); r <= Math.min(GRID, Math.floor(Math.max(...rows))); r++) for (let dx = -side * WIDE / SIZE * (top + (low - top) * r / GRID) / GRID, cols = [a, b, c].map(e => p[e] / dx + GRID / 2), q = Math.max(0, Math.ceil(Math.min(...cols))); q <= Math.min(GRID, Math.floor(Math.max(...cols))); q++) {
      const x = (q - GRID / 2) * dx, y = y0 + r * dy, k = r * (GRID + 1) + q
      const v = ((x - p[a]) * (p[c + 1] - p[a + 1]) - (y - p[a + 1]) * (p[c] - p[a])) / d, w = ((p[b] - p[a]) * (y - p[a + 1]) - (p[b + 1] - p[a + 1]) * (x - p[a])) / d, at = side * (p[a + 2] * (1 - v - w) + p[b + 2] * v + p[c + 2] * w)
      if (v >= 0 && w >= 0 && v + w <= 1 && at > z[k]) { z[k] = at; made[k] = { t, w: [1 - v - w, v, w] } }
    }
  }
  prints.set(key, made)
  return made
}
export function chestNumber(o: Figure, i: number, n: number, back = false): Solid {
  const { f, p, n: way } = surface('shirt', dress(o), 2), v: number[] = [], at: number[] = []
  const on = (m: Float64Array, { t, w }: { t: number; w: V3 }) => [0, 1, 2].map(a => w.reduce((s, x, j) => s + m[f.tris[t + j] * 3 + a] * x, 0)) as V3
  const flat = print(back, 1, 1, 1).map(q => on(p, q)), half = GRID / 2, far = (a: number, b: number) => V.len(V.sub(flat[a], flat[b])), fit = (long: number) => Math.round(Math.max(0.7, Math.min(1.5, WIDE / long)) * 20) / 20
  const last = GRID * (GRID + 1)
  print(back, fit(far(0, GRID)), fit(far(last, last + GRID)), fit(far(half, last + half))).forEach((q, k) => {
    const c = k % (GRID + 1), r = Math.floor(k / (GRID + 1)), g = V.norm(on(way, q))
    v.push(...V.add(on(p, q), V.mul(g, 0.0045)), ...g, (i + c / GRID) / n, r / GRID, 1, 1)
    if (r < GRID && c < GRID) at.push(k, k + 1, k + GRID + 2, k, k + GRID + 2, k + GRID + 1)
  })
  return { v: new Float32Array(v), i: new Uint32Array(at) }
}
