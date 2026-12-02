// ストロボ (連続分解写真): the player's move from the moment the ball left the other hands to their touch, as
// STROBE_COUNT copies of them laid on the picture at even steps, each appearing as the play passes it and
// all of them held for STROBE_HOLD_SEC after the touch. Same place and moment as the afterimage
// (afterimage.ts); no image recognition, but the picture itself tells the player from the floor:
//   the floor without the player is the median of STROBE_BG_SAMPLES frames over the stretch (the player is
//   somewhere else in most of them), and a copy keeps only what differs from it (by luma, softly between
//   STROBE_KEY and twice that). The player now is laid back on top the same way, so the copies stay behind them.
// All of it inside the area around the player; the pixels are RGBA rows of one size (a box of the picture).
import type { GhostShot } from './afterimage'

export const STROBE_COUNT = 5
export const STROBE_HOLD_SEC = 1.2
export const STROBE_BG_SAMPLES = 9
export const STROBE_KEY = 24 // luma 0..255

export interface StrobeShot extends GhostShot { stamps: number[] } // endSec: when the copies go

export function strobeShot(g: GhostShot): StrobeShot {
  const span = Math.max(0, g.touchSec - g.refSec)
  const stamps = Array.from({ length: STROBE_COUNT }, (_, k) => g.refSec + (span * k) / (STROBE_COUNT - 1))
  return { ...g, stamps, endSec: g.touchSec + STROBE_HOLD_SEC }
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
