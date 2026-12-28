// 「トラッキング」 › サーブ, the main process's part: the people round the serving team's end line in the second up to the
// hit, with the model and the waiting line of レセプション位置 (YOLOX, modelThread.ts). serveStart.ts picks the server.
import { join } from 'node:path'
import { runTool } from '../main/rallyCut.ts'
import { homography, project, type CourtFit } from '../shared/courtGeometry.ts'
import { modelFile, openModel } from './modelThread.ts'
import { START_BACK, START_FPS, START_FRAMES, START_H, START_W, type Body } from './serveStart.ts'

const SIZE = 640 // the model's input
const LEAST = 0.2, SAME = 0.65 // a person's lowest score; boxes overlapping more than this are one

export async function openStarts(dir: string) {
  const model = await openModel(join(dir, 'runtime', 'package.json'), modelFile(dir))
  return async (ffmpeg: string, video: string, court: CourtFit, near: boolean, hit: number, signal?: AbortSignal): Promise<Body[][]> => {
    // What is looked at: near, the whole width of the picture's lower part; far, round the end line with room for a jump.
    const H = homography(court.corners), a = project(H, 0, near ? 1 : 0), b = project(H, 1, near ? 1 : 0)
    const wide = Math.min(START_H, Math.max(200, (b.x - a.x) * START_W * 1.3))
    const w = Math.round(near ? START_W : wide), h = Math.round(near ? 420 : wide * 0.62), clamp = (v: number, most: number) => Math.round(Math.max(0, Math.min(most, v)))
    const x = near ? 0 : clamp((a.x + b.x) / 2 * START_W - wide / 2, START_W - w), y = near ? START_H - h : clamp(Math.max(a.y, b.y) * START_H + wide * 0.1 - h, START_H - h)
    const zoom = Math.max(w, h) / SIZE, size = SIZE * SIZE * 3
    const all = await runTool(ffmpeg, ['-v', 'error', '-ss', Math.max(0, hit - START_BACK).toFixed(3), '-i', video, '-frames:v', String(START_FRAMES),
      '-vf', `fps=${START_FPS}:round=up,scale=${START_W}:${START_H},crop=${w}:${h}:${x}:${y},scale=${Math.round(w / zoom)}:${Math.round(h / zoom)},pad=${SIZE}:${SIZE}:0:0:color=0x727272`,
      '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { binary: true, signal })
    const frames: Body[][] = []
    for (let f = 0; (f + 1) * size <= all.length; f++) {
      signal?.throwIfAborted()
      const px = all.subarray(f * size, (f + 1) * size), d = await model.run(px, SIZE, true)
      const found: { box: Body['box']; score: number }[] = []
      let at = 0
      for (const stride of [8, 16, 32]) for (let gy = 0; gy < SIZE / stride; gy++) for (let gx = 0; gx < SIZE / stride; gx++, at += 85) {
        const score = d[at + 4] * d[at + 5] // class 0: person
        if (score < LEAST) continue
        const cx = (d[at] + gx) * stride, cy = (d[at + 1] + gy) * stride, bw = Math.exp(d[at + 2]) * stride, bh = Math.exp(d[at + 3]) * stride
        found.push({ box: [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2], score })
      }
      const area = (p: Body['box']) => (p[2] - p[0]) * (p[3] - p[1])
      const overlap = (p: Body['box'], q: Body['box']) => {
        const i = Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1]))
        return i / (area(p) + area(q) - i)
      }
      const kept: Body['box'][] = []
      for (const p of found.sort((p, q) => q.score - p.score)) if (kept.every(q => overlap(p.box, q) < SAME)) kept.push(p.box)
      // The shirt: each channel's middle value over the upper body.
      const shirt = ([x0, y0, x1, y1]: Body['box']) => {
        const c: number[][] = [[], [], []], on = (v: number) => Math.max(0, Math.min(SIZE - 1, Math.round(v)))
        for (let yy = on(y0 + (y1 - y0) * 0.22); yy <= on(y0 + (y1 - y0) * 0.45); yy++) for (let xx = on(x0 + (x1 - x0) * 0.35); xx <= on(x0 + (x1 - x0) * 0.65); xx++) c.forEach((v, k) => v.push(px[(yy * SIZE + xx) * 3 + k]))
        return c.map(v => v.sort((p, q) => p - q)[v.length >> 1])
      }
      frames.push(kept.map(p => ({ box: [x + p[0] * zoom, y + p[1] * zoom, x + p[2] * zoom, y + p[3] * zoom], color: shirt(p) })))
    }
    return frames
  }
}
