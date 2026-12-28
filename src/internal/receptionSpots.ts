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
export interface Dot extends Spot { box: [number, number, number, number]; libero?: true; guess?: true; color?: number[] } // guess: not seen, the rotation's usual spot; color: the shirt's // box: 0..1 of the picture
// A completed video search, including misses. The touch is a manual constraint
// on that search and is never inferred from the flight time.
export interface AutoImpact { hit?: number; touch?: number }
export interface ReceptionRow { fp: string; at: number; near: boolean; six: Dot[]; v?: number; auto?: AutoImpact }
export const ROW_VERSION = 3 // rows read an older way are shown, and read again when asked
export interface ReceptionState { rows: ReceptionRow[]; running: { matchId: string; done: number; total: number } | null }
export type ReceptionEvent =
  | { kind: 'row'; matchId: string; done: number; total: number; row: ReceptionRow }
  | { kind: 'end'; matchId: string; error?: string }

// A serve, as far as the scout file tells it. side: the receiving team's.
export interface ServeTarget {
  fp: string; playId: number; at: number; near: boolean; side: Side; rotation: number | null
  outsides: { jersey: number; front: boolean }[]
  libero?: number // the jersey of the libero on court, where the scout tells it (liberoOn)
  receiver: Slot | null; ball: Spot | null
  opBack: boolean // the opposite is in the back row, so may be about the zone 1 corner
  earlyScout?: boolean // uncalibrated scout time may precede the actual hit by seconds
  manual?: boolean
  auto?: AutoImpact
  float?: boolean // a float serve: received further forward, some stepping well up
}

// The scout may consistently press S before contact. Leave inconsistent or sparse
// matches alone. Round the estimate to the sampling interval to avoid timing churn.
export function serveDelay(deltas: number[], fallback = DELAY_SEC): number {
  const plausible = deltas.filter(d => Number.isFinite(d) && Math.abs(d) <= 3)
  if (plausible.length < 2) return fallback
  const center = median(plausible)
  const agree = plausible.filter(d => Math.abs(d - center) <= 0.6)
  if (agree.length < Math.max(2, plausible.length * 0.75) || Math.abs(center - fallback) < 0.3) return fallback
  return Math.round(center * TRACK_FPS) / TRACK_FPS
}

export function receptionTargets(dvw: ParsedDVW, court: CourtFit, offsetSec: number, roles?: Record<string, PlayerRole>, marks?: Record<string, ServeMark>, rows: ReceptionRow[] = []): ServeTarget[] {
  const saved = new Map(rows.map(r => [r.fp, r.auto]))
  const players = Object.values(dvw.players)
  const delay = marks ? serveDelay(dvw.plays.flatMap(p => {
    const hit = p.skill === 'S' ? marks[p.fingerprint]?.hit : undefined
    return hit === undefined ? [] : [hit - p.time - offsetSec]
  })) : DELAY_SEC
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
    const libero = liberoOn(dvw, s, side, p => !!p.libero || roleOf(p) === 'L')
    const mark = marks?.[s.fingerprint]
    const cached = saved.get(s.fingerprint)
    const auto = cached?.touch === mark?.touch ? cached : undefined
    const hit = mark?.hit ?? auto?.hit
    return [{
      fp: s.fingerprint, playId: s.id, side, outsides, receiver, ...(libero !== undefined ? { libero } : {}),
      opBack: players.some(p => p.side === side && s.back?.includes(p.key) && roleOf(p) === 'OP'),
      manual: mark?.hit !== undefined, auto,
      earlyScout: hit === undefined && delay === DELAY_SEC,
      at: Math.round((hit ?? s.time + offsetSec + delay) * 1000) / 1000,
      near: nearSide(court, s) === side,
      float: s.code[4] === 'M' || s.code[4] === 'H', // the scout's serve type: jump float or float
      rotation: side === '*' ? s.homeRot : s.awayRot,
      // A reception's clicks are the serve's, seen from the receiving side: its end is where the ball came.
      ball: r?.endClick ? { x: r.endClick.u * COURT_W, d: (0.5 - r.endClick.v) * 2 * HALF_L } : null,
    }]
  })
}

// Older rows can still be displayed. Check their timing once before deciding
// whether the player positions also need a fresh read.
export function pendingReceptions(targets: ServeTarget[], rows: ReceptionRow[]): ServeTarget[] {
  const saved = new Map(rows.map(r => [r.fp, r]))
  return targets.filter(k => {
    const row = saved.get(k.fp)
    return row?.v !== ROW_VERSION || row.at !== k.at || (!k.manual && !k.auto)
  })
}

export type Three = Record<Slot, Dot>

// Which of the receiving team's liberos is on court for a serve. With one, that one. With two, the scout
// tells: one who played a ball in this rally; else the one who played a ball in the nearest rally of the
// set where the team received in the same rotation (some teams pass with one libero in some rotations and
// the other in the rest), then in any rotation of the set; else the one with the most receptions in the
// match in this rotation, then in any. undefined: no libero, or no
// play tells.
export function liberoOn(dvw: ParsedDVW, serve: Play, side: Side, isLibero: (p: Player) => boolean): number | undefined {
  const liberos = Object.values(dvw.players).filter(p => p.side === side && isLibero(p)).map(p => p.jersey)
  if (liberos.length <= 1) return liberos[0]
  const touch = (rallyId: number | null) => (rallyId === null ? undefined : dvw.plays.find(p => p.rallyId === rallyId && p.side === side && liberos.includes(p.jersey))?.jersey)
  const here = touch(serve.rallyId)
  if (here !== undefined) return here
  const rotOf = (p: Play) => (side === '*' ? p.homeRot : p.awayRot)
  const same = (p: Play) => rotOf(serve) !== null && rotOf(p) === rotOf(serve)
  const receiving = dvw.plays.filter(p => p.skill === 'S' && p.side !== side && p.setNum === serve.setNum && p.rallyId !== serve.rallyId)
    .sort((p, q) => +same(q) - +same(p) || Math.abs(p.id - serve.id) - Math.abs(q.id - serve.id) || p.id - q.id)
  for (const s of receiving) { const j = touch(s.rallyId); if (j !== undefined) return j }
  const most = (keep: (p: Play) => boolean) => {
    const n = new Map<number, number>()
    for (const p of dvw.plays) if (p.skill === 'R' && p.side === side && liberos.includes(p.jersey) && keep(p)) n.set(p.jersey, (n.get(p.jersey) ?? 0) + 1)
    return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  }
  return most(same) ?? most(() => true)
}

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

const median3 = (colors: number[][]) => [0, 1, 2].map(c => median(colors.map(v => v[c])))

// ---- people over several frames ------------------------------------------------------------------

export interface Sighting extends Spot { box: Dot['box']; score: number; color: number[] }
export interface Seen extends Sighting { now: boolean; times: number } // now: seen in the last frame

export const LOOK_FPS = 5, LOOK_BACK = 2 // the frames a serve is read from: so many a second, over so many seconds up to it
const STEP = 0.9 // metres one moves between two of them at most
const CUT = 0.75, WHOLE = 0.85 // of one's tallest box: under the first, feet hidden; over the second, not

// The people of the frames up to the serve (the last one), each followed back from it: someone hidden at
// the serve is found a moment before. Where the box is cut short at the serve (feet behind someone, so
// placed too far off), the latest whole sight of them says where they stand.
export function gather(frames: Sighting[][]): Seen[] {
  const tracks: { list: Sighting[]; last: number }[] = []
  for (let i = frames.length - 1; i >= 0; i--) {
    const pairs = tracks.flatMap((t, ti) => frames[i].flatMap((p, pi) => {
      const gap = t.last - i, from = t.list[t.list.length - 1], off = Math.hypot(p.x - from.x, p.d - from.d)
      return gap <= 3 && off <= STEP * gap && unlike(p.color, from.color) <= OTHER_SHIRT ? [{ ti, pi, off }] : []
    })).sort((p, q) => p.off - q.off)
    const usedT = new Set<number>(), usedP = new Set<number>()
    for (const { ti, pi } of pairs) {
      if (usedT.has(ti) || usedP.has(pi)) continue
      usedT.add(ti); usedP.add(pi)
      tracks[ti].list.push(frames[i][pi]); tracks[ti].last = i
    }
    frames[i].forEach((p, pi) => { if (!usedP.has(pi)) tracks.push({ list: [p], last: i }) })
  }
  const height = (p: Sighting) => p.box[3] - p.box[1]
  const all = tracks.flatMap((t): Seen[] => {
    const now = frames[frames.length - 1].includes(t.list[0])
    if (!now && t.list.length < 2) return [] // a passing mistake
    const tallest = Math.max(...t.list.map(height))
    const best = height(t.list[0]) >= CUT * tallest ? t.list[0] : t.list.find(p => height(p) >= WHOLE * tallest)!
    return [{ ...best, color: median3(t.list.map(p => p.color)), now, times: t.list.length }]
  })
  // One person lost for a while and found again is two tracks: the better seen one is kept.
  const kept: Seen[] = []
  for (const p of all.sort((p, q) => Number(q.now) - Number(p.now) || q.times - p.times)) if (kept.every(q => Math.hypot(p.x - q.x, p.d - q.d) > 0.6)) kept.push(p)
  return kept
}

// The libero: the shirt furthest from the others', when it stands clearly apart. Compared among those at
// receiving depth: the other team's players seen through the net (or a near player with hidden feet placed
// beyond it) would else be the odd ones out, a blue shirt among white taken for the libero while the real
// one, yellow, goes unmarked.
const POOL_DEPTH = 3 // metres from the net
export function markLibero(six: Dot[]): Dot[] {
  const plain = six.map(({ libero: _, ...p }) => p as Dot)
  if (plain.length < 4 || plain.some(p => !p.color)) return six
  const deep = plain.filter(p => p.d >= POOL_DEPTH)
  const pool = deep.length >= 4 ? deep : plain
  const apart = pool.map(p => median(pool.filter(q => q !== p).map(q => unlike(p.color!, q.color!))))
  const odd = apart.indexOf(Math.max(...apart))
  if (apart[odd] > 90 && apart[odd] > 2 * median(apart)) plain[plain.indexOf(pool[odd])] = { ...pool[odd], libero: true }
  return plain
}

// Each team's shirt colour and its libero's, learnt from the whole match, apart on each side of the net
// (the net dims the far side; teams change ends, so both show on both). Then someone clearly in the other
// team's colour (seen through the net, or a near player with hidden feet placed beyond it) is not one of
// the receivers. A libero's shirt can look like the other team's, so one near their own libero's stays.
const APART = 60 // teams whose shirts differ by less than this can't be told by colour
const FEW = 10 // sightings of a shirt before it is gone by
function withoutOthers(targets: ServeTarget[], rows: ReceptionRow[]): ReceptionRow[] {
  const read = new Map(rows.map(r => [r.fp, r]))
  const worn = new Map<string, number[][]>() // by side, near or far, and whether the libero's
  for (const k of targets) for (const p of read.get(k.fp)?.six ?? []) {
    if (!p.color || p.d < LIBERO_DEPTH) continue
    const key = `${k.side}${k.near}${!!p.libero}`
    worn.set(key, [...(worn.get(key) ?? []), p.color])
  }
  const shirts = (side: Side, libero: boolean) => [true, false].flatMap(near => { const v = worn.get(`${side}${near}${libero}`); return v && v.length >= FEW ? [median3(v)] : [] })
  const team = { '*': shirts('*', false), a: shirts('a', false) }, libero = { '*': shirts('*', true), a: shirts('a', true) }
  const unlikest = (c: number[], of: number[][]) => Math.min(Infinity, ...of.map(v => unlike(c, v)))
  if (!team['*'].length || !team.a.length || Math.min(...team['*'].map(c => unlikest(c, team.a))) < APART) return rows
  const side = new Map(targets.map(k => [k.fp, k.side]))
  return rows.map(r => {
    const own = side.get(r.fp)
    if (!own || r.six.some(p => !p.color)) return r
    const six = r.six.filter(p => {
      const other = unlikest(p.color!, team[own === '*' ? 'a' : '*'])
      return !(other < 90 && other < 0.6 * unlikest(p.color!, team[own])) || unlikest(p.color!, libero[own]) < other
    })
    // The libero the picture gave stands if still there; else who is odd among those left.
    return six.length === r.six.length ? r : { ...r, six: six.some(p => p.libero) ? six : markLibero(six) }
  })
}

// What a reception's three never do, so a pick that does is a misreading (another player, or someone of
// the other team seen through the net): stand further apart than this from a neighbour, have the libero
// on the team's own left of both outsides, or, with the libero rightmost, the front-row outside not
// leftmost (the two outsides are told apart by where they stand, so this settles which is which).
export const MAX_GAP = 3.5 // metres
// The libero and the back-row outside standing very close is the sign of the two swapping (the libero
// goes to the middle), but tactics sometimes keep them as they are, so which is which is not sure there.
export const CLOSE_PAIR = 1.5 // metres; about 3 in 100 serves, against the usual 2.4 m between the two
export const swapping = ({ L, B }: Three): boolean => !L.guess && !B.guess && Math.hypot(L.x - B.x, L.d - B.d) < CLOSE_PAIR
export function possible(three: Three): boolean {
  return !misordered(three) && !spread(three)
}
// The libero and the back-row outside sometimes swap places (the libero covering the side the outside usually
// does): a three that is the rotation's usual one with those two exchanged is not a misreading, however wide.
const SWAPPED = 1.2 // metres from the exchanged usual spots, each
function swapped(three: Three, usual: Record<Slot, Spot | null>): boolean {
  const { F, L, B } = usual
  return !!F && !!L && !!B && SLOTS.every(s => Math.abs(three[s].x - { F, L: B, B: L }[s].x) <= SWAPPED) // across only: the three stand about as deep as each other
}
const misordered = ({ F, L, B }: Three) => (L.x < F.x && L.x < B.x) || (L.x > F.x && L.x > B.x && F.x > B.x)
function spread({ F, L, B }: Three): boolean {
  const [a, b, c] = [F, L, B].sort((p, q) => p.x - q.x)
  return Math.hypot(b.x - a.x, b.d - a.d) > MAX_GAP || Math.hypot(c.x - b.x, c.d - b.d) > MAX_GAP
}
// The front-row outside is nearly always the leftmost of the three, so someone else standing as deep as
// the passers to the left of the pick is a sign it should be them. Only a cost (as metres squared, like the
// rest): there are exceptions, and a clear picture can outweigh it.
const LEFT_OF_F = 6 // for each such person
const DEPTH_ALIKE = 1 // metres from the libero's depth: as deep as a passer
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

function pickThree(six: Dot[], template: Template, opBack: boolean, shirt = true): Three | null {
  const wide = opBack ? wideRight(six) : undefined
  const opposite = (p: Dot) => opBack && (inCorner(p) || p === wide)
  const free = six.filter(p => !opposite(p))
  const odd = shirt ? six.find(shirtLibero) : undefined, usual = template.L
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
      const c = own + LEFT_OF_F * rest.filter(q => q !== F && q !== B && q.d >= LIBERO_DEPTH && Math.abs(q.d - L.d) <= DEPTH_ALIKE && q.x < F.x - 0.6).length + (F.guess ? UNSEEN : unlikely(F, template.F)) + (B.guess ? UNSEEN : unlikely(B, template.B)) + 0.3 * ((xs[1] - xs[0] - GAP) ** 2 + (xs[2] - xs[1] - GAP) ** 2)
      if (c < cost && !misordered({ F, L, B })) { cost = c; best = { F, L, B } }
    }
  }
  // Nothing possible with the shirt's libero: the odd shirt was someone else's.
  if (best && (possible(best) || (!misordered(best) && swapped(best, template)))) return best
  // Too far apart is a misreading of the whole serve: another pick would only take someone else.
  return odd ? pickThree(six, template, opBack, false) : null
}

// A rotation stands much the same serve after serve: a three with one far from where that passer keeps
// standing in it is a misreading. Float serves have their own usual spots, and a passer well in front of
// theirs is where they chose to stand, not a misreading.
export const STRAY = 2 // metres
const ENOUGH = 4 // threes before a rotation's usual spots are gone by
function dropStray(group: ServeTarget[], out: Map<string, Three>) {
  const list = group.flatMap(k => { const t = out.get(k.fp); return t ? [{ k, t }] : [] })
  if (list.length < ENOUGH) return
  const all = templateOf(s => list.map(o => o.t[s]))
  const typed = [false, true].map(float => { const own = list.filter(o => !!o.k.float === float); return own.length >= ENOUGH ? templateOf(s => own.map(o => o.t[s])) : all })
  for (const { k, t } of list) {
    const usual = typed[k.float ? 1 : 0]
    if (!swapped(t, usual) && SLOTS.some(s => { const u = usual[s]; return u && !t[s].guess && far(k.float ? { x: t[s].x, d: Math.max(t[s].d, u.d) } : t[s], u) > STRAY })) out.delete(k.fp)
  }
}

// A serve with nothing seen, or nothing that made sense: the passers are about where they are in the
// rotation's other serves, at either end (those near the camera are gone by when there are enough, being
// seen best). Whoever is seen near a spot is taken; else the spot itself, marked as a guess.
const NEARBY = 1.2 // metres
function fillIn(group: { k: ServeTarget; row: ReceptionRow }[], out: Map<string, Three>) {
  const read = group.flatMap(o => { const t = out.get(o.k.fp); return t ? [{ near: o.k.near, t }] : [] })
  if (read.length < ENOUGH) return
  for (const { k, row } of group) {
    if (out.has(k.fp)) continue
    // The same kind of serve's, when there are enough of them.
    const same = group.flatMap(o => { const t = out.get(o.k.fp); return t && !!o.k.float === !!k.float && SLOTS.every(s => !t[s].guess) ? [{ near: o.k.near, t }] : [] })
    const from = same.length >= ENOUGH ? same : read
    const close = from.filter(o => o.near)
    const usual = templateOf(s => (close.length >= ENOUGH ? close : from).map(o => o.t[s]))
    if (!usual.F || !usual.L || !usual.B) continue
    const at = usual as Record<Slot, Spot>
    const guess = (s: Slot): Dot => ({ x: at[s].x, d: at[s].d, box: [0, 0, 0, 0], guess: true })
    const taken = new Set<Dot>()
    const spot = (s: Slot) => {
      const p = row.six.filter(p => !taken.has(p) && !(k.opBack && inCorner(p)) && far(p, at[s]) <= NEARBY).sort((p, q) => far(p, at[s]) - far(q, at[s]))[0]
      if (p) taken.add(p)
      return p ?? guess(s)
    }
    const three = { F: spot('F'), L: spot('L'), B: spot('B') }
    out.set(k.fp, possible(three) ? three : { F: guess('F'), L: guess('L'), B: guess('B') })
  }
}

// Serves put right by hand say how the team stands: each left to right order among a rotation's fixed serves
// is a way of standing, and another serve of the rotation with someone near each of its three spots is read
// that way. Nothing else is assumed, so it holds for any team, shirt or formation.
const AS_FIXED = 0.8 // metres from each spot; depth counts for half, as it reads less surely
function applyFixes(group: { k: ServeTarget; row: ReceptionRow }[], out: Map<string, Three>, fixes: Record<string, Three>) {
  const ways = new Map<string, Three[]>()
  for (const { k } of group) {
    const t = fixes[k.fp]
    if (!t) continue
    const order = [...SLOTS].sort((p, q) => t[p].x - t[q].x).join('')
    ways.set(order, [...(ways.get(order) ?? []), t])
  }
  if (!ways.size) return
  const off = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, (p.d - q.d) / 2)
  for (const { k, row } of group) {
    if (fixes[k.fp]) { out.set(k.fp, fixes[k.fp]); continue }
    let best: Three | null = null, cost = Infinity
    for (const list of ways.values()) {
      const at = templateOf(s => list.map(t => t[s])) as Record<Slot, Spot | null>
      const taken = new Set<Dot>()
      let sum = 0
      const picked = SLOTS.map(s => {
        const spot = at[s]
        const p = spot && row.six.filter(p => !taken.has(p) && off(p, spot) <= AS_FIXED).sort((p, q) => off(p, spot) - off(q, spot))[0]
        if (p) { taken.add(p); sum += off(p, spot) }
        return p
      })
      const [F, L, B] = picked
      const libero = row.six.find(shirtLibero) // where the shirt says which is the libero, the way has to agree
      if (F && L && B && (!libero || libero === L) && sum < cost) { cost = sum; best = { F, L, B } }
    }
    if (best) out.set(k.fp, best)
  }
}

// The three of every serve read, by the serve's fingerprint. A rotation (a team with its setter at a
// position) is settled together.
export function settle(targets: ServeTarget[], rows: ReceptionRow[], fixes: Record<string, Three> = {}): Map<string, Three> {
  // Rows kept from an older reading, whose libero was picked at the net (an opponent), are marked again the present way.
  const read = new Map(withoutOthers(targets, rows.map(r => ({ ...r, six: r.six.some(p => p.libero && p.d >= POOL_DEPTH) ? r.six : markLibero(r.six) }))).map(r => [r.fp, r]))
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
    dropStray(group.map(o => o.k), out)
    fillIn(group, out)
    applyFixes(group, out, fixes)
  }
  // A serve put right by hand stands, whether or not its rotation could be settled.
  for (const k of targets) if (fixes[k.fp]) out.set(k.fp, fixes[k.fp])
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
const shift = (earlyScout?: boolean) => earlyScout ? 1.5 : 0
export const trackAfter = (earlyScout?: boolean) => TRACK_AFTER + shift(earlyScout)
export const trackFrom = (at: number, earlyScout?: boolean) => Math.max(0, Math.round((at - TRACK_BEFORE + shift(earlyScout)) * 1000) / 1000)
export interface Person extends Spot { color: number[]; estimatedDepth?: number; overlapDepth?: number } // color: the shirt's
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
// kept by where each is expected (moving as just before) and the shirt's colour. Everyone else is followed
// too, so one running past a passer stays themselves instead of carrying the passer's circle off. A passer
// is never taken MAX_MOVE from where they stood. Long gaps hold the last position.
const MAX_MOVE = 5 // metres a receiving passer never goes
const HELD = 0.35, GONE = 0.6, LATELY = 6 // metres and frames: see the step back below
const RUNNING = 1.5 // metres a second: only someone moving this fast may take a detection ahead of a passer
const ASIDE = 0.8 // two passers are never closer than this: whoever is that near one of them is not the other

// Only reuse the overlapping prefix on the same sampling grid, within the same video stamp.
export function trackPrefix(old: ReceptionTrack | undefined, k: Pick<ServeTarget, 'fp' | 'at' | 'earlyScout'>): Person[][] {
  if (!old || old.fp !== k.fp || old.at !== k.at || old.step !== 1 / TRACK_FPS) return []
  const offset = (trackFrom(k.at, k.earlyScout) - old.from) * TRACK_FPS
  if (offset <= 0 || Math.abs(offset - Math.round(offset)) > 0.00001) return []
  return old.frames.slice(Math.round(offset))
}

export function follow(track: ReceptionTrack, three: Three, opBack = false, adaptShirt = false): Paths {
  const n = track.frames.length
  const start = Math.max(0, Math.min(n - 1, Math.round((track.at - track.from) / track.step)))
  const paths = Object.fromEntries(SLOTS.map(s => [s, Array.from({ length: n }, () => ({ x: three[s].x, d: three[s].d }))])) as Paths
  if (!n) return paths
  const not = opBack ? opposite(track.frames, start, three) : new Set<Person>()
  const at = track.frames[start] ?? []
  // Anchor the closest shirts first. A stale position between two passers must
  // not inherit the colour of a teammate who already has a better match.
  const stoodAt: (Person | undefined)[] = SLOTS.map(() => undefined)
  const candidates = SLOTS.flatMap((s, slot) => at.filter(p => !not.has(p))
    .map(p => ({ slot, p, distance: far(p, three[s]) }))).sort((a, b) => a.distance - b.distance)
  for (const { slot, p, distance } of candidates) {
    if (distance < 1 && !stoodAt[slot] && !stoodAt.includes(p)) stoodAt[slot] = p
  }
  for (const [i, s] of SLOTS.entries()) {
    if (stoodAt[i] || !stoodAt.some(p => p && far(p, three[s]) < 1)) continue
    const free = candidates.filter(c => c.slot === i && c.distance <= 1.5 && !stoodAt.includes(c.p))
    if (free.length === 1) stoodAt[i] = free[0].p
  }
  const seeds = SLOTS.map((s, i) => {
    const p = stoodAt[i]
    return p && far(p, three[s]) >= 1 ? p : three[s]
  })
  for (const way of [1, -1]) {
    interface Mover { x: number; d: number; vx: number; vd: number; missed: number; color?: number[]; slot?: number; home: number }
    const mover = (p: Spot, color?: number[], slot?: number): Mover => ({ x: p.x, d: p.d, vx: 0, vd: 0, missed: 0, color, slot, home: start })
    let movers = [...seeds.map((seed, i) => mover(seed, stoodAt[i]?.color, i)), ...at.filter(p => !stoodAt.includes(p)).map(p => mover(p, p.color))]
    for (let i = way > 0 ? start : start - 1; i >= 0 && i < n; i += way) {
      const people = track.frames[i]
      // Who each could be and what that costs, the cheapest pairs taken first.
      const pairs = movers.flatMap((q, m) => {
        // A passer mostly holds their ground, so is looked for where they are; anyone else, where they are heading.
        const expected = q.slot === undefined ? { x: q.x + q.vx, d: q.d + q.vd } : q
        const reach = REACH + SPEED * track.step * (q.missed + 1)
        return people.flatMap((p, who) => {
          if (q.slot !== undefined && (not.has(p) || far(p, three[SLOTS[q.slot]]) >= MAX_MOVE
            || movers.some(o => o !== q && o.slot !== undefined && far(p, o) < Math.min(ASIDE, far(p, q))))) return []
          const off = far(p, expected), other = q.color ? unlike(p.color, q.color) : 0
          const cost = off + other / 100
          // A passer comes before anyone standing about: without this, a box the passer missed once becomes
          // a second person there, who then keeps it, and the circle is left behind on the floor.
          const after = q.slot === undefined && Math.hypot(q.vx, q.vd) < RUNNING * track.step ? 1 : 0
          return off <= reach && other <= OTHER_SHIRT && cost < NOBODY ? [{ m, who, cost, after }] : []
        })
      }).sort((p, q) => p.after - q.after || p.cost - q.cost)
      const found = new Map<number, Person>(), taken = new Set<number>()
      for (const { m, who } of pairs) if (!found.has(m) && !taken.has(who)) { found.set(m, people[who]); taken.add(who) }
      movers.forEach((q, m) => {
        const p = found.get(m), gap = q.missed
        if (p) {
          // Follow gradual shading changes without learning a different shirt after a gap.
          const original = q.slot === undefined ? undefined : stoodAt[q.slot]?.color
          if (adaptShirt && original && q.color && !gap && far(p, q) < 0.6) {
            q.color = q.color.map((v, c) => original[c] + Math.max(-25, Math.min(25, 0.75 * v + 0.25 * p.color[c] - original[c])))
          }
          const since = q.missed + 1
          q.vx = (q.vx + (p.x - q.x) / since) / 2; q.vd = (q.vd + (p.d - q.d) / since) / 2
          q.x = p.x; q.d = p.d; q.missed = 0
        } else {
          // A passer waits; anyone else carries on a little, being most likely hidden on the way past.
          if (q.slot === undefined && q.missed < 3) { q.x += q.vx; q.d += q.vd } else { q.vx = 0; q.vd = 0 }
          q.missed++
        }
        if (q.slot === undefined) return
        // Where two overlap, one box stands for both and may carry the circle off with the one passing. Someone
        // still standing where it left from, just after, is the passer: back to them.
        const stood = three[SLOTS[q.slot]]
        if (far(q, stood) <= HELD) q.home = i
        else if (far(q, stood) > GONE && Math.abs(i - q.home) <= LATELY) {
          const back = people.findIndex((o, index) => far(o, stood) <= HELD && !not.has(o)
            && !taken.has(index) && (!q.color || unlike(o.color, q.color) <= OTHER_SHIRT))
          if (back >= 0) { q.x = people[back].x; q.d = people[back].d; q.vx = q.vd = 0; q.missed = 0; q.home = i; taken.add(back) }
        }
        const path = paths[SLOTS[q.slot]]
        path[i] = { x: q.x, d: q.d }
        // Only bridge brief occlusions between actual observations, in either direction.
        // Never extrapolate past the last sighting or through a snap back to the initial spot.
        const previous = i - way * (gap + 1)
        if (p && gap && gap * track.step <= 0.2 && ((previous - start) * way > 0 || (previous === start && stoodAt[q.slot]))
          && p.x === q.x && p.d === q.d && far(path[previous], q) <= SPEED * track.step * (gap + 1)) {
          const a = path[previous]
          for (let j = 1; j <= gap; j++) {
            const t = j / (gap + 1)
            path[previous + way * j] = { x: a.x + t * (q.x - a.x), d: a.d + t * (q.d - a.d) }
          }
        }
      })
      movers = [...movers.filter(q => q.slot !== undefined || q.missed < 8), ...people.filter((_, who) => !taken.has(who)).map(p => mover(p, p.color))]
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

// On the far court the bottom of a merged box can jump beyond the end
// line. Near a reception, use a short, continuous sighting of the same
// shirt in front of it, provided the other passers are clear of it.
export function contactSpot(paths: Paths, slot: Slot, track: ReceptionTrack, three: Three, time: number): Spot {
  const foot = spotAt(paths[slot], track, time)
  const shirt = three[slot].color
  if (!shirt || foot.d <= HALF_L) return foot
  const frame = Math.round((time - track.from) / track.step)
  if (frame < 1 || frame >= track.frames.length) return foot
  const others = SLOTS.filter(s => s !== slot)
  for (let i = frame; i >= Math.max(1, frame - 3); i--) {
    const candidates = track.frames[i].filter(p => p.d >= 4 && p.d <= HALF_L - 1.5 &&
      Math.abs(p.x - foot.x) < 0.65 &&
      others.every(s => far(p, paths[s][i]) > 1.2))
    if (candidates.length !== 1) continue
    const p = candidates[0]
    if (!track.frames[i - 1].some(q => far(p, q) < 0.45 && unlike(p.color, q.color) < 65)) continue
    // The shirt sample can include a foreground player at contact.
    // Check a recent unobstructed sighting along the approach as well.
    const sameShirt = unlike(p.color, shirt) < OTHER_SHIRT ||
      track.frames.slice(Math.max(0, i - 4), i).some(f => f.some(q =>
        far(p, q) < 1.2 && unlike(q.color, shirt) < 80 && others.every(s => far(q, paths[s][i]) > 1.2)))
    if (sameShirt) return { x: p.x, d: p.d + 0.35 }
  }
  return foot
}

// When two passers cross before contact, wait for three separated shirts.
// Require one stable outside and two successive confirmations of the libero.
function separated(track: ReceptionTrack, three: Three, opBack: boolean) {
  const crossing = three.B.guess && !three.F.guess && !three.L.guess && far(three.L, three.B) <= 1.5
  const missingPair = three.F.guess && three.L.guess && !three.B.guess
  if (!crossing && !missingPair) return
  const known = crossing ? three.F : three.B
  let previous: Record<Slot, Person> | undefined
  for (const [index, frame] of track.frames.entries()) {
    const at = track.from + index * track.step
    if (at < track.at) continue
    if (at > track.at + 1.2) break
    const wide = opBack ? wideRight(frame) : undefined
    const deep = frame.filter(p => p !== wide && p.d >= 5 && p.d <= HALF_L && p.x >= 0 && p.x <= COURT_W)
    const last = previous
    previous = undefined
    if (deep.length !== 3) continue
    const [ref, a, b] = deep.sort((p, q) => far(p, known) - far(q, known))
    if (far(ref, known) > 1 || Math.min(far(a, b), far(ref, a), far(ref, b)) < 1.5) continue
    const [other, L] = unlike(ref.color, a.color) < unlike(ref.color, b.color) ? [a, b] : [b, a]
    if (unlike(ref.color, other.color) > 90 || unlike(ref.color, L.color) < OTHER_SHIRT || unlike(other.color, L.color) < OTHER_SHIRT) continue
    const current = crossing ? { F: ref, L, B: other } : { F: other, L, B: ref }
    if (last && SLOTS.every(s => far(current[s], last[s]) < 0.5)) {
      const seed = (s: Slot): Dot => ({ ...current[s], box: three[s].box })
      return { at, three: { F: seed('F'), L: seed('L'), B: seed('B') } }
    }
    previous = current
  }
}

// A crossing can leave the libero's marker behind. Use the original shirt
// only when both outsides agree and the libero is clearly distinct.
function recoverLibero(track: ReceptionTrack, three: Three, paths: Paths, farCourt: boolean) {
  const { F, B, L } = three
  if (!F.color || !B.color || !L.color || unlike(F.color, B.color) > 100 ||
    Math.min(unlike(L.color, F.color), unlike(L.color, B.color)) < 160) return
  const liberoColor = L.color, frontColor = F.color, backColor = B.color
  const sightings = track.frames.map(frame => {
    const matches = frame.filter(p => p.d >= 4 && p.d <= HALF_L && p.x >= 0 && p.x <= COURT_W &&
      unlike(p.color, liberoColor) <= 100 && Math.min(unlike(p.color, frontColor), unlike(p.color, backColor)) >= 135)
    return matches.length === 1 ? matches[0] : undefined
  })
  let recovered = false
  for (let i = 1; i < sightings.length; i++) {
    const p = sightings[i], last = sightings[i - 1]
    if (!p || !last || far(last, p) > 1.1) continue
    if (far(paths.L[i], p) > 0.65 || far(paths.L[i - 1], last) > 0.65) {
      recovered = true
      paths.L[i - 1] = last
      paths.L[i] = p
    }
  }
  if (!farCourt || !recovered) return
  // In a crossing, a short-lived duplicate can pull the outside back to
  // the libero. Require the alternative to persist into the next frame.
  let beforeCrossing: number | undefined
  for (let i = 1; i + 1 < track.frames.length; i++) {
    const previous = paths.B[i - 1]
    const nearLibero = far(paths.B[i], paths.L[i]) <= 1.6
    if (!sightings[i] || !sightings[i + 1] || (!nearLibero && beforeCrossing === undefined)) {
      beforeCrossing = undefined
      continue
    }
    const candidates = track.frames[i].filter(p => far(p, previous) < 1.3 && far(p, paths.F[i]) > 1 &&
      far(p, paths.L[i]) > 1.5 && unlike(p.color, backColor) < 80 &&
      track.frames[i + 1].some(q => far(p, q) < 0.5 && unlike(p.color, q.color) < 80))
    if (candidates.length !== 1) {
      beforeCrossing = undefined
      continue
    }
    beforeCrossing ??= median(paths.B.slice(Math.max(0, i - 5), i).map(q => q.d))
    const next = candidates[0]
    // The lower edge can include a foreground player. Blend with the
    // pre-crossing depth for small changes only.
    const d = Math.abs(next.d - beforeCrossing) < 1.2 ? (beforeCrossing + next.d) / 2 : next.d
    paths.B[i] = { x: next.x, d }
  }
}

// A near-side runner can temporarily extend the box down to their shoes.
// Bridge a short depth excursion only when the lateral position is stable.
function smoothDepth(path: Spot[]) {
  const result = path.slice()
  for (let i = 1; i + 2 < path.length; i++) {
    const a = path[i - 1], b = path[i + 2]
    if (far(a, b) > 0.45 || [path[i], path[i + 1]].some(p => Math.abs(p.x - a.x) > 0.4 || p.d - Math.max(a.d, b.d) < 0.3)) continue
    result[i] = { x: path[i].x, d: (2 * a.d + b.d) / 3 }
    result[i + 1] = { x: path[i + 1].x, d: (a.d + 2 * b.d) / 3 }
  }
  return result
}

// For a rotation with three estimated positions, first identify the two
// outside hitters by their common shirt, then look for a distinct libero.
function recoverPassers(track: ReceptionTrack, three: Three, paths: Paths) {
  const found = new Set<Slot>()
  if (!SLOTS.every(s => three[s].guess)) return found
  const frames = track.frames.map(frame => {
    const deep = frame.filter(p => p.d >= 4.5 && p.d <= HALF_L && p.x >= 0 && p.x <= COURT_W)
    const pick = (s: Slot) => {
      const choices = deep.filter(p => Math.abs(p.x - three[s].x) < 1.25)
      return choices.length === 1 ? choices[0] : undefined
    }
    const F = pick('F'), B = pick('B')
    return { F, B }
  })
  const shirts = frames.flatMap(({ F, B }) => F && B && unlike(F.color, B.color) < 90 ? [F.color] : [])
  if (shirts.length < 3) return found
  const color = median3(shirts)
  const observed: Record<Slot, number[]> = { F: [], B: [], L: [] }
  const libero = track.frames.map(frame => {
    const people = frame.map(p => p.estimatedDepth === undefined ? p : { ...p, d: p.estimatedDepth })
    const candidates = people.filter(p => p.d >= 4.5 && p.d <= HALF_L && p.x >= 0 && p.x <= COURT_W &&
      unlike(p.color, color) > 150 && Math.abs(p.x - three.L.x) <= 1.5)
    return candidates.length === 1 ? candidates[0] : undefined
  })
  for (let i = 1; i + 1 < frames.length; i++) {
    const a = frames[i - 1], b = frames[i], c = frames[i + 1]
    const p = libero[i], prev = libero[i - 1]
    if (p && prev && far(p, prev) <= 0.7 && unlike(p.color, prev.color) < 90) {
      paths.L[i] = p
      observed.L.push(i)
    }
    for (const s of ['F', 'B'] as const) {
      const before = a[s], current = b[s], after = c[s]
      if (!current || unlike(current.color, color) > 90) continue
      if (![before, after].some(q => q && far(q, current) <= 0.5 && unlike(q.color, color) <= 90)) continue
      paths[s][i] = current
      observed[s].push(i)
    }
  }
  // Match consecutive short boxes to a previously confirmed outside.
  // Reject ambiguous lanes and large jumps after an occlusion.
  for (const s of ['F', 'B'] as const) {
    const indices = observed[s]
    if (indices.length < 2) continue
    const visible = track.frames.map(frame => {
      const matches = frame.filter(p => p.estimatedDepth !== undefined && Math.abs(p.x - three[s].x) < 1.25 &&
        unlike(p.color, color) <= 150 && Math.max(...p.color.map((v, c) => Math.abs(v - color[c]))) < 70)
      return matches.length === 1 ? matches[0] : undefined
    })
    for (let i = 1; i < visible.length; i++) {
      const p = visible[i], prev = visible[i - 1]
      if (!p || p.estimatedDepth === undefined || !prev || indices.includes(i) || Math.abs(p.x - prev.x) > 0.4 || unlike(p.color, prev.color) > 70) continue
      const last = indices.filter(j => j < i).at(-1)
      if (last === undefined || i - last > 6 || Math.abs(paths[s][last].x - p.x) > 1.2) continue
      const d = (paths[s][last].d + p.estimatedDepth) / 2
      paths[s][i] = { x: p.x, d }
      indices.push(i)
    }
    indices.sort((a, b) => a - b)
  }
  for (const s of SLOTS) {
    const indices = observed[s]
    if (indices.length < 2) continue
    found.add(s)
    // Hold the last confirmed position during occlusion. Interpolate only
    // short gaps between nearby observations.
    let last = indices[0]
    for (let i = 0; i < paths[s].length; i++) {
      if (indices.includes(i)) {
        last = i
        continue
      }
      const next = indices.find(n => n > i)
      const a = paths[s][last]
      if (i < last || next === undefined || next - last > 4 || far(a, paths[s][next]) > 1.5) {
        paths[s][i] = a
        continue
      }
      const b = paths[s][next], w = (i - last) / (next - last)
      paths[s][i] = { x: a.x + w * (b.x - a.x), d: a.d + w * (b.d - a.d) }
    }
  }
  return found
}

// If the original outside is a short box at the back line, try to
// recover all three from the libero and the other outside's shirt.
function restoreFarCourt(track: ReceptionTrack, three: Three) {
  const { F, L, B } = three
  if (!F.color || !L.color || !B.color || unlike(F.color, B.color) <= OTHER_SHIRT ||
    unlike(B.color, L.color) < 150 || B.d < 8.5) return
  const start = Math.round((track.at - track.from) / track.step)
  const initial = track.frames[start]
  if (!initial) return
  const backColor = B.color, liberoColor = L.color
  const choices = initial.filter(p => p.x >= 0 && p.x <= COURT_W && p.d >= 5 && p.d <= HALF_L &&
    unlike(p.color, backColor) < 90 && far(p, B) > 1.5 && far(p, L) > 1.5)
  const stable = choices.filter(front => track.frames[start + 1]?.some(p => far(p, front) < 0.5 && unlike(p.color, front.color) < 90))
  if (stable.length !== 1) return
  const front = stable[0]
  const seed = (s: Slot, p: Person): Dot => ({ ...p, box: three[s].box })
  const back = initial.find(p => far(p, B) < 0.4 && unlike(p.color, B.color!) < 90)
  const libero = initial.find(p => far(p, L) < 0.4 && unlike(p.color, liberoColor) < 90)
  if (!back || !libero) return
  const frames = track.frames.map(frame => frame.map(p => p.estimatedDepth === undefined ? p : { ...p, d: p.estimatedDepth }))
  return { track: { ...track, frames }, three: { F: seed('F', front), L: seed('L', libero), B: seed('B', back) } }
}

// An outside can disappear behind a blocker while an adjacent player
// remains visible. Bridge only a short gap with consistent horizontal
// position and two separate detections of the partially hidden player.
function bridgeFarOcclusion(path: Spot[], track: ReceptionTrack, shirt: number[]) {
  for (let i = 2; i + 2 < path.length; i++) {
    const last = path[i - 1]
    if (far(path[i], last) < 1 || Math.abs(last.x - path[i - 2].x) > 0.4) continue
    if (!track.frames.slice(i - 2, i).some(frame => frame.some(p => far(last, p) < 0.3 && unlike(p.color, shirt) < 100))) continue
    const matches: { frame: number; point: Spot }[] = []
    for (let j = i; j <= Math.min(i + 5, path.length - 1); j++) {
      const candidates = track.frames[j].filter(p => p.estimatedDepth !== undefined &&
        Math.abs(p.x - last.x) < 0.45 && Math.abs(p.estimatedDepth - last.d) < 2.5)
      if (candidates.length !== 1) continue
      const p = candidates[0]
      if (p.estimatedDepth !== undefined) matches.push({ frame: j, point: { x: p.x, d: p.estimatedDepth } })
    }
    if (matches.length < 2 || far(matches[0].point, matches[1].point) > 0.6) continue
    const { frame, point } = matches[0]
    const targetDepth = (point.d + last.d) / 2
    for (let j = i; j <= frame; j++) {
      const w = (j - i + 1) / (frame - i + 1)
      path[j] = { x: last.x + (point.x - last.x) * w, d: last.d + (targetDepth - last.d) * w }
    }
    i = frame
  }
}

// A crouching receiver's box can extend towards the camera when the
// feet remain planted. Blend small depth shifts with recent positions.
function stabilizeDepth(path: Spot[]) {
  return path.map((p, i) => {
    if (i < 5) return p
    const recent = path.slice(i - 5, i)
    if (recent.some(q => Math.abs(q.x - p.x) > 0.6)) return p
    const d = median(recent.map(q => q.d))
    if (d - p.d < 0.35 || d - p.d > 1.2) return p
    return { x: p.x, d: (p.d + d) / 2 }
  })
}

// When the two OH paths cross, look for a stationary overlapping box
// in the original lane. Require agreement across several frames.
function resolveOverlap(track: ReceptionTrack, three: Three, paths: Paths) {
  const { F, B } = three
  if (!F.color || !B.color || unlike(F.color, B.color) > 100 || Math.abs(F.x - B.x) < 1) return
  const start = Math.round((track.at - track.from) / track.step)
  const direction = Math.sign(B.x - F.x)
  const crossing = paths.F.findIndex((p, i) => i > start && (p.x - paths.B[i].x) * direction > 0.5)
  if (crossing < 0) return
  const color = F.color
  const observations = track.frames.map(frame => {
    const candidates = frame.filter(p => p.overlapDepth !== undefined && Math.abs(p.x - F.x) < 1.25 &&
      unlike(p.color, color) < 90 && (p.x - B.x) * direction < -1)
    return candidates.length === 1 ? candidates[0] : undefined
  })
  const visible = observations.slice(Math.max(start, crossing - 5), crossing + 2)
    .filter((p): p is Person & { overlapDepth: number } => p?.overlapDepth !== undefined)
  if (visible.length < 3 || visible.some(p => Math.abs(p.x - visible[0].x) > 0.4)) return
  const depth = median(visible.map(p => p.overlapDepth))
  if (visible.some(p => Math.abs(p.overlapDepth - depth) > 0.8)) return
  // The inferred depth is already a floor point, so use it after the
  // correction for the bottom edge of ordinary detection boxes.
  const x = median(visible.map(p => p.x))
  for (let i = Math.max(start, crossing - 5); i < Math.min(crossing + 6, paths.F.length); i++) {
    const p = observations[i]
    if (p && Math.abs(p.x - x) < 0.4) paths.F[i] = { x: p.x, d: depth }
    else if (i >= crossing && far(paths.F[i], { x, d: depth }) > 1.5) paths.F[i] = { x, d: depth }
  }
}

// Convert the bottom edge of the detected box towards the midpoint of the feet.
// Perspective magnifies the same vertical pixel bias on the far court.
// Keep the raw court coordinates intact for matching, caching and manual edits.
export function receptionPaths(track: ReceptionTrack, three: Three, k: Pick<ServeTarget, 'near' | 'opBack'>, fixed = false): Paths {
  const restored = !k.near && !fixed ? restoreFarCourt(track, three) : undefined
  if (restored) {
    track = restored.track
    three = restored.three
  }
  const anchor = fixed ? undefined : separated(track, three, k.opBack)
  const paths = anchor ? follow({ ...track, at: anchor.at }, anchor.three, k.opBack, true) : follow(track, three, k.opBack)
  if (restored) {
    // With limited visibility, the back line can pull a short box too
    // far from the net. Use the nearest reliable prior for stationary feet.
    for (const s of ['F', 'B'] as const) {
      const path = paths[s]
      const first = Math.round((track.at - track.from) / track.step)
      const origin = path[first]
      for (let i = first + 1; i < path.length; i++) {
        const p = path[i]
        if (Math.abs(p.x - origin.x) > 0.6 || origin.d > 8.5) break
        if (p.d > origin.d + 0.5) path[i] = { ...p, d: (p.d + origin.d) / 2 }
      }
    }
  }
  if (!fixed && !anchor && !k.near && !restored) {
    for (const s of ['F', 'B'] as const) {
      const color = three[s].color
      if (color) {
        paths[s] = stabilizeDepth(paths[s])
        bridgeFarOcclusion(paths[s], track, color)
      }
    }
  }
  if (!fixed && !anchor) recoverLibero(track, three, paths, !k.near)
  const recovered = !fixed && !anchor ? recoverPassers(track, three, paths) : undefined
  for (const s of SLOTS) {
    if (!fixed && k.near) paths[s] = smoothDepth(paths[s])
    if (three[s].guess && !anchor && !recovered?.has(s)) paths[s] = paths[s].map(() => three[s])
    else if (!fixed) paths[s] = paths[s].map(({ x, d }) => ({ x, d: d + (k.near ? -0.15 : restored ? 0 : 0.35) }))
  }
  if (!fixed && !anchor && !k.near && !restored) resolveOverlap(track, three, paths)
  return paths
}
