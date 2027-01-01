// Makes src/internal/eyeFigure.bin, the players of the eye views (src/internal/eyeFigure.ts), out of the MakeHuman
// project's body. Its assets are CC0 (public domain); none of its program is used here.
//   node scripts/eye-figure.mjs <folder with the files named below> [where to write it]
// The files: https://github.com/makehumancommunity/mpfb2 (commit 113dd36d), from src/mpfb/data.
// What comes out is no whole body: only the skin that shows, its face smoothed plain, and the clothes, cut out of the
// suit that comes with the body. Each part: corners, which bones carry them, quads, and how the cloth lies.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const [dir, out = 'src/internal/eyeFigure.bin'] = process.argv.slice(2)
if (!dir) { console.error('node scripts/eye-figure.mjs <folder with the MakeHuman files>'); process.exit(1) }
const text = f => readFileSync(join(dir, f), 'utf8'), json = f => JSON.parse(text(f))

// A young man, tall and trained: how much of each shape.
const SHAPES = [
  ['asian-male-young', 1], ['universal-male-young-maxmuscle-averageweight', 0.42], ['universal-male-young-maxmuscle-minweight', 0.2],
  ['universal-male-young-averagemuscle-minweight', 0.14], ['male-young-maxmuscle-averageweight-maxheight', 0.45], ['male-young-maxmuscle-averageweight-idealproportions', 0.8],
]
const P = [], faces = {} // P: metres, y up, looking along +z, its left at +x
let group = ''
for (const l of text('base.obj').split('\n')) {
  if (l.startsWith('v ')) P.push(l.trim().split(/\s+/).slice(1, 4).map(Number))
  else if (l.startsWith('g ')) group = l.trim().split(/\s+/)[1] ?? ''
  else if (l.startsWith('f ')) (faces[group] ??= []).push(l.trim().split(/\s+/).slice(1).map(c => parseInt(c) - 1))
}
for (const [name, much] of SHAPES) for (const l of gunzipSync(readFileSync(join(dir, `${name}.target.gz`))).toString().split('\n')) {
  if (!l.trim() || l.startsWith('#')) continue
  const [i, ...d] = l.trim().split(/\s+/).map(Number)
  for (let c = 0; c < 3; c++) P[i][c] += d[c] * much
}
for (const p of P) for (let c = 0; c < 3; c++) p[c] /= 10

// --- the bones
const groups = json('basemesh_vertex_groups.json'), rig = json('rig.game_engine.json'), bones = rig.bones ?? rig, names = Object.keys(bones)
const mean = l => l[0].map((_, c) => l.reduce((a, b) => a + b[c], 0) / l.length)
const place = e => (e.strategy === 'CUBE' ? mean(groups[e.cube_name].flatMap(([a, b]) => P.slice(a, b + 1)))
  : e.strategy === 'MEAN' ? mean(e.vertex_indices.map(i => P[i])) : e.strategy === 'VERTEX' ? P[e.vertex_index] : [e.default_position[0], e.default_position[2], -e.default_position[1]])
const J = Object.fromEntries(names.map(n => [n, place(bones[n].head)])), tails = Object.fromEntries(names.map(n => [n, place(bones[n].tail)]))
const W = P.map(() => [])
for (const [b, l] of Object.entries(json('weights.game_engine.json').weights)) for (const [i, w] of l) if (w > 0.002 && W[i]) W[i].push([names.indexOf(b), w])

// --- where on the body a corner is
const ease = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t) }
const along = (p, a, b) => { const d = b.map((c, k) => c - a[k]); return p.reduce((s, c, k) => s + (c - a[k]) * d[k], 0) / d.reduce((s, c) => s + c * c, 0) }
const side = p => (p[0] >= 0 ? '_l' : '_r'), hipY = J.thigh_l[1], neckY = J.neck_01[1], topY = Math.max(...faces.body.flat().map(i => P[i][1]))
const arm = p => along(p, J['upperarm' + side(p)], J['lowerarm' + side(p)]), thigh = p => along(p, J['thigh' + side(p)], J['calf' + side(p)]), calf = p => along(p, J['calf' + side(p)], J['foot' + side(p)])
const onArm = i => W[i].reduce((a, [b, w]) => a + (/arm|hand|thumb|index|middle|ring|pinky/.test(names[b]) ? w : 0), 0) > 0.5

// --- the face: a mannequin's. Its front as a sheet of heights, blurred: brow, nose and chin stay, eyes and mouth go.
const headFaces = faces.body.filter(f => f.some(i => P[i][1] > neckY)), headIds = [...new Set(headFaces.flat())]
const H = [0, topY - 0.11, Math.max(...headIds.map(i => P[i][2])) - 0.115]
const NX = 61, NY = 91, STEP = 0.003, X0 = -0.09, Y0 = H[1] - 0.18, high = new Float64Array(NX * NY).fill(-1)
for (const f of headFaces) for (const t of [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]) {
  const [A, B, C] = t.map(i => P[i]), d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]), ys = [A[1], B[1], C[1]], xs = [A[0], B[0], C[0]]
  if (Math.abs(d) < 1e-12) continue
  for (let y = Math.max(0, Math.ceil((Math.min(...ys) - Y0) / STEP)); y < NY && Y0 + y * STEP <= Math.max(...ys); y++) for (let x = Math.max(0, Math.ceil((Math.min(...xs) - X0) / STEP)); x < NX && X0 + x * STEP <= Math.max(...xs); x++) {
    const px = X0 + x * STEP, py = Y0 + y * STEP, v = ((px - A[0]) * (C[1] - A[1]) - (py - A[1]) * (C[0] - A[0])) / d, w = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / d
    if (v >= 0 && w >= 0 && v + w <= 1) high[y * NX + x] = Math.max(high[y * NX + x], A[2] * (1 - v - w) + B[2] * v + C[2] * w)
  }
}
const R = 9, sheet = new Float64Array(NX * NY)
for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
  let a = 0, n = 0
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= NX || Y >= NY || high[Y * NX + X] < (Y0 + y * STEP < H[1] - 0.1 ? high[y * NX + x] - 0.025 : 0)) continue; const w = Math.exp(-(i * i + j * j) / (2 * 3.4 * 3.4)); a += high[Y * NX + X] * w; n += w }
  sheet[y * NX + x] = n ? a / n : 0
}
const read = (m, x, y) => { const X = Math.max(0, Math.min(NX - 1.001, (x - X0) / STEP)), Y = Math.max(0, Math.min(NY - 1.001, (y - Y0) / STEP)), i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, k = j * NX + i; return (m[k] * (1 - u) + m[k + 1] * u) * (1 - v) + (m[k + NX] * (1 - u) + m[k + NX + 1] * u) * v }
const half = y => 0.064 - 0.03 * ease((H[1] - 0.07 - y) / 0.06) // how wide the sheet is to each side: narrower towards the chin
const much = (x, y) => ease((half(y) - Math.abs(x)) / 0.02) * ease((H[1] + 0.066 - y) / 0.02) * ease((y - H[1] + 0.138) / 0.013) // how much of the face is the sheet there
const plain = (x, y) => { const k = much(x, y); return read(high, x, y) * (1 - k) + read(sheet, x, y) * k }
const way = (f, x, y, e = 0.004) => { const n = [-(f(x + e, y) - f(x - e, y)) / (2 * e), -(f(x, y + e) - f(x, y - e)) / (2 * e), 1], l = Math.hypot(...n); return n.map(c => c / l) }
const faced = new Map() // corner -> how much it belongs to the sheet, and which way that looks
for (const i of headIds) {
  const [x, y, z] = P[i], k = much(x, y), deep = Math.max(0, read(high, x, y) - z)
  if (!k || deep > 0.06) continue // the back of the head
  P[i][2] = z + (read(sheet, x, y) - Math.min(0.0012, deep * 0.5) - z) * k
  faced.set(i, [k, ...way((u, v) => read(sheet, u, v), x, y)])
}
// The middle of it, eyes and mouth with all that is behind them, is the sheet itself.
const middle = i => { const [x, y, z] = P[i]; return Math.abs(x) < half(y) - 0.014 && y > H[1] - 0.12 && y < H[1] + 0.034 && z > 0.02 }
const throat = i => { const [x, y, z] = P[i]; return !faced.has(i) && Math.abs(x) < 0.03 && y > H[1] - 0.124 && y < H[1] + 0.05 && z > 0.02 }
const skinFaces = faces.body.filter(f => !f.every(middle) && !f.some(throat))
{
  const nx = 23, ny = 34, at = P.length, bone = names.indexOf('head')
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
    const y = H[1] - 0.128 + r / (ny - 1) * 0.17, x = (c / (nx - 1) - 0.5) * 2 * (half(y) - 0.007)
    faced.set(P.length, [1, ...way(plain, x, y)]); P.push([x, y, plain(x, y) - 0.0004]); W.push([[bone, 1]])
    if (r && c) { const k = at + r * nx + c; skinFaces.push([k - nx - 1, k - nx, k, k - 1]) }
  }
}
// The open edges of some quads, each as the corners round it.
const loops = quads => {
  const edge = new Map()
  for (const f of quads) f.forEach((a, k) => { const b = f[(k + 1) % f.length], key = a < b ? `${a}/${b}` : `${b}/${a}`; if (edge.has(key)) edge.delete(key); else edge.set(key, [a, b]) })
  const next = new Map([...edge.values()].map(([a, b]) => [b, a])), all = []
  while (next.size) { const l = [next.keys().next().value]; for (;;) { const n = next.get(l.at(-1)); next.delete(l.at(-1)); if (n === undefined || n === l[0]) break; l.push(n) } all.push(l) }
  return all
}

// --- the shirt below the waist hangs as a tube: the suit's own goes round each leg. Its shape and its bones from the skirt that comes with the body.
const WAIST = hipY + 0.095, HEM = hipY - 0.085, ROWS = 9
const shirtFaces = faces['helper-tights'].filter(f => f.every(i => onArm(i) || P[i][1] > WAIST))
const skirt = [...new Set(faces['helper-skirt'].flat())], axisZ = mean(skirt.map(i => P[i]))[2], angle = p => Math.atan2(p[0], p[2] - axisZ), round = p => Math.hypot(p[0], p[2] - axisZ)
{
  const rim = loops(shirtFaces).find(l => l.every(i => !onArm(i) && P[i][1] < hipY + 0.2)), bottom = HEM - 0.045
  let above = rim
  for (let r = 1; r <= ROWS; r++) {
    const row = rim.map(i => {
      const y = P[i][1] + (bottom - P[i][1]) * r / ROWS, a = angle(P[i])
      let sum = 0, far = 0
      const w = new Map()
      for (const k of skirt) { const d = Math.atan2(Math.sin(angle(P[k]) - a), Math.cos(angle(P[k]) - a)) / 0.16, e = (P[k][1] - y) / 0.03, g = Math.exp(-(d * d + e * e) / 2); if (g < 1e-4) continue; sum += g; far += round(P[k]) * g; for (const [b, n] of W[k]) w.set(b, (w.get(b) ?? 0) + n * g) }
      const near = ease(r / 3), q = far / sum * near + round(P[i]) * (1 - near)
      P.push([Math.sin(a) * q, y, axisZ + Math.cos(a) * q])
      const own = new Map([...w].map(([b, n]) => [b, n / sum * near])); for (const [b, n] of W[i]) own.set(b, (own.get(b) ?? 0) + n * (1 - near))
      // In front it lies on the thighs, and goes up with them.
      const lap = 0.62 * near * ease((hipY + 0.05 - y) / 0.1) * ease(Math.cos(a) / 0.5), left = ease(0.5 + Math.sin(a) * q / 0.14)
      for (const [b, n] of own) own.set(b, n * (1 - lap))
      for (const [b, n] of [['thigh_l', left], ['thigh_r', 1 - left]]) { const k = names.indexOf(b); own.set(k, (own.get(k) ?? 0) + lap * n) }
      W.push([...own])
      return P.length - 1
    })
    rim.forEach((_, k) => { const n = (k + 1) % rim.length; shirtFaces.push([above[k], above[n], row[n], row[k]]) })
    above = row
  }
}

// --- the parts. keep: how far inside its edge a corner is, metres (the cloth is cut at 0); off: how far it lies off the skin.
const collar = p => 0.012 + neckY - p[1] - (p[2] - J.neck_01[2]) * 0.35 + Math.max(0, Math.abs(p[0]) - 0.07) * 3
const line = z => (z > 0.05 ? 0.052 : z > 0.018 ? 0.052 - 0.062 * ease((0.05 - z) / 0.028) : z > -0.012 ? -0.01 + 0.03 * ease((0.018 - z) / 0.012) : 0.02 - 0.088 * ease((-0.012 - z) / 0.03)) // the hairline: over the brow, down before the ear, round behind it, to the nape
const rel = p => p.map((c, k) => c - H[k])
const tights = faces['helper-tights']
// Skin under cloth never shows and is left out, but for a few rows beyond the edge that the smoothing needs.
const under = (i, more) => {
  const p = P[i], t = thigh(p), c = calf(p)
  if (onArm(i)) return arm(p) < 0.5 - more * 5
  if (p[1] > neckY - 0.045 - more) return Math.abs(p[0]) > 0.095 + more && p[1] < neckY + 0.03
  return p[1] > hipY - 0.03 || t < 0.48 - more * 3 || c > 0.74 + more * 3
}
const parts = [
  { name: 'skin', quads: skinFaces.filter(f => f.some(i => !under(i, 0.05))), shows: f => f.some(i => !under(i, 0)), keep: () => 1, off: () => 0 },
  { name: 'shirt', quads: shirtFaces, keep: (p, i) => Math.min((0.63 - (onArm(i) ? arm(p) : 0)) * 0.29, p[1] - HEM, collar(p)), off: (p, i) => (onArm(i) ? 0.012 + 0.022 * ease(arm(p) / 0.6) : 0.013 + 0.024 * ease(1 - Math.abs(p[1] - (hipY + 0.15)) / 0.24) + 0.008 * ease((hipY + 0.06 - p[1]) / 0.1)) },
  { name: 'shorts', quads: tights, keep: (p, i) => (onArm(i) ? -1 : Math.min((0.56 - thigh(p)) * 0.45, hipY + 0.12 - p[1])), off: p => 0.008 + 0.026 * ease(thigh(p) / 0.5) },
  { name: 'pads', quads: faces.body, keep: p => Math.min((thigh(p) - 0.79) * 0.45, (0.2 - calf(p)) * 0.45), margin: 0.03, off: p => 0.0075 + 0.013 * ease((p[2] - J['calf' + side(p)][2] - 0.012) / 0.035) * ease(1 - Math.abs(p[1] - J.calf_l[1]) / 0.08) },
  { name: 'socks', quads: faces.body, keep: p => Math.min((calf(p) - 0.66) * 0.45, (1 - calf(p)) * 0.45), off: () => 0.0045, margin: 0.03 },
  { name: 'hair', quads: faces.body.filter(f => f.every(i => P[i][1] > H[1] - 0.12 && Math.abs(P[i][0]) < 0.083)), keep: p => { const q = rel(p); return q[1] - line(q[2]) }, off: p => { const q = rel(p); return 0.0035 + (0.0025 + 0.015 * ease((q[1] + 0.03) / 0.09) + 0.006 * ease((q[2] - 0.02) / 0.05)) * ease((q[1] - line(q[2])) / 0.04) } }, // thin where it ends
].map(({ name, quads, keep, off, shows, margin = 0.06 }) => {
  const list = quads.filter(f => f.some(i => keep(P[i], i) > -margin)), first = shows ? [...list.filter(shows), ...list.filter(f => !shows(f))] : list, ids = [...new Set(first.flat())], at = new Map(ids.map((i, n) => [i, n]))
  const clip = x => Math.max(-32767, Math.min(32767, Math.round(x)))
  const p = new Int16Array(ids.flatMap(i => P[i].map(c => clip(c * 20000)))), q = new Uint16Array(first.flatMap(f => f.map(i => at.get(i))))
  const w = new Uint8Array(ids.flatMap(i => { const l = [...W[i]].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0); return [0, 1, 2, 3].flatMap(k => [l[k]?.[0] ?? 0, Math.round((l[k]?.[1] ?? 0) / s * 255)]) }))
  const lie = new Int16Array(ids.flatMap(i => [clip(keep(P[i], i) * 1e5), clip(off(P[i], i) * 1e5)]))
  const face = name === 'skin' ? new Int8Array(ids.flatMap(i => (faced.get(i) ?? [0, 0, 0, 0]).map(c => Math.round(c * 127)))) : new Int8Array(0)
  return { head: { name, corners: ids.length, quads: first.length, shown: shows ? list.filter(shows).length : first.length, face: !!face.length }, data: [p, w, lie, q, face] }
})

const round5 = v => v.map(c => Math.round(c * 1e5) / 1e5)
const head = Buffer.from(JSON.stringify({ names, heads: names.map(n => round5(J[n])), tails: names.map(n => round5(tails[n])), parts: parts.map(p => p.head) }))
const pad = b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]), size = Buffer.alloc(4)
size.writeUInt32LE(pad(head).length)
const all = Buffer.concat([size, pad(Buffer.from(head.toString().padEnd(pad(head).length))), ...parts.flatMap(p => p.data.map(d => pad(Buffer.from(d.buffer))))])
writeFileSync(out, all)
console.log(parts.map(p => `${p.head.name} ${p.head.corners}/${p.head.quads}`).join(', '), `${Math.round(all.length / 1024)} KB`)
