// 打つ瞬間の目線: one attack as a scene, worked out from what is marked on the frame of the hit (the
// blockers' hands and the ball) and what the app finds in it (the other players, eyeCourt.ts). The hands' and
// the ball's places are measured, and where the others stood; which way they face and how the bodies are held are worked out,
// and how deep the hitter is comes from the kind of attack.
import type { CourtFit, Pt } from '../shared/courtGeometry.ts'
import { apart, courtAt, type Placed, type Spotted } from './eyeCourt.ts'
import { ease, matchCam, onPlane, shown, turned, V, type Cam, type V3 } from './eyeCam.ts'
import { placeBy, type Move, type Moved } from './eyePlace.ts'

export interface Figure {
  shirt: string; shorts: string; face: 1 | -1; front?: V3 // face 1: towards the hitter's end; front: just which way, along the floor
  head: V3; neck: V3; hip: V3; feet: [V3, V3]; hands: [V3, V3] // hands: the wrists; the left of the picture first
  arm?: [number, number] // how long each is, shoulder to wrist
  wide?: V3; elbow?: [V3, V3]; reach?: [V3, V3]; palm?: [V3, V3]
  moved?: Moved // put there by hand
  air?: number // metres off the floor, where it is drawn lower than its feet say
}
export interface EyeScene {
  cam: Cam; aspect: number; near: boolean; net: number
  blockers: { figure: Figure; hands: [V3, V3]; pair: number }[] // from the hitter's left; pair: which of handPairs
  far: Figure[]; mates: Figure[]; shirt: string; shorts: string // the hitter's
  ball: V3; eye: V3; hand: 1 | -1 // the hitting hand: 1 right
  gap: { x0: number; x1: number } | null // the widest way through between two blockers
  flight: (sec: number) => V3 | null // the ball after the hit; null once it is not known any more
}

export const BLOCK_Y = 8.75 // metres along the court: the blockers' hands, a quarter over from the net
const HEAD_Y = 8.52, HIP_Y = 8.48, FOOT_Y = 8.42
const HAND = 0.055 // half a hand's width
const GAP_MIN = 0.2 // narrower than a ball: no way through

// How far off the net the ball is hit: quicks close, back-row attacks (scouted from the middle or the back zones) from a jump at the 3 m line.
export const hitDepth = (kind: string, zone: number | null | undefined): number => ([1, 5, 6, 7, 8, 9].includes(zone ?? 0) ? 2.2 : kind === 'Q' ? 0.75 : 1.1)

// The hands in pairs from the left: whose is whose needs no asking.
export function handPairs(hands: readonly Pt[]): [number, number][] {
  const order = hands.map((_, i) => i).sort((a, b) => hands[a].x - hands[b].x)
  return Array.from({ length: order.length >> 1 }, (_, i) => [order[i * 2], order[i * 2 + 1]])
}

// Who jumped, from the hitter's left: front is their front row from its own left, which is the hitter's right. x: where along the net.
// others: where the rest of that team stand. Of two blockers, the third of the front row is the one of them left by the net.
export function blockersOf(front: number[] | null, x: number[], others: readonly V3[] = []): number[] {
  if (front?.length !== 3 || !x.length || x.length > 3) return []
  const row = [...front].reverse(), mean = x.reduce((a, b) => a + b, 0) / x.length
  const third = others.filter(p => p[1] > 5.5 && (p[0] < Math.min(...x) || p[0] > Math.max(...x))).sort((a, b) => b[1] - a[1])[0]
  return x.length === 3 ? row : x.length === 2 ? ((third ? third[0] > mean : mean < 4.5) ? row.slice(0, 2) : row.slice(1)) : [row[mean < 3 ? 0 : mean < 6 ? 1 : 2]]
}

// The ball in the frame of the hit: the likeliest place near where the scout has the attack. Behind a hand it is not found:
// then in the frames beside, sooner before (it is slow until it is hit) than after. frames: 1/30 s apart, by seconds from the hit.
export function ballAtHit(frames: { sec: number; at: (Pt & { sure: number })[] }[], near: Pt): Pt | null {
  for (const n of [0, -1, 1, -2, -3]) {
    const found = (frames.find(b => Math.round(b.sec * 30) === n)?.at ?? []).filter(p => p.sure > 0.3 && Math.abs(p.x - near.x) < 0.2 && Math.abs(p.y - near.y) < 0.2)
    if (found.length) { const { x, y } = found.reduce((a, b) => (b.sure > a.sure ? b : a)); return { x, y } }
  }
  return null
}

export interface Seen { box: [number, number, number, number]; shirt: string; shorts: string } // a person in the frame, 0..1 of the picture
export interface ShotInput {
  corners: CourtFit['corners']; aspect: number; near: boolean; net: number
  hands: Pt[]; ball: Pt; depth: number // depth: hitDepth
  heads?: (Pt | null)[] // the blockers' heads where they were marked, one to a pair of handPairs
  hand?: 1 | -1 // the hitting hand, 1 right: most are, and one frame doesn't tell (the body is often behind others)
  people: Seen[] // in the frame of the hit
  around?: { frames: Spotted[][]; hit: number; step: number } // everybody found in the frames round it
  path?: { sec: number; at: Pt[] }[] // where the ball may be in the frames after the hit
  end: { x: number; y: number; z: number } | null // where the scout has it end, court units as in the picture (playPoints)
  touched: boolean // the scout has a block touch
  moves?: Move[] // the others put right by hand
}

// A blocker's arms are straight: the shoulders tip until both hands are as far from them, and the body hangs that far below the hands.
// What is left over is in the arms' lengths, within what arms are (ARM: shoulder to wrist). With the head marked the body leans the way it
// says, the hips left behind, and gives way only where a straight arm would not fit.
const ARM = 0.66, SHORT = 0.9, LONG = 1.12
function blocker(hands: [V3, V3], marked: V3 | null, shirt: string, shorts: string): Figure {
  const wrists = hands.map(h => V.add(h, [0, 0, -0.075])) as [V3, V3], x = (hands[0][0] + hands[1][0]) / 2, top = (hands[0][2] + hands[1][2]) / 2
  const reach = marked ? Math.max(-1, Math.min(1, Math.atan2(x - marked[0], Math.max(0.15, top - marked[2])))) : 0, lean = Math.max(-0.3, Math.min(0.3, reach * 0.28))
  const wide = (tip: number): V3 => [Math.cos(tip), 0, -Math.sin(tip)], shoulder = (neck: V3, tip: number, i: number) => V.add(neck, V.add(V.mul(wide(tip), (i ? 1 : -1) * 0.18), [0, 0, -0.05]))
  // How high the neck is with an arm this long straight up to its hand.
  const under = (neck: V3, tip: number, i: number, long: number) => { const s = shoulder(neck, tip, i), w = wrists[i]; return neck[2] + w[2] - s[2] - Math.sqrt(Math.max(0.06, long ** 2 - (w[0] - s[0]) ** 2 - (w[1] - s[1]) ** 2)) }
  const like = Math.max(-0.45, Math.min(0.45, reach * 0.45)), start: V3 = marked ? [marked[0] - Math.sin(lean) * 0.16, HEAD_Y - 0.02, marked[2] - Math.cos(lean) * 0.16] : [x, HEAD_Y - 0.02, top - 0.7]
  const stand = (from: V3) => {
    const off = (tip: number) => Math.abs(under(from, tip, 0, ARM) - under(from, tip, 1, ARM)) + Math.abs(tip - like) * 0.05
    let tip = like
    for (let t = -0.6; t <= 0.6; t += 0.02) if (off(t) < off(tip)) tip = t
    const fits = (long: number) => [0, 1].map(i => under(from, tip, i, long))
    return { from, tip, low: Math.max(...fits(ARM * LONG)), high: Math.min(...fits(ARM * SHORT)), z: fits(ARM).reduce((p, q) => p + q) / 2 }
  }
  // Too far to the side for both arms at once: nearer to the hands.
  let at = stand(start)
  for (let n = 1; at.low > at.high && n <= 20; n++) at = stand([start[0] + (x - start[0]) * n / 20, start[1], start[2]])
  const { from, tip } = at, z = marked ? Math.max(at.low, Math.min(at.high, from[2])) : at.z
  const neck: V3 = [from[0], from[1], z], head: V3 = [neck[0] + Math.sin(lean) * 0.16, HEAD_Y, z + Math.cos(lean) * 0.16], hip = V.add(neck, [-Math.sin(lean) * 0.77, HIP_Y - neck[1], -Math.cos(lean) * 0.77])
  const foot = Math.max(0, head[2] - 1.76), feet = head[0] - Math.sin(lean) * 1.6
  return {
    shirt, shorts, face: 1, wide: wide(tip), hands: wrists, head, neck, hip, feet: [[feet - 0.12, FOOT_Y, foot], [feet + 0.12, FOOT_Y, foot]], elbow: [[-1, 0.2, 0], [1, 0.2, 0]],
    arm: wrists.map((w, i) => Math.max(ARM * SHORT, Math.min(ARM * LONG, V.len(V.sub(w, shoulder(neck, tip, i))) * 1.002))) as [number, number],
    reach: wrists.map((_, i) => V.norm([Math.sin(reach) * 0.5 + (i ? 0.1 : -0.1), 0.18, 1])) as [V3, V3],
  }
}

// Someone standing, running or in the air, as low as they look: the lower, the wider the feet, the further forward the back and the closer
// the hands before the knees, ready to dig. ready: at least this low, 0 upright .. 1. to: what they look at.
const READY = 0.85, RUNNING = 2.2 // m/s
function standing(p: Placed, to: V3, side: 1 | -1, shirt: string, shorts: string, ready = 0): Figure {
  const top = Math.max(1.2, Math.min(2.02, p.height)), on = p.lift > 0.05 ? 0 : Math.hypot(...p.go) > RUNNING ? ready * 0.6 : ready
  const low = Math.max(on, Math.min(1, (1.82 - top) / 0.5)), tall = Math.max(0, top - 1.82) * (1 - low), front = facing(p.foot, to, side), wide: V3 = [front[1], -front[0], 0]
  const sp = Math.max(0.13 + 0.3 * low, Math.min(0.5, p.half * 0.75)), at = (w: number, f: number, z: number): V3 => [p.foot[0] + wide[0] * w + front[0] * f, p.foot[1] + wide[1] * w + front[1] * f, p.lift + z]
  const hip = 0.96 + tall - 0.35 * low, back = -0.02 - 0.24 * low, lean = 0.05 + 0.75 * low, chest = back + Math.sin(lean) * 0.59, neck = hip + Math.cos(lean) * 0.59
  const hand = (s: number): V3 => at(s * (0.27 - 0.14 * low), 0.08 + 0.5 * low, hip - 0.04 + 0.08 * low), turn = (s: number, w: number, f: number, z: number): V3 => V.norm([wide[0] * w * s + front[0] * f, wide[1] * w * s + front[1] * f, z])
  return {
    shirt, shorts, face: front[1] >= 0 ? 1 : -1, front, wide, head: at(0, chest + 0.03 + 0.05 * low, neck + 0.16), neck: at(0, chest, neck), hip: at(0, back, hip),
    feet: [at(-sp, 0.07 * low, 0), at(sp, -0.07 * low, 0)], hands: [hand(-1), hand(1)],
    ...(low > 0.4 ? { elbow: [turn(-1, 0.25, -0.3, -0.6), turn(1, 0.25, -0.3, -0.6)], reach: [turn(-1, -0.15, 1, -0.45), turn(1, -0.15, 1, -0.45)], palm: [turn(-1, 0.7, 0.2, 0.7), turn(1, 0.7, 0.2, 0.7)] } : {}), // palms up and to each other
  }
}

// Which way someone faces at the hit: to the ball, turned back a little to the net. Judged by eye on 78 players of 22 attacks
// (3 matches): half within 16 degrees, 94% within 45. The way they move adds nothing. side: the end they play from, 1 the hitter's.
export function facing(foot: V3, ball: V3, side: 1 | -1): V3 {
  const to = V.norm([ball[0] - foot[0], ball[1] - foot[1], 0])
  return V.norm([to[0], to[1] - 0.4 * side, 0])
}

// The hitter; arm: 0 at the hit, 1 swung through. Worked out for a right hand and mirrored for a left one.
export function hitter(s: Pick<EyeScene, 'eye' | 'ball' | 'hand'>, shirt: string, shorts: string, arm = 0): Figure {
  const { eye, ball, hand } = s, m = (x: number, y: number, z: number): V3 => [eye[0] + hand * x, eye[1] + y, eye[2] + z]
  const dir = (x: number, y: number, z: number): V3 => [hand * x, y, z], pair = <T,>(other: T, hits: T): [T, T] => (hand > 0 ? [other, hits] : [hits, other])
  const b = (x: number, y: number, z: number): V3 => [ball[0] + hand * x, ball[1] + y, ball[2] + z]
  return {
    shirt, shorts, face: -1, head: eye, neck: m(0, 0.04, -0.17), hip: m(0.3, -0.04, -0.9), wide: V.norm([0.86, hand * 0.5, 0]),
    feet: pair(m(0.14, 0.14, Math.max(-1.74, -eye[2])), m(0.54, 0.14, Math.max(-1.78, -eye[2]))),
    hands: pair(m(-0.12, -0.41, -0.25), V.mix(b(-0.03, 0.1, -0.16), b(0.23, -0.24, -0.635), arm)),
    elbow: pair(dir(-0.6, -0.3, -1), dir(0.8, 0.5, -0.1)), reach: pair(dir(0.2, -0.8, 0.3), V.mix(dir(0.02, -0.42, 0.9), dir(0.3, -0.9, -0.5), arm)), palm: pair(dir(0.9, 0.2, 0.2), dir(-0.9, -0.35, 0)),
  }
}

const G = 4.905 // half of gravity, m/s²
const fly = (from: V3, v: V3, s: number): V3 => [from[0] + v[0] * s, from[1] + v[1] * s, from[2] + v[2] * s - G * s * s]

// How the ball leaves for `end`: as hard as an attack is, but always over the net.
export function speedTo(from: V3, end: V3, net: number): V3 {
  const flat = Math.hypot(end[0] - from[0], end[1] - from[1])
  let v: V3 = [0, 0, 0]
  for (let T = flat / 22; T < 2.5; T += 0.02) {
    v = [(end[0] - from[0]) / T, (end[1] - from[1]) / T, (end[2] - from[2]) / T + G * T]
    if (end[1] >= 9 || fly(from, v, (9 - from[1]) / v[1])[2] >= net + 0.14) break
  }
  return v
}

// The flight through the places seen, begun from the scout's: those near it are taken in, and it is drawn through them
// again. Null when too few agree.
export function flightSeen(cam: Cam, aspect: number, from: V3, first: V3, path: NonNullable<ShotInput['path']>): V3 | null {
  let v = first
  for (const reach of [0.08, 0.035, 0.012, 0.008]) { // of the picture's width
    const A = [[1e-6, 0, 0], [0, 1e-6, 0], [0, 0, 1e-6]], b = [0, 0, 0]
    let used = 0
    for (const { sec, at } of path) {
      const guess = shown(cam, fly(from, v, sec), aspect)
      if (!guess) continue
      const off = (p: Pt) => Math.hypot(p.x - guess.x, (p.y - guess.y) / aspect)
      const p = at.reduce<Pt | null>((a, q) => (off(q) < reach && (!a || off(q) < off(a)) ? q : a), null)
      if (!p) continue
      used++
      const q = V.sub(fly(from, [0, 0, 0], sec), cam.C)
      for (const [side, u] of [[cam.R, (p.x - 0.5) / cam.f], [cam.D, (p.y - 0.5) / cam.f / aspect]] as const) {
        const n = V.sub(side, V.mul(cam.F, u)), rhs = -V.dot(n, q), row = V.mul(n, sec)
        for (let i = 0; i < 3; i++) { b[i] += row[i] * rhs; for (let k = 0; k < 3; k++) A[i][k] += row[i] * row[k] }
      }
    }
    if (used < 4) return null
    // The camera hardly tells how far off the ball is: along its view the flight stays by the one before.
    for (let i = 0; i < 3; i++) { b[i] += 2e-3 * first[i]; A[i][i] += 2e-3 }
    const [x, y, z] = A as [V3, V3, V3], det = V.dot(x, V.cross(y, z))
    v = V.mul(V.add(V.add(V.mul(V.cross(y, z), b[0]), V.mul(V.cross(z, x), b[1])), V.mul(V.cross(x, y), b[2])), 1 / det)
  }
  return v[1] < -3 ? v : null
}

const middle = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]
const teamColour = (of: string[], or: string): string => {
  if (!of.length) return or
  const c = of.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))
  return vivid(`#${[0, 1, 2].map(i => middle(c.map(x => x[i])).toString(16).padStart(2, '0')).join('')}`)
}
// Behind the net and in motion a colour comes out dull, and a dull orange looks like skin: more of what it has. White, grey and black stay.
export function vivid(hex: string): string {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), top = Math.max(...c), low = Math.min(...c)
  if (top - low <= top * 0.22) return hex
  const has = (top - low) / top, to = Math.min(245, top * 1.12), keep = (1 - Math.max(has, Math.min(0.88, has * 1.45))) * to
  return `#${c.map(v => Math.round(keep + (v - low) / (top - low) * (to - keep)).toString(16).padStart(2, '0')).join('')}`
}

// A shirt as found (Spotted), as it is drawn: a little lighter, as the scene has its own light.
export const shirtHex = (c: number[]): string => vivid(`#${[2, 1, 0].map(i => Math.min(245, Math.round(c[i] * 1.15 + 4)).toString(16).padStart(2, '0')).join('')}`)

// Null when the court's corners or the marks don't give a scene.
export function eyeScene(o: ShotInput): EyeScene | null {
  const cam = matchCam(o.corners, o.aspect, o.near)
  if (!cam) return null
  const at = (p: Pt, axis: 1 | 2, v: number) => onPlane(cam, p, o.aspect, axis, v)
  const ball = at(o.ball, 1, 9 + o.depth)
  const pairs = handPairs(o.hands).map(p => p.map(i => at(o.hands[i], 1, BLOCK_Y)))
  if (!ball || pairs.some(p => p.some(h => !h))) return null
  const row = (pairs as [V3, V3][]).map((p, pair) => ({ pair, hands: (p[0][0] <= p[1][0] ? p : [p[1], p[0]]) as [V3, V3] })).sort((a, b) => a.hands[0][0] - b.hands[0][0]), hands = row.map(r => r.hands)

  // Who in the frame is who: the hitter is under the ball, a blocker under a pair of hands, the rest stand where their feet are.
  const mid = (p: Seen) => (p.box[0] + p.box[2]) / 2, rest = new Set(o.people)
  const footAt = (p: Seen, y: number) => at({ x: mid(p), y: p.box[3] }, 1, y)
  // Whose shirt someone has on: a blocker is not one of the hitter's behind them.
  const all6 = o.around ? courtAt({ ...o.around, cam, aspect: o.aspect, taken: [], far: 6, own: 6 }) : null, shirts = all6?.colors ?? null
  const beside = new Set(all6?.beside.map(String)) // a coach there is the hitter or a blocker only if nobody else can be
  const ours = (p: Seen) => {
    const q = o.around?.frames[o.around.hit].find(v => String(v.box) === String(p.box)), c = q && (q.worn ?? q.color)
    return !!c && !!shirts?.far && !!shirts.own && apart(c, shirts.own) < apart(c, shirts.far)
  }
  const take = (x: number, y: number, along: number, blocks = false): Seen | null => {
    let best: Seen | null = null, least = Infinity
    for (const p of rest) {
      const w = p.box[2] - p.box[0], h = p.box[3] - p.box[1], foot = footAt(p, along)
      const off = Math.abs(mid(p) - x) / w + Math.abs(p.box[1] - y) / h + (blocks && ours(p) ? 0.4 : 0) + (beside.has(String(p.box)) ? 1 : 0)
      if (foot && foot[2] > -0.5 && foot[2] < 1.35 && Math.abs(mid(p) - x) < w && y > p.box[1] - h * 0.3 && y < p.box[1] + h * 0.4 && off < least) { best = p; least = off }
    }
    if (best) rest.delete(best)
    return best
  }
  const me = take(o.ball.x, o.ball.y, 9 + o.depth + 0.5)
  const found = handPairs(o.hands).map(([a, b]) => take((o.hands[a].x + o.hands[b].x) / 2, (o.hands[a].y + o.hands[b].y) / 2, FOOT_Y, true))
  // Everybody else, followed through the frames round the hit.
  const taken = [me, ...found].flatMap(p => (p ? [p.box] : [])), court = o.around ? courtAt({ ...o.around, cam, aspect: o.aspect, taken, far: 6 - hands.length, own: 5 }) : null
  // The teams' colours from those standing clear: at the net one is taken for another in front. Neither a hitter nor a blocker is the libero.
  const kit = (list: Placed[], shirt: number[] | null, net: (Seen | null)[], or: [string, string]): [string, string] => {
    const worn = list.filter(p => !p.libero).flatMap(p => o.people.filter(q => p.box && String(q.box) === String(p.box))), all = worn.length > 1 ? worn : [...worn, ...net.filter(p => !!p)]
    return [shirt ? shirtHex(shirt) : teamColour(all.map(p => p.shirt), or[0]), teamColour(all.map(p => p.shorts), or[1])]
  }
  const their = kit(court?.far ?? [], court?.colors.far ?? null, found, ['#D98A35', '#C87C2E']), own = kit(court?.own ?? [], court?.colors.own ?? null, [me], ['#E9EEF2', '#C6CDD3'])
  const stand = (p: Placed, side: 1 | -1, [shirt, shorts]: [string, string]) => {
    const worn = p.box && o.people.find(q => String(q.box) === String(p.box))
    const ready = side > 0 ? 0 : p.foot[1] > 7.6 ? READY * 0.6 : READY // those who defend wait for the ball, by the net less low
    return p.libero ? standing(p, ball, side, shirtHex(p.color), worn ? vivid(worn.shorts) : shorts, ready) : standing(p, ball, side, shirt, shorts, ready)
  }

  // The head is beside the hitting arm.
  const hand = o.hand ?? 1
  const eye: V3 = [ball[0] - hand * 0.34, ball[1] + 0.36, ball[2] - 0.59]

  let gap: EyeScene['gap'] = null
  for (let i = 1; i < hands.length; i++) {
    const x0 = hands[i - 1][1][0] + HAND, x1 = hands[i][0][0] - HAND
    if (x1 - x0 >= GAP_MIN && x1 - x0 > (gap ? gap.x1 - gap.x0 : 0)) gap = { x0, x1 }
  }

  const all = hands.flat(), end = goal(o)
  let flight: EyeScene['flight'] = () => null
  if (o.touched && all.length) {
    // To the hand nearest its way and no further: where it goes from there is not known.
    const x = end && end[1] < BLOCK_Y ? ball[0] + (end[0] - ball[0]) * (BLOCK_Y - ball[1]) / (end[1] - ball[1]) : ball[0]
    const hit = all.reduce((p, h) => (Math.abs(h[0] - x) < Math.abs(p[0] - x) ? h : p))
    const stop: V3 = [hit[0], hit[1] + 0.12, hit[2] + 0.02], T = V.len(V.sub(stop, ball)) / 22
    flight = s => (s <= T ? V.mix(ball, stop, Math.max(0, s) / T) : null)
  } else if (end && end[1] < 9) {
    const first = speedTo(ball, end, o.net), v = clear((o.path && flightSeen(cam, o.aspect, ball, first, o.path)) ?? first, ball, all)
    const T = (end[1] - ball[1]) / v[1]
    flight = s => { const p = fly(ball, v, Math.max(0, s)); return s <= T && p[2] > 0.1 ? p : null }
  }
  const others = (read: Placed[] | undefined, side: 1 | -1, most: number, colours: [string, string]) =>
    placeBy(read ?? [], side, o.moves ?? [], most, cam, o.aspect).map(({ p, moved }): Figure => ({ ...stand(p, side, colours), ...(moved ? { moved } : {}) }))
  return {
    cam, aspect: o.aspect, near: o.near, net: o.net, ball, eye, hand, gap, flight, shirt: own[0], shorts: own[1],
    blockers: row.map(({ hands: h, pair }) => { const p = o.heads?.[pair]; return { hands: h, pair, figure: blocker(h, p ? at(p, 1, HEAD_Y) : null, their[0], their[1]) } }),
    far: others(court?.far, -1, 6 - hands.length, their), mates: others(court?.own, 1, 5, own),
  }
}

// The scout's end of the attack, in metres from the hitter's side.
const goal = (o: ShotInput): V3 | null => {
  if (!o.end) return null
  const p: V3 = [o.end.x * 9, o.end.y * 18, Math.max(0.12, o.end.z)]
  return o.near ? p : turned(p)
}

// The scout saw no touch, so the ball is not drawn through a hand it would graze by a few centimetres of error: it
// goes by on the nearer free side.
export function clear(v: V3, from: V3, hands: V3[]): V3 {
  const T = (BLOCK_Y - from[1]) / v[1]
  if (!(T > 0)) return v
  const p = fly(from, v, T), hits = (x: number) => hands.some(h => Math.abs(h[0] - x) < 0.16 && p[2] < h[2] + 0.2)
  if (!hits(p[0])) return v
  for (let d = 0.02; d <= 0.3; d += 0.02) for (const s of [1, -1]) if (!hits(p[0] + s * d)) return [v[0] + s * d / T, v[1], v[2]]
  return v
}

// The video, frame by frame: the match up to the hit, the flight into the eyes, a look round the court, the wait, the ball, and the match again
// (half as fast at first). `at`: seconds from the hit in the match's video.
export type EyeFrame =
  | { kind: 'real'; at: number }
  | { kind: 'in'; k: number } // the match's frame of the hit gives way to the drawn one
  | { kind: 'fly'; k: number }
  | { kind: 'round'; n: number; k: number }
  | { kind: 'hold'; n: number }
  | { kind: 'ball'; n: number; k: number; out: number } // out: how far the match's frame `BACK` is over it
export const LEAD = 48, ROUND = 90, HOLD = 54, BALL = 48, BACK = 10
export const SLOW = 34, TAIL = 50 // frames of the match again: at half its pace, and at its own
const FADE = 12, OUT = 8
// Integrate estimated angular speeds in radians per second, anchoring the dig at reception.
export function ballSpin(t: number, dig?: { touch: number; sec: number }): number {
  if (!dig) return Math.max(0, t) * 40
  const { touch, sec } = dig
  const after = (Math.min(sec, Math.max(t, touch)) - sec) * 19
  return after + (Math.max(0, Math.min(t, touch)) - touch) * 40 + Math.min(t, 0) * 7
}

// What a ball with topspin turns round, as it is hit in an attack: its top goes the way it flies.
export function topspin(from: V3, to: V3): V3 {
  const x = to[0] - from[0], y = to[1] - from[1], d = Math.hypot(x, y)
  return d > 0.05 ? [-y / d, x / d, 0] : [1, 0, 0] // over the net
}

export const flying = (near: boolean) => (near ? 42 : 60) // half round the court for an attack hit towards the camera
export const eyeFrames = (near: boolean): number => LEAD + 1 + FADE + flying(near) + ROUND + HOLD + BALL + OUT + SLOW + TAIL

export function eyeFrame(i: number, near: boolean, fps: number): EyeFrame {
  const FLY = flying(near)
  let k = i
  if (k <= LEAD) return { kind: 'real', at: (k - LEAD) / fps }
  k -= LEAD + 1
  if (k < FADE) return { kind: 'in', k: ease((k - 2) / (FADE - 3)) }
  k -= FADE
  if (k < FLY) return { kind: 'fly', k: (k + 1) / FLY }
  k -= FLY
  if (k < ROUND) return { kind: 'round', n: k, k: (k + 1) / ROUND }
  k -= ROUND
  if (k < HOLD) return { kind: 'hold', n: k }
  k -= HOLD
  if (k < BALL + OUT) return { kind: 'ball', n: k, k: k / BALL, out: ease((k - BALL + 1) / OUT) }
  k -= BALL + OUT
  return { kind: 'real', at: (k < SLOW ? k / 2 - BACK : k - SLOW + SLOW / 2 - BACK) / fps }
}
