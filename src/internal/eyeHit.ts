// 選手の目線, the main process's part: when an attack was hit. The block's jump (blockSpots.ts) says it to a few frames, the ball's path
// (setTempo.ts) to one or two, but now and then of another contact: so the ball is believed where the jump agrees.
import type { CourtFit } from '../shared/courtGeometry.ts'
import type { ParsedDVW } from '../shared/types'
import { ballOf, ballPath, breaks, FPS, frameOf, measure, readRally, tempoRallies, type TempoRally } from './setTempo.ts'

const BEFORE = 3.2, AFTER = 4 // seconds round the scout's time in which the ball is looked for
const AGREE = 0.5 // seconds the two may be apart
const NEAR = 1 / 3, HIGH = 2 // without the contacts: the ball's sharpest turn this near the jump, and this far off the floor

// The contacts round one attack and the frames the ball is read in. rally: null when the rally has no set to go by. at: the attack, among the plays.
export function hitFrames(dvw: Pick<ParsedDVW, 'plays'>, court: CourtFit, offsetSec: number, fp: string): { rally: TempoRally | null; from: number; count: number; at: number } | null {
  const at = dvw.plays.findIndex(p => p.fingerprint === fp), play = dvw.plays[at]
  if (!play) return null
  const t = play.time + offsetSec, from = Math.max(0, Math.floor((t - BEFORE) * FPS)), count = Math.floor((t + AFTER) * FPS) - from
  const r = tempoRallies(dvw, court, offsetSec).find(q => q.contacts.some(c => c.at === at)), i = r ? r.contacts.findIndex(c => c.at === at) : -1
  return { rally: r ? { key: r.key, contacts: r.contacts.slice(Math.max(0, i - 2), i + 3).filter(c => c.t > t - 3) } : null, from, count, at }
}

// jump: when the block was highest, seconds in the video. places: of the ball, 9 numbers a frame from frame `from`.
export function hitTime(o: { jump: number; places: Float32Array; from: number; rally: TempoRally | null; at: number; corners: CourtFit['corners'] }): number {
  const f = frameOf(o.corners), ball = ballOf(o.places, f)
  const told = o.rally && measure([readRally(o.rally, o.places, o.from, f)], f).find(m => m.attackPlay === o.at)
  if (told && Math.abs(told.attack - o.jump) < AGREE) return told.attack
  const lo = o.jump - o.from / FPS
  const turn = breaks(ballPath(ball, f), Math.max(0, lo - NEAR), lo + NEAR).filter(b => b.y > HIGH).sort((a, b) => b.size - a.size)[0]
  return turn ? o.from / FPS + turn.at : o.jump
}
