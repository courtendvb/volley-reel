// レセプション位置 (チーム専用), the main process's part: the people on the receiving half, in the
// frame as a serve is hit and in those of the seconds round it.
// People are found with YOLOX (Apache-2.0) on ONNX Runtime, and each is put on the court at the bottom of
// its box. The libero is taken to be the odd shirt out. The model and the runtime are not part of the app
// yet: they are read from a folder (receptionJob.ts), and where it is missing the report is not offered.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { runTool } from '../main/rallyCut.ts'
import { floorAt, homography, project, type CourtFit } from '../shared/courtGeometry.ts'
import { COURT_W, HALF_L, TRACK_AFTER, TRACK_BEFORE, TRACK_FPS, type Dot, type ReceptionRow, type ReceptionTrack, type ServeTarget } from './receptionSpots.ts'

const SIZE = 640 // the model's input
const SURE = 0.2, SAME = 0.65 // a person's lowest score; boxes overlapping more than this are one
const FRAME_W = 1280, FRAME_H = 720 // frames are read at this size

interface Found { x0: number; y0: number; x1: number; y1: number; score: number }
interface Session { inputNames: string[]; outputNames: string[]; run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>> }
interface Ort { InferenceSession: { create(path: string): Promise<Session> }; Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => unknown }

export const modelPath = (dir: string) => join(dir, 'model', 'yolox_s.onnx')
export const runtimePath = (dir: string) => join(dir, 'runtime', 'node_modules', 'onnxruntime-node', 'package.json')

const unlike = (p: number[], q: number[]) => p.reduce((s, v, c) => s + Math.abs(v - q[c]), 0)
const mid = (v: number[]) => [...v].sort((i, j) => i - j)[v.length >> 1]

export async function openDetector(dir: string) {
  const ort = createRequire(join(dir, 'runtime', 'package.json'))('onnxruntime-node') as Ort
  const session = await ort.InferenceSession.create(modelPath(dir))

  // The people on the receiving half in `count` frames from `from`, on the court from that team's own side,
  // with the box (0..1 of the picture) and the shirt's colour of each.
  async function look(ffmpeg: string, video: string, court: CourtFit, near: boolean, from: number, count: number, signal: AbortSignal) {
    // What is looked at: round the receiving half's floor, with room above for the players at its back.
    const h = homography(court.corners)
    const pts = [0, 1].flatMap(u => [0.5, near ? 1 : 0].map(v => project(h, u, v)))
    const xs = pts.map(p => p.x * FRAME_W), ys = pts.map(p => p.y * FRAME_H)
    const pad = (Math.max(...xs) - Math.min(...xs)) * 0.06
    const x = Math.max(0, Math.round(Math.min(...xs) - pad)), y = Math.max(0, Math.round(Math.min(...ys) - (near ? 150 : 110)))
    const w = Math.min(FRAME_W, Math.round(Math.max(...xs) + pad)) - x, ht = Math.min(FRAME_H, Math.round(Math.max(...ys) + 30)) - y
    if (w <= 0 || ht <= 0) return []
    const zoom = Math.max(w, ht) / SIZE // frame pixels to one of the model's

    const px = await runTool(ffmpeg, ['-v', 'error', '-ss', Math.max(0, from).toFixed(3), '-i', video, '-frames:v', String(count),
      '-vf', `${count > 1 ? `fps=${TRACK_FPS},` : ''}scale=${FRAME_W}:${FRAME_H},crop=${w}:${ht}:${x}:${y},scale=${Math.round(w / zoom)}:${Math.round(ht / zoom)},pad=${SIZE}:${SIZE}:0:0:color=0x727272`, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { binary: true, signal })
    const size = SIZE * SIZE * 3

    const people = async (px: Buffer) => {
      const input = new Float32Array(3 * SIZE * SIZE) // YOLOX: BGR, 0..255, channel by channel
      for (let i = 0; i < SIZE * SIZE; i++) for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = px[i * 3 + c]
      const d = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) }))[session.outputNames[0]].data
      const found: Found[] = []
      let at = 0
      for (const stride of [8, 16, 32]) {
        const n = SIZE / stride
        for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++, at += 85) {
          const score = d[at + 4] * d[at + 5] // class 0: person
          if (score < SURE) continue
          const cx = (d[at] + gx) * stride, cy = (d[at + 1] + gy) * stride, bw = Math.exp(d[at + 2]) * stride, bh = Math.exp(d[at + 3]) * stride
          found.push({ x0: cx - bw / 2, y0: cy - bh / 2, x1: cx + bw / 2, y1: cy + bh / 2, score })
        }
      }
      const overlap = (p: Found, q: Found) => {
        const i = Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)) * Math.max(0, Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0))
        return i / ((p.x1 - p.x0) * (p.y1 - p.y0) + (q.x1 - q.x0) * (q.y1 - q.y0) - i)
      }
      const kept: Found[] = []
      for (const p of found.sort((p, q) => q.score - p.score)) if (kept.every(q => overlap(p, q) < SAME)) kept.push(p)

      // The colour of the shirt: each channel's middle value over the upper body.
      const shirt = (p: Found) => {
        const clamp = (v: number) => Math.max(0, Math.min(SIZE - 1, Math.round(v)))
        const bw = p.x1 - p.x0, bh = p.y1 - p.y0
        const channels: number[][] = [[], [], []]
        for (let yy = clamp(p.y0 + bh * 0.22); yy <= clamp(p.y0 + bh * 0.45); yy++) for (let xx = clamp(p.x0 + bw * 0.35); xx <= clamp(p.x0 + bw * 0.65); xx++) channels.forEach((v, c) => v.push(px[(yy * SIZE + xx) * 3 + c]))
        return channels.map(mid)
      }

      return kept.flatMap(p => {
        const box: Dot['box'] = [(x + p.x0 * zoom) / FRAME_W, (y + p.y0 * zoom) / FRAME_H, (x + p.x1 * zoom) / FRAME_W, (y + p.y1 * zoom) / FRAME_H]
        const feet = floorAt(court, { x: (box[0] + box[2]) / 2, y: box[3] })
        if (!feet) return []
        const sx = (near ? feet.x : 1 - feet.x) * COURT_W, sd = (near ? feet.y - 0.5 : 0.5 - feet.y) * 2 * HALF_L
        return [{ x: Math.round(sx * 100) / 100, d: Math.round(sd * 100) / 100, box, score: p.score, color: shirt(p) }]
      })
    }

    const out: Awaited<ReturnType<typeof people>>[] = []
    for (let f = 0; (f + 1) * size <= px.length; f++) {
      signal.throwIfAborted()
      out.push(await people(px.subarray(f * size, (f + 1) * size)))
    }
    return out // fewer than asked: past the end of the video
  }

  // How far outside the half's lines, in metres.
  const outside = (p: { x: number; d: number }) => Math.max(-p.x, p.x - COURT_W, -p.d, p.d - HALF_L, 0)

  return {
    // The six as the serve is hit.
    async detect(ffmpeg: string, video: string, court: CourtFit, k: ServeTarget, signal: AbortSignal): Promise<ReceptionRow> {
      const [seen = []] = await look(ffmpeg, video, court, k.near, k.at, 1, signal)
      // On the half, a little past the lines. Anyone past six is dropped from the outside in.
      const placed = seen.filter(p => outside(p) < 0.5 && p.d > -0.2).sort((p, q) => outside(p) - outside(q) || q.score - p.score).slice(0, 6)
        .map(p => ({ dot: { x: p.x, d: p.d, box: p.box } as Dot, color: p.color }))

      // The libero: the shirt furthest from the others', when it stands clearly apart.
      const apart = placed.map(p => mid(placed.filter(q => q !== p).map(q => unlike(p.color, q.color))))
      const odd = apart.indexOf(Math.max(...apart))
      if (placed.length >= 4 && apart[odd] > 90 && apart[odd] > 2 * mid(apart)) placed[odd].dot.libero = true

      return { fp: k.fp, at: k.at, near: k.near, six: placed.map(p => p.dot) }
    },

    // Everyone on and round the half through the seconds round the serve, for following the three.
    async track(ffmpeg: string, video: string, court: CourtFit, k: ServeTarget, signal: AbortSignal): Promise<ReceptionTrack> {
      const from = Math.max(0, Math.round((k.at - TRACK_BEFORE) * 1000) / 1000)
      const frames = await look(ffmpeg, video, court, k.near, from, Math.round((TRACK_BEFORE + TRACK_AFTER) * TRACK_FPS) + 1, signal)
      return { fp: k.fp, at: k.at, from, step: 1 / TRACK_FPS, frames: frames.map(f => f.filter(p => outside(p) < 1.5 && p.d > -0.5).map(p => ({ x: p.x, d: p.d, color: p.color }))) }
    },
  }
}
