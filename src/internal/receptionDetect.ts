// レセプション位置 (チーム専用), the main process's part: the people on the receiving half, in the
// frame as a serve is hit and in those of the seconds round it.
// People are found with YOLOX (Apache-2.0) on ONNX Runtime, and each is put on the court at the bottom of
// its box. The libero is taken to be the odd shirt out. The installers carry the model and the runtime
// (scripts/fetch-detector.mjs); where they are missing (Intel Macs) the report is not offered.
import { join } from 'node:path'
import { runTool } from '../main/rallyCut.ts'
import { modelFile, openModel } from './modelThread.ts'
import { floorAt, homography, project, type CourtFit } from '../shared/courtGeometry.ts'
import { COURT_W, HALF_L, TRACK_AFTER, TRACK_BEFORE, TRACK_FPS, trackFrom, trackPrefix, gather, markLibero, ROW_VERSION, LOOK_BACK, LOOK_FPS, type Dot, type ReceptionRow, type ReceptionTrack, type ServeTarget } from './receptionSpots.ts'

const SIZE = 640 // the model's input
const SURE = 0.2, SAME = 0.65 // a person's lowest score; boxes overlapping more than this are one
const FRAME_W = 1280, FRAME_H = 720 // frames are read at this size

interface Found { x0: number; y0: number; x1: number; y1: number; score: number }

export const modelPath = modelFile
export const runtimePath = (dir: string) => join(dir, 'runtime', 'node_modules', 'onnxruntime-node', 'package.json')

const mid = (v: number[]) => [...v].sort((i, j) => i - j)[v.length >> 1]

// A foreground player may hide the feet on the far court. Keep the original
// box position for tracking and store a separate estimate for recovery.
export function estimateDepth(frame: Dot[], court: CourtFit): (number | undefined)[] {
  const height = (p: Dot) => p.box[3] - p.box[1]
  const full = frame.filter(p => p.d >= 4 && p.d < 8.5 && p.x >= 0 && p.x <= COURT_W && height(p) > 0)
  if (full.length < 2) return frame.map(() => undefined)
  const typical = mid(full.map(height))
  return frame.map(p => {
    if (p.d < 8.5 || height(p) >= typical * 0.75 || height(p) < typical * 0.4) return undefined
    const [x0, y0, x1] = p.box
    const feet = floorAt(court, { x: (x0 + x1) / 2, y: y0 + typical * 0.72 })
    if (!feet) return undefined
    const d = (0.5 - feet.y) * 2 * HALF_L
    return d > 4 && d < p.d ? d : undefined
  })
}

// Two players on the same sightline may become one unusually tall box.
// A candidate depth from the upper body is only useful in a crossing.
export function overlapDepths(frame: Dot[], court: CourtFit): (number | undefined)[] {
  const height = (p: Dot) => p.box[3] - p.box[1]
  const deep = frame.filter(p => p.d >= 5 && p.d <= 8.5 && p.x >= 0 && p.x <= COURT_W)
  if (!deep.length) return frame.map(() => undefined)
  const typical = mid(deep.map(height))
  return frame.map(p => {
    if (p.d > 3.5 || p.d < 0 || height(p) < typical * 1.3) return undefined
    const [x0, y0, x1] = p.box
    const feet = floorAt(court, { x: (x0 + x1) / 2, y: y0 + typical })
    if (!feet) return undefined
    const d = (0.5 - feet.y) * 2 * HALF_L
    return d >= 5 && d <= HALF_L ? d : undefined
  })
}

export async function openDetector(dir: string) {
  const model = await openModel(join(dir, 'runtime', 'package.json'), modelPath(dir))

  // The people on the receiving half in `count` frames from `from`, on the court from that team's own side,
  // with the box (0..1 of the picture) and the shirt's colour of each.
  async function look(ffmpeg: string, video: string, court: CourtFit, near: boolean, from: number, count: number, signal: AbortSignal, fps: number = TRACK_FPS, urgent = false) {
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
      '-vf', `${count > 1 ? `fps=${fps}:round=up,` : ''}scale=${FRAME_W}:${FRAME_H},crop=${w}:${ht}:${x}:${y},scale=${Math.round(w / zoom)}:${Math.round(ht / zoom)},pad=${SIZE}:${SIZE}:0:0:color=0x727272`, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { binary: true, signal, low: !urgent })
    const size = SIZE * SIZE * 3

    const people = async (px: Buffer) => {
      const d = await model.run(px, SIZE, urgent)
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
    // The people on the half as the serve is hit, from the frames leading up to it (gather).
    async detect(ffmpeg: string, video: string, court: CourtFit, k: ServeTarget, signal: AbortSignal): Promise<ReceptionRow> {
      const from = Math.max(0, Math.round((k.at - LOOK_BACK) * 1000) / 1000)
      const seen = gather(await look(ffmpeg, video, court, k.near, from, Math.round((k.at - from) * LOOK_FPS) + 1, signal, LOOK_FPS))
      // On the half, a little past the lines. Past nine (both teams' players can show there) the outermost go.
      const placed = seen.filter(p => outside(p) < 0.5 && p.d > -0.2).sort((p, q) => outside(p) - outside(q) || q.score - p.score).slice(0, 9)
        .map(p => ({ x: p.x, d: p.d, box: p.box, color: p.color }) as Dot)

      return { fp: k.fp, at: k.at, near: k.near, six: markLibero(placed), v: ROW_VERSION }
    },

    // Everyone on and round the half through the seconds round the serve, for following the three.
    async track(ffmpeg: string, video: string, court: CourtFit, k: ServeTarget, signal: AbortSignal, old?: ReceptionTrack): Promise<ReceptionTrack> {
      const from = trackFrom(k.at, k.earlyScout)
      const prefix = trackPrefix(old, k)
      const frames = await look(ffmpeg, video, court, k.near, from + prefix.length / TRACK_FPS, Math.round((TRACK_BEFORE + TRACK_AFTER) * TRACK_FPS) + 1 - prefix.length, signal, TRACK_FPS, true)
      const people = frames.map(frame => {
        const visible = frame.filter(p => outside(p) < 1.5 && p.d > -0.5)
        const depths = k.near ? undefined : estimateDepth(visible, court)
        const overlaps = k.near ? undefined : overlapDepths(visible, court)
        return visible.map(({ x, d, color }, i) => ({ x, d, color, estimatedDepth: depths?.[i], overlapDepth: overlaps?.[i] }))
      })
      return { fp: k.fp, at: k.at, from, step: 1 / TRACK_FPS, frames: prefix.concat(people) }
    },
  }
}
