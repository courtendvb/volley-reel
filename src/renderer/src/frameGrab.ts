// One frame of a match's video at a moment, as a picture (for the afterimage, afterimage.ts): from a
// video element of its own, off screen, so the one on screen is not moved. One grab at a time.
let el: HTMLVideoElement | null = null
let loaded = '' // the match it has open
let queue: Promise<unknown> = Promise.resolve()

const once = (v: HTMLVideoElement, ev: string, ms: number) => new Promise<void>(resolve => {
  const timer = setTimeout(done, ms)
  function done() { clearTimeout(timer); v.removeEventListener(ev, done); resolve() }
  v.addEventListener(ev, done)
})

async function grab(matchId: string, sec: number): Promise<ImageBitmap | null> {
  el ??= Object.assign(document.createElement('video'), { muted: true, preload: 'auto', playsInline: true, crossOrigin: 'anonymous' }) // read as CORS, so its frames can be put in a canvas and saved
  const v = el
  if (loaded !== matchId || v.readyState < 1) {
    const meta = once(v, 'loadedmetadata', 10000)
    v.src = `media://${matchId}/video.mp4`
    loaded = matchId
    await meta
  }
  if (!v.duration) return null
  const t = Math.max(0, Math.min(v.duration - 0.05, sec))
  if (Math.abs(v.currentTime - t) > 1e-3) {
    const seeked = once(v, 'seeked', 10000)
    v.currentTime = t
    await seeked
  }
  if (v.readyState < 2) await once(v, 'loadeddata', 5000)
  return v.readyState >= 2 ? createImageBitmap(v) : null
}

export function grabFrame(matchId: string, sec: number): Promise<ImageBitmap | null> {
  const run = queue.then(() => grab(matchId, sec)).catch(() => null)
  queue = run
  return run
}
