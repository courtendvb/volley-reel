// ブロック位置 (チーム専用), the main process's part: finds the blockers in the video.
//   At the block: the frames around the attack are looked through for the one where the defending side's
//   players at the net reach highest, and those who are up are taken. Their shirt colour and standing
//   height come from a frame just before.
//   At the set: the three at the defending side's net. The ball is not looked for: the set is taken to be
//   a fixed time before the block, by the scout's kind of attack (SET_TO_HIT).
// People are found with YOLOX (Apache-2.0) on ONNX Runtime, in one square round the net. Only how far along
// the net each is (x) is worked out, from the middle of the body and not the feet, which are often hidden
// or off the floor. The model and the runtime are not part of the app yet: they are read from a folder
// (blockJob.ts), and where it is missing the report is not offered.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { runTool } from '../main/rallyCut.ts'
import { floorAt, homography, project, type CourtFit } from '../shared/courtGeometry.ts'
import { NET, type BlockPlayer, type BlockRow, type BlockTarget } from './blockSpots.ts'

const SIZE = 640 // the model's input
const SURE = 0.2, SAME = 0.65 // a person's lowest score; boxes overlapping more than this are one (blockers overlap)
const FRAME_W = 1280, FRAME_H = 720 // frames are read at this size; boxes are in its pixels until the end
const FPS = 10, FROM = -0.3, SPAN = 2.8 // the frames looked through, in seconds around the attack's time
const BEFORE = -0.5 // the frame for the defending side's shirt and standing height
const RISE = 22 // how far (pixels) the top of a box must be above a standing player's to count as up
const COURT_L = 18
// Seconds from the set to the hit by kind of attack (high, medium, quick, tense, super, other). Assumed,
// not measured.
const SET_TO_HIT: Record<string, number> = { H: 1.3, M: 1.0, Q: 0.4, T: 0.7, U: 0.8, O: 1.0 }

interface Box { x0: number; y0: number; x1: number; y1: number; score: number; color: number[] }
interface Seen extends Box { across: number; depth: number }
interface Session { inputNames: string[]; outputNames: string[]; run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>> }
interface Ort { InferenceSession: { create(path: string): Promise<Session> }; Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => unknown }

export const modelPath = (dir: string) => join(dir, 'model', 'yolox_s.onnx')
export const runtimePath = (dir: string) => join(dir, 'runtime', 'node_modules', 'onnxruntime-node', 'package.json')

const unlike = (p: number[], q: number[]) => p.reduce((s, v, c) => s + Math.abs(v - q[c]), 0)
const mid = (v: number[]) => [...v].sort((i, j) => i - j)[v.length >> 1]

export async function openDetector(dir: string) {
  const ort = createRequire(join(dir, 'runtime', 'package.json'))('onnxruntime-node') as Ort
  const session = await ort.InferenceSession.create(modelPath(dir))

  return async function detect(ffmpeg: string, video: string, court: CourtFit, k: BlockTarget, signal: AbortSignal): Promise<BlockRow> {
    // What is looked at: one square round the net, a little wider than the court is there.
    const h = homography(court.corners)
    const ends = [0, 1].map(u => project(h, u, 0.5))
    const view = Math.round(Math.min(FRAME_H, Math.max(SIZE, Math.abs(ends[1].x - ends[0].x) * FRAME_W * 1.15)))
    const viewX = Math.round(Math.max(0, Math.min(FRAME_W - view, (ends[0].x + ends[1].x) / 2 * FRAME_W - view / 2)))
    const viewY = Math.round(Math.max(0, Math.min(FRAME_H - view, ends[0].y * FRAME_H - view * 0.45)))
    const zoom = view / SIZE

    // The square's frames from `from`, at the model's size (BGR).
    const read = async (from: number, count: number) => {
      const px = await runTool(ffmpeg, ['-v', 'error', '-ss', Math.max(0, from).toFixed(3), '-i', video, '-frames:v', String(count),
        '-vf', `fps=${FPS},scale=${FRAME_W}:${FRAME_H},crop=${view}:${view}:${viewX}:${viewY},scale=${SIZE}:${SIZE}`, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { binary: true, signal })
      const size = SIZE * SIZE * 3
      return Array.from({ length: Math.floor(px.length / size) }, (_, f) => px.subarray(f * size, (f + 1) * size))
    }

    // The colour of the shirt: each channel's middle value over the upper body.
    const shirt = (px: Buffer, p: { x0: number; y0: number; x1: number; y1: number }) => {
      const at = (v: number) => Math.max(0, Math.min(SIZE - 1, Math.round(v)))
      const w = p.x1 - p.x0, t = p.y1 - p.y0
      const channels: number[][] = [[], [], []]
      for (let y = at(p.y0 + t * 0.22); y <= at(p.y0 + t * 0.45); y++) for (let x = at(p.x0 + w * 0.35); x <= at(p.x0 + w * 0.65); x++) channels.forEach((v, c) => v.push(px[(y * SIZE + x) * 3 + c]))
      return channels.map(mid)
    }

    const people = async (px: Buffer): Promise<Box[]> => {
      const input = new Float32Array(3 * SIZE * SIZE) // YOLOX: BGR, 0..255, channel by channel
      for (let i = 0; i < SIZE * SIZE; i++) for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = px[i * 3 + c]
      const d = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) }))[session.outputNames[0]].data
      const found: Omit<Box, 'color'>[] = []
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
      const overlap = (p: Omit<Box, 'color'>, q: Omit<Box, 'color'>) => {
        const i = Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)) * Math.max(0, Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0))
        return i / ((p.x1 - p.x0) * (p.y1 - p.y0) + (q.x1 - q.x0) * (q.y1 - q.y0) - i)
      }
      const kept: Omit<Box, 'color'>[] = []
      for (const p of found.sort((p, q) => q.score - p.score)) if (kept.every(q => overlap(p, q) < SAME)) kept.push(p)
      return kept.map(p => ({ score: p.score, color: shirt(px, p), x0: viewX + p.x0 * zoom, y0: viewY + p.y0 * zoom, x1: viewX + p.x1 * zoom, y1: viewY + p.y1 * zoom }))
    }

    // across: under the middle of the body, on a line half a metre off the net; depth: from where the box ends
    const side = k.near ? 1 : -1
    const lineY = project(h, 0.5, 0.5 + side * 0.5 / COURT_L).y
    const place = (p: Box): Seen[] => {
      const x = (p.x0 + p.x1) / 2 / FRAME_W
      const feet = floorAt(court, { x, y: p.y1 / FRAME_H }), line = floorAt(court, { x, y: lineY })
      return feet && line ? [{ ...p, across: line.x * NET, depth: side * (feet.y - 0.5) * COURT_L }] : []
    }
    const seen = async (px: Buffer) => (await people(px)).flatMap(place)
    const atNet = (p: Seen, from: number, to: number) => p.across > -0.3 && p.across < NET + 0.3 && p.depth > from && p.depth < to
    const nearest = (list: Seen[]) => [...list].sort((p, q) => Math.abs(p.depth - 0.5) - Math.abs(q.depth - 0.5)).slice(0, 3)
    const shirts = (group: Seen[]) => [0, 1, 2].map(c => mid(group.map(p => p.color[c])))

    // just before: who stands at the defending side's net, and what the other side wears
    const [first] = await read(k.time + BEFORE, 1)
    const before = first ? await seen(first) : []
    const standing = nearest(before.filter(p => atNet(p, -0.4, 2.5)))
    const color = shirts(standing), top = mid(standing.map(p => p.y0))
    const other = shirts(before.filter(p => atNet(p, -9, -0.6)))
    const ours = (p: Seen) => unlike(p.color, color) < unlike(p.color, other)

    // the frame where the most of that side is highest above where it stood
    let up: Seen[] = [], reach = -1, blockTime = k.time
    for (const [f, px] of (await read(k.time + FROM, Math.round(SPAN * FPS))).entries()) {
      signal.throwIfAborted()
      const now = (await seen(px)).filter(p => atNet(p, -1.5, 3) && ours(p) && top - p.y0 >= RISE).sort((p, q) => p.y0 - q.y0).slice(0, k.blockers)
      const sum = now.reduce((s, p) => s + top - p.y0, 0)
      if (sum > reach) { reach = sum; up = now; blockTime = k.time + FROM + f / FPS }
    }

    // at the set: the three at the net
    const setTime = Math.max(0, blockTime - (SET_TO_HIT[k.hit] ?? 1))
    const [frame] = await read(setTime, 1)
    const three = frame ? nearest((await seen(frame)).filter(p => atNet(p, -0.4, 2.5) && ours(p))) : []

    // From the camera's left. The near side has its back to the camera, so its left is the camera's; the far
    // side is the other way round.
    const players = (list: Seen[]): BlockPlayer[] => [...list].sort((p, q) => p.across - q.across).map((p, n) => {
      const who = list.length === 3 ? k.front?.[k.near ? n : 2 - n] : undefined
      return { box: [p.x0 / FRAME_W, p.y0 / FRAME_H, p.x1 / FRAME_W, p.y1 / FRAME_H], across: Math.round(p.across * 100) / 100, ...who }
    })
    return { ...k, setTime, blockTime, set: players(three), block: players(up) }
  }
}
