import { expect, it } from 'vitest'
import { halfModel, toHalf } from './half-model.mjs'

it('rounds to the nearest half', () => {
  const cases = [[0, 0], [-0, 0x8000], [1, 0x3c00], [-2, 0xc000], [0.1, 0x2e66], [1 / 3, 0x3555], [65504, 0x7bff], [1e9, 0x7bff], [-1e9, 0xfbff],
    [2 ** -14, 0x0400], [2 ** -24, 1], [2 ** -26, 0], [1023.9 * 2 ** -24, 0x0400], [1.9999, 0x4000], [1 + 1 / 2048, 0x3c00], [1 + 3 / 2048, 0x3c02]]
  for (const [v, half] of cases) expect([v, toHalf(v)]).toEqual([v, half])
})

// Enough of a protobuf writer for a model of one node: y = x + w.
const len = (n, b) => { b = Buffer.from(b); return Buffer.concat([Buffer.from([n << 3 | 2, b.length]), b]) }
const num = (n, v) => Buffer.from([n << 3, v])
it('turns the weights to halves and keeps the names and types at the ends', () => {
  const w = Buffer.alloc(4); w.writeFloatLE(1.5)
  const node = Buffer.concat([len(1, 'x'), len(1, 'w'), len(2, 'y'), len(4, 'Add')])
  const weight = Buffer.concat([num(1, 1), num(2, 1), len(8, 'w'), len(9, w)])
  const graph = Buffer.concat([len(1, node), len(5, weight), len(11, len(1, 'x')), len(12, len(1, 'y')), len(13, len(1, 'between'))])
  const made = halfModel(Buffer.concat([num(1, 8), len(7, graph)]))
  expect(made.includes(Buffer.from([0x00, 0x3e]))).toBe(true) // 1.5
  expect(made.includes(w)).toBe(false)
  expect(made.includes('between')).toBe(false)
  const cast = (from, to, type) => len(1, Buffer.concat([len(1, from), len(2, to), len(3, `cast_${to}`), len(4, 'Cast'), len(5, Buffer.concat([len(1, 'to'), num(3, type), Buffer.from([0xa0, 1, 2])]))]))
  expect(made.includes(cast('x', 'x__half', 10))).toBe(true)
  expect(made.includes(cast('y__half', 'y', 1))).toBe(true)
  expect(made.includes(Buffer.concat([len(1, 'x__half'), len(1, 'w'), len(2, 'y__half'), len(4, 'Add')]))).toBe(true)
})
