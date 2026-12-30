// Makes the half-precision copy of an ONNX model: about twice as fast on the graphics chip. What goes in and
// comes out stays float32, so the app uses either file the same way. An ONNX file is a protobuf message; only
// the fields named below are touched and every other byte is passed on as it is.
//   halfModel(bytes) -> bytes
const FLOAT = 1, HALF = 10 // TensorProto.DataType

function* fields(b) { // { n: field number, w: wire type, v: value, raw: the field's bytes }
  let i = 0
  const varint = () => { let r = 0n, s = 0n, x; do { x = b[i++]; r |= BigInt(x & 127) << s; s += 7n } while (x & 128); return r }
  while (i < b.length) {
    const from = i, key = Number(varint()), w = key & 7
    let v
    if (w === 0) v = varint()
    else { const len = w === 2 ? Number(varint()) : w === 5 ? 4 : w === 1 ? 8 : NaN; if (Number.isNaN(len)) throw new Error(`wire type ${w}`); v = b.subarray(i, (i += len)) }
    yield { n: key >> 3, w, v, raw: b.subarray(from, i) }
  }
}
const varint = value => { const out = []; let v = BigInt(value); do { out.push(Number(v & 127n) | (v > 127n ? 128 : 0)); v >>= 7n } while (v); return Buffer.from(out) }
const int = (n, v) => Buffer.concat([varint(n << 3), varint(v)])
const bytes = (n, v) => { const b = Buffer.from(v); return Buffer.concat([varint(n << 3 | 2), varint(b.length), b]) }
const text = b => Buffer.from(b).toString('utf8')
const edit = (b, change) => Buffer.concat([...fields(b)].map(f => change(f) ?? f.raw))

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer)
// The nearest half (ties to even). Past the largest half it stays the largest: an infinity would spoil every sum.
export function toHalf(v) {
  f32[0] = v
  const sign = u32[0] >>> 16 & 0x8000, a = Math.abs(f32[0])
  if (Number.isNaN(a)) return sign | 0x7e00
  if (a >= 65504) return sign | 0x7bff
  const even = x => { const r = Math.round(x); return r - x === 0.5 && r % 2 ? r - 1 : r }
  if (a < 2 ** -14) return sign | even(a * 2 ** 24)
  const e = (u32[0] >>> 23 & 255) - 127
  return sign | ((e + 15) << 10) + even((a / 2 ** e - 1) * 1024) // a full mantissa carries into the exponent
}

function halfTensor(t) { // float32 numbers, raw (field 9) or packed (field 4), to halves in field 9
  const all = [...fields(t)]
  if (Number(all.find(f => f.n === 2)?.v) !== FLOAT) return t
  const data = Buffer.concat(all.filter(f => f.n === 9 || f.n === 4).map(f => f.v)), out = Buffer.alloc(data.length / 2)
  for (let i = 0; i < data.length; i += 4) out.writeUInt16LE(toHalf(data.readFloatLE(i)), i / 2)
  return Buffer.concat([...all.filter(f => f.n !== 9 && f.n !== 4 && f.n !== 2).map(f => f.raw), int(2, HALF), bytes(9, out)])
}

const cast = (from, to, type) => bytes(1, Buffer.concat([bytes(1, from), bytes(2, to), bytes(3, `cast_${to}`), bytes(4, 'Cast'),
  bytes(5, Buffer.concat([bytes(1, 'to'), int(3, type), int(20, 2)]))]))

function halfGraph(graph) {
  const all = [...fields(graph)], named = f => text([...fields(f.v)].find(x => x.n === 1).v)
  const ends = new Set(all.filter(f => f.n === 11 || f.n === 12).map(named)) // the graph's inputs and outputs
  const inside = name => (ends.has(name) ? `${name}__half` : name)
  const keep = new Set() // Resize takes its region and scales as float32 whatever the picture's type
  for (const f of all) if (f.n === 1) {
    const node = [...fields(f.v)], op = text(node.find(x => x.n === 4).v)
    if (op === 'Resize') node.filter(x => x.n === 1).slice(1).forEach(x => keep.add(text(x.v)))
    if (op === 'Cast') throw new Error('a model with casts of its own is not handled')
  }
  const node = b => edit(b, f => {
    if (f.n === 1 || f.n === 2) return bytes(f.n, inside(text(f.v)))
    if (f.n === 5) return bytes(5, edit(f.v, a => (a.n === 5 ? bytes(5, halfTensor(a.v)) : null))) // a Constant's value
    return null
  })
  const out = []
  for (const f of all) if (f.n === 11) out.push(cast(named(f), inside(named(f)), HALF))
  for (const f of all) {
    if (f.n === 1) out.push(bytes(1, node(f.v)))
    else if (f.n === 5) out.push(keep.has(text([...fields(f.v)].find(x => x.n === 8).v)) ? f.raw : bytes(5, halfTensor(f.v)))
    else if (f.n !== 13) out.push(f.raw) // 13: the types of the tensors between, which no longer hold
  }
  for (const f of all) if (f.n === 12) out.push(cast(inside(named(f)), named(f), FLOAT))
  return Buffer.concat(out)
}

export const halfModel = model => edit(model, f => (f.n === 7 ? bytes(7, halfGraph(f.v)) : null))
