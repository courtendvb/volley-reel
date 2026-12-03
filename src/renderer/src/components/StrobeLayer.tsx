import { useEffect, useRef, useState } from 'react'
import { stampsShown, type StrobeShot } from '../../../shared/strobe'
import type { CourtFit } from '../../../shared/courtGeometry'
import { playback } from '../playback'
import { buildStrobe, type StrobeImage } from '../strobeBuild'
import { movingCut } from '../strobeGl'

// For the self-check: how many frames were laid on and the time they took (ms).
export const strobeStats = { frames: 0, ms: 0 }

// セットの軌道 on the preview: the copies are made once for the set (from frames of their own, so they show
// paused too) and laid together whenever one more has passed; on every frame what moves on screen is cut out on
// the graphics card (strobeGl.ts) and laid back over them. On the picture, under the court.
export function StrobeLayer({ size, matchId, corners, shot, aspect }: { size: { w: number; h: number }; matchId: string; corners: CourtFit['corners']; shot: StrobeShot; aspect: { W: number; H: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<StrobeImage | null>(null)
  const w = Math.max(1, Math.round(size.w)), h = Math.max(1, Math.round(size.h))

  useEffect(() => {
    let live = true
    setImg(null)
    void buildStrobe(matchId, shot, corners, aspect, w, h).then(x => { if (live) setImg(x) })
    return () => { live = false }
  }, [matchId, w, h, corners, JSON.stringify(shot.path), shot.refSec, shot.touchSec, aspect.W, aspect.H])

  useEffect(() => {
    const c = canvas.current, video = c?.parentElement?.querySelector('video')
    if (!c || !video || !img) return
    c.width = w; c.height = h
    const ctx = c.getContext('2d')!
    const { box } = img
    const stamps = img.stamps.map(px => { const s = new OffscreenCanvas(box.w, box.h); s.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), box.w, box.h), 0, 0); return s })
    const passed = new OffscreenCanvas(box.w, box.h), pctx = passed.getContext('2d')! // the copies passed so far, laid together
    const cut = movingCut(box.w, box.h, img.bg, img.area)
    let lastN = -1, lastT = -1
    const off = playback.subscribe(s => {
      const n = stampsShown(shot, s.time)
      if (n === 0) { if (lastN !== 0) ctx.clearRect(0, 0, w, h); lastN = 0; return }
      if (n === lastN && s.time === lastT) return
      const t0 = performance.now()
      if (n !== lastN) { pctx.clearRect(0, 0, box.w, box.h); for (let k = 0; k < n; k++) pctx.drawImage(stamps[k], 0, 0) }
      lastN = n; lastT = s.time
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(passed, box.x, box.y)
      const vw = video.videoWidth, vh = video.videoHeight
      if (cut && vw && vh && cut.draw(video, { x: (box.x * vw) / w, y: (box.y * vh) / h, w: (box.w * vw) / w, h: (box.h * vh) / h })) ctx.drawImage(cut.canvas, box.x, box.y)
      strobeStats.frames++; strobeStats.ms += performance.now() - t0
    })
    return () => { off(); cut?.dispose(); ctx.clearRect(0, 0, w, h) }
  }, [img, w, h, shot.endSec, shot.stamps.join(',')])

  return <canvas ref={canvas} className="ball-layer" style={{ width: size.w, height: size.h }} />
}
