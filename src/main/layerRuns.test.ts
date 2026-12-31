import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { Exporter } from './export'
import { ffmpegBin } from './ffmpegPath'
import { blankPng, layerRuns, pictureList } from './layerRuns'
import type { ExportEvent, ExportLayer } from '../shared/types'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
const head = (w: number, h: number) => { const b = Buffer.alloc(13); b.writeUInt32BE(w, 0); b.writeUInt32BE(h, 4); b[8] = 8; b[9] = 6; return b.toString('hex') }
const png = blankPng(head(16, 8))
const at = (from: number, to: number, more: Partial<ExportLayer> = {}): ExportLayer => ({ from, to, png, ...more })
const shape = (layers: ExportLayer[], dur: number) => layerRuns(layers, dur).map(r => (r.kind === 'one' ? 'one' : r.pictures.map(p => `${p.layer ? 'on' : 'off'} ${p.ms}`)))

it('puts layers that follow one another in one list, with the gaps between them', () => {
  expect(shape([at(0.5, 1), at(1, 1.25), at(2, 3)], 4)).toEqual([['off 500', 'on 500', 'on 250', 'off 750', 'on 1000', 'off 1000']])
  expect(shape([at(0, 1), at(1, 2)], 2)).toEqual([['on 1000', 'on 1000']])
})

it('keeps apart layers seen together, and those that fade, blink or are always on', () => {
  expect(shape([at(0, 2), at(1, 3)], 3)).toEqual(['one', 'one'])
  expect(shape([at(0, 1), at(1, 2, { fadeIn: 0.2 }), at(2, 3)], 3)).toEqual(['one', 'one', 'one'])
  expect(shape([at(0, 1), { png }, at(1, 2)], 3)).toEqual(['one', 'one', 'one'])
  // Another size cannot share a list.
  expect(shape([at(0, 1), { ...at(1, 2), png: blankPng(head(8, 8)) }], 2)).toEqual(['one', 'one'])
  // Nor can one laid elsewhere on the picture; a list keeps where its pictures go.
  expect(shape([at(0, 1), at(1, 2, { x: 4, y: 2 })], 2)).toEqual(['one', 'one'])
  expect(layerRuns([at(0, 1, { x: 4, y: 2 }), at(1, 2, { x: 4, y: 2 })], 2)).toMatchObject([{ kind: 'list', x: 4, y: 2 }])
})

it('writes the list with a millisecond clock', () => {
  expect(pictureList([{ file: 'a.png', ms: 333 }])).toBe('ffconcat version 1.0\nfile a.png\noption framerate 1000\nduration 0.333\n')
})

// With the real ffmpeg (FFMPEG_DIR): the whole pipeline, against the overlays as they are meant to show.
it.runIf(process.env.FFMPEG_DIR)('exports a rally with more layers than a command line holds, each at its time', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vr-layers-'))
  try {
    const src = join(dir, 'src.mp4'), out = join(dir, 'out.mp4'), W = 320, H = 180
    const run = (...a: string[]) => execFileSync(ffmpegBin(), ['-v', 'error', '-y', ...a], { maxBuffer: 1 << 28 })
    run('-f', 'lavfi', '-i', `color=black:s=${W}x${H}:r=30:d=20`, '-pix_fmt', 'yuv420p', src)
    const colour = (c: string) => run('-f', 'lavfi', '-i', `color=${c}:s=${W}x${H},format=rgba`, '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-')
    const white = colour('white'), grey = colour('gray')
    // 500 pictures of 37 ms, turn about, from 0.5 s; nothing on screen before and after.
    const n = 500, layers = Array.from({ length: n }, (_, i) => ({ from: 0.5 + i * 0.037, to: 0.5 + (i + 1) * 0.037, png: i % 2 ? grey : white }))
    let last: ExportEvent | undefined
    await new Exporter().run({ outPath: out, fpsStr: '30', width: W, height: H, items: [{ kind: 'clip', matchId: 'm', in: 0, out: 20, layers }] }, join(dir, 'work'), () => src,
      { narration: () => undefined, sound: () => undefined }, e => { last = e })
    expect(last).toMatchObject({ type: 'done' })
    const px = run('-i', out, '-vf', 'scale=1:1,format=gray', '-f', 'rawvideo', '-')
    expect(px.length).toBe(600)
    const wrong: string[] = []
    px.forEach((v, f) => {
      const k = Math.floor((Math.round(f / 30 * 1e6) - 500000) / 37000)
      const want = k < 0 || k >= n ? 0 : k % 2 ? 128 : 255
      if (Math.abs(v - want) > 30) wrong.push(`frame ${f}: ${v}, not ${want}`)
    })
    expect(wrong).toEqual([])
  } finally { await rm(dir, { recursive: true, force: true }) }
}, 60000)
