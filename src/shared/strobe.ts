// ストロボ (連続分解写真): the player's move from the moment the ball left the other hands to their touch, as
// STROBE_COUNT copies of them laid on the picture at even steps, each appearing as the play passes it and
// all of them held for STROBE_HOLD_SEC after the touch. Same place and moment as the afterimage
// (afterimage.ts); no image recognition, but the picture itself tells the player from the floor:
//   the floor without the player is the median of STROBE_BG_SAMPLES frames over the stretch (the player is
//   somewhere else in most of them), and a copy keeps only what differs from it (by luma, softly between
//   STROBE_KEY and twice that). The player now is laid back on top the same way, so the copies stay behind them.
// All of it inside the area around the player; the pixels are RGBA rows of one size (a box of the picture).
import { drawGhostMask, type GhostShot } from './afterimage'
import { flightTiming, flightZ, playPoints, setSpotOf, type Flight } from './court'
import { shownAbove, type CourtFit, type Ctx, type Pt } from './courtGeometry'
import { setBefore } from './setChart'
import type { Play } from './types'

export const STROBE_COUNT = 5
export const STROBE_HOLD_SEC = 1.2
export const STROBE_BG_SAMPLES = 9
export const STROBE_KEY = 24 // luma 0..255

// Where the copies are kept to: the ground around a player (court units), or a tube along the ball's path
// (court units across and along, z in metres up).
export type StrobeArea = { kind: 'player'; at: Pt } | { kind: 'path'; path: { x: number; y: number; z: number }[] }
// refSec … touchSec: the stretch the copies are taken over; endSec: when they go.
export interface StrobeShot { area: StrobeArea; refSec: number; touchSec: number; endSec: number; stamps: number[] }

const evenly = (a: number, b: number, n: number) => Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1))

export function strobeShot(g: GhostShot): StrobeShot {
  return { area: { kind: 'player', at: g.at }, refSec: g.refSec, touchSec: g.touchSec, stamps: evenly(g.refSec, g.touchSec, STROBE_COUNT), endSec: g.touchSec + STROBE_HOLD_SEC }
}

// ボールの軌道 (a serve or a set): the real ball, cut out along its path. The DVW's time is to the second,
// so the copies are taken over the flight with BALL_MARGIN_SEC either side, one every BALL_STEP_SEC (within
// BALL_MIN … BALL_MAX of them): the ball is caught in some of them wherever it really was. The path's tube
// is BALL_TUBE of the picture's width.
export const BALL_STEP_SEC = 0.12
export const BALL_MIN = 12
export const BALL_MAX = 24
export const BALL_MARGIN_SEC = 0.6
export const BALL_HOLD_SEC = 1.5
export const BALL_TUBE = 0.045
const PATH_STEPS = 24

type PathPoints = { start: Pt; end: Pt; startZ?: number; endZ?: number; arc?: number }
function ballShot(p: PathPoints, f: Flight): StrobeShot {
  const path = Array.from({ length: PATH_STEPS + 1 }, (_, k) => { const s = k / PATH_STEPS; return { x: p.start.x + (p.end.x - p.start.x) * s, y: p.start.y + (p.end.y - p.start.y) * s, z: flightZ(p, s) } })
  const a = f.startSec - BALL_MARGIN_SEC, b = f.startSec + f.sec + BALL_MARGIN_SEC
  const n = Math.max(BALL_MIN, Math.min(BALL_MAX, Math.round((b - a) / BALL_STEP_SEC) + 1))
  return { area: { kind: 'path', path }, refSec: a, touchSec: b, stamps: evenly(a, b, n), endSec: b + BALL_HOLD_SEC }
}

// The ball's path for the selected play: a serve, or the serve a reception answers, from the server's hit to
// where it landed or was received (its flight: `flight`, with the serve's marked hit and touch when the
// clip has them, else from the DVW); a set, or the one before an attack (setPathShot). Null for other plays.
export function ballPathShot(play: Play, plays: Play[], fit: CourtFit, offsetSec: number, flight?: Flight | null): StrobeShot | null {
  if (play.skill === 'S' || play.skill === 'R') {
    const p = playPoints(play, fit)
    if (!p.start || !p.end) return null
    let f = flight ?? flightTiming(play, offsetSec)
    // A serve is usually logged in the same second as its reception, so unless its hit is marked (the flight
    // then starts elsewhere than at its DVW time) the flight is taken as ending at the reception's time.
    if (play.skill === 'S' && Math.abs(f.startSec - (play.time + offsetSec)) < 1e-6) {
      const next = plays[plays.indexOf(play) + 1]
      if (next && next.skill === 'R' && next.rallyId === play.rallyId) f = flightTiming(next, offsetSec)
    }
    return ballShot({ ...p, start: p.start, end: p.end }, f)
  }
  return setPathShot(play, plays, fit, offsetSec)
}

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
  return ballShot({ ...sp, start, end }, flightTiming(set, offsetSec))
}

// The area as a soft white shape on transparent (w × h). W × H: the picture's pixels, for the camera.
export function drawStrobeArea(ctx: Ctx, w: number, h: number, corners: CourtFit['corners'], area: StrobeArea, aspect = { W: w, H: h }): void {
  if (area.kind === 'player') { drawGhostMask(ctx, w, h, corners, area.at, aspect); return }
  ctx.save()
  ctx.filter = `blur(${Math.max(2, w * 0.008).toFixed(1)}px)`
  ctx.strokeStyle = '#fff'; ctx.lineWidth = w * BALL_TUBE; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.beginPath()
  area.path.forEach((q, i) => { const p = shownAbove(corners, aspect.W, aspect.H, q.x, q.y, q.z); return i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h) })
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

// How much of each pixel of `frame` is the player, 0..255: by its luma's distance from the floor's, soft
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
