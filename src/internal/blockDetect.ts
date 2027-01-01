// ブロック位置 (チーム専用), the main process's part: the people round the net, in the frames round an attack.
// What they say of the blockers is worked out in blockSpots.ts (readRow, follow).
// People are found with YOLOX (Apache-2.0) on ONNX Runtime, in one square round the net. Only how far along
// the net each is (x) is worked out, from the middle of the body and not the feet, which are often hidden
// or off the floor. The installers carry the model and the runtime
// (scripts/fetch-detector.mjs); where they are missing (Intel Macs) the report is not offered.
import { join } from 'node:path'
import { runTool } from '../main/rallyCut.ts'
import { modelFile, openModel } from './modelThread.ts'
import { floorAt, homography, project, type CourtFit } from '../shared/courtGeometry.ts'
import { NET, trackFrom, TRACK_AFTER, TRACK_BEFORE, TRACK_FPS, type BlockTarget, type BlockTrack, type Person } from './blockSpots.ts'

const SIZE = 640 // the model's input
const SURE = 0.2, SAME = 0.65 // a person's lowest score; boxes overlapping more than this are one (blockers overlap)
const FRAME_W = 1280, FRAME_H = 720 // frames are read at this size; boxes are in its pixels until the end
const COURT_L = 18

export interface Whole { every: number; frames: number; step: number } // every: how many of the video's frames to one read; step: seconds between those
interface Found { x0: number; y0: number; x1: number; y1: number; score: number }

export const modelPath = modelFile
export const runtimePath = (dir: string) => join(dir, 'runtime', 'node_modules', 'onnxruntime-node', 'package.json')

const short = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places
const mid = (v: number[]) => [...v].sort((i, j) => i - j)[v.length >> 1]

// The colour most of the pixels have, near enough: the middle value of a shirt of two colours is neither.
function most(channels: number[][]): number[] {
  const bins = new Map<number, number[]>()
  channels[0].forEach((_, i) => { const key = channels.reduce((k, c) => k * 8 + (c[i] >> 5), 0), b = bins.get(key); if (b) b.push(i); else bins.set(key, [i]) })
  const best = [...bins.values()].reduce((a, b) => (b.length > a.length ? b : a), [])
  return channels.map(c => mid(best.map(i => c[i])))
}

// Long dark trousers, as coaches and referees wear: how much of the way from the thigh to the shin a fifth of the width is dark. Shorts
// leave the skin, or end in knee pads. px: three bytes to a pixel.
export function darkLegs(px: Uint8Array, w: number, h: number, p: { x0: number; y0: number; x1: number; y1: number }): number {
  const at = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(v))), t = p.y1 - p.y0
  const x0 = at(p.x0, w), x1 = at(p.x1, w), y0 = at(p.y0 + t * 0.6, h), y1 = at(p.y0 + t * 0.87, h)
  let rows = 0
  for (let y = y0; y <= y1; y++) {
    let dark = 0
    for (let x = x0; x <= x1; x++) { const i = (y * w + x) * 3; if (Math.max(px[i], px[i + 1], px[i + 2]) < 62) dark++ }
    if (dark > (x1 - x0 + 1) * 0.2) rows++
  }
  return Math.round(rows / (y1 - y0 + 1) * 100) / 100
}

export async function openDetector(dir: string) {
  const model = await openModel(join(dir, 'runtime', 'package.json'), modelPath(dir))

  return async function look(ffmpeg: string, video: string, court: CourtFit, k: Pick<BlockTarget, 'fp' | 'near' | 'time'>, signal: AbortSignal, urgent = false, whole?: Whole): Promise<BlockTrack> { // whole: everyone on the court, in frames counted from k.time
    // What is looked at: squares round the net, a little wider than the court is there. One where the net fits
    // it (up to the picture's height); where the net is wider (a close camera) two, one at each end, so that
    // those at the net's ends are not cut off. Each keeps the people on its own side of the overlap's middle.
    const h = homography(court.corners)
    // The whole court: the picture's two ends, as high as it is.
    const ends = [0, 1].map(u => project(h, u, 0.5))
    const reach = Math.abs(ends[1].x - ends[0].x) * FRAME_W * 1.15
    const side0 = whole ? FRAME_H : Math.round(Math.min(FRAME_H, Math.max(SIZE, reach)))
    const centre = (ends[0].x + ends[1].x) / 2 * FRAME_W
    const viewY = Math.round(Math.max(0, Math.min(FRAME_H - side0, ends[0].y * FRAME_H - side0 * 0.45)))
    const clampX = (x: number) => Math.round(Math.max(0, Math.min(FRAME_W - side0, x)))
    const xs = whole ? [0, FRAME_W - side0] : reach > side0 ? [clampX(centre - reach / 2), clampX(centre + reach / 2 - side0)] : [clampX(centre - side0 / 2)]
    const zoom = side0 / SIZE
    const split = xs.length > 1 ? (xs[0] + xs[1] + side0) / 2 : 0 // the overlap's middle, in the picture's pixels

    // The views' frames round the attack, at the model's size (BGR): a frame's views one under the other.
    const from = whole ? Math.max(0, k.time) : trackFrom(k.time)
    const crops = xs.map((x, i) => `[v${i}]crop=${side0}:${side0}:${x}:${viewY},scale=${SIZE}:${SIZE}[c${i}]`)
    const filter = `[0:v]${whole ? `select='not(mod(n\\,${whole.every}))',` : `fps=${TRACK_FPS}:round=up,`}scale=${FRAME_W}:${FRAME_H},split=${xs.length}${xs.map((_, i) => `[v${i}]`).join('')};${crops.join(';')};${xs.map((_, i) => `[c${i}]`).join('')}${xs.length > 1 ? `vstack=inputs=${xs.length}` : 'null'}`
    const all = await runTool(ffmpeg, ['-v', 'error', '-ss', from.toFixed(3), '-i', video, '-frames:v', String(whole ? whole.frames : Math.round((TRACK_BEFORE + TRACK_AFTER) * TRACK_FPS) + 1),
      '-filter_complex', filter, ...(whole ? ['-fps_mode', 'passthrough'] : []), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { binary: true, signal, low: !urgent })
    const size = SIZE * SIZE * 3

    // The colour of the shirt: each channel's middle value over the upper body.
    const chest = (px: Buffer, p: Found) => {
      const at = (v: number) => Math.max(0, Math.min(SIZE - 1, Math.round(v)))
      const w = p.x1 - p.x0, t = p.y1 - p.y0
      const channels: number[][] = [[], [], []]
      for (let y = at(p.y0 + t * 0.22); y <= at(p.y0 + t * 0.45); y++) for (let x = at(p.x0 + w * 0.35); x <= at(p.x0 + w * 0.65); x++) channels.forEach((v, c) => v.push(px[(y * SIZE + x) * 3 + c]))
      return { color: channels.map(mid), ...(whole ? { worn: most(channels), trousers: darkLegs(px, SIZE, SIZE, p) } : {}) }
    }

    // The people in one view's picture, boxes and shirt in the pixels of the whole frame.
    const inView = async (px: Buffer, view: number): Promise<(Found & Pick<Person, 'color' | 'worn' | 'trousers'>)[]> => {
      const d = await model.run(px, SIZE, urgent)
      const found: Found[] = []
      let row = 0
      for (const stride of [8, 16, 32]) {
        const n = SIZE / stride
        for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++, row++) {
          const at = row * 85, score = d[at + 4] * d[at + 5] // class 0: person
          if (score < SURE) continue
          const x = (d[at] + gx) * stride, y = (d[at + 1] + gy) * stride, w = Math.exp(d[at + 2]) * stride, t = Math.exp(d[at + 3]) * stride
          found.push({ x0: x - w / 2, y0: y - t / 2, x1: x + w / 2, y1: y + t / 2, score })
        }
      }
      const overlap = (p: Found, q: Found) => {
        const i = Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)) * Math.max(0, Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0))
        return i / ((p.x1 - p.x0) * (p.y1 - p.y0) + (q.x1 - q.x0) * (q.y1 - q.y0) - i)
      }
      const kept: Found[] = []
      for (const p of found.sort((p, q) => q.score - p.score)) if (kept.every(q => overlap(p, q) < SAME)) kept.push(p)
      const viewX = xs[view]
      // Where two views overlap each keeps the people whose middle is on its own side: whole in the view that keeps them, and nobody twice.
      const own = (p: Found) => { const cx = viewX + (p.x0 + p.x1) / 2 * zoom; return xs.length < 2 || (view === 0 ? cx < split : cx >= split) }
      return kept.filter(own).map(p => ({ score: p.score, ...chest(px, p), x0: viewX + p.x0 * zoom, y0: viewY + p.y0 * zoom, x1: viewX + p.x1 * zoom, y1: viewY + p.y1 * zoom }))
    }
    const people = async (px: Buffer): Promise<Person[]> => {
      const kept = (await Promise.all(xs.map((_, i) => inView(px.subarray(i * size, (i + 1) * size), i)))).flat()
      // across: under the middle of the body, on a line half a metre off the net; depth: from where the box ends
      return kept.flatMap((p): Person[] => {
        const box: Person['box'] = [p.x0 / FRAME_W, p.y0 / FRAME_H, p.x1 / FRAME_W, p.y1 / FRAME_H]
        const x = (box[0] + box[2]) / 2
        const feet = floorAt(court, { x, y: box[3] }), line = floorAt(court, { x, y: lineY })
        if (!feet || !line) return []
        const across = line.x * NET, depth = side * (feet.y - 0.5) * COURT_L
        // Those on the court and just off it only, in short numbers: a match's frames are kept by the thousand.
        const off = whole ? 4 : 1
        if (across <= -0.5 - off || across >= NET + 0.5 + off || Math.abs(depth) > COURT_L / 2 + off) return []
        return [{ across: short(across, 2), depth: short(depth, 2), box: box.map(v => short(v, 4)) as Person['box'], color: p.color, ...(p.worn ? { worn: p.worn, trousers: p.trousers } : {}) }]
      })
    }

    const side = k.near ? 1 : -1
    const lineY = project(h, 0.5, 0.5 + side * 0.5 / COURT_L).y
    const frames: Person[][] = []
    for (let f = 0; (f + 1) * size * xs.length <= all.length; f++) {
      signal.throwIfAborted()
      frames.push(await people(all.subarray(f * size * xs.length, (f + 1) * size * xs.length)))
    }
    return { fp: k.fp, from, step: whole ? whole.step : 1 / TRACK_FPS, frames } // fewer frames than asked: past the end of the video
  }
}
