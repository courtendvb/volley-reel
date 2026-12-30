// The detection model on a thread of its own. onnxruntime-node holds the thread it is called on for as
// long as a frame takes, and the main process is also what serves the video: run there, playback
// stutters. On the graphics chip (DirectML) where there is one, about four times as fast as the processor;
// else a few cores only, so the video has the rest.
// There is one such thread for each model, shared by all who use it, and it is given one frame at a time:
// レセプション位置 and ブロック位置 wait in the same line instead of taking the cores from each other. A
// frame wanted on screen (urgent) goes ahead of those of a run through a match, and while the user's own
// heavy work runs (taking in a match, converting its video, writing out a video: see holdBackground) the
// frames of a run wait, so that work is not slowed.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { STOP, threadsStopping, watchThread } from '../main/modelThreads'

// The model's file in `dir`: the half-precision copy (yolox_s_fp16.onnx) where there is one, else the plain one.
// About twice as fast on the graphics chip; on the 60 marked attacks 266 of 282 circles right against 269.
export const modelFile = (dir: string) => halfOf(join(dir, 'model', 'yolox_s.onnx'))

// The half-precision copy beside a model's file, where there is one (scripts/half-model.mjs makes them), else the file.
export const halfOf = (file: string) => {
  const half = file.replace(/\.onnx$/, '_fp16.onnx')
  return process.env.VR_MODEL_FULL || !existsSync(half) ? file : half
}
// The processor is no faster with halves, so there the plain file is used when it is there.
export const plainOf = (file: string) => {
  const plain = file.replace(/_fp16\.onnx$/, '.onnx')
  return existsSync(plain) ? plain : file
}

const THREADS = 4 // of the processor's, when it comes to that

const CODE = `
const { parentPort, workerData } = require('node:worker_threads')
const ort = require('node:module').createRequire(workerData.from)('onnxruntime-node')
// The graphics chip when it can be had (the same boxes to the pixel, in the one clip tried), else the processor.
// VR_MODEL_CPU=1 keeps to the processor.
const cpu = () => ort.InferenceSession.create(workerData.plain, { intraOpNumThreads: workerData.threads, interOpNumThreads: 1 })
const open = (process.env.VR_MODEL_CPU
  ? cpu()
  : ort.InferenceSession.create(workerData.model, { executionProviders: ['dml'], executionMode: 'sequential', enableMemPattern: false }).catch(cpu)
)
open.then(() => parentPort.postMessage({ id: 0 }), e => parentPort.postMessage({ id: 0, error: String(e.message || e) }))
parentPort.on('message', async m => {
  if (m === '${STOP}') { parentPort.close(); return } // the app is leaving (modelThreads.ts)
  const { id, pixels, size } = m
  try {
    const session = await open
    // YOLOX takes BGR, 0..255, channel by channel
    const n = size * size, input = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) { input[i] = pixels[i * 3]; input[n + i] = pixels[i * 3 + 1]; input[2 * n + i] = pixels[i * 3 + 2] }
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, size, size]) })
    parentPort.postMessage({ id, data: out[session.outputNames[0]].data })
  } catch (e) { parentPort.postMessage({ id, error: String(e.message || e) }) }
})
`

// pixels: a square's size x size x 3 bytes, BGR; the answer is the model's raw rows of 85.
export interface Model { run(pixels: Uint8Array, size: number, urgent?: boolean): Promise<Float32Array> }

interface Reply { id: number; data?: Float32Array; error?: string }
type Waiting = { done: (data: Float32Array) => void; fail: (e: Error) => void }

// Whether the frames of a run (not urgent) are to wait: the user's own heavy work is running.
let held: () => boolean = () => false
export function holdBackground(check: () => boolean): void { held = check }
export const backgroundHeld = (): boolean => held()
const RECHECK_MS = 500 // how often a waiting run looks again

// One thing at a time through `work`: the urgent ones first, else as they came. While `hold` says so, only
// urgent ones go; the rest wait.
export function oneAtATime<T, R>(work: (item: T) => Promise<R>, hold: () => boolean = () => false): (item: T, urgent?: boolean) => Promise<R> {
  const line: { item: T; urgent: boolean; done: (r: R) => void; fail: (e: unknown) => void }[] = []
  let busy = false, timer: ReturnType<typeof setTimeout> | null = null
  const next = () => {
    if (busy || !line.length) return
    let at = line.findIndex(x => x.urgent)
    if (at < 0) {
      if (hold()) { timer ??= setTimeout(() => { timer = null; next() }, RECHECK_MS); return }
      at = 0
    }
    if (timer) { clearTimeout(timer); timer = null }
    const [turn] = line.splice(at, 1)
    busy = true
    void work(turn.item).then(turn.done, turn.fail).finally(() => { busy = false; next() })
  }
  return (item, urgent = false) => new Promise((done, fail) => { line.push({ item, urgent, done, fail }); next() })
}

const opened = new Map<string, Promise<Model>>()

// `from`: a file beside the node_modules that hold onnxruntime-node.
export function openModel(from: string, model: string): Promise<Model> {
  let made = opened.get(model)
  if (!made) {
    opened.set(model, (made = start(from, model)))
    made.catch(() => opened.delete(model))
  }
  return made
}

async function start(from: string, model: string): Promise<Model> {
  if (threadsStopping()) throw new Error('the app is leaving')
  const worker = new Worker(CODE, { eval: true, workerData: { from, model, plain: plainOf(model), threads: THREADS } })
  watchThread(worker)
  const waiting = new Map<number, Waiting>()
  let n = 0, gone: Error | null = null
  const lose = (e: Error) => { gone = e; opened.delete(model); waiting.forEach(w => w.fail(e)); waiting.clear() }
  const ready = new Promise<Float32Array>((done, fail) => waiting.set(0, { done, fail }))
  worker.on('message', ({ id, data, error }: Reply) => {
    const w = waiting.get(id)
    waiting.delete(id)
    if (error) w?.fail(new Error(error)); else w?.done(data!)
    if (!waiting.size) worker.unref()
  })
  worker.on('error', lose)
  worker.on('exit', () => lose(gone ?? new Error('the detection thread stopped')))
  await ready
  const send = oneAtATime(({ pixels, size }: { pixels: Uint8Array; size: number }) => {
    if (gone) return Promise.reject(gone)
    return new Promise<Float32Array>((done, fail) => {
      waiting.set(++n, { done, fail })
      worker.ref()
      worker.postMessage({ id: n, pixels, size }, [pixels.buffer as ArrayBuffer])
    })
  }, () => held())
  // a copy goes over: the frames are slices of one buffer
  return { run: (pixels, size, urgent) => send({ pixels: Uint8Array.from(pixels), size }, urgent) }
}
