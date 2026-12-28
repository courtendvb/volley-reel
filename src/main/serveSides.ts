// Which team is near the camera, read from the video: the ball is looked for in the frames round the first
// serves of each set, and which end they come from settles the sides (shared/serveSide.ts). The ball model is
// VballNet (MIT), 50 KB; it ships with the detector (scripts/fetch-detector.mjs). Where that is missing (Intel
// Macs) nothing is read and the user is asked, as before.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { BALL_FPS, ballPaths, CLIP_BEFORE, CLIP_FRAMES, serveFeatures, servesToRead, settled, sidesFromServes, type CourtSides, type Seen, type ServeRead } from '../shared/serveSide.ts'
import { serveLean } from '../shared/serveSideModel.ts'
import type { Match, ParsedDVW } from '../shared/types'
import { STOP, threadsStopping, watchThread } from './modelThreads.ts'
import { runTool } from './rallyCut.ts'

const W = 512, H = 288, SEQ = 9 // the model's input: nine grey frames
const THREADS = 4

// On a thread of its own: onnxruntime-node holds the thread it is called on, and the main process serves the
// video. A clip's grey frames go in; the model's three likeliest places of the ball in each frame come out.
const CODE = `
const { parentPort, workerData: { from, model, W, H, SEQ, threads } } = require('node:worker_threads')
const ort = require('node:module').createRequire(from)('onnxruntime-node')
const open = ort.InferenceSession.create(model, { intraOpNumThreads: threads, interOpNumThreads: 1 })
open.catch(() => {}) // told with the first clip
const TILE = 14, ROUND = 6
function places(d, off) {
  const peaks = []
  for (let ty = 0; ty < H; ty += TILE) for (let tx = 0; tx < W; tx += TILE) {
    let best = 0.05, bx = -1, by = -1
    for (let y = ty; y < Math.min(H, ty + TILE); y++) for (let x = tx; x < Math.min(W, tx + TILE); x++) { const v = d[off + y * W + x]; if (v > best) { best = v; bx = x; by = y } }
    if (bx >= 0) peaks.push([bx, by, best])
  }
  const top = []
  for (const p of peaks.sort((a, b) => b[2] - a[2])) if (top.length < 3 && !top.some(q => Math.abs(q[0] - p[0]) < TILE && Math.abs(q[1] - p[1]) < TILE)) top.push(p)
  return top.map(([x, y, v]) => { // the middle of the spot round the peak
    let sx = 0, sy = 0, sum = 0
    for (let j = Math.max(0, y - ROUND); j <= Math.min(H - 1, y + ROUND); j++) for (let i = Math.max(0, x - ROUND); i <= Math.min(W - 1, x + ROUND); i++) { const q = d[off + j * W + i]; if (q > v / 2) { sx += i * q; sy += j * q; sum += q } }
    return [(sx / sum + 0.5) / W, (sy / sum + 0.5) / H, v]
  })
}
let stop = false // the app is leaving (modelThreads.ts)
parentPort.on('message', async px => {
  if (px === '${STOP}') { stop = true; parentPort.close(); return }
  try {
    const s = await open, size = W * H * SEQ, seen = [], input = new Float32Array(size)
    for (let at = 0; at + size <= px.length && !stop; at += size) {
      for (let i = 0; i < size; i++) input[i] = px[at + i] / 255
      const d = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, SEQ, H, W]) }))[s.outputNames[0]].data
      for (let f = 0; f < SEQ; f++) seen.push(places(d, f * W * H))
    }
    parentPort.postMessage({ seen })
  } catch (e) { parentPort.postMessage({ error: String(e.message || e) }) }
})
`

export const ballModel = (dir: string) => join(dir, 'model', 'ball.onnx')
const runtimeOf = (dir: string) => join(dir, 'runtime', 'package.json')
export const canReadServes = (dir: string, model = ballModel(dir)) => existsSync(model) && existsSync(runtimeOf(dir)) && existsSync(join(dir, 'runtime', 'node_modules', 'onnxruntime-node'))

export async function readServes(ffmpeg: string, dir: string, m: Match, dvw: Pick<ParsedDVW, 'plays'>, model = ballModel(dir)): Promise<ServeRead[]> {
  if (threadsStopping()) throw new Error('the app is leaving')
  const worker = new Worker(CODE, { eval: true, workerData: { from: runtimeOf(dir), model, W, H, SEQ, threads: THREADS } })
  watchThread(worker)
  let answer: { done: (s: Seen[][]) => void; fail: (e: Error) => void } | null = null
  const lose = (e: Error) => { answer?.fail(e); answer = null }
  worker.on('message', ({ seen, error }: { seen?: Seen[][]; error?: string }) => { if (error) lose(new Error(error)); else { answer?.done(seen!); answer = null } })
  worker.on('error', lose)
  worker.on('exit', () => lose(new Error('the ball thread stopped')))
  try {
    const reads: ServeRead[] = []
    for (const round of servesToRead(dvw.plays)) {
      for (const play of round) {
        const from = play.time + m.offsetSec - CLIP_BEFORE
        if (from < 0 || from > m.durationSec) continue
        if (threadsStopping()) throw new Error('the app is leaving')
        const px = await runTool(ffmpeg, ['-v', 'error', '-ss', from.toFixed(3), '-t', String(Math.ceil(CLIP_FRAMES / BALL_FPS)), '-i', m.videoPath, '-map', '0:v:0',
          '-vf', `fps=30000/1001,scale=${W}:${H}:flags=bilinear:out_range=pc`, '-frames:v', String(CLIP_FRAMES), '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { binary: true })
        const seen = await new Promise<Seen[][]>((done, fail) => { answer = { done, fail }; worker.postMessage(px) })
        const paths = ballPaths(seen)
        reads.push({ play, lean: paths.length ? serveLean(serveFeatures(paths)) : 0 })
      }
      if (settled(reads)) break
    }
    return reads
  } finally { void worker.terminate() }
}

// One reading of a match at a time, shared by those who ask while it runs.
const running = new Map<string, Promise<CourtSides | null>>()
export function readSides(ffmpeg: string, dir: string, m: Match, dvw: Pick<ParsedDVW, 'plays'>, model?: string): Promise<CourtSides | null> {
  const key = `${m.id}|${m.videoPath}|${m.offsetSec}`
  let made = running.get(key)
  if (!made) {
    made = readServes(ffmpeg, dir, m, dvw, model).then(reads => sidesFromServes(reads))
    running.set(key, made)
    made.catch(() => running.delete(key)) // kept when read: 完了 comes after it
  }
  return made
}
