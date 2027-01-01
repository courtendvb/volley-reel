// ブロック位置 (チーム専用): where along the net the blockers are, at two moments of an attack (every one is
// taken to have a block): at the set, the three at the net; at the block, those who jumped. The places are
// read from the video (blockDetect.ts); this file has what both sides of the app share: the attacks to
// look at, the types of what is found, and x as the defending side sees it.
import { floorAt, homography, nearSide, project, type CourtFit } from '../shared/courtGeometry.ts'
import type { ParsedDVW, Play, PlayerRole, Side } from '../shared/types'

export const NET = 9 // metres
export type BlockRole = Exclude<PlayerRole, 'L'>

export interface Blocker { jersey: number; role: BlockRole }

export interface BlockTarget {
  fp: string // the attack's Play.fingerprint
  playId: number
  setNum: number
  score: { home: number; away: number }
  time: number // the scout's time of the attack in the video, seconds
  hit: string // DataVolley's kind of attack: H, M, Q, T, U, O
  blockers: 0 | 1 | 2 | 3 // as the scout counted them; 0: no number given, so at least one
  zone?: number | null // the zone the attack was made from
  side: Side // the attacking side
  attacker: number // jersey
  combo: string
  near: boolean // the defending side is on the near side (its back to the camera)
  front: Blocker[] | null // the defending front row from its own left; null unless there is one of each position
}

export interface BlockPlayer {
  box: [number, number, number, number] // x0, y0, x1, y1 over the picture, 0..1
  across: number // metres along the net from the camera's left sideline
  jersey?: number // a guess from the positions, only with all three
  role?: BlockRole
}

// Only the derived summary changes. Retain the detector frames and manual exclusions.
export const BLOCK_ROW_VERSION = 2
export interface BlockRow extends BlockTarget {
  v?: number
  setTime: number
  blockTime: number
  set: BlockPlayer[] // from the camera's left
  block: BlockPlayer[]
}

export interface BlockData {
  rows: BlockRow[]
  excluded: string[] // fingerprints the user marked as wrong
}

export interface BlockState extends BlockData {
  running: { matchId: string; done: number; total: number } | null // any match's run
}

export type BlockEvent =
  | { kind: 'row'; matchId: string; done: number; total: number; row: BlockRow }
  | { kind: 'read'; matchId: string; row: BlockRow } // one asked for on screen: no run's progress
  | { kind: 'end'; matchId: string; error?: string }

// Where each position blocks, from the defending side's left.
const SLOT: Record<BlockRole, number> = { OH: 0, MB: 1, OP: 2, S: 2 }

// Scouted with nobody at the net against it (0 in the 13th column; '~' says nothing).
export const unblocked = (attack: Play): boolean => attack.code[13] === '0'

export function blockTargets(dvw: ParsedDVW, court: CourtFit, offsetSec: number, roles: Record<string, PlayerRole> = {}): BlockTarget[] {
  const byKey = new Map(Object.values(dvw.players).map(p => [`${p.side}|${p.key}`, p]))
  return dvw.plays.flatMap((p): BlockTarget[] => {
    if (p.skill !== 'A') return []
    // The code's 13th column is the number of blockers. 4 there is a hole block: two with a gap between.
    // Every attack is taken to have had a block, so 0 (and nothing written) is only a number not to go by.
    const code = Number(p.code[13]), blockers: BlockTarget['blockers'] = code === 4 ? 2 : code === 1 || code === 2 || code === 3 ? code : 0
    const defend: Side = p.side === '*' ? 'a' : '*'
    // Play.front: home P2, P3, P4, then away's. From the defending side's left that is P4, P3, P2.
    const keys = p.front?.length === 6 ? p.front.slice(defend === '*' ? 0 : 3, defend === '*' ? 3 : 6).reverse() : []
    const row = keys.flatMap((k): Blocker[] => {
      const x = byKey.get(`${defend}|${k}`), role = x ? roles[k] ?? x.role : undefined
      return x && role && role !== 'L' ? [{ jersey: x.jersey, role }] : []
    }).sort((i, j) => SLOT[i.role] - SLOT[j.role])
    // Taken to have changed places by the block, in every rotation (at P1 too).
    const front = row.length === 3 && row.every((r, n) => SLOT[r.role] === n) ? row : null
    return [{
      fp: p.fingerprint, playId: p.id, setNum: p.setNum, score: p.score, time: p.time + offsetSec, hit: p.code[4] ?? 'O',
      blockers, zone: p.startZone, side: p.side, attacker: p.jersey, combo: /^[^~]{2}$/.test(p.code.slice(6, 8)) ? p.code.slice(6, 8) : '',
      near: nearSide(court, p) === defend, front,
    }]
  })
}

// x as the defending side sees it: metres from its own left sideline.
export const defenderX = (row: Pick<BlockRow, 'near'>, p: Pick<BlockPlayer, 'across'>) => (row.near ? p.across : NET - p.across)

// What the stored results hang on: moving the court or the video's offset makes them another match's.
export const blockStamp = (court: CourtFit, offsetSec: number) => JSON.stringify([court.corners, court.nearSet1, court.changeRule ?? null, court.set5Start ?? null, court.noSet5Change ?? null, offsetSec, ...(court.set3Change ? [court.set3Change] : [])])

// ---- the frames read round an attack ------------------------------------------------------------

export const TRACK_FPS = 10, TRACK_BEFORE = 3, TRACK_AFTER = 3.5 // seconds round the scout's time: wide, for the scout's time is a person's key press, a second early or late
// Where an attack is read from: the video has nothing before its start.
export const trackFrom = (time: number) => Math.max(0, Math.round((time - TRACK_BEFORE) * 1000) / 1000)

// Someone in a frame. across: metres along the net from the camera's left sideline; depth: metres from the
// net into the defending side (from where the box ends, so less than the truth for someone in the air).
export interface Person { across: number; depth: number; box: BlockPlayer['box']; color: number[]; worn?: number[]; trousers?: number } // color: the shirt's; trousers: 0..1, how much of the legs is dark
export interface BlockTrack { fp: string; from: number; step: number; frames: Person[][] }
export interface BlockRead { row: BlockRow; track: BlockTrack }

const STAND = 1 // seconds from the track's start: the frames for the defending side's shirt and standing height
const AIR = 3 // metres: a jumper's feet are off the floor, which reads as that much nearer the other side
const REACH_ZONE = 3 // metres: how far from where the attack meets the net a blocker is counted
const RUN = 0.6 // how high of the highest the frames after a first peak stay to be of the same jump
const STRONG = 100 / 720 // a jump (summed rise of the up) that is the block wherever the match's usual distance is
const SHIFT_SPAN = 0.9 // seconds: how far from where a match's attacks usually have their block one is looked for
const PEAK = 0.7 // how high of the highest a first peak must reach
const FROM = 1.5 // seconds from the track's start: the frames looked through for the block start here
const RISE = 22 / 720 // how far (of the picture's height) a box's top must be above a standing one's to count as up (finding the block's moment)
const JUMP = 34 / 720 // how far a box's top must come up, against before and after, to count as a jump: of 117 marked blockers the true jumpers are 35 and more (but five), the rest 28 and less (but six)
// Estimated seconds from release to contact. H, M and U blend the original priors
// and two reviewed intervals per type, rounded to the frame grid. Never a measured timestamp.
const SET_TO_HIT: Record<string, number> = { H: 1.6, M: 1.1, Q: 0.4, T: 0.7, U: 1.0, O: 1.0 }

const mid = (v: number[]) => [...v].sort((i, j) => i - j)[v.length >> 1]
const unlike = (p: number[], q: number[]) => p.reduce((sum, v, c) => sum + Math.abs(v - q[c]), 0)
const atNet = (p: Person, from: number, to: number) => p.across > -0.3 && p.across < NET + 0.3 && p.depth > from && p.depth < to
const nearest = (list: Person[]) => [...list].sort((p, q) => Math.abs(p.depth - 0.5) - Math.abs(q.depth - 0.5)).slice(0, 3)
const shirts = (group: Person[]) => [0, 1, 2].map(c => mid(group.map(p => p.color[c])))
const frameAt = (track: BlockTrack, time: number) => Math.max(0, Math.min(track.frames.length - 1, Math.round((time - track.from) / track.step)))

// Just before the attack: who stands at the defending side's net, and what the other side wears.
function sides(k: BlockTarget, track: BlockTrack) {
  const early = track.frames.slice(0, Math.max(1, Math.round(STAND / track.step)))
  const before = early.flat()
  const standing = nearest(before.filter(p => atNet(p, -0.4, 2.5)))
  // The team's shirt from all of it on court (the libero, one of six, does not tip the middle), not only from
  // the few at the net: two there, one of them the libero, would give a shirt of neither.
  const team = before.filter(p => atNet(p, -0.4, 9))
  const color = shirts(team.length >= 3 ? team : standing), top = mid(early.flatMap(f => nearest(f.filter(p => atNet(p, -0.4, 2.5))).map(p => p.box[1])))
  const other = shirts(before.filter(p => atNet(p, -9, -0.6)))
  // A brightly lit shirt may be closer in brightness to the other team.
  // Subtract the mean channel value when the teams differ strongly in hue.
  const chroma = (c: number[]) => c.map(v => v - (c[0] + c[1] + c[2]) / 3)
  const home = chroma(color), away = chroma(other)
  const ours = (p: Person) => {
    if (unlike(home, away) >= 60) {
      const shirt = chroma(p.color)
      const diff = unlike(shirt, home) - unlike(shirt, away)
      if (diff <= -40 || (diff < 0 && Math.max(...p.color) - Math.min(...p.color) >= 45)) return true
    }
    return unlike(p.color, color) < unlike(p.color, other)
  }
  return { top, ours }
}

// The blockers at the two moments, from the frames round the attack. shift: how long after the scout's time
// this match's blocks usually are (its video and scout are not in step by a fixed amount): looked for near it.
export function readRow(k: BlockTarget, track: BlockTrack, shift?: number): BlockRow {
  const { top, ours } = sides(k, track)
  // The block is the first time that the defending side is up together: of the frames' ups, the first peak that
  // is nearly as high as the highest. (The scout's time may be a second off, so the whole track is looked
  // through, and the highest alone could be a later jump.)
  // Those who jump where the attack comes: a commit blocker (staying with the middle) goes up for the quick
  // while the ball goes outside, and is not the block.
  const where = (p: Person) => !k.zone || Math.abs(p.across - meets(k)) <= REACH_ZONE
  const every = track.frames.map((frame, f) => {
    if (f * track.step < FROM) return { now: [] as Person[], sum: 0 }
    const now = frame.filter(p => atNet(p, -AIR, 3) && ours(p) && where(p) && top - p.box[1] >= RISE).sort((p, q) => p.box[1] - q.box[1]).slice(0, k.blockers || 3)
    return { now, sum: now.reduce((total, p) => total + top - p.box[1], 0) }
  })
  // Near the match's usual distance from the scout's time, unless a much stronger jump is outside it (the
  // scout's time is also a person's key press: some are a second or two off).
  const near = (f: number) => shift === undefined || Math.abs(track.from + f * track.step - (k.time + shift)) <= SHIFT_SPAN
  const inside = Math.max(0, ...every.filter((_, f) => near(f)).map(u => u.sum)), outside = Math.max(0, ...every.map(u => u.sum))
  // A weak isolated rise in the time window can belong to the preceding exchange.
  // With a known attack zone, also consider a sustained jump just beyond that window.
  const extended = (f: number) => shift !== undefined && k.zone && inside < JUMP
    && Math.abs(track.from + f * track.step - (k.time + shift)) <= SHIFT_SPAN + 0.7
    && every[f].sum >= JUMP && Math.max(every[f - 1]?.sum ?? 0, every[f + 1]?.sum ?? 0) >= JUMP
  const ups = outside >= STRONG && outside >= 2 * inside ? every : every.map((u, f) =>
    near(f) || extended(f) ? u : { now: [] as Person[], sum: 0 })
  const most = Math.max(0, ...ups.map(u => u.sum))
  let up: Person[] = [], blockTime = k.time
  const first = ups.findIndex((u, f) => u.sum > 0 && u.sum >= most * PEAK && u.sum >= (ups[f - 1]?.sum ?? 0) && u.sum >= (ups[f + 1]?.sum ?? 0))
  // Of the frames that follow in a run of about as high, the highest: a jump is still rising at its first peak
  // (one jumps a frame before the next).
  let peak = first
  for (let f = first; first >= 0 && f < ups.length && ups[f].sum >= most * RUN; f++) if (ups[f].sum > ups[peak].sum) peak = f
  if (peak >= 0) { up = ups[peak].now; blockTime = track.from + peak * track.step }
  // nobody seen to rise: there was a block all the same, by the one nearest where the attack came from
  if (!up.length) up = (track.frames[frameAt(track, blockTime)] ?? []).filter(p => atNet(p, -AIR, 3) && ours(p)).sort((p, q) => Math.abs(p.across - meets(k)) - Math.abs(q.across - meets(k))).slice(0, 1)
  // at the set: the three at the net
  const setTime = Math.max(0, blockTime - (SET_TO_HIT[k.hit] ?? 1))
  const three = nearest((track.frames[frameAt(track, setTime)] ?? []).filter(p => atNet(p, -0.4, 2.5) && ours(p)))

  const players = (list: Person[]): BlockPlayer[] => [...list].sort((p, q) => p.across - q.across)
    .map((p, n) => ({ box: p.box, across: Math.round(p.across * 100) / 100, ...(list.length === 3 ? frontAt(k, n) : undefined) }))
  return { ...k, v: BLOCK_ROW_VERSION, setTime, blockTime, set: players(three), block: players(up) }
}

// Where along the net the attack meets the block, in the camera's metres.
function meets(k: BlockTarget): number {
  const x = MEETS[k.zone ?? 3] ?? NET / 2
  return k.near ? x : NET - x
}

// The front row's n-th from the camera's left. The near side has its back to the camera, so its left is the
// camera's; the far side is the other way round.
const frontAt = (k: BlockTarget, n: number) => k.front?.[k.near ? n : 2 - n]

// ---- following the three ------------------------------------------------------------------------

// x: the box's middle, of the picture's width; top, height: the box's, of the picture's height.
export interface Step { across: number; x: number; depth: number; top: number; height: number; seen: boolean }
export interface Followed { path: Step[]; jumped: boolean; rose?: boolean; jersey?: number } // a step a frame; rose: seen to come up, not only counted among the scout's blockers

const REACH = 0.5, SPEED = 4 // metres a blocker may be off where expected, and more a second for each one unseen
const AT_NET = 0.5, DROPPED = [1, 2] // metres off the net the circles stay at; how far back one is before the circle goes to the feet
const BACK = 8, STEP_BACK = 1.5 // metres from the net one is followed to; how much deeper than before in one go
const IN_AIR = 0.6 // seconds round the block a jumper's box says nothing of how far back they are
// Where along the net an attack from a zone meets the block, metres from the defending side's left.
const MEETS: Record<number, number> = { 4: 8, 7: 7.5, 5: 7.5, 3: 4.5, 8: 4.5, 6: 4.5, 2: 1, 9: 1.5, 1: 1.5 }
const MISS = 1 // the cost of nobody for a blocker in a frame: further off than this (more, the longer unseen), better to wait

interface Mover { across: number; depth: number; v: number; missed: number }

// The candidate (or nobody: -1) for each blocker, left to right. Blockers do not pass through one another
// along the net, so the ones taken keep the movers' order. Only the defending side's shirts are offered: how
// alike two of them look says nothing, a shirt half behind a team-mate or the net reading much paler.
function assign(movers: Mover[], people: Person[], step: number): number[] {
  let best: number[] = movers.map(() => -1), least = Infinity
  const pick: number[] = []
  const go = (m: number, after: number, cost: number) => {
    if (cost >= least) return
    if (m === movers.length) { least = cost; best = [...pick]; return }
    const q = movers[m], expected = q.across + (q.missed ? 0 : q.v)
    for (let who = after; who < people.length; who++) {
      const p = people[who], off = Math.abs(p.across - expected)
      const last = people[after - 1]
      if (last && p.across - last.across < 0.2 && Math.abs(p.depth - last.depth) < 0.3) continue
      if (off > Math.min(3, REACH + SPEED * step * (q.missed + 1))) continue
      // Far off the net only by backing away from it: not a team-mate who was at the back all along.
      if (p.depth > 3 && p.depth - q.depth > STEP_BACK + SPEED * step * q.missed) continue
      pick[m] = who
      // A teammate behind a blocker can be closer horizontally. Cap the depth penalty:
      // during a jump the feet project onto the other side of the net.
      const depthCost = 0.3 * Math.min(STEP_BACK, Math.abs(p.depth - q.depth))
      go(m + 1, who + 1, cost + off / (1 + SPEED * step * q.missed) + depthCost)
    }
    pick[m] = -1
    go(m + 1, after, cost + MISS)
  }
  go(0, 0, 0)
  return best
}

// Follows the three at the defending side's net through the frames, both ways in time from about the set,
// when they stand apart. One not seen (behind a team-mate, often) is put on the way between where they
// were last and next seen. Returned from the camera's left.
export function follow(k: BlockTarget, track: BlockTrack, row: Pick<BlockRow, 'setTime' | 'blockTime'>): Followed[] {
  const n = track.frames.length
  if (!n) return []
  const { ours } = sides(k, track)
  const standing = (f: number) => track.frames[f].filter(p => atNet(p, -0.4, 2.5) && ours(p))
  const set = frameAt(track, row.setTime)
  const around = Array.from({ length: n }, (_, f) => f).filter(f => Math.abs(f - set) <= 6).sort((p, q) => Math.abs(p - set) - Math.abs(q - set))
  // One partly hidden shirt can produce two boxes at the same spot. Prefer
  // three distinct net positions, looking back before the set if needed.
  const distinct = (f: number) => {
    const row = nearest(standing(f)).sort((a,b) => a.across - b.across)
    return row.length === 3 && row.slice(1).every((p,i) => p.across - row[i].across >= 0.35)
  }
  const start = around.find(distinct)
    ?? Array.from({ length: Math.min(set, Math.round(1 / track.step)) }, (_, i) => set - i - 1).find(distinct)
    ?? around.find(f => standing(f).length >= 3) ?? set
  const seeds = nearest(standing(start)).sort((p, q) => p.across - q.across)
  const found: (Person | null)[][] = seeds.map(p => Array.from({ length: n }, (_, f) => (f === start ? p : null)))
  for (const way of [1, -1]) {
    const movers: Mover[] = seeds.map(p => ({ across: p.across, depth: p.depth, v: 0, missed: 0 }))
    for (let f = start + way; f >= 0 && f < n; f += way) {
      const people = track.frames[f].filter(p => atNet(p, -AIR, BACK) && ours(p)).sort((p, q) => p.across - q.across)
      assign(movers, people, track.step).forEach((who, m) => {
        const q = movers[m], p = people[who]
        if (!p) { q.missed++; q.v = 0; return }
        q.v = (q.v + (p.across - q.across) / (q.missed + 1)) / 2
        q.across = p.across; q.depth = p.depth; q.missed = 0
        found[m][f] = p
      })
    }
  }
  const paths = found.map(list => fill(list))
  // How far each rose: the highest about the block against how low the box was a second before and after. A
  // jump goes up and comes down; a pair of raised arms goes up and stays, and a team-mate who stands taller
  // does not jump (against the set's standing height alone, it did). Where one side is not seen, the other.
  const block = frameAt(track, row.blockTime)
  const rise = found.map(list => {
    const tops = (from: number, to: number) => list.slice(Math.max(0, from), Math.max(0, to + 1)).flatMap(p => (p ? [p.box[1]] : []))
    const high = tops(block - 4, block + 4)
    const ends = [tops(block - 10, block - 6), tops(block + 6, block + 10)].filter(e => e.length).map(e => Math.max(...e))
    const stood = tops(start - 3, start + 2)
    const low = ends.length ? ends.reduce((sum, v) => sum + v, 0) / ends.length : stood.length ? mid(stood) : NaN
    return high.length && Number.isFinite(low) ? low - Math.min(...high) : 0
  })
  const risen = rise.map((r, m) => ({ r, m })).filter(x => x.r >= JUMP).sort((p, q) => q.r - p.r).slice(0, k.blockers || 3).map(x => x.m)
  // A teammate can obscure one jumper and truncate the other box. Require
  // two adjacent tracks near the scouted attack and visual evidence of a rise.
  if (!risen.length && k.blockers === 2 && k.zone && paths.length === 3) {
    const pair = paths.map((path, m) => ({ ...path[block], m }))
      .filter(p => Math.abs(p.across - meets(k)) <= REACH_ZONE && Math.abs(p.depth) <= 2)
    if (pair.length === 2 && pair[1].m === pair[0].m + 1
      && Math.abs(pair[0].across - pair[1].across) <= 2
      && pair.some(p => !p.seen) && pair.some(p => p.seen && rise[p.m] >= RISE)) {
      risen.push(pair[0].m, pair[1].m)
    }
  }
  const up = new Set(risen.length ? counted(k, risen, paths.map(path => stepAt(path, track, row.blockTime).across), rise) : [])
  // A box off the floor reads as further from (or nearer) the net: a jumper is at it.
  for (const m of up) for (const [f, p] of paths[m].entries()) if (Math.abs(track.from + f * track.step - row.blockTime) <= IN_AIR) p.depth = AT_NET
  return paths.map((path, m) => ({ path, jumped: up.has(m), rose: rise[m] >= JUMP, ...(paths.length === 3 ? number(frontAt(k, m)) : undefined) }))
}

// The defending side's people at the net in each frame, by where along it: whoever the three were taken for, one
// of them in a gap closes it.
export function defendersAtNet(k: BlockTarget, track: BlockTrack): number[][] {
  if (!track.frames.length) return []
  const { ours } = sides(k, track)
  return track.frames.map(frame => frame.filter(p => atNet(p, -AIR, 1.5) && ours(p)).map(p => p.across))
}

// Those who jumped, held to the scout's count. A block of two is neighbours, so where the
// rise finds too few, or the two ends, it is the neighbours with the most of those found, then the nearer to
// where the attack came from. across: those followed at the block, from the camera's left; rise: how far each rose.
function counted(k: BlockTarget, risen: number[], across: number[], rise: number[]): number[] {
  const off = (m: number) => Math.abs(across[m] - meets(k))
  if (across.length === 3 && k.blockers === 3) return [0, 1, 2]
  if (across.length === 3 && k.blockers === 2) {
    if (risen.length === 2 && Math.abs(risen[0] - risen[1]) === 1) return risen
    const found = (pair: number[]) => pair.filter(m => risen.includes(m)).length
    const lift = (pair: number[]) => pair.reduce((sum, m) => sum + rise[m], 0) // a pair that rose more, when as many are found in both
    return [[0, 1], [1, 2]].sort((p, q) => found(q) - found(p) || lift(q) - lift(p) || off(p[0]) + off(p[1]) - off(q[0]) - off(q[1]))[0]
  }
  return risen.length ? risen : across.map((_, m) => m).sort((p, q) => off(p) - off(q)).slice(0, 1)
}

const number = (who: Blocker | undefined) => (who ? { jersey: who.jersey } : undefined)

// Every frame's place from the frames one was seen in; then a box that jumps for a single frame is
// smoothed out.
function fill(list: (Person | null)[]): Step[] {
  const at = list.flatMap((p, f) => (p ? [{ f, p }] : []))
  const of = (p: Person) => ({ across: p.across, x: (p.box[0] + p.box[2]) / 2, depth: p.depth, top: p.box[1], height: p.box[3] - p.box[1] })
  let next = 0
  const raw = list.map((p, f): Step => {
    while (next < at.length && at[next].f < f) next++
    if (p) return { ...of(p), seen: true }
    const a = at[next - 1] ?? at[next], b = at[next] ?? a
    const w = b.f === a.f ? 0 : Math.max(0, Math.min(1, (f - a.f) / (b.f - a.f))), x = of(a.p), y = of(b.p)
    return { across: x.across + (y.across - x.across) * w, x: x.x + (y.x - x.x) * w, depth: x.depth + (y.depth - x.depth) * w, top: x.top + (y.top - x.top) * w, height: x.height + (y.height - x.height) * w, seen: false }
  })
  const median = (a: number, b: number, c: number) => mid([a, b, c])
  return raw.map((p, i) => {
    const l = raw[i - 1], r = raw[i + 1]
    return l && r ? { ...p, across: median(l.across, p.across, r.across), x: median(l.x, p.x, r.x), depth: median(l.depth, p.depth, r.depth), top: median(l.top, p.top, r.top), height: median(l.height, p.height, r.height) } : p
  })
}

// Where on a path one is at a video time, between the frames'. seen: in the nearer of them.
export function stepAt(path: Step[], track: Pick<BlockTrack, 'from' | 'step'>, time: number): Step {
  const f = Math.max(0, Math.min(path.length - 1, (time - track.from) / track.step))
  const i = Math.floor(f), j = Math.min(path.length - 1, i + 1), w = f - i, p = path[i], q = path[j]
  return { across: p.across + (q.across - p.across) * w, x: p.x + (q.x - p.x) * w, depth: p.depth + (q.depth - p.depth) * w, top: p.top + (q.top - p.top) * w, height: p.height + (q.height - p.height) * w, seen: (w < 0.5 ? p : q).seen }
}

// Where on the floor one's circle goes: on the line off the net while they are at it, where only how far
// along it is read well; under the feet once they have dropped back.
export function standsAt(court: CourtFit, near: boolean, p: Step): { across: number; off: number } {
  const w = Math.max(0, Math.min(1, (p.depth - DROPPED[0]) / (DROPPED[1] - DROPPED[0])))
  const off = AT_NET + Math.max(0, p.depth - AT_NET) * w
  // Lines off the net narrow towards the far end, so the same place in the picture is another distance along.
  const y = project(homography(court.corners), 0.5, 0.5 + (near ? 1 : -1) * off / 18).y
  const floor = w ? floorAt(court, { x: p.x, y }) : null
  return { across: floor ? p.across + (floor.x * NET - p.across) * w : p.across, off }
}

// How long after the scout's time a match's blocks are: the middle of those read without a shift, once there are
// enough (the spread within a match is small, the first and last of a track are not blocks).
export function matchShift(dts: number[]): number | undefined {
  return dts.length >= SHIFT_MIN ? [...dts].sort((p, q) => p - q)[dts.length >> 1] : undefined
}
const SHIFT_MIN = 5
