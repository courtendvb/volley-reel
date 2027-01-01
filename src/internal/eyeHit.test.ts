import { expect, it } from 'vitest'
import type { CourtFit } from '../shared/courtGeometry'
import type { Play } from '../shared/types'
import { hitFrames, hitTime } from './eyeHit'
import { FPS, frameOf } from './setTempo'

const court: CourtFit = { corners: [{ x: 0.36, y: 0.4 }, { x: 0.64, y: 0.4 }, { x: 0.2, y: 0.95 }, { x: 0.8, y: 0.95 }], nearSet1: '*' }
const play = (id: number, skill: string, side: '*' | 'a', time: number, code: string): Play =>
  ({ id, fingerprint: `f${id}`, code, time, side, jersey: id + 1, skill, effect: '+', setNum: 1, score: { home: 0, away: 0 }, rallyId: 1 } as Play)
const plays = [play(0, 'S', 'a', 10.8, 'a01SM+'), play(1, 'R', '*', 12, '*02RM+'), play(2, 'E', '*', 13.5, '*03EM+'), play(3, 'A', '*', 14.6, '*04AM#X5~4'), play(4, 'D', 'a', 15, 'a05DM=')]

// From contact to contact, in metres in the net's plane; the attack is hit at 13.65.
const TRUE: [at: number, x: number, y: number][] = [[10, 3, 2.5], [11.3, -1, 0.6], [12.6, 0.5, 2.3], [13.65, -4, 3.1], [14.1, 1, 0.3]]
function places(from: number, count: number): Float32Array {
  const f = frameOf(court.corners), out = new Float32Array(count * 9)
  for (let i = 0; i < count; i++) {
    const t = (from + i) / FPS, k = TRUE.findIndex((c, j) => t >= c[0] && t < (TRUE[j + 1]?.[0] ?? -1))
    if (k < 0) continue
    const [t0, x0, y0] = TRUE[k], [t1, x1, y1] = TRUE[k + 1], u = (t - t0) / (t1 - t0), d = t1 - t0
    out.set([(f.cx + (x0 + (x1 - x0) * u) * f.mm) / 1280, (f.cy - (y0 + (y1 - y0) * u + 4.9 * d * d * u * (1 - u)) * f.mm) / 720, 0.9], i * 9)
  }
  return out
}

it('tells the hit by the ball where the block\'s jump agrees, though the scout is late', () => {
  const want = hitFrames({ plays }, court, 0, 'f3')!
  expect(want.rally!.contacts.map(c => c.at)).toEqual([1, 2, 3, 4])
  expect(want.at).toBe(3)
  const ball = { places: places(want.from, want.count), from: want.from, at: want.at, corners: court.corners }
  expect(Math.abs(hitTime({ ...ball, rally: want.rally, jump: 13.8 }) - 13.65)).toBeLessThan(0.05)
  expect(Math.abs(hitTime({ ...ball, rally: null, jump: 13.8 }) - 13.65)).toBeLessThan(0.07) // the ball's turn near the jump
})

it('keeps to the jump when no ball is seen near it', () => {
  const want = hitFrames({ plays }, court, 0, 'f3')!
  expect(hitTime({ places: new Float32Array(want.count * 9), from: want.from, at: want.at, corners: court.corners, rally: want.rally, jump: 13.8 })).toBe(13.8)
  expect(hitFrames({ plays }, court, 0, 'nobody')).toBeNull()
})
