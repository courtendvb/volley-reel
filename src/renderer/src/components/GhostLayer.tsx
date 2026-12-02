import { useEffect, useRef } from 'react'
import { TRAIL, TRAIL_SEC, drawGhostMask, ghostOn, type GhostShot } from '../../../shared/afterimage'
import type { CourtFit } from '../../../shared/courtGeometry'
import { playback } from '../playback'

const NEAR_SEC = 0.045 // a kept frame stands for a moment this close to it
const GAP_SEC = 0.25 // a jump in the clock (a seek) drops what was kept

// 残像 on the preview: each frame shown is kept for TRAIL_SEC (at the layer's size), and while the trail is on
// the kept frames TRAIL's way back are laid over the picture, kept to the player's area. Nothing is drawn
// until the frames before it have been played: a paused jump shows no trail. On the picture, under the court.
export function GhostLayer({ size, corners, shot, aspect }: { size: { w: number; h: number }; corners: CourtFit['corners']; shot: GhostShot; aspect: { W: number; H: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = canvas.current, video = c?.parentElement?.querySelector('video')
    if (!c || !video) return
    const w = Math.max(1, Math.round(size.w)), h = Math.max(1, Math.round(size.h))
    c.width = w; c.height = h
    const ctx = c.getContext('2d')!
    const mask = new OffscreenCanvas(w, h)
    drawGhostMask(mask.getContext('2d')!, w, h, corners, shot.at, aspect)
    const work = new OffscreenCanvas(w, h), wctx = work.getContext('2d')!
    const kept: { t: number; c: OffscreenCanvas }[] = [], spare: OffscreenCanvas[] = []
    const drop = (n: number) => spare.push(...kept.splice(0, n).map(f => f.c))
    let lastT = -1
    const off = playback.subscribe(s => {
      const t = s.time
      if (t < shot.refSec - TRAIL_SEC - GAP_SEC || t >= shot.endSec) {
        if (lastT >= 0) { drop(kept.length); ctx.clearRect(0, 0, w, h); lastT = -1 }
        return
      }
      if (lastT >= 0 && (t < lastT || t - lastT > GAP_SEC)) drop(kept.length)
      if (t !== lastT) {
        const f = spare.pop() ?? new OffscreenCanvas(w, h)
        f.getContext('2d')!.drawImage(video, 0, 0, w, h)
        kept.push({ t, c: f })
        drop(kept.findIndex(k => k.t >= t - TRAIL_SEC - NEAR_SEC)) // older than the trail reaches
      }
      lastT = t
      ctx.clearRect(0, 0, w, h)
      if (!ghostOn(shot, t)) return
      wctx.clearRect(0, 0, w, h)
      for (const e of TRAIL) {
        const want = t - e.delay
        let f: { t: number; c: OffscreenCanvas } | null = null
        for (const k of kept) if (!f || Math.abs(k.t - want) < Math.abs(f.t - want)) f = k
        if (!f || Math.abs(f.t - want) > NEAR_SEC) continue
        wctx.globalAlpha = e.alpha
        wctx.drawImage(f.c, 0, 0)
      }
      wctx.globalAlpha = 1
      wctx.globalCompositeOperation = 'destination-in'
      wctx.drawImage(mask, 0, 0)
      wctx.globalCompositeOperation = 'source-over'
      ctx.drawImage(work, 0, 0)
    })
    return () => { off(); ctx.clearRect(0, 0, w, h) }
  }, [size.w, size.h, corners, shot.at.x, shot.at.y, shot.refSec, shot.endSec, aspect.W, aspect.H])

  return <canvas ref={canvas} className="ghost-layer" style={{ width: size.w, height: size.h }} />
}
