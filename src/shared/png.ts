// A PNG from a canvas's pixels (RGBA, 8 bits). For the export's many mostly empty pictures: about a third the size
// the page's own encoder makes, and it can run in a worker.
import { zlibSync } from 'fflate'

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  let c = 0xffffffff
  for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8)
  view.setUint32(data.length + 8, (c ^ 0xffffffff) >>> 0)
  return out
}

export function encodePng(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number): Uint8Array<ArrayBuffer> {
  const rows = new Uint8Array((w * 4 + 1) * h) // each row led by its filter: none
  for (let y = 0; y < h; y++) rows.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1)
  const ihdr = new Uint8Array(13), view = new DataView(ihdr.buffer)
  view.setUint32(0, w); view.setUint32(4, h)
  ihdr[8] = 8; ihdr[9] = 6 // 8 bits a channel, with alpha
  const parts = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(rows, { level: 1 })), chunk('IEND', new Uint8Array(0))]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
