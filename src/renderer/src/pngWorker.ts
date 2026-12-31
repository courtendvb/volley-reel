import { encodePng } from '../../shared/png'

self.onmessage = (e: MessageEvent<{ rgba: Uint8ClampedArray; w: number; h: number }>) => {
  const png = encodePng(e.data.rgba, e.data.w, e.data.h)
  self.postMessage(png, { transfer: [png.buffer] })
}
