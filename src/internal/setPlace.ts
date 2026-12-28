// セットのタイミング (チーム専用): where on the floor each set was made, and with it the scout codes that lack the
// zone or have another. The ball says how far along the net (setTempo.ts); how far off it, the setter's feet:
// of the people round the set (setPlaceDetect.ts), the one under the ball in the setting team's shirt.
import { codeParts, partsCode, cellOf, zoneOfClick } from '../shared/codeEdit.ts'
import { floorAt, floorUnder, type CourtFit, type Pt } from '../shared/courtGeometry.ts'
import type { ParsedDVW, Play, Side } from '../shared/types'
import { NET, type Place, type SetSpot } from './setTempo.ts'

export const PLACE_W = 1280, PLACE_H = 720 // boxes are in pixels of a picture this size
export const PLACE_FROM = -0.3, PLACE_STEP = 0.1, PLACE_FRAMES = 6, AT = 3 // frames round the set; AT: the set's own
export interface Body { x0: number; y0: number; x1: number; y1: number; color: number[] } // color: the shirt's
export interface Around { side: Side; near: boolean; ball: Pt; frames: Body[][] } // ball: 0..1 of the picture

const mid = (v: number[]) => { const s = [...v].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 }
const unlike = (p: number[], q: number[]) => p.reduce((sum, v, c) => sum + Math.abs(v - q[c]), 0)
const HALF = 9
// Metres from the net into the setting team's half.
const offNet = (v: number, near: boolean) => (v - 0.5) * 2 * HALF * (near ? 1 : -1)
const floor = (court: CourtFit, x: number, y: number) => floorAt(court, { x: x / PLACE_W, y: y / PLACE_H })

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
const HIDDEN = 1 // metres: feet this much further from the net than the head says are hidden ones
const DOUBT = 0.5 // a cost from here up: maybe someone else, an opponent or the referee
const FOLLOWED = 4 // far side: seen in fewer frames than this, the feet on the floor were likely missed

// Where the set was made. null: no one under the ball. On the far side the net and the players at it often hide
// the feet, and the box ends too high: too far from the net. The head tells: there the nearer of the two is
// taken, and the place is not clear. Nor is it when it may be someone else, or was seen too briefly.
// On 84 sets of 4 matches not used to choose these: of the clear ones 7 in 64 over a metre out, before them 13 in 77.
// Looking back 0.6 s instead of 0.3 did not help.
export function placeOf(court: CourtFit, s: Around, shirts: Shirts | null): Place | null {
  const bx = s.ball.x * PLACE_W, by = s.ball.y * PLACE_H, other: Side = s.side === '*' ? 'a' : '*'
  let best = Infinity, at = AT, who: Body | null = null
  for (let k = AT - 1; k <= AT + 1; k++) for (const p of s.frames[k] ?? []) {
    const h = p.y1 - p.y0, f = floor(court, (p.x0 + p.x1) / 2, p.y1)
    if (!f || h < 40) continue
    const off = offNet(f.y, s.near)
    if (off < -1.5 || off > 10) continue
    const dx = Math.max(p.x0 - bx, bx - p.x1, 0) / h, dy = (by - p.y0) / h // dy: how far below the top of the box the ball is
    let cost = dx * 4 + Math.max(-dy - 0.05, 0) * 3 + Math.max(dy - 0.15, 0) * 2 + (k === AT ? 0 : 0.15) + Math.max(-0.3 - off, 0) * 0.2
    if (shirts) cost += 0.8 * Math.max(0, Math.min(1, (unlike(p.color, shirts[s.side]) - unlike(p.color, shirts[other])) / Math.max(1, unlike(shirts['*'], shirts.a))))
    if (cost < best) { best = cost; at = k; who = p }
  }
  if (!who || best > 1) return null
  // The same person just before and after: the feet at their lowest are the feet on the floor.
  let low = who.y1, top = who.y0, seen = 1
  for (const way of [-1, 1]) {
    let b = who
    for (let k = at + way; k >= 0 && k < s.frames.length; k += way) {
      const next = s.frames[k].filter(r => Math.abs((r.x0 + r.x1 - b.x0 - b.x1) / 2) < 0.35 * (b.x1 - b.x0) + 12 && Math.abs(r.y0 - b.y0) < 0.3 * (b.y1 - b.y0)
        && (r.y1 - r.y0) / (b.y1 - b.y0) > 0.75 && (r.y1 - r.y0) / (b.y1 - b.y0) < 1.33)
      if (!next.length) break
      b = next.reduce((p, r) => (Math.abs(r.x0 - b.x0) + Math.abs(r.x1 - b.x1) < Math.abs(p.x0 - b.x0) + Math.abs(p.x1 - b.x1) ? r : p))
      seen++; low = Math.max(low, b.y1); top = Math.max(top, b.y0)
    }
  }
  const x = Math.max(who.x0, Math.min(who.x1, bx)) / 2 + (who.x0 + who.x1) / 4 // a box may hold two people: half by the ball
  const f = floor(court, x, low)
  if (!f) return null
  const feet = offNet(f.y, s.near), up = floorUnder(court.corners, PLACE_W, PLACE_H, { x: x / PLACE_W, y: top / PLACE_H }, HEAD)
  const head = up ? offNet(up.y, s.near) : feet, showing = s.near || feet - head <= HIDDEN
  return { across: (s.near ? f.x : 1 - f.x) * NET, off: Math.max(0, Math.min(HALF, showing ? feet : head)), clear: showing && best < DOUBT && (s.near || seen >= FOLLOWED) }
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
    if (!blank && (alone.has(row) || !row.sure || play.original || play.moved || outside(parts.endZone, row.along) < CLEAR || outside(parts.endZone, row.place.across) < CLEAR)) return []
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
  const read = new Map([...lone, ...rows].map(r => [r.setFp, r]))
  return dvw.plays.filter(p => p.skill === 'E' && p.line !== undefined && !p.inserted).map(play => {
    const fix = fixes.get(play.fingerprint), row = read.get(play.fingerprint) ?? null, parts = codeParts(play.code)
    const placed = row?.place && row.setSure ? zoneOfClick(spotOf(row.place)) : null
    const waiting = !!done && (!done.has(play.fingerprint) || (!!row?.setSure && row.place === undefined))
    return {
      play, row, had: parts.endZone + parts.endSub, has: fix?.has ?? (placed ? `${placed.zone}${placed.sub}` : ''), clear: !!fix?.clear,
      kind: play.original || play.moved ? 'fixed' : fix ? fix.kind : placed && parts.endZone ? 'same' : waiting ? 'waiting' : 'unread'
    }
  })
}

// A floor point as the setting team sees its half (codeEdit.ts pointOf), from one of the whole court as the
// camera sees it, and back. The net is the edge: a set is never put across it.
export type Spot = { u: number; v: number }
export const spotOnHalf = (f: Pt, near: boolean): Spot => ({ u: Math.max(0, Math.min(1, near ? f.x : 1 - f.x)), v: Math.max(0, Math.min(0.4999, near ? 1 - f.y : f.y)) })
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
export const setsHaveClicks = (dvw: Pick<ParsedDVW, 'plays'>) => dvw.plays.some(p => p.skill === 'E' && p.cells?.start)
