// The process a model runs in (modelProcess.ts starts it): ONNX Runtime and the graphics driver under it are
// native code, and when they fall over they take the process they are in. This one holds nothing but the model.
// Built as a file of its own (electron.vite.config.ts); outside Electron the same file runs as a thread.
// It is told first which model to open, then given inputs, which it takes one at a time.
import { createRequire } from 'node:module'
import { isMainThread, parentPort as threadPort } from 'node:worker_threads'
import type { InferenceSession, Ort, ModelSetup } from './modelProcess.ts'

type Work = (input: Uint8Array) => Promise<unknown>
type Kind = (ort: Ort, s: InferenceSession, setup: ModelSetup) => Work

// YOLOX (people): a square's size x size x 3 bytes, BGR; out come the model's raw rows of 85, but
// only the first six numbers of those that may be a person, behind the row's number: all 8400 are 3 MB, which
// take longer to hand over than to use (modelThread.ts puts them back).
const LEAST = 0.05 // the readings' own limits are all higher
const people: Kind = (ort, s) => async pixels => {
  const n = pixels.length / 3, size = Math.sqrt(n), input = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) { input[i] = pixels[i * 3]; input[n + i] = pixels[i * 3 + 1]; input[2 * n + i] = pixels[i * 3 + 2] } // channel by channel, 0..255
  const d = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, size, size]) }))[s.outputNames[0]].data, rows: number[] = []
  for (let at = 0; at < d.length; at += 85) if (d[at + 4] * d[at + 5] >= LEAST) rows.push(at / 85, d[at], d[at + 1], d[at + 2], d[at + 3], d[at + 4], d[at + 5])
  return Float32Array.from(rows)
}

const SEQ = 9 // both ball models look at nine grey frames at a time

// VballNet's grid model: nine frames in, 81 numbers out: x, y (0..1 of the picture) and score, three to a frame.
const ballGrid: Kind = (ort, s, { W = 0, H = 0 }) => {
  const APART = 2 // cells
  const places = (d: Float32Array, off: number, w: number, h: number) => { // the best cell of each tile, then the best three of those apart from each other
    const cells: number[][] = [], m = w * h
    for (let ty = 0; ty < h; ty += APART) for (let tx = 0; tx < w; tx += APART) {
      let best = 0.05, bx = -1, by = -1
      for (let y = ty; y < Math.min(h, ty + APART); y++) for (let x = tx; x < Math.min(w, tx + APART); x++) { const v = d[off + y * w + x]; if (v > best) { best = v; bx = x; by = y } }
      if (bx >= 0) cells.push([bx, by, best])
    }
    return bestThree(cells, APART).map(([x, y, v]) => { const k = off + y * w + x; return [(x + d[k + m]) / w, (y + d[k + 2 * m]) / h, v] })
  }
  const input = new Float32Array(SEQ * H * W) // one for all: the nines come one at a time
  return async px => {
    for (let i = 0; i < px.length; i++) input[i] = px[i] / 255
    const o = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, SEQ, H, W]) }))[s.outputNames[0]]
    const planes = o.dims[1] / SEQ, h = o.dims[2], w = o.dims[3], out = new Float32Array(SEQ * 9)
    for (let f = 0; f < SEQ; f++) places(o.data, f * planes * w * h, w, h).forEach((p, i) => out.set(p, f * 9 + i * 3))
    return out
  }
}

// VballNet's small model: a clip's grey frames in; the three likeliest places of the ball in each frame out.
const ballClip: Kind = (ort, s, { W = 0, H = 0 }) => {
  const TILE = 14, ROUND = 6
  const places = (d: Float32Array, off: number) => {
    const peaks: number[][] = []
    for (let ty = 0; ty < H; ty += TILE) for (let tx = 0; tx < W; tx += TILE) {
      let best = 0.05, bx = -1, by = -1
      for (let y = ty; y < Math.min(H, ty + TILE); y++) for (let x = tx; x < Math.min(W, tx + TILE); x++) { const v = d[off + y * W + x]; if (v > best) { best = v; bx = x; by = y } }
      if (bx >= 0) peaks.push([bx, by, best])
    }
    return bestThree(peaks, TILE).map(([x, y, v]) => { // the middle of the spot round the peak
      let sx = 0, sy = 0, sum = 0
      for (let j = Math.max(0, y - ROUND); j <= Math.min(H - 1, y + ROUND); j++) for (let i = Math.max(0, x - ROUND); i <= Math.min(W - 1, x + ROUND); i++) { const q = d[off + j * W + i]; if (q > v / 2) { sx += i * q; sy += j * q; sum += q } }
      return [(sx / sum + 0.5) / W, (sy / sum + 0.5) / H, v]
    })
  }
  return async px => {
    const size = W * H * SEQ, seen: number[][][] = [], input = new Float32Array(size)
    for (let at = 0; at + size <= px.length; at += size) {
      for (let i = 0; i < size; i++) input[i] = px[at + i] / 255
      const d = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, SEQ, H, W]) }))[s.outputNames[0]].data
      for (let f = 0; f < SEQ; f++) seen.push(places(d, f * W * H))
    }
    return seen
  }
}

// The three with the highest scores, no two within `apart` of each other both ways.
function bestThree(spots: number[][], apart: number): number[][] {
  const top: number[][] = []
  for (const p of spots.sort((a, b) => b[2] - a[2])) if (top.length < 3 && !top.some(q => Math.abs(q[0] - p[0]) < apart && Math.abs(q[1] - p[1]) < apart)) top.push(p)
  return top
}

const KINDS = { people, ballGrid, ballClip }

async function open(setup: ModelSetup): Promise<{ work: Work; cpu: boolean }> {
  const ort = createRequire(setup.from)('onnxruntime-node') as Ort
  const onCpu = async () => ({ s: await ort.InferenceSession.create(setup.plain, { intraOpNumThreads: setup.threads, interOpNumThreads: 1 }), cpu: true })
  const { s, cpu } = setup.cpu ? await onCpu()
    : await ort.InferenceSession.create(setup.model, { executionProviders: ['dml'], executionMode: 'sequential', enableMemPattern: false }).then(s => ({ s, cpu: false }), onCpu)
  return { work: KINDS[setup.kind](ort, s, setup), cpu }
}

const alone = isMainThread // in a process of its own, else a thread
const answer = (m: object) => { if (alone) process.send?.(m); else threadPort?.postMessage(m) }
let work: Work | null = null
async function take(m: { id: number; setup?: ModelSetup; input?: Uint8Array }): Promise<void> {
  const { id } = m
  try {
    if (m.setup) { const made = await open(m.setup); work = made.work; answer({ id, value: made.cpu }) }
    else answer({ id, value: await work!(m.input!) })
  } catch (e) { answer({ id, error: String((e as Error).message || e) }) }
}
let line = Promise.resolve()
if (alone) {
  process.on('message', m => { line = line.then(() => take(m as Parameters<typeof take>[0])) })
  // The app is gone, perhaps without a word. Ended outright, not by winding down through the graphics runtime:
  // what is left behind would hold memory and the files an update has to replace.
  process.on('disconnect', () => process.kill(process.pid, 'SIGKILL'))
} else threadPort?.on('message', m => { if (m === 'stop') threadPort?.close(); else line = line.then(() => take(m)) }) // a thread ends by itself
