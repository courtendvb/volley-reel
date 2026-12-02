import { useEffect, useRef, useState } from 'react'
import { GHOST_OPACITY, drawGhost, ghostAlpha, type GhostShot } from '../../../shared/afterimage'
import type { CourtFit } from '../../../shared/courtGeometry'
import { playback } from '../playback'
import { prepareCanvas } from '../canvas'
import { grabFrame } from '../frameGrab'

// 残像 on the preview: the frame of the earlier moment, drawn once (tinted, kept to the player's area),
// then only its opacity follows the clock (GHOST_OPACITY at most). On the picture, under the court.
export function GhostLayer({ size, matchId, corners, shot, aspect }: { size: { w: number; h: number }; matchId: string; corners: CourtFit['corners']; shot: GhostShot; aspect: { W: number; H: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState<ImageBitmap | null>(null)

  useEffect(() => {
    let live = true
    setFrame(null)
    void grabFrame(matchId, shot.refSec).then(f => { if (live) setFrame(f); else f?.close() })
    return () => { live = false }
  }, [matchId, shot.refSec])
  useEffect(() => () => frame?.close(), [frame])

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ctx = prepareCanvas(c, size.w, size.h)
    if (frame) drawGhost(ctx, size.w, size.h, corners, frame, shot.at, 1, aspect)
  }, [frame, size.w, size.h, corners, shot.at.x, shot.at.y, aspect.W, aspect.H])

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    let last = -1
    return playback.subscribe(s => {
      const a = Math.round(ghostAlpha(shot, s.time) * 100) / 100
      if (a !== last) { c.style.opacity = String(a * GHOST_OPACITY); last = a }
    })
  }, [shot.refSec, shot.endSec])

  return <canvas ref={canvas} className="ghost-layer" style={{ width: size.w, height: size.h }} />
}
