// ディグの目線: the same attack as a scene (eyeShot.ts), seen from who digs it. Where the ball is on their arms is marked;
// their head is followed through the frames, the set read before the hit. How the others move between is worked out.
import type { Pt } from '../shared/courtGeometry.ts'
import { t } from '../shared/i18n.ts'
import { ease, lookAt, onPlane, V, type Cam, type V3 } from './eyeCam.ts'
import type { Spotted } from './eyeCourt.ts'
import { BACK, BLOCK_Y, clear, hitter, LEAD, SLOW, TAIL, type EyeScene, type Figure } from './eyeShot.ts'

type Box = [number, number, number, number]
type Balls = { sec: number; at: (Pt & { sure: number })[] }[]
export interface DigIn {
  sec: number; at: Pt // the ball on their arms, seconds from the hit
  heads: { sec: number; at: Pt; foot: V3 }[] // theirs, as followed; none: they stand where the scene has the nearest
  rise: V3 | null // how the ball comes to the hitter, m/s at the hit
  touched: boolean; by?: number // the scout has a block touch; whose, of the scene's blockers, where known
}
export interface Dig {
  mine: number // which of the scene's `far` they are; -1 none
  sec: number; end: number; lead: number; touch: number // touch: when the ball is on a blocker's hand; 0 never
  cast: (s: number) => Cast; squash: (s: number) => number
  ball: (s: number) => V3; eye: (s: number) => V3; arms: (s: number) => Figure; cam: (s: number, n: number, zoom: number, after?: number) => Cam
}

// Who digs: the one the ball is on, followed back to the hit and on a little. frames: `step` apart, `hit` the one of the dig.
const AFTER = 0.3
export function followDigger(s: EyeScene, around: { frames: Spotted[][]; hit: number; step: number } | null, sec: number, at: Pt): DigIn['heads'] {
  if (!around) return []
  const mid = (b: Box) => (b[0] + b[2]) / 2, foot = (b: Box) => onPlane(s.cam, { x: mid(b), y: b[3] }, s.aspect, 2, 0)
  const theirs = (i: number) => (around.frames[i] ?? []).flatMap(({ box }) => { const p = foot(box); return p && p[1] < 8.9 && p[1] > -6 ? [{ box, p }] : [] })
  // How far outside them the ball is, in their own heights; of two it is on, the one it is more in front of.
  const off = ({ box: b }: { box: Box }) => { const h = b[3] - b[1], dx = Math.max(0, b[0] - at.x, at.x - b[2]), dy = Math.max(0, b[1] - at.y, at.y - b[3]); return Math.hypot(dx * s.aspect, dy) / h + 0.15 * Math.abs(at.x - mid(b)) * s.aspect / h }
  const least = <T,>(list: T[], of: (v: T) => number) => list.reduce<T | null>((a, v) => (!a || of(v) < of(a) ? v : a), null)
  const who = least(theirs(around.hit), off)
  if (!who || off(who) > 0.6) return []
  const found = new Map([[around.hit, who]])
  for (const way of [-1, 1]) {
    let last = who, missed = 0
    for (let i = around.hit + way; around.frames[i] && missed < 3; i += way) {
      const from = sec + (i - around.hit) * around.step
      if (from < -0.45 || from > sec + AFTER) break
      const far = (v: typeof who) => Math.hypot(v.p[0] - last.p[0], v.p[1] - last.p[1]), next = least(theirs(i), far)
      if (next && far(next) < 7 * around.step * (missed + 1) + 0.25) { found.set(i, next); last = next; missed = 0 } else missed++
    }
  }
  return [...found].sort((a, b) => a[0] - b[0]).map(([i, { box, p }]) => ({ sec: sec + (i - around.hit) * around.step, at: { x: mid(box), y: box[1] + 0.08 * (box[3] - box[1]) }, foot: p }))
}

// The set, from the ball's places before the hit: how fast it is at the hit, straight along the net and falling as all things do.
export function riseOf(s: EyeScene, ball: Balls): V3 | null {
  let last = s.ball, from = 0
  const v: [number, number][] = []
  for (const { sec, at } of ball.filter(b => b.sec < -0.02 && b.sec > -0.3).sort((a, b) => b.sec - a.sec)) {
    const near = at.filter(p => p.sure > 0.3).flatMap(p => { const q = onPlane(s.cam, p, s.aspect, 1, s.ball[1]); return q ? [q] : [] }).sort((a, b) => V.len(V.sub(a, last)) - V.len(V.sub(b, last)))[0]
    if (!near || V.len(V.sub(near, last)) > 0.25 + 9 * (from - sec)) continue
    last = near; from = sec
    if (sec < -0.06) v.push([(near[0] - s.ball[0]) / sec, (near[2] - s.ball[2] + G * sec * sec) / sec])
  }
  if (v.length < 3) return null
  const middle = (i: 0 | 1) => v.map(p => p[i]).sort((a, b) => a - b)[v.length >> 1]
  return [Math.max(-9, Math.min(9, middle(0))), 0, Math.max(-7, Math.min(5, middle(1)))]
}

const G = 4.905, BEFORE = 0.27, HARD = 22 // half of gravity; seconds shown before the hit; m/s, to a blocker's hand
const F = 0.52
// Everybody at one moment: the blockers' and the hitter's poses, how far each has come down from where they were at the hit, and how far
// the others lean, their heads by so much and their feet not at all.
export interface Cast { key: number; blocks: Figure[]; me: Figure; down: Map<Figure, number>; lean: Map<Figure, V3> }
const moved = (f: Figure, d: V3, hands: [V3, V3] = f.hands): Figure => ({ ...f, head: V.add(f.head, d), neck: V.add(f.neck, d), hip: V.add(f.hip, d), hands: hands.map(h => V.add(h, d)) as [V3, V3] })
// The camera tipped to its side by so much.
export const rolled = (c: Cam, a: number): Cam => ({ ...c, R: V.add(V.mul(c.R, Math.cos(a)), V.mul(c.D, Math.sin(a))), D: V.add(V.mul(c.D, Math.cos(a)), V.mul(c.R, -Math.sin(a))) })
const two = <T,>(f: (i: 0 | 1) => T): [T, T] => [f(0), f(1)]
// rate: how many poses a second are worked out; fewer for a preview.
export function digOf(s: EyeScene, o: DigIn, rate = 90): Dig {
  const from = s.ball, gone = o.heads.length ? o.heads : null
  const start = gone ? gone.reduce((a, h) => (Math.abs(h.sec) < Math.abs(a.sec) ? h : a)).foot : onPlane(s.cam, o.at, s.aspect, 2, 0.6) ?? [4.5, 3, 0]
  // Put somewhere else by hand, the one followed is still them, and the eyes go along.
  const was = (f: Figure): [number, number] => (gone && f.moved?.off) || [0, 0]
  const off = (f: Figure) => Math.hypot(f.hip[0] - was(f)[0] - start[0], f.hip[1] - was(f)[1] - start[1]), near = s.far.reduce((a, f, i) => (a < 0 || off(f) < off(s.far[a]) ? i : a), -1)
  const mine = near >= 0 && off(s.far[near]) < 1.6 ? near : -1, stands: V3 = s.far[mine]?.head ?? [start[0], start[1] + 0.3, 1.35]
  const [ox, oy] = s.far[mine] ? was(s.far[mine]) : [0, 0]
  // Their head a little before their feet, and the face before that.
  const fwd = V.norm([from[0] - start[0] - ox, from[1] - start[1] - oy, 0])
  const heads = gone ? gone.map((h, i) => { const y = [i - 1, i, i + 1].map(j => gone[Math.max(0, Math.min(gone.length - 1, j))].foot[1]).sort((a, b) => a - b)[1]; const p = onPlane(s.cam, h.at, s.aspect, 1, y + 0.34); return { sec: h.sec, p: p ? V.add(p, [ox, oy, 0]) : stands } }) : [{ sec: 0, p: stands }]
  const eye = (t: number): V3 => { // through the places followed, evened out
    const line = (u: number): V3 => { const i = heads.findIndex(h => h.sec >= u); if (i === 0) return heads[0].p; if (i < 0) return heads.at(-1)!.p; const a = heads[i - 1], b = heads[i]; return V.mix(a.p, b.p, (u - a.sec) / (b.sec - a.sec)) }
    const all = [-0.06, -0.03, 0, 0.03, 0.06].map(d => line(t + d)).reduce((a, b) => V.add(a, b)), p = V.add(V.mul(all, 0.2), V.mul(fwd, 0.09))
    return [p[0], p[1], Math.max(0.55, Math.min(1.95, p[2]))]
  }
  // On the arms: as deep as arms reach, and no further from the eyes than they can be.
  const before = (e: V3, f: V3): V3 => V.sub(onPlane(s.cam, o.at, s.aspect, 1, e[1] + 0.48 * f[1]) ?? V.add(e, [f[0] * 0.48, f[1] * 0.48, -0.45]), e)
  // Put elsewhere by hand, they have the ball before them as they had it where they were followed: the picture says nothing of the new place.
  const e0 = eye(o.sec), held = (): V3 => {
    const f = V.norm([from[0] - start[0], from[1] - start[1], 0]), p = before(V.sub(e0, [ox, oy, 0]), f), out = p[0] * f[0] + p[1] * f[1], aside = p[0] * f[1] - p[1] * f[0]
    return [fwd[0] * out + fwd[1] * aside, fwd[1] * out - fwd[0] * aside, p[2]]
  }
  const seen = ox || oy ? held() : before(e0, fwd), flat = Math.hypot(seen[0], seen[1]), keep = Math.min(1, 0.85 / Math.max(1e-6, flat))
  const to = V.add(e0, [seen[0] * keep, seen[1] * keep, Math.max(-1, Math.min(0.55, seen[2]))]), over = V.add(to, V.add(V.mul(fwd, 0.35), [0, 0, 0.75])), UP = 0.16
  const all = s.blockers.flatMap(b => b.hands), rise = o.rise ?? [0, 0, -2.2], lead = BEFORE
  // Touched: by the hand nearest its way, of the one who the scout says it was.
  const way = from[0] + (to[0] - from[0]) * (from[1] - BLOCK_Y) / Math.max(0.1, from[1] - to[1])
  const may = s.blockers[o.by ?? -1]?.hands ?? all, palm = o.touched && may.length ? may.reduce((a, h) => (Math.abs(h[0] - way) < Math.abs(a[0] - way) ? h : a)) : null, hand: V3 | null = palm && [palm[0], palm[1] + 0.02, palm[2] + 0.03]
  const touch = hand ? Math.min(o.sec * 0.5, V.len(V.sub(hand, from)) / HARD) : 0
  const arc = (a: V3, b: V3, T: number, t: number): V3 => { const p = V.mix(a, b, t / T); return [p[0], p[1], p[2] + G * t * (T - t)] }
  // Not touched: not through a hand or the net it would graze by a few centimetres of error.
  const cross = (y: number) => o.sec * (from[1] - y) / Math.max(0.1, from[1] - to[1]), tb = cross(BLOCK_Y), v0: V3 = V.add(V.mul(V.sub(to, from), 1 / o.sec), [0, 0, G * o.sec])
  const bend: V3 = hand ? [0, 0, 0] : [(clear(v0, from, all)[0] - v0[0]) * tb, 0, Math.max(0, s.net + 0.14 - arc(from, to, o.sec, cross(9))[2])]
  const ball = (t: number): V3 => {
    if (t <= 0) return V.add(from, [rise[0] * t, 0, rise[2] * t - G * t * t])
    if (hand && t < touch) return V.mix(from, hand, t / touch)
    if (t <= o.sec) return V.add(arc(hand ?? from, to, o.sec - touch, t - touch), V.mul(bend, t < tb ? t / tb : (o.sec - t) / (o.sec - tb)))
    return arc(to, over, UP, Math.min(UP, t - o.sec))
  }
  const them = s.far[mine] ?? s.far[0] ?? s.blockers[0]?.figure ?? { shirt: '#D98A35', shorts: '#C87C2E' }
  const arms = (t: number): Figure => {
    const e = eye(t), neck = V.add(e, [-fwd[0] * 0.13, -fwd[1] * 0.13, -0.19]), wide: V3 = [fwd[1], -fwd[0], 0], chest = V.add(neck, [0, 0, -0.1])
    const k = ease((t - o.sec + 0.19) / 0.15), w = (v: number, f: number, z: number, c: V3): V3 => [c[0] + wide[0] * v + fwd[0] * f, c[1] + wide[1] * v + fwd[1] * f, c[2] + z]
    // The forearms under the ball, tilted back to the net.
    const on = V.norm(V.sub(V.add(to, [0, 0, -0.12]), chest)), lift = ease((t - o.sec) / 0.1) * 0.1, wrist = V.add(V.add(to, V.mul(on, 0.2)), [0, 0, -0.145 + lift])
    const ready = (v: number) => w(v, 0.46, -0.42, neck), hands = [-1, 1].map(i => V.mix(ready(i * 0.17), V.add(wrist, V.mul(wide, i * 0.03)), k)) as [V3, V3]
    const turn = (i: number, a: number, f: number, z: number): V3 => V.norm([wide[0] * a * i + fwd[0] * f, wide[1] * a * i + fwd[1] * f, z])
    const reach = (i: number) => V.norm(V.mix(turn(i, -0.15, 1, -0.25), V.add(V.add(on, [0, 0, -0.45]), V.mul(wide, -i * 0.3)), k))
    const long = hands.map((h, i) => { const sh = V.add(w((i ? 1 : -1) * 0.18, 0, -0.05, neck), [0, 0, 0]); return Math.max(0.58, V.len(V.sub(h, sh)) * 1.004) }) as [number, number]
    const self: Figure = { shirt: them.shirt, shorts: them.shorts, face: fwd[1] > 0 ? 1 : -1, front: fwd, wide, head: e, neck, hip: V.add(neck, [-fwd[0] * 0.35, -fwd[1] * 0.35, -0.5]), feet: [[0, 0, 0], [0, 0, 0]], hands, arm: long,
      elbow: [turn(-1, 0.5, -0.2, -0.8), turn(1, 0.5, -0.2, -0.8)], reach: [reach(-1), reach(1)], palm: [turn(-1, 0.75, 0.1, 0.6), turn(1, 0.75, 0.1, 0.6)] }
    if (to[2] > e0[2]) { // overhead: on the fingers, a hand to either side; turned to the ball, the shoulders low and ahead, so the arms go up before the face
      const f = V.norm([to[0] - e[0], to[1] - e[1], 0]), side: V3 = [f[1], -f[0], 0], base = V.add(e, [f[0] * 0.14 * k - f[0] * 0.13 * (1 - k), f[1] * 0.14 * k - f[1] * 0.13 * (1 - k), -0.19 - 0.17 * k])
      const by = (v: number, g: number, z: number, c: V3): V3 => [c[0] + side[0] * v + f[0] * g, c[1] + side[1] * v + f[1] * g, c[2] + z], way = (i: number, v: number, g: number, z: number) => V.norm(by(v * i, g, z, [0, 0, 0]))
      const on = V.add(to, [0, 0, lift * 0.6]), palms = two(i => V.mix(by(i ? 0.17 : -0.17, 0.46, -0.42, base), by(i ? 0.125 : -0.125, -0.03, -0.17, on), k)), long = two(i => Math.max(0.58, V.len(V.sub(palms[i], by(i ? 0.18 : -0.18, 0, -0.05, base))) * 1.03))
      return { ...self, neck: base, front: f, wide: side, hands: palms, arm: long, elbow: two(i => way(i ? 1 : -1, 1, 0.2, -0.4)), reach: two(i => V.norm(V.mix(way(i ? 1 : -1, -0.15, 1, -0.25), way(i ? 1 : -1, 0.1, 0.25, 1), k))), palm: two(i => way(i ? 1 : -1, -0.8, 0.4, 0.3)) }
    }
    return self
  }
  // How the others move. Worked out, not read: up to the hit and down again as anything falls, arms with it, and a bend of the knees on landing.
  const up = (f: Figure) => Math.max(0, Math.min(f.feet[0][2], f.feet[1][2])), fallen = (f: Figure, t: number) => (t < 0 ? 4.9 * t * t : Math.min(up(f), 4.9 * t * t))
  const aloft = (z: number) => Math.round(Math.max(0, z) * 50) / 50
  const dropped = (t: number) => (t < 0 ? 4.9 * t * t : Math.min(Math.max(0, s.eye[2] - 1.78), 4.9 * t * t)) // the hitter
  const block = (f: Figure, t: number): Figure => {
    const land = Math.sqrt(up(f) / 4.9), bend = 0.2 * ease((t - land + 0.02) / 0.13), k = t < 0 ? ease(-t / 0.3) * 0.55 : ease((t - 0.09) / 0.3), wide = f.wide ?? [1, 0, 0]
    const low = two(i => V.add(f.neck, [wide[0] * (i ? 0.24 : -0.24), 0.26, t < 0 ? 0.3 : 0.16])), g = moved(f, [0, -0.05 * ease(t / 0.3), -bend], two(i => V.mix(f.hands[i], low[i], k)))
    return { ...g, air: aloft(up(f) - fallen(f, t)), reach: two(i => V.norm(V.mix(f.reach?.[i] ?? [0, 0, 1], [0, 0.5, 0.85], k))), elbow: two(i => V.norm([i ? 0.8 : -0.8, 0.35, -0.5 * k])) }
  }
  const spike = (t: number): Figure => {
    const f = hitter(s, s.shirt, s.shorts, ease(t / 0.1)), hits = s.hand > 0 ? 1 : 0, m = (x: number, y: number, z: number): V3 => V.add(s.eye, [s.hand * x, y, z])
    const back = ease(-t / 0.17), on = ease((t - 0.09) / 0.26), arch = V.mul([0, 0.09, 0], back), lean = V.mul([0, -0.14, -0.03], on)
    const swap = (a: [V3, V3] | undefined, i: 0 | 1, v: V3, k: number): [V3, V3] => two(j => (j === i ? V.norm(V.mix(a![j], v, k)) : a![j])), other = (1 - hits) as 0 | 1
    const hands = two(i => (i === hits ? V.mix(V.mix(f.hands[i], m(0.4, 0.34, 0.06), back), m(0.02, -0.42, -0.72), on) : V.mix(V.mix(f.hands[i], m(-0.26, -0.42, 0.34), back), m(-0.38, 0.02, -0.5), on)))
    return { ...f, air: aloft(s.eye[2] - 1.78 - dropped(t)), head: V.add(V.add(f.head, V.mul(arch, 0.5)), lean), neck: V.add(V.add(f.neck, arch), V.mul(lean, 0.9)), hands, feet: two(i => V.add(f.feet[i], [0, 0.24 * back - 0.06 * on, 0.14 * back])),
      elbow: swap(f.elbow, hits, [s.hand * 0.9, 0.5, 0.25], back), reach: swap(swap(f.reach, hits, [0, 0.35, 1], back), other, [0, -0.3, 1], back) }
  }
  const watch = (f: Figure, t: number, much: number): V3 => { // to where the ball goes
    const k = ease((t - 0.12) / 0.28) * much, d = V.sub(ball(Math.max(0, t)), f.head), n = V.norm([d[0], d[1], 0])
    return [n[0] * 0.13 * k, n[1] * 0.13 * k, -0.09 * k]
  }
  const casts = new Map<number, Cast>() // the same figures again: they are built only once
  const cast = (at: number): Cast => {
    const key = Math.round(at * rate), t = key / rate, had = casts.get(key)
    const c: Cast = had ?? { key, blocks: s.blockers.map(b => block(b.figure, t)), me: spike(t), down: new Map(), lean: new Map() }
    casts.set(key, c)
    c.blocks.forEach((f, i) => c.down.set(f, fallen(s.blockers[i].figure, at))); c.down.set(c.me, dropped(at))
    s.far.forEach(f => c.lean.set(f, watch(f, at, 1))); s.mates.forEach(f => c.lean.set(f, watch(f, at, 0.7)))
    return c
  }
  const squash = (t: number) => { const d = (t - o.sec - 0.004) / 0.011, h = hand ? (t - touch) / 0.007 : 9; return Math.exp(-d * d) + 0.45 * Math.exp(-h * h) }
  const shake = (after: number) => (after > 0 ? Math.sin(after * 2 * Math.PI * 7) * Math.exp(-after * 9) : 0)
  // The head follows the ball, a little late and not all the way down: the rest is the eyes'.
  const cam = (t: number, n: number, zoom: number, after = 0): Cam => {
    const e = V.add(eye(t), [Math.sin(n / 21) * 0.008, 0, Math.sin(n / 26) * 0.007])
    const way = (w: number) => { const u = Math.min(w, o.sec), d = V.sub(ball(u), eye(u)); return [Math.atan2(d[0], d[1]), Math.atan2(d[2], Math.hypot(d[0], d[1]))] }
    const late = [0, 0.01, 0.02, 0.03].map(d => way(t - d)), mean = (i: number) => late.reduce((a, b) => a + b[i], 0) / late.length, still = way(0)
    const high = to[2] > e0[2] ? ease((t - o.sec + 0.22) / 0.2) : 0, a = still[0] + (mean(0) - still[0]) * (0.86 + 0.14 * high) - 0.06 * (1 - high) / zoom, up = Math.max(-0.76, mean(1) * (mean(1) < 0 ? 0.84 : 0.75 + 0.12 * high) - 0.15 + 0.1 * high)
    // Reserve headroom for the ball as the replay closes in on the block.
    const pitch = Math.max(up, mean(1) - Math.atan(0.28 / (F * zoom * s.aspect)))
    const knock = shake(after), u = pitch - 0.016 * knock
    return rolled(lookAt(V.add(e, [0, 0, -0.012 * knock]), V.add(e, [Math.sin(a) * Math.cos(u), Math.cos(a) * Math.cos(u), Math.sin(u) - 0.012 * knock]), F * zoom), 0.02 * knock)
  }
  return { mine, sec: o.sec, end: o.sec + 0.004, lead, touch, cast, squash, ball, eye, arms, cam }
}

// The match up to the hit; into the digger's eyes, time running back a little on the way; the attack as fast as it was; back to the hit for a
// look at the way through the block; the ball slowly, slowest where it is touched; the match.
export type DigFrame =
  | { kind: 'real'; at: number } | { kind: 'in'; k: number } | { kind: 'fly'; k: number; sec: number }
  | { kind: 'eyes'; n: number; sec: number; span: number; gap: number; zoom: number; says: string; hot: boolean; pop: number; tag: number; out: number; after: number }
const FADE = 12, FLY = 70, STAND = 16, STOP = 20, REWIND = 18, SEE = 62, SLOWLY = 104, OUT = 10
const run = (d: Dig, fps: number) => Math.round((d.lead + d.sec) * fps)
export const digFrames = (d: Dig, fps: number) => LEAD + 1 + FADE + FLY + STAND + run(d, fps) + STOP + REWIND + SEE + SLOWLY + OUT + SLOW + TAIL
// Seconds of the attack by how far through the slow part: all but still at the two touches, quick between.
function slowly(d: Dig, u: number): number {
  const last = [[0.74, d.sec - 0.032, 0.42], [1, d.sec + 0.02, 0.1]]
  const keys = d.touch ? [[0, 0, 0.11], [0.2, d.touch - 0.004, 0.11], [0.36, d.touch + 0.011, 0.2], ...last] : [[0, 0, 0.11], [0.3, 0.05, 0.25], ...last]
  const i = Math.max(1, keys.findIndex(k => k[0] >= u)), [a, p, m] = keys[i - 1], [b, q, n] = keys[i], h = b - a, k = (u - a) / h
  return p * (1 + 2 * k) * (1 - k) ** 2 + m * h * k * (1 - k) ** 2 + q * k * k * (3 - 2 * k) + n * h * k * k * (k - 1)
}
export function digFrame(i: number, d: Dig, fps: number): DigFrame {
  const RUN = run(d, fps)
  let k = i
  if (k <= LEAD) return { kind: 'real', at: (k - LEAD) / fps }
  k -= LEAD + 1
  if (k < FADE) return { kind: 'in', k: ease((k - 2) / (FADE - 3)) }
  k -= FADE
  if (k < FLY) return { kind: 'fly', k: (k + 1) / FLY, sec: -d.lead * ease((k / FLY - 0.25) / 0.7) }
  k -= FLY
  const n = k, eyes = (sec: number, span: number, more: object) => ({ kind: 'eyes', n, sec, span, gap: 0, zoom: 1, says: '', hot: false, pop: 1, tag: 1, out: 0, after: 0, ...more }) as DigFrame
  if (k < STAND) return eyes(-d.lead, 0, { tag: k / 9 })
  k -= STAND
  const count = (at: number) => t('実際の速さ {0}秒', Math.min(d.sec, Math.max(0, at)).toFixed(2))
  if (k < RUN) { const at = Math.min(d.sec, -d.lead + (k + 1) / fps); return eyes(at, 1 / fps, { says: count(at), pop: k / 7 }) }
  k -= RUN
  if (k < STOP) return eyes(d.sec + 0.003 + 0.011 * ease(k / STOP), 0, { says: count(d.sec), after: (k + 1) / fps }) // it stops on the arms
  k -= STOP
  if (k < REWIND) { const at = (j: number) => d.sec * (1 - ease(j / REWIND)), now = at(k + 1); return eyes(now, Math.max(0.001, at(k) - now), {}) }
  k -= REWIND
  if (k < SEE) return eyes(0, 0, { gap: ease((k - 6) / 14), zoom: 1 + 0.65 * ease(k / 26) })
  k -= SEE
  if (k < SLOWLY + OUT) {
    const u = Math.min(1, (k + 1) / SLOWLY), now = slowly(d, u), near = d.touch > 0 && Math.abs(now - d.touch) < 0.02 && u > 0.15, since = Math.max(0, now - d.sec) * 9
    return eyes(now, k < SLOWLY ? Math.max(0.0005, now - slowly(d, k / SLOWLY)) : 0, { gap: 1 - ease((u - 0.3) / 0.2), zoom: 1 + 0.65 * (1 - ease((u - 0.3) / 0.36)), says: near ? t('ワンタッチ') : t('ゆっくり'), hot: near, pop: near ? (u - 0.15) * 14 : 1, out: ease((k - SLOWLY + 1) / OUT), after: since })
  }
  k -= SLOWLY + OUT
  return { kind: 'real', at: (k < SLOW ? k / 2 - BACK : k - SLOW + SLOW / 2 - BACK) / fps }
}
