// セットのタイミング (チーム専用): where on the floor each set was made, and with it the scout codes that lack the
// zone or have another. The ball says how far along the net (setTempo.ts); how far off it, the setter's feet:
// of the people round the set (setPlaceDetect.ts), the one under the ball in the setting team's shirt. On the far
// side, where feet are often hidden, the head, the height of the ball and its flight (setFlight.ts) too.
import { codeParts, partsCode, cellOf, zoneOfClick } from '../shared/codeEdit.ts'
import { floorAt, floorUnder, homography, type CourtFit, type Pt } from '../shared/courtGeometry.ts'
import type { ParsedDVW, Play, Side } from '../shared/types'
import type { Depth } from './setFlight.ts'
import { NET, type Place, type SetSpot } from './setTempo.ts'

export const PLACE_W = 1280, PLACE_H = 720 // boxes are in pixels of a picture this size
export const PLACE_FROM = -0.3, PLACE_STEP = 0.1, PLACE_FRAMES = 6, AT = 3 // frames round the set; AT: the set's own
export interface Body { x0: number; y0: number; x1: number; y1: number; color: number[] } // color: the shirt's
export interface Around { side: Side; near: boolean; ball: Pt; frames: Body[][]; high?: boolean; libero?: boolean; flight?: Depth | null } // ball: 0..1 of the picture; flight: how far off the net by the ball's flight; high: a high ball, or no attack followed; libero: made by one

const mid = (v: number[]) => { const s = [...v].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 }
const unlike = (p: number[], q: number[]) => p.reduce((sum, v, c) => sum + Math.abs(v - q[c]), 0)
const HALF = 9
// Metres from the net into the setting team's half.
const offNet = (v: number, near: boolean) => (v - 0.5) * 2 * HALF * (near ? 1 : -1)
const floor = (court: CourtFit, x: number, y: number) => floorAt(court, { x: x / PLACE_W, y: y / PLACE_H })

// What the scout file tells of a set that bears on where it was made.
export function setKinds(dvw: Pick<ParsedDVW, 'plays' | 'players'>): (set: Pick<SetSpot, 'setFp' | 'side' | 'setter'>) => { high: boolean; libero: boolean } {
  const hit = new Map(dvw.plays.map(p => [p.fingerprint, p.code[4]])), liberos = new Set(Object.values(dvw.players).filter(p => p.libero).map(p => `${p.side}${p.jersey}`))
  return s => ({ high: 'HO'.includes(hit.get(s.setFp) ?? 'O'), libero: liberos.has(`${s.side}${s.setter}`) })
}

export type Shirts = Record<Side, number[]>
// Each team's shirt: the usual colour of those well inside its half. null: too few seen to tell.
export function teamShirts(court: CourtFit, sets: Around[]): Shirts | null {
  const seen: Record<Side, number[][]> = { '*': [], a: [] }
  for (const s of sets) for (const p of s.frames[AT] ?? []) {
    const f = floor(court, (p.x0 + p.x1) / 2, p.y1)
    if (!f || f.x <= -0.05 || f.x >= 1.05) continue
    const off = offNet(f.y, s.near)
    if (off > 2 && off < 9) seen[s.side].push(p.color)
    else if (off < -2 && off > -9) seen[s.side === '*' ? 'a' : '*'].push(p.color)
  }
  if (seen['*'].length < 5 || seen.a.length < 5) return null
  const shirt = (list: number[][]) => [0, 1, 2].map(c => mid(list.map(p => p[c])))
  return { '*': shirt(seen['*']), a: shirt(seen.a) }
}

const HEAD = 1.85 // metres: about how high a setter's head is, standing
const DOUBT = 0.5 // near side: a cost from here up: maybe someone else, an opponent or the referee

interface Candidate { cost: number; x: number; feet: number; head: number; frames: number; at: Pt } // x: the picture's column; feet, head: metres off the net by each; frames: seen in; at: the floor under the feet

// Everyone who may have made the set, each followed just before and after it: the feet at their lowest are the
// feet on the floor. cost: how far from being under the ball in the setting team's shirt.
function candidates(court: CourtFit, s: Around, shirts: Shirts | null): Candidate[] {
  const bx = s.ball.x * PLACE_W, by = s.ball.y * PLACE_H, other: Side = s.side === '*' ? 'a' : '*', out: Candidate[] = []
  for (let k = AT - 1; k <= AT + 1; k++) for (const p of s.frames[k] ?? []) {
    const h = p.y1 - p.y0, on = floor(court, (p.x0 + p.x1) / 2, p.y1)
    if (!on || h < 40) continue
    const off = offNet(on.y, s.near)
    if (off < -1.5 || off > 10) continue
    const dx = Math.max(p.x0 - bx, bx - p.x1, 0) / h, dy = (by - p.y0) / h // dy: how far below the top of the box the ball is
    let cost = dx * 4 + Math.max(-dy - 0.05, 0) * 3 + Math.max(dy - 0.15, 0) * 2 + (k === AT ? 0 : 0.15) + Math.max(-0.3 - off, 0) * 0.2
    // A libero's shirt has to stand out from the team's, so there it is the team's own that tells against.
    if (shirts) cost += 0.8 * Math.max(0, Math.min(1, (s.libero && !s.near ? unlike(shirts['*'], shirts.a) / 2 - unlike(p.color, shirts[s.side])
      : unlike(p.color, shirts[s.side]) - unlike(p.color, shirts[other])) / Math.max(1, unlike(shirts['*'], shirts.a) / (s.libero && !s.near ? 2 : 1))))
    if (cost > 1.2) continue
    let low = p.y1, top = p.y0, frames = 1
    for (const way of [-1, 1]) {
      let b = p
      for (let q = k + way; q >= 0 && q < s.frames.length; q += way) {
        const next = s.frames[q].filter(r => Math.abs((r.x0 + r.x1 - b.x0 - b.x1) / 2) < 0.35 * (b.x1 - b.x0) + 12 && Math.abs(r.y0 - b.y0) < 0.3 * (b.y1 - b.y0)
          && (r.y1 - r.y0) / (b.y1 - b.y0) > 0.75 && (r.y1 - r.y0) / (b.y1 - b.y0) < 1.33)
        if (!next.length) break
        b = next.reduce((m, r) => (Math.abs(r.x0 - b.x0) + Math.abs(r.x1 - b.x1) < Math.abs(m.x0 - b.x0) + Math.abs(m.x1 - b.x1) ? r : m))
        frames++; low = Math.max(low, b.y1); top = Math.max(top, b.y0)
      }
    }
    const x = Math.max(p.x0, Math.min(p.x1, bx)) / 2 + (p.x0 + p.x1) / 4 // a box may hold two people: half by the ball
    const f = floor(court, x, low), up = floorUnder(court.corners, PLACE_W, PLACE_H, { x: x / PLACE_W, y: top / PLACE_H }, HEAD)
    if (!f) continue
    const feet = offNet(f.y, s.near)
    out.push({ cost, x, feet, head: up ? offNet(up.y, s.near) : feet, frames, at: f })
  }
  return out.sort((p, q) => p.cost - q.cost)
}

// How high the ball was if the set was made this far off the net: over the floor its line of sight moves evenly
// with the height. null: the corners can't tell the camera.
export function ballHeight(court: CourtFit, s: Pick<Around, 'ball' | 'near'>): ((off: number) => number) | null {
  const at = (z: number) => floorUnder(court.corners, PLACE_W, PLACE_H, s.ball, z), one = at(1), two = at(2)
  if (!one || !two) return null
  const from = offNet(one.y, s.near), each = offNet(two.y, s.near) - from
  return Math.abs(each) < 0.1 ? null : off => 1 + (off - from) / each
}

// Far side: how likely each depth is, by three things that go wrong separately.
// Metres: how high sets are met, by the feet of 160 sets of 18 matches; low: the share met lower, from the knees or
// with the forearms. High balls come from worse passes, and are met lower and less alike.
const MET = { at: 2.31, spread: 0.17, low: 0.15 }, MET_HIGH = { at: 2.05, spread: 0.3, low: 0.25 }
const FEET = 0.6, HEADS = 1.2 // metres: how far off the feet and the head are, mostly
const HEAD_OFF = 0.65 // metres: the head puts them this much further off the net than the feet, arms up as they are
const LIKELY = 0.8 // the share that has to lie within a metre of the best depth for the place to be clear
const FLIGHT = { wrong: 0.1, by: 1.5, more: 0.5 } // the share of flights that tell nothing; the rest are off by their own spread this many times, and this many metres more
const STEP = 0.1
const bell = (d: number, spread: number) => Math.exp(-d * d / 2 / spread / spread) / spread

// Where the set was made. null: no one under the ball.
// Near side: the feet of the one under the ball. Far side: the net and the players at it hide the feet, and a
// teammate in front is easily taken for the setter. So everyone who may be the one counts, by the feet (which can
// only seem too far off, when hidden) and the head, along with the height the ball would have had, and how far off its flight puts it. When these
// leave more than one place, it is not clear.
export function placeOf(court: CourtFit, s: Around, shirts: Shirts | null): Place | null {
  const who = candidates(court, s, shirts), best = who[0]
  if (!best || best.cost > 1) return null
  if (s.near) return { across: best.at.x * NET, off: Math.max(0, Math.min(HALF, best.feet)), clear: best.cost < DOUBT }
  const height = ballHeight(court, s), met = s.high ? MET_HIGH : MET, by = who.map(p => Math.exp(-p.cost / 0.2) * (p.frames >= 4 ? 1 : 0.6))
  const fits = (p: Candidate, off: number) => (0.85 * bell(off - p.feet, FEET) + (p.feet > off ? 0.15 * Math.exp((off - p.feet) / 2) : 0)) * (0.7 * bell(off + HEAD_OFF - p.head, HEADS) + 0.15)
  const likely = Array.from({ length: HALF / STEP + 1 }, (_, i) => {
    const off = i * STEP, z = height?.(off)
    const ball = z === undefined ? 1 : (1 - met.low) * bell(z - met.at, met.spread) + (z > 0.8 && z < 2.4 ? met.low * 0.6 : 0) + 0.004
    const flown = s.flight ? FLIGHT.wrong + (1 - FLIGHT.wrong) * Math.exp(-((off - s.flight.off) ** 2) / 2 / ((s.flight.sd * FLIGHT.by) ** 2 + FLIGHT.more ** 2)) : 1
    return flown * ball * who.reduce((sum, p, k) => sum + by[k] * fits(p, off), 0.03)
  })
  const top = likely.indexOf(Math.max(...likely)), off = top * STEP, sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
  const one = who.reduce((m, p, k) => (by[k] * fits(p, off) > by[m] * fits(who[m], off) ? k : m), 0)
  const across = floorOnRow(court, who[one].x / PLACE_W, 0.5 - off / (2 * HALF))
  return { across: (1 - across) * NET, off, clear: sum(likely.slice(Math.max(0, top - 10), top + 11)) > LIKELY * sum(likely) }
}

// The court's u where a column of the picture meets the row v.
function floorOnRow(court: CourtFit, x: number, v: number): number {
  const H = homography(court.corners)
  return (x * (H.h * v + 1) - H.b * v - H.c) / (H.a - x * H.g)
}

// ---- the scout's codes ---------------------------------------------------------------------------------

export interface PlaceFix { row: SetSpot; play: Play; kind: 'blank' | 'differs'; had: string; has: string; clear: boolean } // had, has: zone and sub-zone; clear: good enough to write without a look
export interface CodeFix { play: Play; to: string; start?: string; end?: string } // start, end: the clicks
const CLEAR = 0.5 // metres outside the written zone before it counts as another

const LEFT = '475', MIDDLE = '386' // columns from the team's own left
const outside = (zone: string, across: number) => {
  const c = LEFT.includes(zone) ? 0 : MIDDLE.includes(zone) ? 1 : 2, x = Math.max(0, Math.min(NET, across))
  return Math.max(c * 3 - x, x - (c + 1) * 3, 0)
}

// Put right by hand in more than who set it: then its zone is as someone wanted it.
const placedByHand = (p: Play) => !!p.moved || (p.original !== undefined && p.original.slice(3) !== p.code.slice(3))

// The sets whose code has no zone, and those whose zone the video puts elsewhere along the net. The depth alone
// never makes a difference: hidden feet put it a zone off too often. A play corrected by hand stays as it is.
// lone: the sets no attack followed. Their moment has less to hold on to (by eye 9 or 10 of 12 right), so they only
// fill what is missing, and never without a look.
export function placeFixes(dvw: Pick<ParsedDVW, 'plays'>, rows: SetSpot[], lone: SetSpot[]): PlaceFix[] {
  const by = new Map(dvw.plays.map(p => [p.fingerprint, p]))
  const alone = new Set(lone)
  return [...rows, ...lone].flatMap((row): PlaceFix[] => {
    const play = by.get(row.setFp)
    if (!row.place || !row.setSure || !play || play.skill !== 'E' || play.line === undefined || play.inserted) return []
    const parts = codeParts(play.code), blank = !parts.endZone
    if (!blank && (alone.has(row) || !row.sure || placedByHand(play) || outside(parts.endZone, row.along) < CLEAR || outside(parts.endZone, row.place.across) < CLEAR)) return []
    const z = zoneOfClick(spotOf(row.place))
    return [{ row, play, kind: blank ? 'blank' : 'differs', had: parts.endZone + parts.endSub, has: `${z.zone}${z.sub}`, clear: row.place.clear && !alone.has(row) }]
  })
}

// How many sets have no zone in their code at all.
export const blanks = (dvw: Pick<ParsedDVW, 'plays'>) => dvw.plays.filter(p => p.skill === 'E' && p.line !== undefined && !p.inserted && !codeParts(p.code).endZone).length

export const spotOf = (p: Place) => ({ u: Math.max(0, Math.min(1, p.across / NET)), v: Math.max(0, Math.min(0.4999, 0.5 - p.off / 18)) })
export const validPlace = (zone: string) => /^[1-9][A-D]?$/.test(zone)

// Every set of the match, for 「トラッキング」: what the code says, what the video says, and which need a look.
// waiting: not read yet; unread: the video did not give a place; fixed: corrected by hand already. done: the plays
// of the rallies read so far, null when all are.
export interface SetItem { play: Play; row: SetSpot | null; kind: 'blank' | 'differs' | 'same' | 'waiting' | 'unread' | 'fixed'; had: string; has: string; clear: boolean }
export function setItems(dvw: Pick<ParsedDVW, 'plays'>, rows: SetSpot[], lone: SetSpot[], done: Set<string> | null = null): SetItem[] {
  const fixes = new Map(placeFixes(dvw, rows, lone).map(f => [f.play.fingerprint, f]))
  const read = new Map([...lone, ...rows].map(r => [r.setFp, r])), alone = new Set(lone)
  return dvw.plays.filter(p => p.skill === 'E' && p.line !== undefined && !p.inserted).map(play => {
    const fix = fixes.get(play.fingerprint), row = read.get(play.fingerprint) ?? null, parts = codeParts(play.code)
    const placed = row?.place && row.setSure ? zoneOfClick(spotOf(row.place)) : null
    const waiting = !!done && (!done.has(play.fingerprint) || (!!row?.setSure && row.place === undefined))
    return {
      play, row, had: parts.endZone + parts.endSub, has: fix?.has ?? (placed ? `${placed.zone}${placed.sub}` : ''), clear: fix ? fix.clear : !!placed && !!row?.place?.clear && row.sure && !alone.has(row),
      kind: placedByHand(play) ? 'fixed' : fix ? fix.kind : play.original && parts.endZone ? 'fixed' : placed && parts.endZone ? 'same' : waiting ? 'waiting' : 'unread'
    }
  })
}

// Whether the video says something else than the code, if only another sub-zone; and whether that is written
// unless it is unticked: when it is clear, and never over a zone in a code already corrected by hand, nor over one
// the reading is hardly outside of: that near an edge the scout is as likely to be right.
export const readsOther = (i: SetItem) => i.kind !== 'fixed' && !!i.has && i.has !== i.had
export const takenAsRead = (i: SetItem) => readsOther(i) && i.clear && (!i.had || (!i.play.original && !!i.row?.place && outsideCell(i.had, i.row.place) >= CLEAR))

// Metres from a place to the nearest point of a zone, or of its sub-zone when it has one.
function outsideCell(zone: string, p: Place): number {
  const col = LEFT.includes(zone[0]) ? 0 : MIDDLE.includes(zone[0]) ? 1 : 2, row = '432'.includes(zone[0]) ? 0 : '789'.includes(zone[0]) ? 1 : 2, sub = zone[1]
  const beyond = (v: number, from: number, second: boolean) => { // second: the sub-zone is the further half
    const a = from + (sub && second ? 1.5 : 0), b = from + (sub && !second ? 1.5 : 3), x = Math.max(0, Math.min(HALF, v))
    return Math.max(a - x, x - b, 0)
  }
  return Math.hypot(beyond(p.across, col * 3, 'AB'.includes(sub)), beyond(p.off, row * 3, 'AD'.includes(sub)))
}

// A floor point as the setting team sees its half (codeEdit.ts pointOf), from one of the whole court as the
// camera sees it, and back. It may be off the court as far as a scout's click goes (cellOf: 1.4 m); its zone is then
// the nearest one. The net is the edge: a set is never put across it.
export type Spot = { u: number; v: number }
const OUT = 1.4
export const spotOnHalf = (f: Pt, near: boolean): Spot => ({ u: Math.max(-OUT / 9, Math.min(1 + OUT / 9, near ? f.x : 1 - f.x)), v: Math.max(-OUT / 18, Math.min(0.4999, near ? 1 - f.y : f.y)) })
export const floorOfSpot = (s: Spot, near: boolean): Pt => ({ x: near ? s.u : 1 - s.u, y: near ? 1 - s.v : s.v })
export const zoneOfSpot = (s: Spot) => { const z = zoneOfClick(s); return `${z.zone}${z.sub}` }
const fits = (p: Spot, zone: string) => zoneOfSpot(p).startsWith(zone)
// Where to show a set of this zone: the place read or put by hand when it is in there, else the zone's middle.
export function spotIn(zone: string, read: Spot | null): Spot {
  if (read && fits(read, zone)) return read
  const cells = Array.from({ length: 36 }, (_, i) => ({ u: (i % 6 + 0.5) / 6, v: (Math.floor(i / 6) + 0.5) / 12 })).filter(p => fits(p, zone))
  return { u: cells.reduce((s, c) => s + c.u, 0) / cells.length, v: cells.reduce((s, c) => s + c.v, 0) / cells.length }
}

// The set's code with this zone, and its click there (spotIn). clicks: this scout's sets have one at all.
export function placeCode(play: Play, zone: string, read: Spot | null, clicks: boolean): CodeFix {
  const to = partsCode({ ...codeParts(play.code), endZone: zone[0], endSub: zone[1] ?? '' })
  return clicks ? { play, to, start: cellOf(spotIn(zone, read)) } : { play, to }
}

// What is put right on a set: its zone, with the spot to click it at, and who made it. One not told stays.
export interface SetEdit { zone: string; spot: Spot | null; jersey?: number }
// Who made a set, changed. taken: the zone read was to be written, and still is; else the scout's own stays.
export const withSetter = (i: SetItem, now: SetEdit | undefined, jersey: number, taken: boolean): SetEdit => ({
  ...(now ?? (taken && i.has ? { zone: i.has, spot: i.row?.place ? spotOf(i.row.place) : null } : { zone: i.had, spot: null })),
  jersey: jersey === i.play.jersey ? undefined : jersey
})
// The correction for an edited set, null when it changes nothing or the zone is not one.
export function editedCode(i: SetItem, e: SetEdit, clicks: boolean): CodeFix | null {
  const kept = e.zone === i.had && !e.spot
  if (!kept && !validPlace(e.zone)) return null
  const fix = kept ? { play: i.play, to: i.play.code } : placeCode(i.play, e.zone, e.spot, clicks)
  const to = e.jersey === undefined ? fix.to : `${fix.to[0]}${String(e.jersey).padStart(2, '0')}${fix.to.slice(3)}`
  return to === i.play.code && fix.start === undefined ? null : { ...fix, to }
}
export const setsHaveClicks = (dvw: Pick<ParsedDVW, 'plays'>) => dvw.plays.some(p => p.skill === 'E' && p.cells?.start)
