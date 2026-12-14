// レセプション位置 (チーム専用): where the three passers of the receiving team stand as a serve is hit.
// The picture only says where people are (receptionDetect.ts). Which of the six are the three is worked
// out here: the libero (the odd shirt out) and the two outside hitters on court. Numbers are not read off
// the picture: each outside starts from where the scout says that rotation's outside took serves (left to
// right only), and is then settled on where the players themselves keep being.
import { nearSide, type CourtFit } from '../shared/courtGeometry.ts'
import { guessRoles } from './guessRoles.ts'
import type { ParsedDVW, Play, Player, PlayerRole, ServeMark, Side } from '../shared/types'

export const COURT_W = 9, HALF_L = 9
export const DELAY_SEC = 0.5 // after the scout's serve time, meant to be just before the hit
const GAP = 2.8 // metres usually between neighbouring passers; only a nudge when telling them apart

export const SLOTS = ['F', 'L', 'B'] as const // the front-row outside, the libero, the back-row outside
export type Slot = (typeof SLOTS)[number]

// x: metres from the receiving team's own left sideline; d: from the net.
export interface Spot { x: number; d: number }
export interface Dot extends Spot { box: [number, number, number, number]; libero?: true; guess?: true } // guess: not seen, the rotation's usual spot // box: 0..1 of the picture
export interface ReceptionRow { fp: string; at: number; near: boolean; six: Dot[] }
export interface ReceptionState { rows: ReceptionRow[]; running: { matchId: string; done: number; total: number } | null }
export type ReceptionEvent =
  | { kind: 'row'; matchId: string; done: number; total: number; row: ReceptionRow }
  | { kind: 'end'; matchId: string; error?: string }

// A serve, as far as the scout file tells it. side: the receiving team's.
export interface ServeTarget {
  fp: string; playId: number; at: number; near: boolean; side: Side; rotation: number | null
  outsides: { jersey: number; front: boolean }[]
  receiver: Slot | null; ball: Spot | null
  opBack: boolean // the opposite is in the back row, so may be about the zone 1 corner
}

export function receptionTargets(dvw: ParsedDVW, court: CourtFit, offsetSec: number, roles?: Record<string, PlayerRole>, marks?: Record<string, ServeMark>): ServeTarget[] {
  const players = Object.values(dvw.players)
  const guessed = guessRoles(dvw) // for players the file and the user give no position
  const roleOf = (p: Player) => roles?.[p.key] ?? p.role ?? guessed[p.key]
  return dvw.plays.flatMap((s): ServeTarget[] => {
    if (s.skill !== 'S') return []
    const side: Side = s.side === '*' ? 'a' : '*'
    // The outsides on court; the lineups list both teams, a key only ever being one team's.
    const outs = (row: string[] | undefined, front: boolean) => players.filter(p => p.side === side && row?.includes(p.key) && roleOf(p) === 'OH').map(p => ({ jersey: p.jersey, front }))
    const outsides = [...outs(s.front, true), ...outs(s.back, false)]
    const r: Play | undefined = dvw.plays.find(p => p.id > s.id && p.rallyId === s.rallyId && p.skill === 'R' && p.side === side)
    const who = r ? players.find(p => p.side === side && p.jersey === r.jersey) : undefined
    const out = who ? outsides.find(o => o.jersey === who.jersey) : undefined
    const receiver: Slot | null = out ? (out.front ? 'F' : 'B') : who && (who.libero || roleOf(who) === 'L') ? 'L' : null
    return [{
      fp: s.fingerprint, playId: s.id, side, outsides, receiver,
      opBack: players.some(p => p.side === side && s.back?.includes(p.key) && roleOf(p) === 'OP'),
      at: Math.round((marks?.[s.fingerprint]?.hit ?? s.time + offsetSec + DELAY_SEC) * 1000) / 1000, // a hit marked by hand is the moment itself
      near: nearSide(court, s) === side,
      rotation: side === '*' ? s.homeRot : s.awayRot,
      // A reception's clicks are the serve's, seen from the receiving side: its end is where the ball came.
      ball: r?.endClick ? { x: r.endClick.u * COURT_W, d: (0.5 - r.endClick.v) * 2 * HALF_L } : null,
    }]
  })
}

export type Three = Record<Slot, Dot>

// The back-row opposite hangs about the zone 1 corner (the team's own right, by the end line) on the way
// to attack from the back, and passes for the outside on that side: whoever is there is not a passer.
export const inCorner = (p: Spot) => (p.x >= 7.3 && p.d >= 8.2) || (p.x >= 6.5 && p.d >= 8.7)

// Not every venue's opposite goes as far as the corner: one who waits level with the passers is the
// fourth across, on the right. So of four or more standing apart at receiving depth, the rightmost.
const RIGHT_WING = 7.5 // metres from the left sideline: further right than a passer is when a fourth is there
export function wideRight<T extends Spot>(people: T[]): T | undefined {
  const deep = people.filter(p => p.d >= LIBERO_DEPTH && p.x <= COURT_W + 0.5).sort((p, q) => q.x - p.x)
  const [right, ...others] = deep
  if (!right || right.x < RIGHT_WING) return undefined
  let across = 0, last = right.x
  for (const p of others) if (last - p.x >= 0.8) { across++; last = p.x }
  return across >= 3 ? right : undefined
}
const UNSEEN = 4 // what taking a passer to be hidden costs: someone 2 m from where one would be is less likely

const median = (v: number[]) => { const s = [...v].sort((i, j) => i - j); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }
export const centre = (list: Spot[]): Spot | null => (list.length ? { x: median(list.map(p => p.x)), d: median(list.map(p => p.d)) } : null)
type Template = Record<Slot, Spot | null>
const seen = (list: (Spot & { guess?: true })[]) => list.filter(p => !p.guess)
const templateOf = (of: (s: Slot) => Spot[]): Template => ({ F: centre(seen(of('F'))), L: centre(seen(of('L'))), B: centre(seen(of('B'))) })

// The libero is the odd shirt out; where the picture does not show which that is (dim light, a shirt
// half hidden), whoever stands where the rotation's libero does, left to right.
const LIBERO_REACH = 2 // metres from that spot, no further
const LIBERO_DEPTH = 4 // nearer the net than this is not a passer: an opponent's odd shirt seen through it, say
const shirtLibero = (p: Dot) => p.libero && p.d >= LIBERO_DEPTH

function pickThree(six: Dot[], template: Template, opBack: boolean): Three | null {
  const wide = opBack ? wideRight(six) : undefined
  const opposite = (p: Dot) => opBack && (inCorner(p) || p === wide)
  const free = six.filter(p => !opposite(p))
  const odd = six.find(shirtLibero), usual = template.L
  const liberos = odd ? [odd] : usual ? free.filter(p => p.d >= LIBERO_DEPTH && Math.abs(p.x - usual.x) <= LIBERO_REACH) : []
  // With the opposite about the corner, the passer there may be behind them and not seen at all.
  const hidden = six.some(p => p !== odd && opposite(p))
  let best: Three | null = null, cost = Infinity
  for (const L of liberos) {
    const rest = free.filter(p => p !== L)
    const unseen = (['F', 'B'] as const).flatMap(s => { const q = template[s]; return hidden && q ? [{ s, dot: { x: q.x, d: L.d, box: [0, 0, 0, 0], guess: true } as Dot }] : [] })
    // The three stand about as deep as each other, so of the template only the left to right is gone by:
    // where a ball arrived says little about depth, and a middle standing in front would pass for an outside.
    const unlikely = (p: Dot, q: Spot | null) => (q ? (p.x - q.x) ** 2 : 9) + (p.d - L.d) ** 2
    const own = odd || !usual ? 0 : (L.x - usual.x) ** 2
    const could = (s: Slot) => [...rest, ...unseen.filter(u => u.s === s).map(u => u.dot)]
    for (const F of could('F')) for (const B of could('B')) {
      if (F === B || (F.guess && B.guess)) continue
      const xs = [F.x, L.x, B.x].sort((i, j) => i - j)
      const c = own + (F.guess ? UNSEEN : unlikely(F, template.F)) + (B.guess ? UNSEEN : unlikely(B, template.B)) + 0.3 * ((xs[1] - xs[0] - GAP) ** 2 + (xs[2] - xs[1] - GAP) ** 2)
      if (c < cost) { cost = c; best = { F, L, B } }
    }
  }
  return best
}

// The three of every serve read, by the serve's fingerprint. A rotation (a team with its setter at a
// position) is settled together.
export function settle(targets: ServeTarget[], rows: ReceptionRow[]): Map<string, Three> {
  const read = new Map(rows.map(r => [r.fp, r]))
  const out = new Map<string, Three>()
  const groups = new Map<string, { k: ServeTarget; row: ReceptionRow }[]>()
  for (const k of targets) {
    const row = read.get(k.fp)
    if (!row || k.outsides.filter(o => o.front).length !== 1 || k.outsides.length !== 2) continue
    const key = `${k.side}-${k.rotation}`
    groups.set(key, [...(groups.get(key) ?? []), { k, row }])
  }
  for (const group of groups.values()) {
    const put = (fp: string, three: Three | null) => { if (three) out.set(fp, three) }
    // Where the scout says each of the three took this rotation's serves (not the serve being decided).
    // Those whose libero the shirt gives go first and teach where it stands; with none, the scout alone.
    const shown = group.filter(o => o.row.six.some(shirtLibero))
    for (const { k, row } of shown.length ? shown : group) put(k.fp, pickThree(row.six, templateOf(s => group.flatMap(o => (o.k !== k && o.k.receiver === s && o.k.ball ? [o.k.ball] : []))), k.opBack))
    for (let round = 0; round < 5; round++) { // then settle on where the players keep being
      const template = templateOf(s => group.flatMap(o => { const t = out.get(o.k.fp); return t ? [t[s]] : [] }))
      for (const { k, row } of group) put(k.fp, pickThree(row.six, template, k.opBack))
    }
  }
  return out
}

export interface Formation {
  n: number
  at: Record<Slot, Spot>
  numbers: Record<Slot, string> // all who were there, the most often first ('L' for the libero)
  order: Slot[] // left to right
  gaps: [number, number] // metres between neighbours, left pair first (the median of the serves')
}

export function formation(list: { k: ServeTarget; three: Three }[]): Formation | null {
  if (!list.length) return null
  const at = templateOf(s => list.map(o => o.three[s])) as Record<Slot, Spot>
  const order = [...SLOTS].sort((p, q) => at[p].x - at[q].x)
  const gap = (p: Slot, q: Slot) => median(list.filter(o => !o.three[p].guess && !o.three[q].guess).map(o => Math.hypot(o.three[p].x - o.three[q].x, o.three[p].d - o.three[q].d)))
  const numbers = (front: boolean) => {
    const count = new Map<number, number>()
    for (const o of list) for (const p of o.k.outsides) if (p.front === front) count.set(p.jersey, (count.get(p.jersey) ?? 0) + 1)
    return [...count].sort((p, q) => q[1] - p[1]).map(([n]) => n).join('/')
  }
  return { n: list.length, at, order, numbers: { F: numbers(true), L: 'L', B: numbers(false) }, gaps: [gap(order[0], order[1]), gap(order[1], order[2])] }
}

// ---- the movement after the serve ---------------------------------------------------------------

export const TRACK_FPS = 10, TRACK_BEFORE = 2, TRACK_AFTER = 2 // seconds round the serve that the circles show and follow
// Where a serve's movement is read from: the video has nothing before its start.
export const trackFrom = (at: number) => Math.max(0, Math.round((at - TRACK_BEFORE) * 1000) / 1000)
export interface Person extends Spot { color: number[] } // color: the shirt's
export interface ReceptionTrack { fp: string; at: number; from: number; step: number; frames: Person[][] }
export type Paths = Record<Slot, Spot[]> // a spot a frame

const REACH = 0.5, SPEED = 6 // metres a player may be off where expected, and more for each second unseen
const OTHER_SHIRT = 120 // a shirt this unlike is someone else's
const STRIDE = 0.45 // metres the opposite is taken to move between two frames at most
const NOBODY = 2 // the cost of following nobody for a frame: further than this, better to wait

const unlike = (p: number[], q: number[]) => p.reduce((s, v, c) => s + Math.abs(v - q[c]), 0)
const far = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.d - q.d)

// The detections that are the opposite: everyone seen in the zone 1 corner or fourth across on the right, and the same person back and
// forth from there, so one still on the way is known too. It ends at a passer's own detection.
function opposite(frames: Person[][], start: number, three: Three): Set<Person> {
  const passers = new Set(SLOTS.flatMap(s => {
    const p = [...(frames[start] ?? [])].sort((p, q) => far(p, three[s]) - far(q, three[s]))[0]
    return p && far(p, three[s]) < 0.3 ? [p] : []
  }))
  const out = new Set<Person>()
  frames.forEach((people, i) => {
    const wide = wideRight(people)
    for (const seed of people.filter(p => (inCorner(p) || p === wide) && !passers.has(p))) {
      out.add(seed)
      for (const way of [1, -1]) {
        let last = seed, missed = 0
        for (let j = i + way; j >= 0 && j < frames.length && missed < 3; j += way) {
          const next = frames[j].filter(p => unlike(p.color, last.color) <= OTHER_SHIRT && far(p, last) <= STRIDE * (missed + 1)).sort((p, q) => far(p, last) - far(q, last))[0]
          if (!next) { missed++; continue }
          if (passers.has(next)) break
          out.add(next); last = next; missed = 0
        }
      }
    }
  })
  return out
}

// Follows the three from where they stood at `at` through the frames, both ways in time. Who is who is
// kept by where each is expected (moving as just before) and the shirt's colour; the three are matched
// together, so two never take the same person. One not seen waits where they were.
export function follow(track: ReceptionTrack, three: Three, opBack = false): Paths {
  const n = track.frames.length
  const start = Math.max(0, Math.min(n - 1, Math.round((track.at - track.from) / track.step)))
  const paths = Object.fromEntries(SLOTS.map(s => [s, Array.from({ length: n }, () => ({ x: three[s].x, d: three[s].d }))])) as Paths
  if (!n) return paths
  const not = opBack ? opposite(track.frames, start, three) : new Set<Person>()
  const shirts = SLOTS.map(s => [...(track.frames[start] ?? [])].filter(p => !not.has(p)).sort((p, q) => far(p, three[s]) - far(q, three[s])).find(p => far(p, three[s]) < 1)?.color)
  for (const way of [1, -1]) {
    const now = SLOTS.map(s => ({ x: three[s].x, d: three[s].d, vx: 0, vd: 0, missed: 0 }))
    for (let i = way > 0 ? start : start - 1; i >= 0 && i < n; i += way) {
      const people = track.frames[i].filter(p => !not.has(p))
      // For each of the three, who it could be, and what that costs.
      const options = now.map((q, k) => {
        const expected = { x: q.x + q.vx, d: q.d + q.vd }
        const reach = REACH + SPEED * track.step * (q.missed + 1)
        const shirt = shirts[k]
        return [{ who: -1, cost: NOBODY }, ...people.flatMap((p, who) => {
          const off = far(p, expected), other = shirt ? unlike(p.color, shirt) : 0
          return off <= reach && other <= OTHER_SHIRT ? [{ who, cost: off + other / 100 }] : []
        })]
      })
      let best = [-1, -1, -1], cost = Infinity
      for (const a of options[0]) for (const b of options[1]) for (const c of options[2]) {
        const sum = a.cost + b.cost + c.cost
        if (sum >= cost || (a.who >= 0 && (a.who === b.who || a.who === c.who)) || (b.who >= 0 && b.who === c.who)) continue
        best = [a.who, b.who, c.who]; cost = sum
      }
      SLOTS.forEach((s, k) => {
        const q = now[k], p = people[best[k]]
        if (p) {
          const since = q.missed + 1
          q.vx = (q.vx + (p.x - q.x) / since) / 2; q.vd = (q.vd + (p.d - q.d) / since) / 2
          q.x = p.x; q.d = p.d; q.missed = 0
        } else { q.vx = 0; q.vd = 0; q.missed++ }
        paths[s][i] = { x: q.x, d: q.d }
      })
    }
  }
  // A box that jumps for a single frame (a dive, another player over the feet) is smoothed out.
  for (const s of SLOTS) {
    const raw = paths[s]
    paths[s] = raw.map((p, i) => (i === 0 || i === n - 1 ? p : { x: median([raw[i - 1].x, p.x, raw[i + 1].x]), d: median([raw[i - 1].d, p.d, raw[i + 1].d]) }))
  }
  return paths
}

// Where on a path one is at a video time, between the frames'.
export function spotAt(path: Spot[], track: Pick<ReceptionTrack, 'from' | 'step'>, time: number): Spot {
  const f = Math.max(0, Math.min(path.length - 1, (time - track.from) / track.step))
  const i = Math.floor(f), j = Math.min(path.length - 1, i + 1), w = f - i
  return { x: path[i].x + (path[j].x - path[i].x) * w, d: path[i].d + (path[j].d - path[i].d) * w }
}
