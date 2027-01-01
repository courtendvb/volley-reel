// The player views: where the others stand, put right by hand on the small court (PlayerCourt.tsx). Kept apart from what was read, one
// correction to a player, so reading the same frame again or moving another mark leaves them as they are.
import { onPlane, shown, type Cam, type V3 } from './eyeCam.ts'
import type { Placed } from './eyeCourt.ts'

export type Spot2 = [number, number] // metres on the floor, seen from the hitter's end as the scene is (eyeCam.ts)
// side: 1 the hitter's. from: where the app had them, null for one it missed. to: where they are, null for one who is not there.
export interface Move { side: 1 | -1; from: Spot2 | null; to: Spot2 | null }
export interface Moved { by: number; off: Spot2 | null } // which of the moves; off: how far from where the app had them, null for one put in

const SAME = 0.6 // metres: the same player, read again with the marks a little different
const OFF_NET = 0.3, OUT_X = 2.4, OUT_Y = 3 // how near the net, and how far outside the court, someone can be put

// Within reach of the court, and on their own side of it.
export const kept = ([x, y]: Spot2, side: 1 | -1): Spot2 =>
  [Math.max(-OUT_X, Math.min(9 + OUT_X, x)), side > 0 ? Math.max(9 + OFF_NET, Math.min(18 + OUT_Y, y)) : Math.max(-OUT_Y, Math.min(9 - OFF_NET, y))]

// Somebody where they were put: as tall as they look from there, when they are still the one in the picture.
function stoodAt(p: Placed, [x, y]: Spot2, cam: Cam, aspect: number): Placed {
  const foot: V3 = [x, y, 0], under = p.box && shown(cam, [x, y, p.lift], aspect)
  const top = p.box && under && under.x > p.box[0] && under.x < p.box[2] ? onPlane(cam, { x: (p.box[0] + p.box[2]) / 2, y: p.box[1] }, aspect, 1, y) : null
  return { ...p, foot, height: top ? Math.max(0.9, Math.min(2.15, top[2] - p.lift)) : p.height }
}

// One side as read, put right. most: how many of them there can be.
export function placeBy(read: readonly Placed[], side: 1 | -1, moves: readonly Move[], most: number, cam: Cam, aspect: number): { p: Placed; moved?: Moved }[] {
  const out: ({ p: Placed; moved?: Moved } | null)[] = read.map(p => ({ p })), left = new Set(read.keys())
  const mine = moves.flatMap((m, by) => (m.side === side ? [{ ...m, by }] : []))
  for (const { from, to, by } of mine) {
    if (!from) continue
    const far = (i: number) => Math.hypot(read[i].foot[0] - from[0], read[i].foot[1] - from[1])
    const i = [...left].reduce((a, b) => (a < 0 || far(b) < far(a) ? b : a), -1)
    if (i < 0 || far(i) > SAME) continue
    left.delete(i)
    out[i] = to && { p: stoodAt(read[i], to, cam, aspect), moved: { by, off: [to[0] - read[i].foot[0], to[1] - read[i].foot[1]] } }
  }
  const all = out.filter(v => !!v)
  for (const { from, to, by } of mine) {
    if (from || !to || all.length >= most) continue
    all.push({ p: { foot: [to[0], to[1], 0], lift: 0, half: 0.25, height: 1.8, go: [0, 0], color: [], libero: false, box: null }, moved: { by, off: null } })
  }
  return all
}

// The moves after one player was put somewhere else, or taken away (to null). at: where they are now.
export function moveTo(moves: readonly Move[], who: { side: 1 | -1; at: Spot2; moved?: Moved }, to: Spot2 | null): Move[] {
  const { side, at, moved } = who, next = to && kept(to, side)
  if (!moved) return [...moves, { side, from: at, to: next }]
  return moves.flatMap((m, i) => (i !== moved.by ? [m] : m.from || next ? [{ ...m, to: next }] : []))
}
