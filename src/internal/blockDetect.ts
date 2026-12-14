// ブロック位置 (チーム専用), the main process's part: the people round the net, in the frames round an attack.
// What they say of the blockers is worked out in blockSpots.ts (readRow, follow).
// People are found with YOLOX (Apache-2.0) on ONNX Runtime, in one square round the net. Only how far along
// the net each is (x) is worked out, from the middle of the body and not the feet, which are often hidden
// or off the floor. The model and the runtime are not part of the app yet: they are read from a folder
// (blockJob.ts), and where it is missing the report is not offered.
import { join } from 'node:path'
import { runTool } from '../main/rallyCut.ts'
import { openModel } from './modelThread.ts'
import { floorAt, homography, project, type CourtFit } from '../shared/courtGeometry.ts'
import { NET, trackFrom, TRACK_AFTER, TRACK_BEFORE, TRACK_FPS, type BlockTarget, type BlockTrack, type Person } from './blockSpots.ts'

const SIZE = 640 // the model's input
const SURE = 0.2, SAME = 0.65 // a person's lowest score; boxes overlapping more than this are one (blockers overlap)
const FRAME_W = 1280, FRAME_H = 720 // frames are read at this size; boxes are in its pixels until the end
const COURT_L = 18

interface Found { x0: number; y0: number; x1: number; y1: number; score: number }

export const modelPath = (dir: string) => join(dir, 'model', 'yolox_s.onnx')
export const runtimePath = (dir: string) => join(dir, 'runtime', 'node_modules', 'onnxruntime-node', 'package.json')

const short = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places
const mid = (v: number[]) => [...v].sort((i, j) => i - j)[v.length >> 1]

export async function openDetector(dir: string) {
  const model = await openModel(join(dir, 'runtime', 'package.json'), modelPath(dir))

  return async function look(ffmpeg: string, video: string, court: CourtFit, k: BlockTarget, signal: AbortSignal, urgent = false): Promise<BlockTrack> {
    // What is looked at: one square round the net, a little wider than the court is there.
    const h = homography(court.corners)
    const ends = [0, 1].map(u => project(h, u, 0.5))
    const view = Math.round(Math.min(FRAME_H, Math.max(SIZE, Math.abs(ends[1].x - ends[0].x) * FRAME_W * 1.15)))
    const viewX = Math.round(Math.max(0, Math.min(FRAME_W - view, (ends[0].x + ends[1].x) / 2 * FRAME_W - view / 2)))
    const viewY = Math.round(Math.max(0, Math.min(FRAME_H - view, ends[0].y * FRAME_H - view * 0.45)))
    const zoom = view / SIZE

    // The square's frames round the attack, at the model's size (BGR).
    const from = trackFrom(k.time)
    const all = await runTool(ffmpeg, ['-v', 'error', '-ss', from.toFixed(3), '-i', video, '-frames:v', String(Math.round((TRACK_BEFORE + TRACK_AFTER) * TRACK_FPS) + 1),
      '-vf', `fps=${TRACK_FPS}:round=up,scale=${FRAME_W}:${FRAME_H},crop=${view}:${view}:${viewX}:${viewY},scale=${SIZE}:${SIZE}`, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { binary: true, signal })
    const size = SIZE * SIZE * 3

    // The colour of the shirt: each channel's middle value over the upper body.
    const shirt = (px: Buffer, p: Found) => {
      const at = (v: number) => Math.max(0, Math.min(SIZE - 1, Math.round(v)))
      const w = p.x1 - p.x0, t = p.y1 - p.y0
      const channels: number[][] = [[], [], []]
      for (let y = at(p.y0 + t * 0.22); y <= at(p.y0 + t * 0.45); y++) for (let x = at(p.x0 + w * 0.35); x <= at(p.x0 + w * 0.65); x++) channels.forEach((v, c) => v.push(px[(y * SIZE + x) * 3 + c]))
      return channels.map(mid)
    }

    const people = async (px: Buffer): Promise<Person[]> => {
      const input = new Float32Array(3 * SIZE * SIZE) // YOLOX: BGR, 0..255, channel by channel
      for (let i = 0; i < SIZE * SIZE; i++) for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = px[i * 3 + c]
      const d = await model.run(input, [1, 3, SIZE, SIZE], urgent)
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
      // across: under the middle of the body, on a line half a metre off the net; depth: from where the box ends
      return kept.flatMap((p): Person[] => {
        const box: Person['box'] = [(viewX + p.x0 * zoom) / FRAME_W, (viewY + p.y0 * zoom) / FRAME_H, (viewX + p.x1 * zoom) / FRAME_W, (viewY + p.y1 * zoom) / FRAME_H]
        const x = (box[0] + box[2]) / 2
        const feet = floorAt(court, { x, y: box[3] }), line = floorAt(court, { x, y: lineY })
        if (!feet || !line) return []
        const across = line.x * NET, depth = side * (feet.y - 0.5) * COURT_L
        // Those on the court and just off it only, in short numbers: a match's frames are kept by the thousand.
        if (across <= -1.5 || across >= NET + 1.5 || Math.abs(depth) > COURT_L / 2 + 1) return []
        return [{ across: short(across, 2), depth: short(depth, 2), box: box.map(v => short(v, 4)) as Person['box'], color: shirt(px, p) }]
      })
    }

    const side = k.near ? 1 : -1
    const lineY = project(h, 0.5, 0.5 + side * 0.5 / COURT_L).y
    const frames: Person[][] = []
    for (let f = 0; (f + 1) * size <= all.length; f++) {
      signal.throwIfAborted()
      frames.push(await people(all.subarray(f * size, (f + 1) * size)))
    }
    return { fp: k.fp, from, step: 1 / TRACK_FPS, frames } // fewer frames than asked: past the end of the video
  }
}
