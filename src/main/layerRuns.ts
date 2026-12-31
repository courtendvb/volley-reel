// Layers that follow one another (the win monitor redrawn at every touch, a court animation's steps) go to
// ffmpeg as one timed list of pictures instead of an input and an overlay each: a long rally has hundreds of
// them, more than a Windows command line holds.
import { crc32, deflateSync } from 'node:zlib'
import type { ExportLayer } from '../shared/types'

export interface TimedPicture { layer: ExportLayer | null; ms: number } // null: nothing on screen
export type LayerRun = { kind: 'one'; layer: ExportLayer } | { kind: 'list'; pictures: TimedPicture[]; head: string; x: number; y: number }

// A PNG's size and pixel format (its IHDR), or null when it isn't one.
const headOf = (png: Uint8Array): string | null => {
  const b = Buffer.from(png.buffer, png.byteOffset, png.byteLength)
  return b.length > 29 && b.toString('latin1', 12, 16) === 'IHDR' ? b.toString('hex', 16, 29) : null
}
const RGBA = '0806000000' // 8 bits a channel with alpha, not interlaced: what the page's canvas writes

// The layers in their order, with neighbours in it whose windows don't overlap, of one size and place, put in one list (their order
// on top of each other then doesn't matter). A layer that fades, blinks or is always on stays by itself.
export function layerRuns(layers: readonly ExportLayer[], dur: number): LayerRun[] {
  const ms = (sec: number) => Math.round(sec * 1000)
  const out: LayerRun[] = []
  let run: { items: { layer: ExportLayer; from: number; to: number }[]; head: string } | null = null
  const close = () => {
    if (!run) return
    const { items, head } = run
    run = null
    if (items.length === 1) { out.push({ kind: 'one', layer: items[0].layer }); return }
    const pictures: TimedPicture[] = []
    let at = 0
    for (const { layer, from, to } of items) {
      if (from > at) pictures.push({ layer: null, ms: from - at })
      pictures.push({ layer, ms: to - from })
      at = to
    }
    if (at < ms(dur)) pictures.push({ layer: null, ms: ms(dur) - at }) // the list's last picture stays on
    out.push({ kind: 'list', pictures, head, x: items[0].layer.x ?? 0, y: items[0].layer.y ?? 0 })
  }
  for (const layer of layers) {
    const from = ms(layer.from ?? 0), to = ms(layer.to ?? dur)
    const head = layer.fadeIn || layer.fadeOut || layer.every || (layer.from === undefined && layer.to === undefined) ? null : headOf(layer.png)
    if (!head?.endsWith(RGBA) || to <= from || from < 0) { close(); out.push({ kind: 'one', layer }); continue }
    if (run && (run.head !== head || (layer.x ?? 0) !== (run.items[0].layer.x ?? 0) || (layer.y ?? 0) !== (run.items[0].layer.y ?? 0) || from < run.items[run.items.length - 1].to)) close()
    run ??= { items: [], head }
    run.items.push({ layer, from, to })
  }
  close()
  return out
}

// The list as ffmpeg's concat demuxer reads it. Each picture's clock counts milliseconds: by default it is
// 1/25 s, and every change would land on the nearest 40 ms.
export const pictureList = (files: { file: string; ms: number }[]): string =>
  ['ffconcat version 1.0', ...files.flatMap(f => [`file ${f.file}`, 'option framerate 1000', `duration ${(f.ms / 1000).toFixed(3)}`])].join('\n') + '\n'

// A transparent PNG of a list's size, for its gaps.
export function blankPng(head: string): Buffer {
  const ihdr = Buffer.from(head, 'hex')
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const rows = Buffer.alloc((ihdr.readUInt32BE(0) * 4 + 1) * ihdr.readUInt32BE(4))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}
