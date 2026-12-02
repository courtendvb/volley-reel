// セットの軌道: the set's real ball, cut out of the video along its path and laid on the picture as a
// strobe (連続分解写真). No image recognition, but the picture itself tells the ball from what stays still:
//   the path is a tube in the picture along the set's flight curve (court.ts flightZ), from where it was set to
//   the attacker's hit; the floor without the ball is the median of STROBE_BG_SAMPLES frames over the stretch
//   (the ball is somewhere else in nearly all of them), and each copy keeps only what differs from it (by luma,
//   softly between STROBE_KEY and twice that) inside the tube. The picture on screen is laid back on top the
//   same way, so the copies stay behind what moves now.
// The pixels are RGBA rows of one size (a box of the picture around the tube).
import { flightTiming, flightZ, playPoints, setSpotOf } from './court'
import { shownAbove, type CourtFit, type Ctx } from './courtGeometry'
import { setBefore } from './setChart'
import type { Play } from './types'

export const STROBE_BG_SAMPLES = 9
export const STROBE_KEY = 24 // luma 0..255

// path: the ball's path (court units across and along, z in metres up); refSec … touchSec: the stretch the
// copies are taken over (stamps: their moments); endSec: when they go.
export interface StrobeShot { path: { x: number; y: number; z: number }[]; refSec: number; touchSec: number; endSec: number; stamps: number[] }

const evenly = (a: number, b: number, n: number) => Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1))

// The DVW's time is to the second, so the copies are taken over the set's flight with BALL_MARGIN_SEC either
// side, BALL_COUNT of them: the ball is caught in some of them wherever it really was. The tube is BALL_TUBE of
// the picture's width.
export const BALL_COUNT = 16
export const BALL_MARGIN_SEC = 0.6
export const BALL_HOLD_SEC = 1.5
export const BALL_TUBE = 0.045
const PATH_STEPS = 24

// The set for a selected set, or the one before a selected attack; its path from where it was set to the
// attacker's hit (its own end, else the attack's start), and when it flew. Null when there is no set or no place.
export function setPathShot(play: Play, plays: Play[], fit: CourtFit, offsetSec: number): StrobeShot | null {
  const set = play.skill === 'E' ? play : play.skill === 'A' ? setBefore(plays, play) : null
  if (!set) return null
  const sp = playPoints(set, fit)
  const i = plays.indexOf(set), next = plays[i + 1]
  const attack = play.skill === 'A' ? play : next && next.skill === 'A' && next.side === set.side && next.rallyId === set.rallyId ? next : null
  const end = sp.end ?? (attack ? playPoints(attack, fit).start : null)
  const start = sp.start ?? setSpotOf(set, fit)?.at ?? null
  if (!start || !end) return null
  const p = { ...sp, start, end }
  const path = Array.from({ length: PATH_STEPS + 1 }, (_, k) => { const s = k / PATH_STEPS; return { x: start.x + (end.x - start.x) * s, y: start.y + (end.y - start.y) * s, z: flightZ(p, s) } })
  const f = flightTiming(set, offsetSec)
  const a = f.startSec - BALL_MARGIN_SEC, b = f.startSec + f.sec + BALL_MARGIN_SEC
  return { path, refSec: a, touchSec: b, stamps: evenly(a, b, BALL_COUNT), endSec: b + BALL_HOLD_SEC }
}

// The tube as a soft white shape on transparent (w × h). W × H: the picture's pixels, for the camera.
export function drawStrobeArea(ctx: Ctx, w: number, h: number, corners: CourtFit['corners'], path: StrobeShot['path'], aspect = { W: w, H: h }): void {
  ctx.save()
  ctx.filter = `blur(${Math.max(2, w * 0.008).toFixed(1)}px)`
  ctx.strokeStyle = '#fff'; ctx.lineWidth = w * BALL_TUBE; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.beginPath()
  path.forEach((q, i) => { const p = shownAbove(corners, aspect.W, aspect.H, q.x, q.y, q.z); return i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h) })
  ctx.stroke()
  ctx.restore()
}

// The frames the floor is made from: even over the stretch, a little before it to the end of the hold.
export function backgroundTimes(s: Pick<StrobeShot, 'refSec' | 'endSec'>): number[] {
  const a = s.refSec - 0.4, b = s.endSec
  return Array.from({ length: STROBE_BG_SAMPLES }, (_, k) => a + ((b - a) * k) / (STROBE_BG_SAMPLES - 1))
}

// The copies showing at `t` (their indexes): those already passed, until the end.
export const stampsShown = (s: Pick<StrobeShot, 'stamps' | 'endSec'>, t: number): number => (t >= s.endSec ? 0 : s.stamps.filter(x => x <= t).length)

const lumaAt = (p: ArrayLike<number>, i: number) => 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]

// The median of each channel over the frames (RGBA, the same size), opaque.
export function medianBackground(frames: ArrayLike<number>[]): Uint8ClampedArray<ArrayBuffer> {
  const n = frames[0]?.length ?? 0, out = new Uint8ClampedArray(n), v = new Array<number>(frames.length)
  for (let i = 0; i < n; i += 4) {
    for (let c = 0; c < 3; c++) {
      for (let f = 0; f < frames.length; f++) v[f] = frames[f][i + c]
      v.sort((a, b) => a - b)
      out[i + c] = v[v.length >> 1]
    }
    out[i + 3] = 255
  }
  return out
}

// How much of each pixel of `frame` is something moving (the ball), 0..255: by its luma's distance from the floor's, soft
// from `key` to twice it, and no more than the area allows (`area`: one alpha per pixel; none: all of it).
export function keyAlpha(frame: ArrayLike<number>, bg: ArrayLike<number>, area?: ArrayLike<number> | null, key = STROBE_KEY): Uint8ClampedArray<ArrayBuffer> {
  const n = frame.length >> 2, out = new Uint8ClampedArray(n)
  for (let p = 0; p < n; p++) {
    const d = Math.abs(lumaAt(frame, p * 4) - lumaAt(bg, p * 4))
    const a = Math.max(0, Math.min(1, (d - key) / key))
    out[p] = a * (area ? area[p] : 255)
  }
  return out
}

// The frame as a copy: its colour, with keyAlpha as its alpha.
export function keyed(frame: ArrayLike<number>, alpha: ArrayLike<number>): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(frame.length)
  for (let p = 0, i = 0; i < frame.length; p++, i += 4) { out[i] = frame[i]; out[i + 1] = frame[i + 1]; out[i + 2] = frame[i + 2]; out[i + 3] = alpha[p] }
  return out
}
