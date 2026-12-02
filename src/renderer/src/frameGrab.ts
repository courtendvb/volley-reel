// Frames of a match's video at given moments, as pixels (the strobe, strobe.ts): from a video element of
// its own, off screen, so the one on screen is not moved. One run at a time. The media protocol answers
// with CORS and the element asks for it, so the pixels can be read.
let el: HTMLVideoElement | null = null
let loaded = '' // the match it has open
let queue: Promise<unknown> = Promise.resolve()

const once = (v: HTMLVideoElement, ev: string, ms: number) => new Promise<void>(resolve => {
  const timer = setTimeout(done, ms)
  function done() { clearTimeout(timer); v.removeEventListener(ev, done); resolve() }
  v.addEventListener(ev, done)
})

export interface Box { x: number; y: number; w: number; h: number }

// Each moment's frame drawn over a w × h picture, and the pixels of `box` of it (RGBA rows); null for one it could not get.
async function grab(matchId: string, secs: number[], w: number, h: number, box: Box): Promise<(Uint8ClampedArray | null)[]> {
  el ??= Object.assign(document.createElement('video'), { muted: true, preload: 'auto', playsInline: true, crossOrigin: 'anonymous' })
  const v = el
  if (loaded !== matchId || v.readyState < 1) {
    const meta = once(v, 'loadedmetadata', 10000)
    v.src = `media://${matchId}/video.mp4`
    loaded = matchId
    await meta
  }
  const canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const out: (Uint8ClampedArray | null)[] = []
  for (const sec of secs) {
    if (!v.duration) { out.push(null); continue }
    const t = Math.max(0, Math.min(v.duration - 0.05, sec))
    if (Math.abs(v.currentTime - t) > 1e-3) {
      const seeked = once(v, 'seeked', 10000)
      v.currentTime = t
      await seeked
    }
    if (v.readyState < 2) await once(v, 'loadeddata', 5000)
    if (v.readyState < 2) { out.push(null); continue }
    ctx.drawImage(v, 0, 0, w, h)
    out.push(ctx.getImageData(box.x, box.y, box.w, box.h).data)
  }
  return out
}

export function grabPixels(matchId: string, secs: number[], w: number, h: number, box: Box): Promise<(Uint8ClampedArray | null)[]> {
  const run = queue.then(() => grab(matchId, secs, w, h, box)).catch(() => secs.map(() => null))
  queue = run
  return run
}
