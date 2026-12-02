import { useEffect, useRef, useState } from 'react'
import { keyAlpha, keyed, stampsShown, type StrobeShot } from '../../../shared/strobe'
import type { CourtFit } from '../../../shared/courtGeometry'
import { playback } from '../playback'
import { buildStrobe, type StrobeImage } from '../strobeBuild'

// ストロボ on the preview: the copies are made once for the play (from frames of their own, so they show
// paused too), then on every frame the ones passed are laid on and the player on screen is laid back over
// them. On the picture, under the court.
export function StrobeLayer({ size, matchId, corners, shot, aspect }: { size: { w: number; h: number }; matchId: string; corners: CourtFit['corners']; shot: StrobeShot; aspect: { W: number; H: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<StrobeImage | null>(null)
  const w = Math.max(1, Math.round(size.w)), h = Math.max(1, Math.round(size.h))

  useEffect(() => {
    let live = true
    setImg(null)
    void buildStrobe(matchId, shot, corners, aspect, w, h).then(x => { if (live) setImg(x) })
    return () => { live = false }
  }, [matchId, w, h, corners, JSON.stringify(shot.area), shot.refSec, shot.touchSec, aspect.W, aspect.H])

  useEffect(() => {
    const c = canvas.current, video = c?.parentElement?.querySelector('video')
    if (!c || !video || !img) return
    c.width = w; c.height = h
    const ctx = c.getContext('2d')!
    const { box } = img
    const stamps = img.stamps.map(px => { const s = new OffscreenCanvas(box.w, box.h); s.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), box.w, box.h), 0, 0); return s })
    const cur = new OffscreenCanvas(box.w, box.h), cctx = cur.getContext('2d', { willReadFrequently: true })!
    let lastN = -1, lastT = -1
    const off = playback.subscribe(s => {
      const n = stampsShown(shot, s.time)
      if (n === 0) { if (lastN !== 0) ctx.clearRect(0, 0, w, h); lastN = 0; return }
      if (n === lastN && s.time === lastT) return
      lastN = n; lastT = s.time
      ctx.clearRect(0, 0, w, h)
      for (let k = 0; k < n; k++) ctx.drawImage(stamps[k], box.x, box.y)
      // The player now, back on top: the frame on screen in the box, kept where it differs from the floor.
      const vw = video.videoWidth, vh = video.videoHeight
      if (!vw || !vh) return
      cctx.clearRect(0, 0, box.w, box.h)
      cctx.drawImage(video, (box.x * vw) / w, (box.y * vh) / h, (box.w * vw) / w, (box.h * vh) / h, 0, 0, box.w, box.h)
      const px = cctx.getImageData(0, 0, box.w, box.h).data
      cctx.putImageData(new ImageData(keyed(px, keyAlpha(px, img.bg, img.area)), box.w, box.h), 0, 0)
      ctx.drawImage(cur, box.x, box.y)
    })
    return () => { off(); ctx.clearRect(0, 0, w, h) }
  }, [img, w, h, shot.endSec, shot.stamps.join(',')])

  return <canvas ref={canvas} className="ghost-layer" style={{ width: size.w, height: size.h }} />
}
