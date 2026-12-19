import { describe, expect, it } from 'vitest'
import { formatBits, MASKS, qrModules, qrSvg, rsRemainder, versionBits, QR_MAX_BYTES } from './qr'

// A small reader of the symbols qrModules makes (upright, no quiet zone): the format bits, the mask
// taken off, the codewords read back in placement order, each block's error correction checked by its
// syndromes, and the byte-mode text.
const EXP = new Uint8Array(512), LOG = new Uint8Array(256)
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255] }
const syndromesZero = (block: number[], ec: number) => Array.from({ length: ec }, (_, i) => block.reduce((s, c) => (s ? EXP[LOG[s] + i] : 0) ^ c, 0)).every(s => s === 0)
const BLOCKS: [number, number][][] = [[[1, 16]], [[1, 28]], [[1, 44]], [[2, 32]], [[2, 43]], [[4, 27]], [[4, 31]], [[2, 38], [2, 39]], [[3, 36], [2, 37]], [[4, 43], [1, 44]]]
const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

function read(m: boolean[][]): string {
  const size = m.length, v = (size - 17) / 4
  // format: the first copy round the top-left finder
  let f = 0
  const at = (x: number, y: number) => (m[y][x] ? 1 : 0)
  const first = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]
  first.forEach(([x, y], i) => { f |= at(x, y) << i })
  const mask = [0, 1, 2, 3, 4, 5, 6, 7].find(k => formatBits(k) === f)
  if (mask === undefined) throw new Error('format bits not level M')
  // what is not data
  const fixed = m.map(r => r.map(() => false))
  for (let i = 0; i < size; i++) { fixed[i][6] = true; fixed[6][i] = true }
  for (const [cx, cy] of [[0, 0], [size - 8, 0], [0, size - 8]]) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) fixed[cy + y][cx + x] = true
  for (let i = 0; i < 9; i++) { fixed[8][i] = true; fixed[i][8] = true }
  for (let i = 0; i < 8; i++) { fixed[8][size - 1 - i] = true; fixed[size - 1 - i][8] = true }
  const a = ALIGN[v - 1], last = a.length - 1
  a.forEach((ay, i) => a.forEach((ax, j) => { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fixed[ay + dy][ax + dx] = true }))
  if (v >= 7) for (let i = 0; i < 18; i++) { const p = size - 11 + (i % 3), q = Math.floor(i / 3); fixed[q][p] = true; fixed[p][q] = true }
  // the data bits, the mask taken off
  const bits: number[] = []
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let k = 0; k < size; k++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - k : k
      if (!fixed[y][x]) bits.push((m[y][x] !== MASKS[mask](x, y)) ? 1 : 0)
    }
  }
  const words: number[] = []
  for (let i = 0; i + 8 <= bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((s, b) => (s << 1) | b, 0))
  // the blocks back from the interleaving
  const sizes = BLOCKS[v - 1].flatMap(([n, k]) => Array<number>(n).fill(k)), blocks = sizes.map(() => [] as number[])
  let w = 0
  for (let i = 0; i < Math.max(...sizes); i++) sizes.forEach((k, b) => { if (i < k) blocks[b].push(words[w++]) })
  for (let i = 0; i < EC[v - 1]; i++) blocks.forEach(b => b.push(words[w++]))
  blocks.forEach(b => { if (!syndromesZero(b, EC[v - 1])) throw new Error('a block does not check') })
  const data = blocks.flatMap((b, i) => b.slice(0, sizes[i]))
  const all = data.flatMap(d => Array.from({ length: 8 }, (_, i) => (d >>> (7 - i)) & 1))
  const num = (from: number, n: number) => all.slice(from, from + n).reduce((s, b) => (s << 1) | b, 0)
  if (num(0, 4) !== 0b0100) throw new Error('not byte mode')
  const cc = v < 10 ? 8 : 16, len = num(4, cc)
  return new TextDecoder().decode(new Uint8Array(Array.from({ length: len }, (_, i) => num(4 + cc + i * 8, 8))))
}

describe('QR code', () => {
  it('works out error correction as the standard\'s worked example (HELLO WORLD, 1-M)', () => {
    expect(rsRemainder([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  })
  it('writes the format and version bits of the standard\'s tables', () => {
    expect(formatBits(0).toString(2).padStart(15, '0')).toBe('101010000010010')
    expect(formatBits(5).toString(2).padStart(15, '0')).toBe('100000011001110')
    expect(formatBits(7).toString(2).padStart(15, '0')).toBe('100101010100000')
    expect(versionBits(7).toString(2).padStart(18, '0')).toBe('000111110010010100')
  })
  it('reads back what it was given, in every size up to version 10', () => {
    for (const text of ['https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s', 'サーブレシーブ動画', 'x'.repeat(100), 'y'.repeat(QR_MAX_BYTES)]) {
      const m = qrModules(text)!
      expect(m).not.toBeNull()
      expect(read(m)).toBe(text)
    }
    expect(qrModules('x'.repeat(QR_MAX_BYTES))!.length).toBe(57) // version 10
    expect(qrModules('https://youtu.be/dQw4w9WgXcQ')!.length).toBe(29) // version 3
  })
  it('gives up on a text too long for version 10', () => {
    expect(qrModules('z'.repeat(QR_MAX_BYTES + 1))).toBeNull()
    expect(qrSvg('z'.repeat(QR_MAX_BYTES + 1))).toBe('')
  })
  it('draws the finders in three corners, with a quiet zone in the picture', () => {
    const m = qrModules('https://youtu.be/abc')!, n = m.length
    for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      expect(m[y][x] && m[y + 6][x + 6] && m[y + 3][x + 3] && !m[y + 1][x + 1]).toBe(true)
    }
    expect(qrSvg('https://youtu.be/abc')).toContain(`viewBox="0 0 ${n + 8} ${n + 8}"`)
  })
})
