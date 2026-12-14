// The detection model on a thread of its own. onnxruntime-node holds the thread it is called on for as
// long as a frame takes, and the main process is also what serves the video: run there, playback
// stutters. A few cores only, so the video has the rest.
// There is one such thread for each model, shared by all who use it, and it is given one frame at a time:
// レセプション位置 and ブロック位置 wait in the same line instead of taking the cores from each other. A
// frame wanted on screen (urgent) goes ahead of those of a run through a match.
import { Worker } from 'node:worker_threads'

const THREADS = 4

const CODE = `
const { parentPort, workerData } = require('node:worker_threads')
const ort = require('node:module').createRequire(workerData.from)('onnxruntime-node')
const open = ort.InferenceSession.create(workerData.model, { intraOpNumThreads: workerData.threads, interOpNumThreads: 1 })
open.then(() => parentPort.postMessage({ id: 0 }), e => parentPort.postMessage({ id: 0, error: String(e.message || e) }))
parentPort.on('message', async ({ id, input, shape }) => {
  try {
    const session = await open
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, shape) })
    parentPort.postMessage({ id, data: out[session.outputNames[0]].data })
  } catch (e) { parentPort.postMessage({ id, error: String(e.message || e) }) }
})
`

export interface Model { run(input: Float32Array, shape: number[], urgent?: boolean): Promise<Float32Array> }

interface Reply { id: number; data?: Float32Array; error?: string }
type Waiting = { done: (data: Float32Array) => void; fail: (e: Error) => void }

// One thing at a time through `work`: the urgent ones first, else as they came.
export function oneAtATime<T, R>(work: (item: T) => Promise<R>): (item: T, urgent?: boolean) => Promise<R> {
  const line: { item: T; urgent: boolean; done: (r: R) => void; fail: (e: unknown) => void }[] = []
  let busy = false
  const next = () => {
    if (busy || !line.length) return
    const at = Math.max(0, line.findIndex(x => x.urgent))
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
  const worker = new Worker(CODE, { eval: true, workerData: { from, model, threads: THREADS } })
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
  const send = oneAtATime(({ input, shape }: { input: Float32Array; shape: number[] }) => {
    if (gone) return Promise.reject(gone)
    return new Promise<Float32Array>((done, fail) => {
      waiting.set(++n, { done, fail })
      worker.ref()
      worker.postMessage({ id: n, input, shape }, [input.buffer as ArrayBuffer])
    })
  })
  return { run: (input, shape, urgent) => send({ input, shape }, urgent) }
}
