// The set ball path's pictures at one size (the preview's or the export's): the floor, the tube and each
// copy, all in the box around the tube (strobe.ts).
import type { CourtFit } from '../../shared/courtGeometry'
import { drawStrobeArea, keyAlpha, keyed, medianBackground, type StrobeShot } from '../../shared/strobe'
import { grabPixels, type Box } from './frameGrab'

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
  const a = areaOf(w, h, corners, shot, aspect)
  if (!a) return null
  // The floor is the median of the copies' own frames: the ball is in a different place in each, so no
  // frames of their own are needed for it (every seek competes with the video playing on screen).
  const frames = await grabPixels(matchId, shot.stamps, w, h, a.box)
  const got = frames.filter((f): f is Uint8ClampedArray => !!f)
  if (got.length < 3) return null
  const bg = medianBackground(got)
  const stamps = frames.map(f => (f ? keyed(f, keyAlpha(f, bg, a.area)) : new Uint8ClampedArray(a.box.w * a.box.h * 4)))
  return { box: a.box, bg, area: a.area, stamps }
}
