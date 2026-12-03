// The set path's work that would hold up the page (strobeBuild.ts), off its thread: reading the copies' frames
// back as pixels (up to 160 ms a frame on the page), the floor as their median, each pixel's key from how much
// it moves about (keysOf), and each copy keyed against the floor inside the tube, its edge filled out (grow).
import { grow, keyAlpha, keyed, keysOf, medianBackground } from '../../shared/strobe'

export interface StrobeJob { id: number; frames: (ImageBitmap | null)[]; area: Uint8ClampedArray; w: number; h: number }
export interface StrobeDone { id: number; bg: Uint8ClampedArray | null; stamps: Uint8ClampedArray[] }

self.postMessage({ ready: true }) // it loaded: the page may send work

self.onmessage = (e: MessageEvent<StrobeJob>) => {
  const { id, frames: bitmaps, area, w, h } = e.data
  const canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const frames = bitmaps.map(b => {
    if (!b) return null
    ctx.clearRect(0, 0, w, h); ctx.drawImage(b, 0, 0); b.close()
    return ctx.getImageData(0, 0, w, h).data
  })
  const got = frames.filter((f): f is Uint8ClampedArray<ArrayBuffer> => !!f)
  if (got.length < 3) { self.postMessage({ id, bg: null, stamps: [] } satisfies StrobeDone); return }
  const bg = medianBackground(got), keys = keysOf(got, bg)
  const stamps = frames.map(f => (f ? keyed(f, grow(keyAlpha(f, bg, area, keys), w, h)) : new Uint8ClampedArray(w * h * 4)))
  self.postMessage({ id, bg, stamps } satisfies StrobeDone, { transfer: [bg.buffer, ...stamps.map(s => s.buffer)] })
}
