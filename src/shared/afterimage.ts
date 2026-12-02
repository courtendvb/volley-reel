// 残像 (afterimage): the picture of an earlier moment laid faintly over the play as it goes on, only
// around the player, in a cyan monotone so the player then and the player now are told apart. It shows
// where the player was when the ball left the other hands: a reception or dig at the other team's hit
// (did the first step go in time?), an attack at the set's release (where was the run-up?). No image
// recognition: the place is the scout's click (else the zone's middle), as for the zoom (autoZoom.ts).
//   The earlier picture appears at that moment and stays until GHOST_HOLD_SEC after the player's own
//   touch, fading out over its last GHOST_FADE_SEC.
import { COURT_L_M, COURT_W_M } from './courtHeat'
import { shownAbove, type CourtFit, type Ctx, type Pt } from './courtGeometry'
import type { Flight, PlayZones } from './court'

export const GHOST_HOLD_SEC = 0.5
export const GHOST_FADE_SEC = 0.3
export const GHOST_OPACITY = 0.4
export const GHOST_TINT = '#3FD8FF'
const GHOST_RADIUS_M = 2 // the player's ground around their touch: a run-up or a first step stays inside
const GHOST_HEIGHTS = [0, 1, 2] // metres: the feet to the head, so the whole body is in
const DEFAULT_SET_SEC = 1 // an attack with no set before it in the rally

// The player's place on the court (court units, on the floor), the earlier moment and when it is gone (video seconds).
export interface GhostShot { at: Pt; refSec: number; endSec: number }

// A reception or dig: from the other team's hit (where its flight starts) to the touch; an attack: from
// the set's release (setSec before the hit; none known: DEFAULT_SET_SEC) to the hit. Other plays have none.
export function ghostShot(play: { skill: string }, zones: PlayZones | null | undefined, flight: Flight, setSec?: number | null): GhostShot | null {
  const p = zones?.points
  if (play.skill === 'R' || play.skill === 'D') {
    if (!p?.end) return null
    const touch = flight.startSec + flight.sec
    return { at: p.end, refSec: flight.startSec, endSec: touch + GHOST_HOLD_SEC }
  }
  if (play.skill === 'A') {
    if (!p?.start) return null
    const touch = flight.startSec
    return { at: p.start, refSec: touch - (setSec ?? DEFAULT_SET_SEC), endSec: touch + GHOST_HOLD_SEC }
  }
  return null
}

// How strongly it shows at `t` (0..1 of its opacity): not before the earlier moment, fading at the end.
export function ghostAlpha(g: Pick<GhostShot, 'refSec' | 'endSec'>, t: number): number {
  if (t < g.refSec || t >= g.endSec) return 0
  return Math.min(1, (g.endSec - t) / GHOST_FADE_SEC)
}

// The area kept, as polygons over the picture (0..1): the ground around the player seen at each height,
// together the body standing there. W × H: the picture's pixels, for the camera.
export function ghostArea(corners: CourtFit['corners'], W: number, H: number, at: Pt): Pt[][] {
  return GHOST_HEIGHTS.map(z => Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2
    return shownAbove(corners, W, H, at.x + (GHOST_RADIUS_M * Math.cos(a)) / COURT_W_M, at.y + (GHOST_RADIUS_M * Math.sin(a)) / COURT_L_M, z)
  }))
}

type Canvas2D = OffscreenCanvas
// The earlier picture (`frame`, any size: drawn over the w × h picture) in the cyan monotone, kept to the
// player's area with a soft edge, at `opacity`. Drawn over what is on ctx.
export function drawGhost(ctx: Ctx, w: number, h: number, corners: CourtFit['corners'], frame: CanvasImageSource, at: Pt, opacity = GHOST_OPACITY, aspect = { W: w, H: h }): void {
  const tmp: Canvas2D = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  const g = tmp.getContext('2d')!
  g.filter = 'grayscale(1) contrast(1.15)'
  g.drawImage(frame, 0, 0, w, h)
  g.filter = 'none'
  g.globalCompositeOperation = 'color' // the frame's light and dark, in the tint's colour
  g.fillStyle = GHOST_TINT
  g.fillRect(0, 0, w, h)
  g.globalCompositeOperation = 'destination-in'
  g.filter = `blur(${Math.max(2, w * 0.02).toFixed(1)}px)`
  g.fillStyle = '#fff'
  // One path of every ring, filled once: destination-in keeps what any of them covers (each fill on its own would keep only where they all meet).
  g.beginPath()
  for (const ring of ghostArea(corners, aspect.W, aspect.H, at)) {
    ring.forEach((p, i) => (i ? g.lineTo(p.x * w, p.y * h) : g.moveTo(p.x * w, p.y * h)))
    g.closePath()
  }
  g.fill('nonzero')
  ctx.save()
  ctx.globalAlpha *= opacity
  ctx.drawImage(tmp, 0, 0)
  ctx.restore()
}
