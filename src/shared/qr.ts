// A QR code for a link (ISO/IEC 18004): the text in byte mode (UTF-8), error correction level M, the
// smallest version from 1 to 10 it fits in (up to 213 bytes), the mask with the least penalty. For the
// custom report's QR part and its video part, so a printed page can be scanned. Pure: no DOM.

// Error correction level M, by version (1–10): EC codewords per block, and the blocks as [count, data codewords each].
const EC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const BLOCKS: [number, number][][] = [
  [[1, 16]], [[1, 28]], [[1, 44]], [[2, 32]], [[2, 43]], [[4, 27]], [[4, 31]], [[2, 38], [2, 39]], [[3, 36], [2, 37]], [[4, 43], [1, 44]],
]
const ALIGN: number[][] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]
export const QR_MAX_BYTES = 213

// ---- GF(256) and Reed–Solomon ----------------------------------------------------------------
const EXP = new Uint8Array(512), LOG = new Uint8Array(256)
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255] }
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0)
// The generator polynomial of this degree, highest power first (its leading 1 left out).
function generator(degree: number): number[] {
  let g = [1]
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(g.length + 1).fill(0)
    g.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]) })
    g = next
  }
  return g.slice(1)
}
// The error correction codewords of one block of data.
export function rsRemainder(data: number[], degree: number): number[] {
  const g = generator(degree), r = new Array<number>(degree).fill(0)
  for (const d of data) {
    const f = d ^ r.shift()!
    r.push(0)
    for (let j = 0; j < degree; j++) r[j] ^= mul(g[j], f)
  }
  return r
}

// ---- the codewords --------------------------------------------------------------------------
const dataCodewords = (v: number) => BLOCKS[v - 1].reduce((s, [n, k]) => s + n * k, 0)
function codewords(bytes: Uint8Array, v: number): number[] {
  const bits: number[] = [], put = (value: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1) }
  put(0b0100, 4); put(bytes.length, v < 10 ? 8 : 16)
  for (const b of bytes) put(b, 8)
  const room = dataCodewords(v) * 8
  put(0, Math.min(4, room - bits.length))
  while (bits.length % 8) bits.push(0)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((s, b) => (s << 1) | b, 0))
  for (let pad = 0xEC; data.length < dataCodewords(v); pad ^= 0xEC ^ 0x11) data.push(pad)
  // split into blocks, each with its error correction, then interleaved
  const blocks: number[][] = []
  let at = 0
  for (const [n, k] of BLOCKS[v - 1]) for (let i = 0; i < n; i++) { blocks.push(data.slice(at, at + k)); at += k }
  const ec = blocks.map(b => rsRemainder(b, EC_PER_BLOCK[v - 1]))
  const out: number[] = []
  for (let i = 0; i < Math.max(...blocks.map(b => b.length)); i++) for (const b of blocks) if (i < b.length) out.push(b[i])
  for (let i = 0; i < EC_PER_BLOCK[v - 1]; i++) for (const e of ec) out.push(e[i])
  return out
}

// ---- the symbol -----------------------------------------------------------------------------
export const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]
// Format information: level M (00) and the mask, with its BCH bits, masked.
export function formatBits(mask: number): number {
  const data = mask // level M is 00
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}
export function versionBits(v: number): number {
  let rem = v
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25)
  return (v << 12) | rem
}

interface Grid { size: number; dark: boolean[][]; fixed: boolean[][] }
function functionPatterns(v: number): Grid {
  const size = v * 4 + 17
  const dark = Array.from({ length: size }, () => new Array<boolean>(size).fill(false)), fixed = dark.map(r => r.map(() => false))
  const set = (x: number, y: number, on: boolean) => { dark[y][x] = on; fixed[y][x] = true }
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) } // timing
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy))
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4)
    }
  }
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4)
  const align = ALIGN[v - 1], last = align.length - 1
  align.forEach((ay, i) => align.forEach((ax, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return // under a finder
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))
  drawFormat({ size, dark, fixed }, 0) // reserved, drawn again with the mask chosen
  if (v >= 7) {
    const bits = versionBits(v)
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3)
      set(a, b, on); set(b, a, on)
    }
  }
  return { size, dark, fixed }
}
function drawFormat(g: Grid, mask: number): void {
  const bits = formatBits(mask), bit = (i: number) => ((bits >>> i) & 1) === 1, { size } = g
  const set = (x: number, y: number, on: boolean) => { g.dark[y][x] = on; g.fixed[y][x] = true }
  for (let i = 0; i <= 5; i++) set(8, i, bit(i))
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
  set(8, size - 8, true) // the dark module
}
// The codewords laid in two-column strips from the bottom right, up and down in turn, past the timing column.
export function placeCodewords(g: Grid, words: number[]): void {
  const { size } = g
  let i = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert
      if (!g.fixed[y][x] && i < words.length * 8) { g.dark[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++ }
    }
  }
}

// How badly a masked symbol reads (the standard's four rules); the mask with the least is used.
function penalty(dark: boolean[][]): number {
  const size = dark.length
  let p = 0
  const line = (get: (i: number) => boolean) => {
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && get(i) === get(i - 1)) run++
      else { if (run >= 5) p += run - 2; run = 1 }
    }
    for (let i = 0; i + 11 <= size; i++) {
      const s = Array.from({ length: 11 }, (_, k) => (get(i + k) ? 1 : 0)).join('')
      if (s === '10111010000' || s === '00001011101') p += 40
    }
  }
  for (let y = 0; y < size; y++) line(x => dark[y][x])
  for (let x = 0; x < size; x++) line(y => dark[y][x])
  for (let y = 0; y + 1 < size; y++) for (let x = 0; x + 1 < size; x++) {
    const c = dark[y][x]
    if (c === dark[y][x + 1] && c === dark[y + 1][x] && c === dark[y + 1][x + 1]) p += 3
  }
  const n = dark.flat().filter(Boolean).length, total = size * size
  p += Math.floor(Math.abs(n * 20 - total * 10) / total) * 10
  return p
}

// The symbol's modules (true: dark), rows from the top, without the quiet zone; null when the text is too long.
export function qrModules(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text)
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(n => 4 + (n < 10 ? 8 : 16) + bytes.length * 8 <= dataCodewords(n) * 8)
  if (!v) return null
  const base = functionPatterns(v)
  placeCodewords(base, codewords(bytes, v))
  let best: boolean[][] | null = null, least = Infinity
  MASKS.forEach((m, k) => {
    const g: Grid = { size: base.size, dark: base.dark.map((r, y) => r.map((on, x) => (base.fixed[y][x] ? on : on !== m(x, y)))), fixed: base.fixed.map(r => [...r]) }
    drawFormat(g, k)
    const p = penalty(g.dark)
    if (p < least) { least = p; best = g.dark }
  })
  return best
}

// The symbol as an SVG (black on white, a quiet zone of 4 modules round it), as wide as its box.
export function qrSvg(text: string): string {
  const m = qrModules(text)
  if (!m) return ''
  const n = m.length + 8
  let d = ''
  m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + 4} ${y + 4}h1v1h-1z` }))
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#FFFFFF"/><path d="${d}" fill="#000000"/></svg>`
}
