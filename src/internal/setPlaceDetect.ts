// セットのタイミング (チーム専用), the main process's part: the people round the ball in the frames round a set, with
// the model and the waiting line of ブロック位置 (YOLOX, modelThread.ts). setPlace.ts picks the setter.
import { join } from 'node:path'
import { runTool } from '../main/rallyCut.ts'
import type { Pt } from '../shared/courtGeometry.ts'
import { modelFile, openModel } from './modelThread.ts'
import { PLACE_FRAMES, PLACE_FROM, PLACE_H, PLACE_STEP, PLACE_W, type Body } from './setPlace.ts'

const SIZE = 640 // the model's input: a square as high as the picture, round the ball
const SURE = 0.25, SAME = 0.65

export async function openPlaces(dir: string) {
  const model = await openModel(join(dir, 'runtime', 'package.json'), modelFile(dir))
  return async (ffmpeg: string, video: string, time: number, ball: Pt, signal: AbortSignal): Promise<Body[][]> => {
    const left = Math.round(Math.max(0, Math.min(PLACE_W - PLACE_H, ball.x * PLACE_W - PLACE_H / 2))), zoom = PLACE_H / SIZE, size = SIZE * SIZE * 3
    const all = await runTool(ffmpeg, ['-v', 'error', '-ss', Math.max(0, time + PLACE_FROM).toFixed(3), '-i', video, '-frames:v', String(PLACE_FRAMES),
      '-vf', `fps=${1 / PLACE_STEP},scale=${PLACE_W}:${PLACE_H},crop=${PLACE_H}:${PLACE_H}:${left}:0,scale=${SIZE}:${SIZE}`, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { binary: true, signal, low: true })
    const frames: Body[][] = []
    for (let f = 0; (f + 1) * size <= all.length; f++) {
      signal.throwIfAborted()
      const px = all.subarray(f * size, (f + 1) * size), d = await model.run(px, SIZE)
      const found: { x: number; y: number; w: number; h: number; score: number }[] = []
      let at = 0
      for (const stride of [8, 16, 32]) for (let gy = 0; gy < SIZE / stride; gy++) for (let gx = 0; gx < SIZE / stride; gx++, at += 85) {
        const score = d[at + 4] * d[at + 5] // class 0: person
        if (score >= SURE) found.push({ x: (d[at] + gx) * stride, y: (d[at + 1] + gy) * stride, w: Math.exp(d[at + 2]) * stride, h: Math.exp(d[at + 3]) * stride, score })
      }
      type Found = (typeof found)[number]
      const overlap = (p: Found, q: Found) => {
        const i = Math.max(0, Math.min(p.x + p.w / 2, q.x + q.w / 2) - Math.max(p.x - p.w / 2, q.x - q.w / 2)) * Math.max(0, Math.min(p.y + p.h / 2, q.y + q.h / 2) - Math.max(p.y - p.h / 2, q.y - q.h / 2))
        return i / (p.w * p.h + q.w * q.h - i)
      }
      const kept: Found[] = []
      for (const p of found.sort((p, q) => q.score - p.score)) if (kept.every(q => overlap(p, q) < SAME)) kept.push(p)
      const near = (v: number) => Math.max(0, Math.min(SIZE - 1, Math.round(v)))
      const shirt = (p: Found) => { // each channel's middle value over the upper body
        const c: number[][] = [[], [], []]
        for (let y = near(p.y - p.h * 0.28); y <= near(p.y - p.h * 0.05); y++) for (let x = near(p.x - p.w * 0.15); x <= near(p.x + p.w * 0.15); x++) c.forEach((v, k) => v.push(px[(y * SIZE + x) * 3 + k]))
        return c.map(v => v.sort((a, b) => a - b)[v.length >> 1])
      }
      frames.push(kept.map(p => ({ x0: left + (p.x - p.w / 2) * zoom, y0: (p.y - p.h / 2) * zoom, x1: left + (p.x + p.w / 2) * zoom, y1: (p.y + p.h / 2) * zoom, color: shirt(p) })))
    }
    return frames
  }
}
