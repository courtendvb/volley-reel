// The set ball path's pictures at one size (the preview's or the export's): the floor, the tube and each
// copy, all in the box around the tube (strobe.ts).
import type { CourtFit } from '../../shared/courtGeometry'
import { drawStrobeArea, grow, keyAlpha, keyed, keysOf, medianBackground, type StrobeShot } from '../../shared/strobe'
import { grabFrames, pixelsOf, type Box } from './frameGrab'
import StrobeWorker from './strobeWorker?worker&inline'
import type { StrobeDone, StrobeJob } from './strobeWorker'

// The arithmetic goes to a worker (one for the page), once it has said it loaded; where none loads within a
// second (a page that may not start one), it is done here.
let ready: Promise<Worker | null> | null = null
let nextId = 0
const waiting = new Map<number, (d: StrobeDone) => void>()
function startWorker(): Promise<Worker | null> {
  return new Promise(resolve => {
    let w: Worker
    try { w = new StrobeWorker() } catch { resolve(null); return }
    const timer = setTimeout(() => { w.terminate(); resolve(null) }, 1000)
    w.onerror = () => { clearTimeout(timer); w.terminate(); resolve(null) }
    w.onmessage = (e: MessageEvent<StrobeDone | { ready: true }>) => {
      if ('ready' in e.data) { clearTimeout(timer); resolve(w); return }
      waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id)
    }
  })
}
async function arithmetic(frames: (ImageBitmap | null)[], area: Uint8ClampedArray, w: number, h: number): Promise<StrobeDone> {
  const worker = await (ready ??= startWorker())
  const id = ++nextId
  if (!worker) {
    const px = frames.map(b => { if (!b) return null; const p = pixelsOf(b); b.close(); return p })
    const got = px.filter((f): f is Uint8ClampedArray => !!f)
    if (got.length < 3) return { id, bg: null, stamps: [] }
    const bg = medianBackground(got), keys = keysOf(got, bg)
    return { id, bg, stamps: px.map(f => (f ? keyed(f, grow(keyAlpha(f, bg, area, keys), w, h)) : new Uint8ClampedArray(w * h * 4))) }
  }
  return new Promise(resolve => {
    waiting.set(id, resolve)
    worker.postMessage({ id, frames, area, w, h } satisfies StrobeJob, frames.flatMap(f => (f ? [f] : [])))
  })
}

// For the self-check: the last build's parts (ms).
export const buildStats = { area: 0, grab: 0, compute: 0 }

export interface StrobeImage { box: Box; bg: Uint8ClampedArray; area: Uint8ClampedArray; stamps: Uint8ClampedArray[] }

// The area's alpha over the whole picture, and the box it fills (null: nothing of it in the picture).
function areaOf(w: number, h: number, corners: CourtFit['corners'], shot: StrobeShot, aspect: { W: number; H: number }): { box: Box; area: Uint8ClampedArray } | null {
  const c = new OffscreenCanvas(w, h), ctx = c.getContext('2d', { willReadFrequently: true })!
  drawStrobeArea(ctx, w, h, corners, shot.path, aspect)
  const all = ctx.getImageData(0, 0, w, h).data
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (all[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) return null
  const box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, area = new Uint8ClampedArray(box.w * box.h)
  for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) area[y * box.w + x] = all[((y + y0) * w + x + x0) * 4 + 3]
  return { box, area }
}

export async function buildStrobe(matchId: string, shot: StrobeShot, corners: CourtFit['corners'], aspect: { W: number; H: number }, w: number, h: number): Promise<StrobeImage | null> {
  const t0 = performance.now()
  const a = areaOf(w, h, corners, shot, aspect)
  buildStats.area = performance.now() - t0
  if (!a) return null
  // The floor is the median of the copies' own frames: the ball is in a different place in each, so no
  // frames of their own are needed for it (every seek competes with the video playing on screen).
  const t1 = performance.now()
  const frames = await grabFrames(matchId, shot.stamps, w, h, a.box)
  const t2 = performance.now(); buildStats.grab = t2 - t1
  const done = await arithmetic(frames, a.area, a.box.w, a.box.h)
  buildStats.compute = performance.now() - t2 // waited for, not spent on this thread
  return done.bg ? { box: a.box, bg: done.bg, area: a.area, stamps: done.stamps } : null
}
