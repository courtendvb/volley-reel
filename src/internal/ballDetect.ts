// セットのタイミング (チーム専用), the main process's part: the ball's three likeliest places in every frame of a
// stretch of the video, with VballNet's grid model (MIT). setTempo.ts works out the rest from them.
// The model runs in a process of its own, on the graphics chip where there is one, as in modelThread.ts; between
// frames it waits while the user's own heavy work runs.
import { spawn } from 'node:child_process'
import { constants, setPriority } from 'node:os'
import { join } from 'node:path'
import { ModelProcess } from '../main/modelProcess.ts'
import { backgroundHeld, halfOf, plainOf } from './modelThread.ts'
import { FPS } from './setTempo.ts'

const W = 768, H = 432, SEQ = 9 // the model's input: nine grey frames
const THREADS = 4 // of the processor's, where there is no graphics chip to use
const AHEAD = 2 // nines of frames taken out of the video before the model is ready for them, 3 MB each

export const gridModel = (dir: string) => halfOf(join(dir, 'model', 'ball-grid.onnx'))

export interface BallReader {
  read(video: string, from: number, count: number, signal: AbortSignal): Promise<Float32Array> // frames from..from+count, 9 numbers each
  close(): void
}

export function openBallReader(ffmpeg: string, runtime: string, model: string): BallReader {
  const proc = new ModelProcess<Float32Array>({ kind: 'ballGrid', from: runtime, model, plain: plainOf(model), threads: THREADS, cpu: !!process.env.VR_MODEL_CPU, W, H }, 2)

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
    let before = last, latest = last, free = () => {} // the last two nines: one is handed over while the model is at the other
    last = new Promise<void>(done => { free = done })
    try {
      const need = W * H * SEQ, out = new Float32Array(count * 9)
      let chunk = new Uint8Array(need), have = 0, sent = 0
      const looks: Promise<void>[] = []
      const look = async (px: Uint8Array, at: number) => {
        while (backgroundHeld()) { signal.throwIfAborted(); await new Promise(r => setTimeout(r, 500)) }
        signal.throwIfAborted()
        const v = await proc.ask(px)
        out.set(v.subarray(0, out.length - at), at)
      }
      const send = () => {
        const px = chunk, at = sent
        sent += SEQ * 9
        chunk = new Uint8Array(need); have = 0
        const work = before.then(() => look(px, at))
        work.catch(() => {}) // heard of below
        before = latest; latest = work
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
      await before
      await latest
      signal.throwIfAborted()
      if (await ended) throw new Error(`ffmpeg: ${err.trim().split('\n').slice(-2).join(' ')}`)
      return out
    } finally { signal.removeEventListener('abort', stop); p.kill(); void Promise.allSettled([before, latest]).then(free) }
  }
  return { read, close: () => proc.close() }
}
