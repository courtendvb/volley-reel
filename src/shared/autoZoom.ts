// オート・ズーム: the picture closes in on the player who touches the ball, around the touch, and
// opens out again, so a knee, a step or a setter's body can be seen in a wide shot of the hall. No
// image recognition: the player's place is the scout's click on the court (or the middle of the coded
// zone), put on the picture by the fitted court, raised to the height of the body.
//   Its timing: it starts closing in ZOOM_BEFORE_SEC before the touch and is gone ZOOM_SEC later (both set on
//   the 表示 tab: the DVW's time is to the second and a video is often a little behind it). The way in and the
//   way out each take ZOOM_RAMP of that (at most ZOOM_RAMP_MAX_SEC); between them it holds. The view keeps
//   inside the picture (no black edges), so near an edge the player is off the middle.
import { shownAbove, type CourtFit, type Pt } from './courtGeometry'
import type { Flight, PlayZones } from './court'

export const ZOOM_BEFORE_SEC = 0.8
export const ZOOM_SEC = 1.6
export const ZOOM_BEFORE_RANGE = { min: -1, max: 3, step: 0.1 } // below 0: it starts after the touch
export const ZOOM_SEC_RANGE = { min: 0.6, max: 6, step: 0.1 }
const ZOOM_RAMP = 0.375, ZOOM_RAMP_MAX_SEC = 0.6
const inRange = (r: { min: number; max: number }) => (x: unknown): number | undefined =>
  typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(r.min, Math.min(r.max, x)) * 10) / 10 : undefined
export const cleanZoomBefore = inRange(ZOOM_BEFORE_RANGE)
export const cleanZoomSec = inRange(ZOOM_SEC_RANGE)
export const ZOOM_SCALE = 1.8 // how far in, unless the style says
export const ZOOM_SCALE_RANGE = { min: 1.2, max: 3, step: 0.1 }
export const cleanZoomScale = (x: unknown): number | undefined =>
  typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(ZOOM_SCALE_RANGE.min, Math.min(ZOOM_SCALE_RANGE.max, x)) * 10) / 10 : undefined

// Where the player shows (0..1 over the picture) and when they touch the ball (video seconds).
export interface ZoomShot { at: Pt; sec: number }

// The part of the picture shown: its top-left (0..1) and its size, 1 / scale of the picture's.
export interface ZoomView { x: number; y: number; size: number }
export const FULL_VIEW: ZoomView = { x: 0, y: 0, size: 1 }

// How high the middle of the body is, in metres: a jumping attacker or blocker higher up.
// A set or an attack on the near half is looked at 0.3 m higher: the near court's picture is large and the
// eye goes to the hands and the ball above the body (v: 0 far end line .. 1 near end line).
const NEAR_LIFT = 0.3
const bodyZ = (skill: string, v: number) => (skill === 'A' || skill === 'B' ? 1.6 : 1) + ((skill === 'A' || skill === 'E') && v > 0.5 ? NEAR_LIFT : 0)

// The shot for a play: a serve, an attack or a set from where it was played (the start), a reception,
// a dig or a block where the ball came to (the end); none for another kind of play or without a place.
// The touch is the play's time: a reception's or dig's flight ends on it, the others' begin there.
// W × H: the picture's pixels, for the camera that raises the point to the body.
export function zoomShot(play: { skill: string; shotCode?: string }, zones: PlayZones | null | undefined, fit: Pick<CourtFit, 'corners'>,
  flight: Flight, W: number, H: number): ZoomShot | null {
  const p = zones?.points
  const atStart = play.skill === 'S' || play.skill === 'A' || play.skill === 'E'
  const atEnd = play.skill === 'R' || play.skill === 'D' || play.skill === 'B'
  const spot = atStart ? p?.start : atEnd ? p?.end : null
  if (!spot) return null
  const at = shownAbove(fit.corners, W, H, spot.x, spot.y, bodyZ(play.skill, spot.y))
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return null
  const sec = play.shotCode ? flight.startSec + flight.sec : flight.startSec
  return { at: { x: Math.max(0, Math.min(1, at.x)), y: Math.max(0, Math.min(1, at.y)) }, sec }
}

const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)

// How far in, 0 (the whole picture) to 1 (all the way), at `t`, for keys a < b ≤ c < d in the same clock.
export function zoomAmount(keys: readonly number[], t: number): number {
  const [a, b, c, d] = keys
  if (t <= a || t >= d) return 0
  if (t < b) return easeInOutCubic((t - a) / (b - a))
  if (t <= c) return 1
  return easeInOutCubic((d - t) / (d - c))
}

// The keys of a shot in video time, with the 表示 tab's timing (none: the usual).
export function zoomKeys(shot: ZoomShot, timing?: { zoomBefore?: number; zoomSec?: number }): number[] {
  const len = timing?.zoomSec ?? ZOOM_SEC, a = shot.sec - (timing?.zoomBefore ?? ZOOM_BEFORE_SEC)
  const ramp = Math.min(ZOOM_RAMP_MAX_SEC, len * ZOOM_RAMP)
  return [a, a + ramp, a + len - ramp, a + len]
}

// The view at an amount: centred on the player as far as the picture lets it.
export function zoomView(at: Pt, amount: number, scale = ZOOM_SCALE): ZoomView {
  if (amount <= 0) return FULL_VIEW
  const size = 1 / (1 + (scale - 1) * Math.min(1, amount))
  const keep = (c: number) => Math.max(0, Math.min(1 - size, c - size / 2))
  return { x: keep(at.x), y: keep(at.y), size }
}

// The same as an ffmpeg perspective filter for the export: `keys` in seconds into the clip as played
// (the filter counts frames from 1: the first frame is 0 s). The four corners of the view are
// sent to the corners of the picture, worked out again every frame; outside the keys it is the
// picture as it is, pixel for pixel.
export function zoomFilter(at: Pt, keys: readonly number[], scale: number, fps: number): string {
  const n = (x: number) => x.toFixed(4)
  const [a, b, c, d] = keys
  // ld(0): time; ld(1): how far through the ramp, 0..1 (before c the way in, which is 1 while held; after
  // it the way out); ld(2): amount; ld(3): size; ld(4)/ld(5): left/top (0..1).
  const ramp = `st(1,max(0,min(1,if(lt(ld(0),${n(c)}),(ld(0)-${n(a)})/${n(b - a)},(${n(d)}-ld(0))/${n(d - c)}))))`
  const ease = 'if(lt(ld(1),0.5),4*pow(ld(1),3),1-pow(2-2*ld(1),3)/2)'
  const keep = (v: number) => `max(0,min(1-ld(3),${n(v)}-ld(3)/2))`
  const view = `st(0,(in-1)/${n(fps)});${ramp};st(2,${ease});st(3,1/(1+${n(scale - 1)}*ld(2)));st(4,${keep(at.x)});st(5,${keep(at.y)})`
  const left = `${view};W*ld(4)`, right = `${view};W*(ld(4)+ld(3))`, top = `${view};H*ld(5)`, bottom = `${view};H*(ld(5)+ld(3))`
  return `perspective=x0='${left}':y0='${top}':x1='${right}':y1='${top}':x2='${left}':y2='${bottom}':x3='${right}':y3='${bottom}':interpolation=cubic:eval=frame`
}
