// The detection model, in a process of its own (main/modelProcess.ts). On the graphics chip (DirectML) where
// there is one, about four times as fast as the processor; else a few cores only, so the video has the rest.
// There is one such process for each model, shared by all who use it, and it is given one frame at a time:
// レセプション位置 and ブロック位置 wait in the same line instead of taking the cores from each other. A
// frame wanted on screen (urgent) goes ahead of those of a run through a match, and while the user's own
// heavy work runs (taking in a match, converting its video, writing out a video: see holdBackground) the
// frames of a run wait, so that work is not slowed.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ModelProcess } from '../main/modelProcess.ts'
import { fullRows } from './modelRows.ts'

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

// pixels: a square's size x size x 3 bytes, BGR; the answer is the model's rows of 85,
// the ones that can't be a person left at 0.
export interface Model { run(pixels: Uint8Array, size: number, urgent?: boolean): Promise<Float32Array> }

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
  const proc = new ModelProcess<Float32Array>({ kind: 'people', from, model, plain: plainOf(model), threads: THREADS, cpu: !!process.env.VR_MODEL_CPU })
  await proc.start()
  const send = oneAtATime(async ({ pixels, size }: { pixels: Uint8Array; size: number }) => fullRows(await proc.ask(pixels), size), () => held())
  // a copy goes over: the frames are slices of one buffer
  return { run: (pixels, size, urgent) => send({ pixels: Uint8Array.from(pixels), size }, urgent) }
}
