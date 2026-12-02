// 残像 (afterimage): the player trails the moments just gone. The last half-second's frames, a few
// steps apart, are laid over the picture fainter the older they are; what stands still (the floor, the
// walls) is the same in all of them and does not change, so only what moves leaves a trail. Kept to the
// ground around the selected play's player, and to the stretch where their move matters: from the moment
// the ball left the other hands (a reception or dig: the other team's hit; an attack: the set's release)
// until GHOST_HOLD_SEC after their own touch. No image recognition: the place is the scout's click (else
// the zone's middle), as for the zoom (autoZoom.ts).
import { COURT_L_M, COURT_W_M } from './courtHeat'
import { shownAbove, type CourtFit, type Ctx, type Pt } from './courtGeometry'
import type { Flight, PlayZones } from './court'

export const GHOST_HOLD_SEC = 0.5
// The trail: how far back each copy is (seconds) and how strongly it is laid on, oldest first; the picture
// itself keeps about half its weight where the player has moved away.
export const TRAIL: readonly { delay: number; alpha: number }[] = [
  { delay: 0.4, alpha: 0.08 }, { delay: 0.32, alpha: 0.11 }, { delay: 0.24, alpha: 0.14 }, { delay: 0.16, alpha: 0.18 }, { delay: 0.08, alpha: 0.22 },
]
export const TRAIL_SEC = TRAIL[0].delay
const GHOST_RADIUS_M = 2 // the player's ground around their touch: a run-up or a first step stays inside
const GHOST_HEIGHTS = [0, 1, 2] // metres: the feet to the head, so the whole body is in
const DEFAULT_SET_SEC = 1 // an attack with no set before it in the rally

// The player's place on the court (court units, on the floor), the earlier moment and when it is gone (video seconds).
export interface GhostShot { at: Pt; refSec: number; touchSec: number; endSec: number }

// A reception or dig: from the other team's hit (where its flight starts) to the touch; an attack: from
// the set's release (setSec before the hit; none known: DEFAULT_SET_SEC) to the hit. Other plays have none.
export function ghostShot(play: { skill: string }, zones: PlayZones | null | undefined, flight: Flight, setSec?: number | null): GhostShot | null {
  const p = zones?.points
  if (play.skill === 'R' || play.skill === 'D') {
    if (!p?.end) return null
    const touch = flight.startSec + flight.sec
    return { at: p.end, refSec: flight.startSec, touchSec: touch, endSec: touch + GHOST_HOLD_SEC }
  }
  if (play.skill === 'A') {
    if (!p?.start) return null
    const touch = flight.startSec
    return { at: p.start, refSec: touch - (setSec ?? DEFAULT_SET_SEC), touchSec: touch, endSec: touch + GHOST_HOLD_SEC }
  }
  return null
}

// Whether the trail shows at `t`.
export const ghostOn = (g: Pick<GhostShot, 'refSec' | 'endSec'>, t: number): boolean => t >= g.refSec && t < g.endSec

// The area kept, as polygons over the picture (0..1): the ground around the player seen at each height,
// together the body standing there. W × H: the picture's pixels, for the camera.
export function ghostArea(corners: CourtFit['corners'], W: number, H: number, at: Pt): Pt[][] {
  return GHOST_HEIGHTS.map(z => Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2
    return shownAbove(corners, W, H, at.x + (GHOST_RADIUS_M * Math.cos(a)) / COURT_W_M, at.y + (GHOST_RADIUS_M * Math.sin(a)) / COURT_L_M, z)
  }))
}

// The area as a soft white shape on transparent (w × h): what the trail is kept to.
export function drawGhostMask(ctx: Ctx, w: number, h: number, corners: CourtFit['corners'], at: Pt, aspect = { W: w, H: h }): void {
  ctx.save()
  ctx.filter = `blur(${Math.max(2, w * 0.02).toFixed(1)}px)`
  ctx.fillStyle = '#fff'
  // One path of every ring, filled once, so they join.
  ctx.beginPath()
  for (const ring of ghostArea(corners, aspect.W, aspect.H, at)) {
    ring.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)))
    ctx.closePath()
  }
  ctx.fill('nonzero')
  ctx.restore()
}
