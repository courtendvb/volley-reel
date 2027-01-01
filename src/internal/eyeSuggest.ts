// 選手の目線: a first guess at the blockers' hands, so that nobody has to press them one by one. From the people found round the hit and
// what a block is: the other side's, at the net by the ball, off the floor, as many as the scout counted, the hands over the tape.
import type { CourtFit, Pt } from '../shared/courtGeometry.ts'
import { matchCam, onPlane, shown, type V3 } from './eyeCam.ts'
import { apart, courtAt, trackAll, type Spotted } from './eyeCourt.ts'
import { BLOCK_Y } from './eyeShot.ts'

export interface SuggestIn {
  corners: CourtFit['corners']; aspect: number; near: boolean; net: number // near: the hitter is on the camera's side
  around: { frames: Spotted[][]; hit: number; step: number }
  ball: Pt | null // at the hit
  x: number // metres along the net where the scout has the attack, from the hitter's left; used without a ball
  count: number // blockers, as the scout counted them; 0: not said
}

const HALF = 0.19 // metres: half the way between a blocker's hands
const OVER = [0.3, 0.75] // metres over the tape: how high a hand is taken to be, whatever could be seen of the arms
const ROSE = 0.2 // metres a blocker's top has come up from before, at least: on marked plays they had half a metre and more, those left standing none
const AWAY = 2.6 // metres along the net from the ball: further off, they are not blocking it
const MOST_COST = 0.25 // the doubtful ones are left out: on marked plays the worst true blocker came to 0.19, the hitter to 0.3

// Two places for each blocker, left to right; none when nobody fits.
export function suggestHands(o: SuggestIn): Pt[] {
  const cam = matchCam(o.corners, o.aspect, o.near), { frames, hit } = o.around
  if (!cam || !frames[hit]?.length) return []
  const court = courtAt({ ...o.around, cam, aspect: o.aspect, taken: [], far: 6, own: 6 }), { far, own } = court.colors, beside = new Set(court.beside.map(String))
  const mid = (b: Spotted['box']) => (b[0] + b[2]) / 2, at = (b: Spotted['box'], y: number, v: number) => onPlane(cam, { x: mid(b), y }, o.aspect, 1, v)
  const ball = o.ball && onPlane(cam, o.ball, o.aspect, 1, 9.3), bx = ball ? Math.max(-0.5, Math.min(9.5, ball[0])) : o.x
  const all = trackAll(frames, o.aspect).flatMap(track => {
    const p = track[hit]
    if (!p) return []
    const top = at(p.box, p.box[1], BLOCK_Y), foot = at(p.box, p.box[3], 8.42)
    if (!top || !foot || foot[2] < -0.6 || foot[2] > 1.5 || top[2] < 1.7 || Math.abs(top[0] - bx) > AWAY) return []
    const before = track.slice(0, Math.max(1, hit - 4)).flatMap(q => (q ? [at(q.box, q.box[1], BLOCK_Y)?.[2] ?? 9] : [])).sort((a, b) => a - b)
    const rise = before.length > 1 ? top[2] - before[before.length >> 1] : 0.3
    if (rise < ROSE && top[2] < o.net + 0.45) return [] // on the floor, and no hands seen over the tape
    const c = p.worn ?? p.color, theirs = far && own ? (apart(c, far) - apart(c, own)) / Math.max(30, apart(far, own)) : 0 // -1: the blockers' shirt, 1: the hitter's
    return [{ x: top[0], top: top[2], cost: theirs * 0.9 + Math.abs(top[0] - bx) * 0.25 + Math.max(0, 2.6 - top[2]) * 0.7 - Math.min(0.6, Math.max(0, rise)) * 0.6 + Math.max(0, Math.abs(foot[2] - 0.4) - 0.5) * 0.6 + (beside.has(String(p.box)) ? 1.5 : 0) }]
  }).sort((a, b) => a.cost - b.cost)
  const got: typeof all = []
  for (const p of all) {
    if (got.length >= (o.count || 2) || p.cost > MOST_COST) break
    if (got.every(q => Math.abs(q.x - p.x) > 0.4)) got.push(p)
  }
  return got.sort((a, b) => a.x - b.x).flatMap(p => {
    const z = Math.max(o.net + OVER[0], Math.min(o.net + OVER[1], p.top - 0.08))
    return [-HALF, HALF].flatMap(d => { const q = shown(cam, [p.x + d, BLOCK_Y, z] as V3, o.aspect); return q ? [q] : [] })
  })
}
