// 打つ瞬間の目線 (チーム専用): where everybody on the court was at the hit, from the people found in the frames round it.
// One frame is not enough: some are behind others in it, and some are off the floor, which reads as metres further away.
// So each is followed through a second or so, and the six of each side are told from the referees and the bench by what
// volleyball allows: six on a side, five of them in one shirt and at most one, the libero, in another.
import { onPlane, shown, V, type Cam, type V3 } from './eyeCam.ts'

export interface Spotted { box: [number, number, number, number]; color: number[]; worn?: number[]; trousers?: number } // box: 0..1 of the picture; color: the shirt's middle value, blue first; worn: what most of it is; trousers: 0..1, how much of the legs is dark
export interface Placed {
  foot: V3 // on the floor under them, metres, seen from the hitter's end (eyeCam.ts)
  lift: number // how far off the floor
  half: number // half as wide as they look, metres
  height: number // from the feet to the top of what was seen of them
  go: [number, number] // which way and how fast, m/s
  color: number[]
  libero: boolean // in another shirt than the team
  box: Spotted['box'] | null // in the frame of the hit, when seen in it
}

interface Track { at: (Spotted | null)[]; v: [number, number]; last: number }
const mid = (b: Spotted['box']) => (b[0] + b[2]) / 2
const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]
export const apart = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
type Box = Spotted['box']
// How much of p is behind q, 0..1.
const behind = (p: Box, q: Box) => Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1])) / ((p[2] - p[0]) * (p[3] - p[1]))
// The one the others are nearest to.
const middleOf = (all: number[][]) => all.map(c => ({ c, d: all.reduce((n, q) => n + apart(c, q), 0) })).reduce((a, b) => (b.d < a.d ? b : a)).c
// Whether q, nearer the camera, is in front of p's feet.
const covers = (q: Box, p: Box) => q[3] > p[3] + 0.01 && q[1] < p[3] && q[0] < mid(p) + (p[2] - p[0]) * 0.2 && q[2] > mid(p) - (p[2] - p[0]) * 0.2
const KEEP = 6 // frames someone may be hidden and still be the same person

// The same people from frame to frame: the nearest box to where each was going, of a like size and shirt.
export function trackAll(frames: Spotted[][], aspect: number): (Spotted | null)[][] {
  const tracks: Track[] = []
  frames.forEach((found, f) => {
    const pairs: { t: Track; n: number; cost: number }[] = []
    for (const t of tracks) {
      const gone = f - t.last
      if (gone > KEEP) continue
      const p = t.at[t.last]!, h = p.box[3] - p.box[1]
      found.forEach((q, n) => {
        const dx = (mid(q.box) - mid(p.box) - t.v[0] * gone) * aspect / h, dTop = (q.box[1] - p.box[1] - t.v[1] * gone) / h, dFoot = (q.box[3] - p.box[3] - t.v[1] * gone) / h
        const far = Math.hypot(dx, Math.min(Math.abs(dTop), Math.abs(dFoot))) // one end may be hidden
        const cost = far + apart(p.color, q.color) / 220 + Math.abs(Math.log((q.box[3] - q.box[1]) / h)) * 0.3
        if (far < 0.45 + 0.12 * gone && cost < 0.85 + 0.12 * gone) pairs.push({ t, n, cost: cost + gone * 0.05 })
      })
    }
    const taken = new Set<number>(), done = new Set<Track>()
    for (const { t, n } of pairs.sort((a, b) => a.cost - b.cost)) {
      if (taken.has(n) || done.has(t)) continue
      taken.add(n); done.add(t)
      const p = t.at[t.last]!, q = found[n], gone = f - t.last, k = 0.5
      t.v = [t.v[0] * (1 - k) + (mid(q.box) - mid(p.box)) / gone * k, t.v[1] * (1 - k) + (q.box[1] - p.box[1]) / gone * k]
      t.at[f] = q; t.last = f
    }
    found.forEach((q, n) => { if (!taken.has(n)) { const at = new Array<Spotted | null>(frames.length).fill(null); at[f] = q; tracks.push({ at, v: [0, 0], last: f }) } })
  })
  return tracks.map(t => t.at)
}

const AIRBORNE = 0.8 // seconds: no jump lasts longer
const STANDS = 1.95 // metres: about the top of someone standing
const RUN = 6.5 // m/s: nobody goes along the floor faster; what does is a jump
interface Way { at: (V3 | null)[]; track: (Spotted | null)[]; color: number[]; worn: number[] } // color: to tell the teams apart; worn: to be shown in

const HEAD = 1.75 // metres: about the top of someone ready to play
const LOW = 1.6 // and at least

// Where someone stood at frame `hit`: a line through the frames near it in which they were on the floor.
function standsAt(w: Way, cam: Cam, aspect: number, hit: number, step: number, side: 1 | -1): Placed | null {
  const own = (y: number) => (y - 9) * side
  let seen = w.at.flatMap((p, f) => (p ? [{ p, f }] : []))
  // Never on their own side: their feet are behind someone all along, and the head tells where they are.
  if (seen.length && seen.every(s => own(s.p[1]) < 0.15)) {
    const heads = w.track.flatMap((q, f) => { const p = q && onPlane(cam, { x: mid(q.box), y: q.box[1] }, aspect, 2, HEAD); return p && own(p[1]) > 0.3 && own(p[1]) < 9 ? [{ p: [p[0], p[1], 0] as V3, f }] : [] })
    if (heads.length > seen.length / 2) seen = heads
  }
  if (!seen.length) return null
  // On the floor: on their own side, and not suddenly further from the camera than anyone runs.
  const back = V.norm([cam.F[0], cam.F[1], 0]), away = (p: V3) => V.dot(p, back)
  let floor: typeof seen = []
  for (const s of seen) {
    if (own(s.p[1]) < 0.15) continue
    const near = seen.filter(q => q !== s && Math.abs(q.f - s.f) <= 5)
    if (near.some(q => away(s.p) - away(q.p) > RUN * Math.abs(q.f - s.f) * step + 0.35)) continue
    floor.push(s)
  }
  // Longer than a jump, it is where they are: what came before was someone else, in front of them.
  const on = new Set(floor), here = seen.findIndex(s => s.f >= hit)
  if (here >= 0 && !on.has(seen[here])) {
    let i = here, j = here
    while (i > 0 && !on.has(seen[i - 1])) i--
    while (j < seen.length - 1 && !on.has(seen[j + 1])) j++
    const run = seen.slice(i, j + 1).filter(s => own(s.p[1]) >= 0.15)
    if (run.length > 2 && ((seen[j].f - seen[i].f) * step > AIRBORNE || (j === seen.length - 1 && (seen[j].f - hit) * step >= 0.45))) floor = run
  }
  const use = (floor.length ? floor : seen).map(s => ({ ...s, w: 1 / (1 + ((s.f - hit) / 2.2) ** 2) })).sort((a, b) => b.w - a.w).slice(0, 7)
  const W = use.reduce((a, s) => a + s.w, 0), mean = (g: (s: typeof use[number]) => number) => use.reduce((a, s) => a + g(s) * s.w, 0) / W
  const f0 = mean(s => s.f), spread = mean(s => (s.f - f0) ** 2), slope = (i: 0 | 1) => (spread > 0.5 ? mean(s => (s.f - f0) * s.p[i]) / spread : 0)
  const go: [number, number] = [slope(0), slope(1)], ahead = Math.max(-2.5, Math.min(2.5, hit - f0)) // not far past what was seen
  let foot: V3 = [mean(s => s.p[0]) + go[0] * ahead, mean(s => s.p[1]) + go[1] * ahead, 0]
  if (own(foot[1]) < 0.3) foot = [foot[0], 9 + 0.3 * side, 0]
  const now = w.track[hit], best = now ?? w.track[use[0].f]!
  let lift = 0
  if (now) { // straight across from where they are in the picture; up, when they are off the floor
    const up = onPlane(cam, { x: mid(now.box), y: now.box[3] }, aspect, 1, foot[1])
    if (up) { foot = [up[0], foot[1], 0]; lift = floor.some(s => s.f === hit) ? 0 : up[2] } // or their feet are hidden behind someone: told by the head
  }
  const top = onPlane(cam, { x: mid(best.box), y: best.box[1] }, aspect, 1, now ? foot[1] : use[0].p[1])
  lift = Math.max(0, Math.min(1, lift, (top?.[2] ?? 0) - STANDS))
  if (lift < 0.2) lift = 0
  const at = foot[1], left = onPlane(cam, { x: best.box[0], y: best.box[3] }, aspect, 1, at), right = onPlane(cam, { x: best.box[2], y: best.box[3] }, aspect, 1, at)
  return { foot, lift, half: left && right ? Math.abs(right[0] - left[0]) / 2 : 0.25, height: Math.max(0.9, Math.min(2.15, (top?.[2] ?? 1.8) - lift)), go: [go[0] / step, go[1] / step], color: w.worn, libero: false, box: now?.box ?? null }
}

const SHADE = 110 // how unlike the team's a shirt of theirs may be
const RUN_UP = 4 // metres behind the end line a serve may be hit from
const BESIDE = 0.35, TROUSERS = 0.75
// A coach or a referee beside the court: outside the sideline, which a hitter waiting for the run-up also may be, but in long dark trousers.
// Both in two frames of three: with their feet behind a player they seem to stand nearer, and a runner's legs are dark only now and then.
// at: everywhere they were seen, metres; trousers: what their legs looked like there, nothing where that was not read.
export function standsBeside(at: readonly (readonly number[])[], trousers: readonly number[]): boolean {
  const mostly = (v: number[], over: number) => v.length >= 8 && v.sort((a, b) => a - b)[Math.floor(v.length / 3)] > over
  return mostly(at.map(p => Math.max(-p[0], p[0] - 9)), BESIDE) && mostly([...trousers], TROUSERS)
}

// The others on the court at the hit. taken: the boxes, in that frame, of the hitter and the blockers. far, own: how many are left of each side.
// server: the side about to serve, one of whom may be behind the end line.
export function courtAt(o: { frames: Spotted[][]; hit: number; step: number; cam: Cam; aspect: number; taken: Spotted['box'][]; far: number; own: number; server?: 1 | -1 }): { far: Placed[]; own: Placed[]; colors: { far: number[] | null; own: number[] | null }; beside: Box[] } {
  const { cam, aspect, hit } = o, all = trackAll(o.frames, aspect)
  const taken = new Set(o.taken.map(String)), known = (t: (Spotted | null)[]) => !!t[hit] && taken.has(String(t[hit]!.box))
  // Their shirt, from the frames with nobody in front of it (nearer the camera is lower in the picture), when there are some.
  const shirtIn = (track: (Spotted | null)[]): Pick<Way, 'color' | 'worn'> => {
    const seen = track.flatMap((p, f) => (p ? [{ p, f }] : []))
    const open = seen.filter(({ p, f }) => { const [x0, y0, x1, y1] = p.box, chest: Box = [x0, y0 + (y1 - y0) * 0.2, x1, y0 + (y1 - y0) * 0.45]; return o.frames[f].every(q => q === p || q.box[3] < y1 || behind(chest, q.box) < 0.15) })
    const from = open.length > 2 ? open : seen
    return { color: [0, 1, 2].map(i => median(from.map(({ p }) => p.color[i]))), worn: middleOf(from.map(({ p }) => p.worn ?? p.color)) }
  }
  // Where their feet are, frame by frame. Feet behind someone: what is seen of them ends too high, which reads as further away and as
  // someone shorter than when they were seen whole. Then the head tells, at the height it was before and after.
  const feetIn = (track: (Spotted | null)[]): (V3 | null)[] => {
    const read = track.map((p, f) => {
      const v = p && onPlane(cam, { x: mid(p.box), y: p.box[3] }, aspect, 2, 0)
      if (!v || Math.abs(v[1] - 9) >= 18 || Math.abs(v[0] - 4.5) >= 14) return null
      return { v, top: { x: mid(p.box), y: p.box[1] }, tall: onPlane(cam, { x: mid(p.box), y: p.box[1] }, aspect, 1, v[1])?.[2] ?? HEAD, hidden: o.frames[f].some(q => q !== p && covers(q.box, p.box)) }
    })
    const whole = read.flatMap(r => (r && !r.hidden ? [r.tall] : [])), own = Math.max(LOW, Math.min(2, whole.length ? median(whole) : 0))
    return read.map(r => {
      const head = r?.hidden && r.tall < own - 0.1 ? onPlane(cam, r.top, aspect, 2, own) : null
      return head && (head[1] - r!.v[1]) * (cam.C[1] - 9) > 0 ? [head[0], head[1], 0] : r && r.v
    })
  }
  const ways: Way[] = all.filter(t => t.filter(p => !!p).length > 2).map(track => ({ track, ...shirtIn(track), at: feetIn(track) }))
  const where = (w: Way): [number, number] | null => { const p = w.at.filter(v => !!v); return p.length ? [median(p.map(v => v[0])), median(p.map(v => v[1]))] : null }
  const outside = (p: [number, number]) => Math.max(0, -p[0], p[0] - 9) + Math.max(0, -p[1], p[1] - 18)

  const serves = (p: readonly number[], side: 1 | -1) => { const back = (p[1] - 9) * side - 9; return side === o.server && back > 0 && back < RUN_UP && p[0] > -0.2 && p[0] < 9.2 }
  // A team's shirt: the one most of those standing on its side wear, each as much as they were seen.
  const shirtOf = (side: 1 | -1): number[] | null => {
    const on = ways.flatMap(w => { const p = where(w); return p && outside(p) < 0.3 && (p[1] - 9) * side > 0.4 ? [{ c: w.color, n: w.track.filter(q => !!q).length }] : [] })
    const like = (c: number[]) => on.reduce((sum, q) => sum + q.n * Math.max(0, 1 - apart(c, q.c) / 60), 0)
    return on.length ? on.reduce((x, y) => (like(y.c) > like(x.c) ? y : x)).c : null
  }
  const shirts = { far: shirtOf(-1), own: shirtOf(1) }
  const alike = !shirts.far || !shirts.own || apart(shirts.far, shirts.own) < 30

  const nearer = (side: 1 | -1) => (cam.C[1] - 9) * side > 0 // on the camera's side of the net
  // Well inside a side all along, they are of it whatever they wear: a libero's shirt may be like the others'. Someone in the air
  // reads as further from the camera, so on its own side any depth tells, and beyond the net only for longer than a jump.
  const staysOn = (w: Way, side: 1 | -1) => {
    const feet = w.at.filter(q => !!q), other = side < 0 ? shirts.own : shirts.far
    const deep = nearer(side) ? 0.8 : !alike && other && apart(w.color, other) < 30 ? 2.5 : 1
    return feet.length > AIRBORNE / o.step + 2 && feet.filter(q => (q[1] - 9) * side > deep).length > feet.length * 0.8
  }
  const coaches = new Set(ways.filter(w => standsBeside(w.at.flatMap(v => (v ? [v] : [])), w.track.flatMap(b => (b?.trousers === undefined ? [] : [b.trousers])))))
  const maybe = (side: 1 | -1) => {
    const mine = side < 0 ? shirts.far : shirts.own, theirs = side < 0 ? shirts.own : shirts.far
    const list = ways.filter(w => !known(w.track) && !coaches.has(w)).flatMap(w => {
      const p = where(w)
      if (!p || !mine) return []
      const out = serves(p, side) && apart(w.color, mine) <= 70 ? 0 : outside(p) // the libero does not serve; a line judge stands there too
      if (staysOn(w, side < 0 ? 1 : -1)) return []
      const stays = staysOn(w, side), seen = w.track.flatMap((q, f) => (q ? [Math.abs(f - hit)] : [])), gap = Math.min(...seen)
      if (gap > KEEP || (gap && out > 1)) return []
      const lost = gap > 0 && gap <= 3 && seen.length >= 8 && out < 0.1 // there a moment ago: not found, but not gone
      if (gap) { // not seen at the hit: only behind someone who is
        const f = w.track.reduce((best, q, i) => (q && Math.abs(i - hit) < Math.abs(best - hit) ? i : best), Infinity), last = w.track[f]!.box
        const near = w.track.flatMap((q, i) => (q && i !== f && Math.abs(i - f) <= 3 ? [(mid(last) - mid(q.box)) / (f - i)] : [])), dx = near.length ? median(near) * (hit - f) : 0
        const there: Box = [last[0] + dx, last[1], last[2] + dx, last[3]]
        if (!lost && !o.frames[hit].some(q => behind(there, q.box) > 0.35)) return []
      }
      const edge = w.track.filter(q => q && (q.box[0] < 0.004 || q.box[2] > 0.996 || q.box[3] > 0.99)).length
      if (edge > seen.length / 2 && out > 0.3) return [] // cut off by the picture's edge, and off the court: a camera, a line judge
      const off = apart(w.color, mine), wrong = Math.max(0, -(p[1] - 9) * side), other = !alike && theirs ? apart(w.color, theirs) < off - (wrong > 0 ? 0 : 15) : false // when in doubt, the side they are on
      if (other && !stays && (wrong > 0 || apart(w.color, theirs!) < 45)) return [] // one of the others, off the floor
      const place = standsAt(w, cam, aspect, hit, o.step, side)
      const xs = w.track.flatMap(q => (q ? [mid(q.box)] : [])), moves = xs.length > 8 ? Math.max(...xs) - Math.min(...xs) : 1, still = moves < 0.004 // a post, an official: a player is never quite still
      const odd = off > 70
      if (out > (odd ? 0.5 : moves < 0.012 || Math.abs(p[1] - 9) < 1 ? 0.8 : Infinity)) return [] // a referee, a line judge, the bench, somebody beside a post
      const whole = seen.length > o.frames.length * 0.7 && gap === 0 && out < 0.1
      return place ? [{ w, place, odd, off, whole, lost, seen: seen.length, cost: (odd && whole ? 0.45 : Math.min(1.3, off / 60)) + out * 0.8 + wrong * 0.25 + (gap ? 0.4 + gap * 0.15 : 0) + (still ? 0.6 : 0) - Math.min(seen.length, 16) * 0.04 }] : []
    })
    // Two in another shirt: the one more unlike the team is the libero, the other a player in the shade.
    const libero = Math.max(0, ...list.flatMap(c => (c.odd && c.whole ? [c.off] : [])))
    return list.map(c => (c.odd && c.off < SHADE && c.off < libero - 20 ? { ...c, odd: false } : c)).sort((a, b) => a.cost - b.cost)
  }
  const lists = { far: maybe(-1), own: maybe(1) }
  const pick = (side: 1 | -1, n: number): Placed[] => {
    const [mine, others] = side < 0 ? [lists.far, lists.own] : [lists.own, lists.far]
    const list = mine.filter(c => !others.some(q => q.w === c.w && q.cost < c.cost)) // nobody plays for both
    const got: typeof list = [], there = ways.filter(w => known(w.track)).map(w => ({ w, foot: standsAt(w, cam, aspect, hit, o.step, side)?.foot }))
    for (const c of list) {
      if (!c.place.box) {
        const { foot, height, half } = c.place, up = shown(cam, [foot[0], foot[1], height], aspect), down = shown(cam, foot, aspect)
        if (!up || !down) continue
        const wide = Math.max(0.01, (down.y - up.y) * half / height / aspect), here: Box = [down.x - wide, up.y, down.x + wide, down.y]
        if (!c.lost && !o.frames[hit].some(q => behind(here, q.box) > 0.3)) continue // nobody there to be behind of
        // Someone near who is seen only when this one is not is this one, lost and found.
        const same = (w: Way, p: V3 | undefined) => {
          const d = p ? Math.hypot(p[0] - foot[0], p[1] - foot[1]) : 9
          return apart(w.color, c.w.color) < 60 && (d < (c.seen < 10 ? 1.5 : 0.8) || (d < 2 && w.track.filter((q, f) => q && c.w.track[f]).length < 3))
        }
        if (there.some(t => same(t.w, t.foot)) || got.some(g => same(g.w, g.place.foot))) continue
      }
      if (got.length >= n || c.cost > 1.72) break
      if (c.odd && got.some(g => g.odd)) continue // one libero
      if (serves(c.place.foot, side) && got.some(g => serves(g.place.foot, side))) continue // and one server
      if (got.some(g => { // found twice
        const d = Math.hypot(g.place.foot[0] - c.place.foot[0], g.place.foot[1] - c.place.foot[1])
        if (d >= 1.3 || ((!g.place.box || !c.place.box) && !g.lost && !c.lost)) return d < 0.45
        const over = g.w.track.flatMap((p, f) => { const q = c.w.track[f]; return p && q ? [Math.max(behind(p.box, q.box), behind(q.box, p.box))] : [] })
        return Math.min(...over) > (d < 0.45 ? 0.6 : 0.75) // two people part at some time
      })) continue
      got.push(c)
    }
    return got.map(c => ({ ...c.place, libero: c.odd }))
  }
  const far = pick(-1, o.far), own = pick(1, o.own), team = (list: Placed[], or: number[] | null) => { const all = list.filter(p => !p.libero); return all.length ? middleOf(all.map(p => p.color)) : or }
  return { far, own, colors: { far: team(far, shirts.far), own: team(own, shirts.own) }, beside: [...coaches].flatMap(w => (w.track[hit] ? [w.track[hit]!.box] : [])) }
}
