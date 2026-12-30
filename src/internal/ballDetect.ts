// セットのタイミング (チーム専用), the main process's part: the ball's three likeliest places in every frame of a
// stretch of the video, with VballNet's grid model (MIT). setTempo.ts works out the rest from them.
// The model runs on a thread of its own, on the graphics chip where there is one, as in modelThread.ts; between
// frames it waits while the user's own heavy work runs.
import { spawn } from 'node:child_process'
import { constants, setPriority } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { STOP, threadsStopping, watchThread } from '../main/modelThreads'
import { backgroundHeld, halfOf, plainOf } from './modelThread.ts'
import { FPS } from './setTempo.ts'

const W = 768, H = 432, SEQ = 9 // the model's input: nine grey frames
const THREADS = 4 // of the processor's, where there is no graphics chip to use
const AHEAD = 2 // nines of frames taken out of the video before the model is ready for them, 3 MB each

export const gridModel = (dir: string) => halfOf(join(dir, 'model', 'ball-grid.onnx'))

// Nine frames in, 81 numbers out: x, y (0..1 of the picture) and score, three to a frame.
const CODE = `
const { parentPort, workerData: { from, model, plain, W, H, SEQ, threads } } = require('node:worker_threads')
const ort = require('node:module').createRequire(from)('onnxruntime-node')
const cpu = () => ort.InferenceSession.create(plain, { intraOpNumThreads: threads, interOpNumThreads: 1 })
const open = process.env.VR_MODEL_CPU ? cpu() : ort.InferenceSession.create(model, { executionProviders: ['dml'], executionMode: 'sequential', enableMemPattern: false }).catch(cpu)
open.catch(() => {}) // told with the first frames
const APART = 2 // cells
function places(d, off, w, h) { // the best cell of each tile, then the best three of those apart from each other
  const cells = [], m = w * h
  for (let ty = 0; ty < h; ty += APART) for (let tx = 0; tx < w; tx += APART) {
    let best = 0.05, bx = -1, by = -1
    for (let y = ty; y < Math.min(h, ty + APART); y++) for (let x = tx; x < Math.min(w, tx + APART); x++) { const v = d[off + y * w + x]; if (v > best) { best = v; bx = x; by = y } }
    if (bx >= 0) cells.push([bx, by, best])
  }
  const top = []
  for (const p of cells.sort((a, b) => b[2] - a[2])) if (top.length < 3 && !top.some(q => Math.abs(q[0] - p[0]) < APART && Math.abs(q[1] - p[1]) < APART)) top.push(p)
  return top.map(([x, y, v]) => { const k = off + y * w + x; return [(x + d[k + m]) / w, (y + d[k + 2 * m]) / h, v] })
}
const input = new Float32Array(SEQ * H * W) // one for all: the nines come one at a time
parentPort.on('message', async px => {
  if (px === '${STOP}') { parentPort.close(); return } // the app is leaving (modelThreads.ts)
  try {
    const s = await open
    for (let i = 0; i < px.length; i++) input[i] = px[i] / 255
    const o = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, SEQ, H, W]) }))[s.outputNames[0]]
    const planes = o.dims[1] / SEQ, h = o.dims[2], w = o.dims[3], out = new Float32Array(SEQ * 9)
    for (let f = 0; f < SEQ; f++) places(o.data, f * planes * w * h, w, h).forEach((p, i) => out.set(p, f * 9 + i * 3))
    parentPort.postMessage({ out })
  } catch (e) { parentPort.postMessage({ error: String(e.message || e) }) }
})
`

export interface BallReader {
  read(video: string, from: number, count: number, signal: AbortSignal): Promise<Float32Array> // frames from..from+count, 9 numbers each
  close(): void
}

export function openBallReader(ffmpeg: string, runtime: string, model: string): BallReader {
  if (threadsStopping()) throw new Error('the app is leaving')
  const worker = new Worker(CODE, { eval: true, workerData: { from: runtime, model, plain: plainOf(model), W, H, SEQ, threads: THREADS } })
  watchThread(worker)
  let answer: { done: (v: Float32Array) => void; fail: (e: Error) => void } | null = null, gone: Error | null = null
  const lose = (e: Error) => { answer?.fail(e); answer = null }
  worker.on('message', ({ out, error }: { out?: Float32Array; error?: string }) => { if (error) lose(new Error(error)); else { answer?.done(out!); answer = null } })
  worker.on('error', e => { gone = e as Error; lose(gone) })
  worker.on('exit', () => { gone ??= new Error('the ball thread stopped'); lose(gone) })
  const run = (px: Uint8Array) => new Promise<Float32Array>((done, fail) => {
    if (gone) { fail(gone); return }
    answer = { done, fail }
    worker.postMessage(px, [px.buffer as ArrayBuffer])
  })

  // A read may be asked for while another runs: its frames are taken out of the video meanwhile, and the model
  // gets to them when it is through with the other's.
  let last: Promise<void> = Promise.resolve()
  async function read(video: string, from: number, count: number, signal: AbortSignal): Promise<Float32Array> {
    signal.throwIfAborted()
    const p = spawn(ffmpeg, ['-v', 'error', '-ss', (from / FPS).toFixed(6), '-i', video, '-map', '0:v:0', '-vf', `fps=30000/1001,scale=${W}:${H}:flags=bilinear:out_range=pc`,
      '-frames:v', String(count), '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    if (p.pid) { try { setPriority(p.pid, constants.priority.PRIORITY_LOW) } catch { /* it may already have ended */ } }
    let err = ''
    p.stderr.on('data', (b: Buffer) => { err = (err + b.toString('utf8')).slice(-1000) })
    const ended = new Promise<number | null>((done, fail) => { p.on('error', fail); p.on('close', done) })
    ended.catch(() => {}) // heard of below
    const stop = () => p.kill()
    signal.addEventListener('abort', stop, { once: true })
    let work = last, free = () => {}
    last = new Promise<void>(done => { free = done })
    try {
      const need = W * H * SEQ, out = new Float32Array(count * 9)
      let chunk = new Uint8Array(need), have = 0, sent = 0
      const looks: Promise<void>[] = []
      const look = async (px: Uint8Array, at: number) => {
        while (backgroundHeld()) { signal.throwIfAborted(); await new Promise(r => setTimeout(r, 500)) }
        signal.throwIfAborted()
        const v = await run(px)
        out.set(v.subarray(0, out.length - at), at)
      }
      const send = () => {
        const px = chunk, at = sent
        sent += SEQ * 9
        chunk = new Uint8Array(need); have = 0
        work = work.then(() => look(px, at))
        work.catch(() => {}) // heard of below
        looks.push(work)
      }
      // Only a little ahead of the model: a rally's worth at once would be hundreds of megabytes.
      for await (const b of p.stdout as AsyncIterable<Buffer>) {
        for (let k = 0; k < b.length;) {
          const n = Math.min(need - have, b.length - k)
          chunk.set(b.subarray(k, k + n), have)
          have += n; k += n
          if (have === need && sent < out.length) { send(); if (looks.length > AHEAD) await looks.shift() }
          else if (have === need) have = 0
        }
      }
      if (have) send() // the last few, the rest of the nine left black
      await work
      signal.throwIfAborted()
      if (await ended) throw new Error(`ffmpeg: ${err.trim().split('\n').slice(-2).join(' ')}`)
      return out
    } finally { signal.removeEventListener('abort', stop); p.kill(); void work.catch(() => {}).then(free) }
  }
  return { read, close: () => worker.postMessage(STOP) }
}
