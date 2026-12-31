// 打つ瞬間の目線: the empty hall (eyeHall.ts) from the match's frames, off the page's thread: a second or two of arithmetic.
import { medianBackground } from '../shared/strobe'
import type { Cam } from './eyeCam.ts'
import { wallsOf, withoutNet } from './eyeHall.ts'
import type { Hall } from './eyeDraw.ts'

export interface HallJob { frames: ImageBitmap[]; w: number; h: number; cam: Cam; net: number } // cam: seen from the camera's side

self.onmessage = (e: MessageEvent<HallJob>) => {
  const { frames, w, h, cam, net } = e.data, ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!
  const px = frames.map(b => { ctx.drawImage(b, 0, 0); b.close(); return ctx.getImageData(0, 0, w, h).data })
  const empty = medianBackground(px), hall: Hall = { px: withoutNet(empty, w, h, cam, net), w, h, walls: wallsOf(empty, w, h, cam) }
  self.postMessage(hall, { transfer: [hall.px.buffer] })
}
