// Frames of a match's video at given moments, for the set path (strobe.ts): from a video element of its own,
// off screen, so the one on screen is not moved. One run at a time. Each frame comes as a picture of the box
// only (createImageBitmap, which does not hold up the page); reading its pixels is left to whoever needs them
// (the worker, strobeWorker.ts): drawing a video frame into a canvas here and reading it back held the page
// for up to 160 ms a frame. The media protocol answers with CORS and the element asks for it, so the pixels
// can be read.
let el: HTMLVideoElement | null = null
let loaded = '' // the match it has open
let queue: Promise<unknown> = Promise.resolve()

const once = (v: HTMLVideoElement, ev: string, ms: number) => new Promise<void>(resolve => {
  const timer = setTimeout(done, ms)
  function done() { clearTimeout(timer); v.removeEventListener(ev, done); resolve() }
  v.addEventListener(ev, done)
})

// For the self-check: the longest any one step took on this thread (ms) while getting a frame.
export const grabStats = { longestDraw: 0, longestSeek: 0 }

export interface Box { x: number; y: number; w: number; h: number }

// Each moment's frame, `box` of it as laid over a w × h picture, at the box's size; null for one it could not get.
async function grab(matchId: string, secs: number[], w: number, h: number, box: Box): Promise<(ImageBitmap | null)[]> {
  el ??= Object.assign(document.createElement('video'), { muted: true, preload: 'auto', playsInline: true, crossOrigin: 'anonymous' })
  const v = el
  if (loaded !== matchId || v.readyState < 1) {
    const meta = once(v, 'loadedmetadata', 10000)
    v.src = `media://${matchId}/video.mp4`
    loaded = matchId
    await meta
  }
  const out: (ImageBitmap | null)[] = []
  for (const sec of secs) {
    if (!v.duration) { out.push(null); continue }
    const t = Math.max(0, Math.min(v.duration - 0.05, sec))
    const ts = performance.now()
    if (Math.abs(v.currentTime - t) > 1e-3) {
      const seeked = once(v, 'seeked', 10000)
      v.currentTime = t
      await seeked
    }
    grabStats.longestSeek = Math.max(grabStats.longestSeek, performance.now() - ts)
    if (v.readyState < 2) await once(v, 'loadeddata', 5000)
    if (v.readyState < 2 || !v.videoWidth) { out.push(null); continue }
    const td = performance.now(), kx = v.videoWidth / w, ky = v.videoHeight / h
    const bitmap = createImageBitmap(v, box.x * kx, box.y * ky, box.w * kx, box.h * ky, { resizeWidth: box.w, resizeHeight: box.h, resizeQuality: 'medium' })
    grabStats.longestDraw = Math.max(grabStats.longestDraw, performance.now() - td)
    out.push(await bitmap.catch(() => null))
  }
  return out
}

export function grabFrames(matchId: string, secs: number[], w: number, h: number, box: Box): Promise<(ImageBitmap | null)[]> {
  const run = queue.then(() => grab(matchId, secs, w, h, box)).catch(() => secs.map(() => null))
  queue = run
  return run
}

// A picture's pixels (RGBA rows), read here: for where no worker could take it.
export function pixelsOf(b: ImageBitmap): Uint8ClampedArray {
  const c = new OffscreenCanvas(b.width, b.height), ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(b, 0, 0)
  return ctx.getImageData(0, 0, b.width, b.height).data
}
