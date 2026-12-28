// セットのタイミング (チーム専用): where along the net each set was made and how long the ball flew from the set to
// the hit, from the ball's path in the video (ballDetect.ts finds it). The scout says which contacts a rally
// had and roughly when (a person's key press, a second or so off); the ball's path says where its flight
// breaks. All of a rally's contacts are laid on the breaks at once, in order. The set is then put where the
// flight in and the flight out meet, and the hit where the ball leaves the set's arc.
// Everything is in metres in the net's plane (x from the middle as the camera sees it, y up from the floor).
import { nearSide, type CourtFit, type Pt } from '../shared/courtGeometry.ts'
import type { ParsedDVW, Side } from '../shared/types'
import { flightDepth, type Depth, type Seen } from './setFlight.ts'

export const FPS = 30000 / 1001 // frames are read at this rate, whatever the video's own
export const NET = 9
const FRAME_W = 1280, FRAME_H = 720 // the picture's size the numbers below were set at
const SURE = 1.5 // how much better the answer must be than the next one to be counted

export interface Contact { skill: string; t: number; side: Side; near: boolean; hit: string; code: string; at: number } // t: the scout's time in the video; at: the play's place in ParsedDVW.plays, -1 for one put in
export interface TempoRally { key: string; contacts: Contact[] }

// across: metres from the team's own left sideline; off: from the net; clear: the setter's feet, surely enough.
export interface Place { across: number; off: number; clear: boolean }

// One set: when and where. Times are the video's, in seconds.
export interface SetSpot {
  setFp: string // its Play.fingerprint
  setNum: number
  score: { home: number; away: number }
  side: Side
  setter: number // jersey
  set: number
  along: number // metres along the net from the team's own left sideline
  sure: boolean // every moment told of it (the set's, and with an attack the hit's) stands out from the next best one
  setSure: boolean // the set's does
  near: boolean // the setting team is on the near side
  place?: Place | null // the floor under the set (setPlace.ts); null: not found
  setAt: Pt // the ball in the picture, 0..1
  flight?: Depth // far side: how far off the net by the ball's flight (setFlight.ts)
}
// A set and its attack.
export interface TempoRow extends SetSpot {
  fp: string // the attack's Play.fingerprint
  setId: number; attackId: number // Play.id
  hitter: number
  hit: string // DataVolley's kind of attack: H, M, Q, T, U, O
  combo: string
  attack: number
  hitAt: Pt | null
}
export interface TempoData { rows: TempoRow[]; lone: SetSpot[]; read: number; total: number; placed: boolean; excluded: string[] } // lone: the sets no attack of their team followed; read, total: rallies; placed: all of them are in, with their floor places; before that, those of the first `read` rallies
export interface TempoState extends TempoData { running: { matchId: string; done: number; total: number } | null }
export type TempoEvent = { kind: 'progress'; matchId: string; done: number; total: number } | { kind: 'rows'; matchId: string } | { kind: 'end'; matchId: string; error?: string }

// The plays of the rallies read so far (they are read in order).
export const readPlays = (dvw: Pick<ParsedDVW, 'plays'>, rallies: TempoRally[], read: number): Set<string> =>
  new Set(rallies.slice(0, read).flatMap(r => r.contacts.flatMap(c => dvw.plays[c.at]?.fingerprint ?? [])))

export const seconds = (r: Pick<TempoRow, 'set' | 'attack'>) => r.attack - r.set

// ---- what the scout says -------------------------------------------------------------------------

// The rallies with a set: the others have nothing to measure.
export function tempoRallies(dvw: Pick<ParsedDVW, 'plays'>, court: CourtFit, offsetSec: number): TempoRally[] {
  const by = new Map<number, Contact[]>(), first = new Map<number, string>()
  dvw.plays.forEach((p, at) => {
    if (p.rallyId === null || !'SREABDF'.includes(p.skill)) return
    const list = by.get(p.rallyId) ?? []
    if (!list.length) { by.set(p.rallyId, list); first.set(p.rallyId, p.fingerprint) }
    list.push({ skill: p.skill, t: p.time + offsetSec, side: p.side, near: nearSide(court, p) === p.side, hit: p.code[4] ?? 'O', code: p.code, at })
  })
  return [...by].filter(([, c]) => c.some(p => p.skill === 'E'))
    .map(([id, contacts]) => ({ key: first.get(id)!, contacts }))
}

// The frames a rally is read over: from a little before its first contact to some seconds after its last.
export function rallyFrames(r: TempoRally): { from: number; count: number } {
  const t = r.contacts.map(c => c.t), from = Math.max(0, Math.floor((Math.min(...t) - 1.5) * FPS))
  return { from, count: Math.max(0, Math.ceil((Math.max(...t) + 4) * FPS) - from) }
}

// ---- small numbers -------------------------------------------------------------------------------

type Poly = [number, number, number] // of the square, the first power and the constant
const val = (p: Poly, t: number) => (p[0] * t + p[1]) * t + p[2]
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Least squares, a line or a parabola, about the times' middle (so the sums stay small).
export function fitPoly(t: number[], y: number[], degree: 1 | 2, w?: number[]): Poly {
  let sw = 0, st = 0
  for (let i = 0; i < t.length; i++) { const k = w ? w[i] : 1; sw += k; st += k * t[i] }
  const m = st / sw
  let s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < t.length; i++) {
    const k = w ? w[i] : 1, u = t[i] - m, u2 = u * u
    s2 += k * u2; s3 += k * u2 * u; s4 += k * u2 * u2; y0 += k * y[i]; y1 += k * u * y[i]; y2 += k * u2 * y[i]
  }
  if (degree === 2) {
    // the normal equations, the line's sum of u being 0
    const det = sw * (s2 * s4 - s3 * s3) - s2 * s2 * s2
    if (Math.abs(det) > 1e-12) {
      const c = (y0 * (s2 * s4 - s3 * s3) - s2 * (s2 * y2 - s3 * y1)) / det
      const a = (sw * (s2 * y2 - s3 * y1) - s2 * s2 * y0) / det
      const b = (y1 - a * s3) / s2
      return [a, b - 2 * a * m, c - b * m + a * m * m]
    }
  }
  const b = s2 > 1e-12 ? y1 / s2 : 0
  return [0, b, y0 / sw - b * m]
}

// ---- the court and the ball's path ----------------------------------------------------------------

export interface Frame { cx: number; cy: number; mm: number; lo: number; hi: number } // the net's middle on the floor, pixels to a metre there, and the picture's part the ball is looked for in
export function frameOf(corners: CourtFit['corners']): Frame {
  const [a, b, c, d] = corners.map(p => ({ x: p.x * FRAME_W, y: p.y * FRAME_H }))
  const D = (a.x - d.x) * (b.y - c.y) - (a.y - d.y) * (b.x - c.x), A = a.x * d.y - a.y * d.x, B = b.x * c.y - b.y * c.x
  const cx = (A * (b.x - c.x) - (a.x - d.x) * B) / D, cy = (A * (b.y - c.y) - (a.y - d.y) * B) / D
  const on = (p: Pt, q: Pt) => p.x + (q.x - p.x) * (cy - p.y) / (q.y - p.y)
  const xs = corners.map(p => p.x)
  return { cx, cy, mm: (on(b, d) - on(a, c)) / NET, lo: Math.min(...xs) - 0.1, hi: Math.max(...xs) + 0.1 }
}
const inPicture = (f: Frame, x: number, y: number): Pt => ({ x: (f.cx + x * f.mm) / FRAME_W, y: (f.cy - y * f.mm) / FRAME_H })

// The three likeliest places of the ball in each frame, in metres.
export interface Ball { n: number; x: Float64Array; y: Float64Array; c: Float64Array; top: number } // n frames, 3 to a frame; top: the picture's upper edge
export function ballOf(places: Float32Array, f: Frame): Ball {
  const n = Math.floor(places.length / 9), x = new Float64Array(n * 3), y = new Float64Array(n * 3), c = new Float64Array(n * 3)
  for (let i = 0; i < n * 3; i++) { x[i] = (places[i * 3] * FRAME_W - f.cx) / f.mm; y[i] = (f.cy - places[i * 3 + 1] * FRAME_H) / f.mm; c[i] = places[i * 3 + 2] }
  return { n, x, y, c, top: f.cy / f.mm }
}

type Spot = [frame: number, x: number, y: number, score: number]
const START = 0.35, GO_ON = 0.12 // scores: to begin a flight, and to carry one on

// The places linked from frame to frame: one path, NaN where there is none.
export function ballPath(b: Ball, f: Frame): { x: Float64Array; y: Float64Array } {
  const lo = (f.lo * FRAME_W - f.cx) / f.mm, hi = (f.hi * FRAME_W - f.cx) / f.mm
  const done: Spot[][] = []
  let live: Spot[][] = []
  for (let i = 0; i < b.n; i++) {
    const c: Spot[] = []
    for (let k = i * 3; k < i * 3 + 3; k++) if (b.c[k] >= GO_ON && b.x[k] > lo && b.x[k] < hi) c.push([i, b.x[k], b.y[k], b.c[k]])
    const pairs: [number, number, number][] = []
    live.forEach((tr, k) => {
      const [j, x, y] = tr[tr.length - 1], gap = i - j
      let vx = 0, vy = 0
      if (tr.length >= 3) { const p = tr[tr.length - Math.min(4, tr.length)]; vx = (x - p[1]) / (j - p[0]); vy = (y - p[2]) / (j - p[0]) }
      c.forEach(([, u, v, s], q) => {
        const e = Math.hypot(u - x - vx * gap, v - y - vy * gap), r = Math.hypot(u - x, v - y)
        if (e < 0.45 + 0.2 * gap || (r < 1.3 * gap && gap <= 2)) pairs.push([Math.min(e, r) - 0.3 * s - 0.01 * Math.min(tr.length, 30), k, q])
      })
    })
    const taken = new Set<number>(), used = new Set<number>()
    for (const [, k, q] of pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2])) {
      if (taken.has(k) || used.has(q)) continue
      taken.add(k); used.add(q); live[k].push(c[q])
    }
    const keep: Spot[][] = []
    for (const tr of live) (i - tr[tr.length - 1][0] < 7 ? keep : done).push(tr)
    live = [...keep, ...c.filter((s, q) => !used.has(q) && s[3] >= START).map(s => [s])]
  }
  const span = (tr: Spot[], k: 1 | 2) => { let a = Infinity, z = -Infinity; for (const s of tr) { a = Math.min(a, s[k]); z = Math.max(z, s[k]) } return z - a }
  const flights = [...done, ...live].filter(tr => {
    if (tr.length < 5) return false
    const wide = Math.hypot(span(tr, 1), span(tr, 2))
    let run = 0
    for (let k = 1; k < tr.length; k++) run += Math.hypot(tr[k][1] - tr[k - 1][1], tr[k][2] - tr[k - 1][2])
    return wide >= 1 && run <= 6 * wide + 4 // else something that sits still, or flickers
  }).map(tr => ({ tr, sum: tr.reduce((s, p) => s + p[3], 0) })).sort((p, q) => p.sum - q.sum)
  const x = new Float64Array(b.n).fill(NaN), y = new Float64Array(b.n).fill(NaN)
  for (const { tr } of flights) { // the stronger flight, coming later, wins a frame
    for (let k = 0; k < tr.length; k++) {
      const [i, u, v] = tr[k], next = tr[k + 1]
      x[i] = u; y[i] = v
      if (next) for (let g = i + 1; g < next[0]; g++) { const w = (g - i) / (next[0] - i); x[g] = u + (next[1] - u) * w; y[g] = v + (next[2] - v) * w }
    }
  }
  return { x, y }
}

// ---- where the flight breaks -----------------------------------------------------------------------

export interface Break { at: number; size: number; inY: number; outX: number; outY: number; x: number; y: number } // size: how much the speed changes, m/s
const G = 9.8

export function breaks(p: { x: Float64Array; y: Float64Array }, lo: number, hi: number): Break[] {
  const all: Break[] = [], n = p.x.length
  for (let i = Math.max(6, Math.trunc(lo * FPS)); i < Math.min(n - 6, Math.trunc(hi * FPS)); i++) { // a contact between i-1 and i
    const at = (i - 0.5) / FPS
    const line = (from: number) => {
      const t: number[] = [], x: number[] = [], y: number[] = []
      for (let j = from; j < from + 6; j++) if (!Number.isNaN(p.x[j])) { const u = j / FPS - at; t.push(u); x.push(p.x[j]); y.push(p.y[j] + 0.5 * G * u * u) } // gravity out
      if (t.length < 4) return null
      const a = fitPoly(t, x, 1), b = fitPoly(t, y, 1)
      return { vx: a[1], vy: b[1], x: a[2], y: b[2] }
    }
    const a = line(i - 6), b = line(i)
    if (a && b) all.push({ at, size: Math.hypot(b.vx - a.vx, b.vy - a.vy), inY: a.vy, outX: b.vx, outY: b.vy, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  }
  const keep: Break[] = []
  for (const c of all.sort((p, q) => q.size - p.size)) {
    if (c.size < 2.5) break
    if (keep.every(k => Math.abs(k.at - c.at) > 0.12)) keep.push(c)
  }
  return keep.sort((p, q) => p.at - q.at)
}

// ---- one free flight ---------------------------------------------------------------------------------

const FALLS = [3.9, 4.4, 4.9, 5.4, 5.9] // half of gravity as the picture shows it (depth and drag change it)

// How far off one parabola the ball is between two moments (m), and the share of the frames it is on it. Where
// the parabola is above the picture's top, not seeing the ball costs nothing.
export function flight(b: Ball, s: number, a: number): [off: number, share: number] {
  const none: [number, number] = [9, 0]
  const f0 = Math.ceil(s * FPS + 0.2), n = Math.min(Math.trunc(a * FPS - 0.2) + 1, b.n) - f0
  if (n < 4 || f0 < 0) return none
  const t = Array.from({ length: n }, (_, i) => (f0 + i) / FPS - s)
  const ok = (i: number, c: number) => b.c[(f0 + i) * 3 + c] > 0.1
  const X = (i: number, c: number) => b.x[(f0 + i) * 3 + c], Y = (i: number, c: number) => b.y[(f0 + i) * 3 + c]
  const seen = t.map((_, i) => i).filter(i => ok(i, 0) || ok(i, 1) || ok(i, 2)), half = n >> 1
  const points = (list: number[]) => list.flatMap(i => [0, 1, 2].filter(c => ok(i, c)).map(c => [t[i], X(i, c), Y(i, c)]))
  const early = points(seen.filter(i => i < half).slice(0, 6)), late = points(seen.filter(i => i >= half).slice(-6))
  if (!early.length || !late.length) return none
  const edge = b.top - 0.15
  let best = -Infinity, h: [number, number, number, number, number] | null = null
  // the detections side by side, for the inner loop
  const px = new Float64Array(n * 3), py = new Float64Array(n * 3), has = new Uint8Array(n * 3)
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) if (ok(i, c)) { has[i * 3 + c] = 1; px[i * 3 + c] = X(i, c); py[i * 3 + c] = Y(i, c) }
  for (const q of FALLS) for (const [t1, x1, y1] of early) for (const [t2, x2, y2] of late) {
    const d = t2 - t1
    if (d <= 0.08) continue
    const vx = (x2 - x1) / d, x0 = x1 - vx * t1, vy = (y2 - y1) / d + q * (t1 + t2), y0 = y1 - vy * t1 + q * t1 * t1
    let z = 0
    for (let i = 0; i < n; i++) {
      const u = t[i], hy = y0 + vy * u - q * u * u
      if (hy >= edge) continue
      const hx = x0 + vx * u
      let r = 81
      for (let k = i * 3; k < i * 3 + 3; k++) if (has[k]) { const e = (px[k] - hx) ** 2 + (py[k] - hy) ** 2; if (e < r) r = e }
      z += (r < 0.5 ? Math.exp(-r / 0.045) : 0) - 0.3
    }
    if (z > best) { best = z; h = [x0, vx, y0, vy, q] }
  }
  if (!h) return none
  const [x0, vx, y0, vy, q] = h, ts: number[] = [], xs: number[] = [], ys: number[] = []
  let inside = 0
  for (let i = 0; i < n; i++) {
    const hy = y0 + vy * t[i] - q * t[i] * t[i], hx = x0 + vx * t[i]
    if (hy >= edge) continue
    inside++
    let r = 9, at = -1
    for (let k = i * 3; k < i * 3 + 3; k++) if (has[k]) { const e = Math.hypot(px[k] - hx, py[k] - hy); if (e < r) { r = e; at = k } }
    if (r < 0.4) { ts.push(t[i]); xs.push(px[at]); ys.push(py[at]) }
  }
  if (inside < 4 || ts.length < 4) return none
  const fx = fitPoly(ts, xs, ts.length > 7 ? 2 : 1), fy = fitPoly(ts, ys, ts.length > 5 ? 2 : 1)
  const sum = ts.reduce((s, u, i) => s + (val(fx, u) - xs[i]) ** 2 + (val(fy, u) - ys[i]) ** 2, 0)
  return [Math.sqrt(sum / ts.length), ts.length / inside]
}

// ---- a rally's contacts laid on the breaks --------------------------------------------------------------

export interface Prep { breaks: Break[]; off: Float64Array; share: Float64Array } // between break i and j: off[i * n + j]; NaN when not tried
const SPAN = 2.8 // seconds: the longest flight between two contacts

export function prepare(b: Ball, f: Frame, contacts: Contact[]): Prep {
  const t = contacts.map(c => c.t), c = breaks(ballPath(b, f), Math.max(0, Math.min(...t) - 1.2), Math.max(...t) + 3.8), n = c.length
  const off = new Float64Array(n * n).fill(NaN), share = new Float64Array(n * n)
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = c[j].at - c[i].at
    if (d > 0.1 && d < SPAN) [off[i * n + j], share[i * n + j]] = flight(b, c[i].at, c[j].at)
  }
  return { breaks: c, off, share }
}

// Volleyball's own rules. A set follows a touch of the same team: where the scout has none, one is put in (X),
// so that touch is not taken for the set. A set with no attack after it may have been sent over by a touch
// nobody scouted (Y, cheap to leave out).
export function withUnscouted(contacts: Contact[]): Contact[] {
  const out: Contact[] = []
  const last = () => out.findLast(c => c.skill !== 'B')
  for (const p of contacts) {
    const prev = last()
    if (prev?.skill === 'E' && prev.side !== p.side && p.skill !== 'B') out.push({ ...prev, skill: 'Y', t: prev.t + 1.3, code: '', hit: '', at: -1 })
    if (p.skill === 'E') {
      const before = last()
      if (!(before && before.side === p.side && 'RDF'.includes(before.skill))) out.push({ ...p, skill: 'X', t: p.t - 1.3, code: '', hit: '', at: -1 })
    }
    out.push(p)
  }
  return out
}

type Gauss = [usual: number, spread: number]
const BETWEEN: Record<string, Gauss> = { H: [1.4, 0.3], M: [1.08, 0.2], Q: [0.5, 0.15], T: [0.8, 0.25], U: [1, 0.2], O: [1.1, 0.4] } // seconds from the set to the hit
const like = (skill: string) => (skill === 'X' ? 'D' : skill === 'Y' ? 'F' : skill)
const UNSEEN = 3, cost = (skill: string) => (skill === 'Y' ? 1 : UNSEEN) // for a contact the ball's path does not show

function step(p: Contact, q: Contact, blocked: boolean): Gauss {
  const s = like(p.skill), t = like(q.skill)
  if (s === 'E' && t === 'A') return BETWEEN[q.hit] ?? BETWEEN.O
  if (s === 'S') return [1.25, 0.4]
  if ('RDF'.includes(s) && t === 'E') return [1.3, 0.4]
  if (s === 'A') return blocked || t !== 'D' ? [1.1, 0.7] : [0.6, 0.4]
  return [1.3, 0.6]
}

// Where an attack is made from the zone it is scouted in, metres from the net's middle as the camera sees it.
function zoneX(p: Contact): number | null {
  const z = p.code[9] ?? '', x = !z ? null : '475'.includes(z) ? -3.2 : '386'.includes(z) ? 0 : '291'.includes(z) ? 3.2 : null
  return x === null ? null : p.near ? x : -x
}

// How well a break looks like this contact.
function looks(p: Contact, c: Break): number {
  const s = like(p.skill), speed = Math.hypot(c.outX, c.outY)
  let z = Math.min(c.size, 14) / 7 - 1
  if (s === 'E') z += clamp(c.outY, -3, 4) / 2 - Math.max(c.inY, 0) / 3 - (c.outY < 0 && speed > 8 ? 4 : 0) - (c.y < 0.8 || c.y > 4.6 ? 4 : 0)
  else if (s === 'A') {
    z += Math.min(speed, 18) / 7 - 1 - Math.max(c.outY, 0) / 2 - (c.y < 1.5 || c.y > 5 ? 4 : 0)
    const k = zoneX(p)
    if (k !== null) z -= Math.min(0.5 * Math.max(Math.abs(c.x - k) - 1, 0) ** 2, 4)
  } else if (s === 'R' || s === 'D') z += clamp(c.outY, -4, 6) / 3 - Math.max(c.inY, 0) / 3
  else if (s === 'S') z += Math.min(speed, 15) / 10 - 1
  return z
}

export type Lags = Record<string, Gauss> // by skill: how long after the scout's time the contact is
interface Pair { set: Contact; attack: Contact; i: number; j: number; setMargin: number; hitMargin: number }
interface Lone { set: Contact; i: number; next: number; setMargin: number } // a set no attack followed; next: when the contact after it is
interface Solved { total: number; count: number; at: [skill: string, scout: number, found: number][]; pairs: Pair[]; lone: Lone[] }

export function solve(contacts: Contact[], prep: Prep, lags: Lags): Solved | null {
  const c = prep.breaks, N = c.length, ps = contacts.filter(p => p.skill !== 'B'), K = ps.length
  if (!N || !K) return null
  const cum = [0]
  for (const p of ps) cum.push(cum[cum.length - 1] + cost(p.skill))
  const blocked = ps.map(p => contacts[contacts.indexOf(p) + 1]?.skill === 'B')
  const E = ps.map(p => { const [mu, sd] = lags[p.skill]; return Float64Array.from(c, b => looks(p, b) - 0.5 * Math.min(((b.at - p.t - mu) / sd) ** 2, 16)) })
  const T = new Map<number, Float64Array>() // from contact k to l: T[k * K + l][i * N + j]
  for (let k = 0; k < K; k++) {
    let mu = 0, va = 0
    for (let g = 1; g <= 4 && k + g < K; g++) {
      const [m, s] = step(ps[k + g - 1], ps[k + g], blocked[k + g - 1])
      mu += m; va += s * s
      const w = new Float64Array(N * N), left = cum[k + g] - cum[k + 1]
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const at = i * N + j, d = c[j].at - c[i].at
        const fit = g > 1 ? -2 : Number.isNaN(prep.off[at]) ? -8 : -Math.min(prep.off[at] / 0.12, 6) - 3 * (1 - prep.share[at]) + 1
        w[at] = (d > 0.12 ? -0.5 * Math.min((d - mu) ** 2 / va, 40) + fit : -99) - left
      }
      T.set(k * K + k + g, w)
    }
  }
  const F = ps.map((_, k) => E[k].map(v => v - cum[k])), B = ps.map((_, k) => new Float64Array(N).fill(-(cum[K] - cum[k + 1])))
  for (let k = 0; k < K; k++) for (let g = 1; g <= 4 && k - g >= 0; g++) {
    const w = T.get((k - g) * K + k)!
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = F[k - g][i] + w[i * N + j] + E[k][j]; if (v > F[k][j]) F[k][j] = v }
  }
  for (let k = K - 1; k >= 0; k--) for (let g = 1; g <= 4 && k + g < K; g++) {
    const w = T.get(k * K + k + g)!
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const v = w[i * N + j] + E[k + g][j] + B[k + g][j]; if (v > B[k][i]) B[k][i] = v }
  }
  const M = ps.map((_, k) => F[k].map((v, i) => v + B[k][i]))
  const top = (v: Float64Array) => v.reduce((a, x, i) => (x > v[a] ? i : a), 0)
  // The best way that leaves contact k out.
  const without = (k: number) => {
    let best = -99
    for (let a = 0; a < k; a++) for (let b = k + 1; b < K; b++) {
      const w = T.get(a * K + b)
      if (w && b - a <= 4) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) best = Math.max(best, F[a][i] + w[i * N + j] + E[b][j] + B[b][j])
    }
    if (K > 1 && k === 0) best = Math.max(best, ...E[1].map((v, i) => v - cum[1] + B[1][i]))
    if (K > 1 && k === K - 1) best = Math.max(best, Math.max(...F[k - 1]) - cost(ps[k].skill))
    return best
  }
  const alone = (k: number) => {
    const i = top(M[k])
    let rest = without(k)
    for (let j = 0; j < N; j++) if (Math.abs(c[j].at - c[i].at) > 0.15) rest = Math.max(rest, M[k][j])
    return { i, margin: M[k][i] - rest }
  }
  const pairs: Pair[] = []
  const lone: Lone[] = []
  for (let k = 0; k < K; k++) {
    if (ps[k].skill !== 'E') continue
    if (ps[k + 1]?.skill !== 'A' || ps[k].side !== ps[k + 1].side) {
      const s = alone(k)
      lone.push({ set: ps[k], i: s.i, next: k + 1 < K ? c[top(M[k + 1])].at : c[s.i].at + 2, setMargin: s.margin })
      continue
    }
    const w = T.get(k * K + k + 1)!
    let best = -Infinity, i = 0, j = 0
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const v = F[k][a] + w[a * N + b] + E[k + 1][b] + B[k + 1][b]; if (v > best) { best = v; i = a; j = b } }
    const s = alone(k), h = alone(k + 1)
    pairs.push({ set: ps[k], attack: ps[k + 1], i, j, setMargin: s.i === i ? s.margin : -1, hitMargin: h.i === j ? h.margin : -1 })
  }
  return { total: Math.max(...M.map(m => Math.max(...m))), count: K, at: ps.map((p, k) => [p.skill, p.t, c[top(M[k])].at]), pairs, lone }
}

// How long after the scout's times this match's contacts are: one delay for all of them first, then each kind its own.
const SKILLS = [...'SREADFXY']
export function fitLags(rallies: { contacts: Contact[]; prep: Prep }[]): Lags {
  const same = (mu: number): Lags => Object.fromEntries(SKILLS.map(s => [s, [mu, 1] as Gauss]))
  let best = -Infinity, lags = same(0)
  for (let step = -3; step < 17; step++) {
    const l = same(step * 0.2)
    let v = 0
    for (const r of rallies) { const o = solve(r.contacts, r.prep, l); if (o?.pairs.length) v += o.total / o.count }
    if (v > best) { best = v; lags = l }
  }
  for (let round = 0; round < 3; round++) {
    const off: Record<string, number[]> = {}
    for (const r of rallies) { const o = solve(r.contacts, r.prep, lags); if (o?.pairs.length) for (const [s, t, f] of o.at) (off[s] ??= []).push(f - t) }
    for (const [s, v] of Object.entries(off)) {
      if (v.length <= 7 || s === 'X' || s === 'Y') continue
      const mu = median(v)
      lags[s] = [mu, clamp(1.6 * median(v.map(x => Math.abs(x - mu))), 0.4, 1.2)]
    }
    lags.X = [lags.E[0], 1]; lags.Y = [lags.E[0], 1]
  }
  return lags
}

// ---- the set's moment, from the flights round it -----------------------------------------------------------

interface Arc { x: Poly; y: Poly; from: number; on: number; share: number }

// The parabola most of the detections from frame f0 to f1 lie on, passing near (t, x, y).
function arcThrough(b: Ball, f0: number, f1: number, near: { t: number; x: number; y: number; within: number }): Arc | null {
  const a = Math.max(f0, 0), n = Math.min(f1, b.n - 1) - a + 1
  if (n < 4) return null
  const from = a / FPS, edge = b.top - 0.15
  const pts: [number, number, number][] = [], has = new Uint8Array(n * 3)
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const k = (a + i) * 3 + c; if (b.c[k] > 0.1 && b.y[k] < edge) { has[i * 3 + c] = 1; pts.push([i / FPS, b.x[k], b.y[k]]) } }
  if (pts.length < 4) return null
  const u = near.t - from
  let best = -Infinity, h: { x: Poly; y: Poly } | null = null
  for (const q of FALLS) for (const [t1, x1, y1] of pts) for (const [t2, x2, y2] of pts) {
    const d = t2 - t1
    if (d <= 0.09) continue
    const vx = (x2 - x1) / d, vy = (y2 - y1) / d + q * (t1 + t2)
    if (Math.hypot(vx, vy) >= 14) continue
    const px: Poly = [0, vx, x1 - vx * t1], py: Poly = [-q, vy, y1 - vy * t1 + q * t1 * t1]
    if (Math.hypot(val(px, u) - near.x, val(py, u) - near.y) >= near.within) continue
    let z = 0
    for (let i = 0; i < n; i++) {
      const hx = val(px, i / FPS), hy = val(py, i / FPS)
      let r = 81
      for (let c = 0; c < 3; c++) if (has[i * 3 + c]) { const k = (a + i) * 3 + c, e = (b.x[k] - hx) ** 2 + (b.y[k] - hy) ** 2; if (e < r) r = e }
      if (r < 0.25) z += Math.exp(-r / 0.02)
    }
    if (z > best) { best = z; h = { x: px, y: py } }
  }
  if (!h) return null
  const ts: number[] = [], xs: number[] = [], ys: number[] = [], q = -h.y[0]
  let inside = 0
  for (let i = 0; i < n; i++) {
    const t = i / FPS, hx = val(h.x, t), hy = val(h.y, t)
    if (hy < edge) inside++
    let r = 9, at = -1
    for (let c = 0; c < 3; c++) if (has[i * 3 + c]) { const k = (a + i) * 3 + c, e = Math.hypot(b.x[k] - hx, b.y[k] - hy); if (e < r) { r = e; at = k } }
    if (r < 0.2) { ts.push(t); xs.push(b.x[at]); ys.push(b.y[at] + q * t * t) }
  }
  if (ts.length < 4) return null
  const x = fitPoly(ts, xs, 1), y = fitPoly(ts, ys, 1) // gravity stays as found: few frames
  return { x, y: [-q, y[1], y[2]], from, on: ts.length, share: ts.length / Math.max(1, inside) }
}

// The set's moment where the ball's flight in and its flight out meet; as it was when they don't. This does
// not need the ball to be seen in the hands.
export function setMoment(b: Ball, set: number, hit: number, x: number, y: number): number {
  let best = Infinity, at = set, apart = Infinity
  const f = set * FPS
  const outs = [1, 3].map(tail => arcThrough(b, Math.round(f + tail), Math.round(Math.min(f + tail + 14, hit * FPS - 2)), { t: set, x, y, within: 2 }))
  for (const lead of [2, 5, 8]) { // the time found may be late: leave some of what is before it out of the flight in
    const A = arcThrough(b, Math.round(Math.max(f - lead - 14, 2)), Math.round(f - lead), { t: set, x, y, within: 2.5 })
    if (!A || A.share < 0.5) continue
    for (const B of outs) {
      if (!B || B.share < 0.5) continue
      const n = Math.ceil(0.55 * FPS * 4)
      let k = 0, gap = Infinity
      const time = (i: number) => set - 0.4 + i / FPS / 4
      for (let i = 0; i < n; i++) {
        const t = time(i), g = Math.hypot(val(A.x, t - A.from) - val(B.x, t - B.from), val(A.y, t - A.from) - val(B.y, t - B.from))
        if (g < gap) { gap = g; k = i }
      }
      const t = time(k), slope = (p: Arc) => 2 * p.y[0] * (t - p.from) + p.y[1]
      if (k === 0 || k === n - 1 || slope(B) - slope(A) < 1) continue
      const z = gap + 0.02 * (12 - Math.min(A.on, 12)) + 0.02 * (12 - Math.min(B.on, 12))
      if (z < best) { best = z; at = t; apart = gap }
    }
  }
  return apart < 0.45 ? at : set
}

// ---- the hit: where the ball leaves the set's arc -------------------------------------------------------------

const FLIES: Record<string, Gauss> = { H: [1.5, 0.3], M: [1.08, 0.2], Q: [0.5, 0.15], T: [0.8, 0.25], U: [1, 0.2], O: [1.1, 0.4] }
const LOOK: Record<string, [number, number]> = { H: [0.8, 2.4], M: [0.6, 1.6], Q: [0.2, 1], U: [0.5, 1.6], O: [0.2, 2], T: [0.4, 1.4] }
const OFF = 0.07 // metres: how far off its arc a detection usually is

// The same tries each time, so a match read twice says the same.
function dice(seed: number) {
  let a = seed
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function hitMoment(b: Ball, set: number, kind: string): { at: number; x: number; y: number; sure: boolean } | null {
  const [lo, hi] = LOOK[kind] ?? LOOK.O, [mu, sd] = FLIES[kind] ?? FLIES.O
  const f0 = Math.ceil(set * FPS + 0.7), f1 = Math.min(Math.trunc((set + hi) * FPS), b.n - 9), n = f1 + 8 - f0
  const h0 = Math.ceil((set + lo) * FPS)
  if (h0 >= f1) return null
  const time = (i: number) => (f0 + i) / FPS - set
  const tt: number[] = [], xx: number[] = [], yy: number[] = [], w: number[] = [], upto: number[] = [] // every detection in time's order; upto[i]: how many by frame i
  const seen = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    for (let k = (f0 + i) * 3; k < (f0 + i) * 3 + 3; k++) if (b.c[k] > 0.1) { seen[i] = 1; tt.push(time(i)); xx.push(b.x[k]); yy.push(b.y[k]); w.push(b.c[k]) }
    upto.push(tt.length)
  }
  const roll = dice(1), rows: { h: number; q: number; x: number; y: number }[] = []
  let last: [Poly, Poly] | null = null
  for (let h = h0; h < f1; h++) {
    const prior = -0.5 * Math.min(((h / FPS - set - mu) / sd) ** 2, 12), m = h >= f0 ? upto[h - f0] : 0
    if (h - f0 + 1 < 4 || m < 4) { rows.push({ h, q: -30 + prior, x: NaN, y: NaN }); last = null; continue }
    // arcs to try: through three detections early, middle and late in the flight, then fitted again to what lies on them
    const tries: [Poly, Poly][] = last ? [last] : []
    for (let k = 0; k < 60; k++) {
      const [i, j, l] = [Math.floor(roll() * m), Math.floor(roll() * m), Math.floor(roll() * m)].sort((p, q) => p - q)
      if (tt[j] - tt[i] < 0.06 || tt[l] - tt[j] < 0.06) continue
      const y = fitPoly([tt[i], tt[j], tt[l]], [yy[i], yy[j], yy[l]], 2)
      if (y[0] > -8 && y[0] < -2.2) tries.push([fitPoly([tt[i], tt[l]], [xx[i], xx[l]], 1), y])
    }
    let top = -99, arc: [Poly, Poly] | null = null
    for (let [px, py] of tries) {
      for (let round = 0; round < 2; round++) {
        const a: number[] = [], x: number[] = [], y: number[] = [], k: number[] = []
        for (let i = 0; i < m; i++) if (Math.hypot(val(px, tt[i]) - xx[i], val(py, tt[i]) - yy[i]) < 3 * OFF) { a.push(tt[i]); x.push(xx[i]); y.push(yy[i]); k.push(w[i]) }
        if (a.length < 4 || a[a.length - 1] - a[0] < 0.1) break
        px = fitPoly(a, x, a.length > 7 ? 2 : 1, k); py = fitPoly(a, y, 2, k)
      }
      let r = 0
      for (let i = 0; i < m; i++) r += w[i] * Math.exp(-((val(px, tt[i]) - xx[i]) ** 2 + (val(py, tt[i]) - yy[i]) ** 2) / (2 * (1.5 * OFF) ** 2))
      if (r > top) { top = r; arc = [px, py] }
    }
    last = arc
    if (!arc) { rows.push({ h, q: -30 + prior, x: NaN, y: NaN }); continue }
    const [px, py] = arc
    let z = 0
    for (let i = Math.max(0, h - f0 - 13); i < n && f0 + i <= h + 7; i++) {
      const hx = val(px, time(i)), hy = val(py, time(i)), after = f0 + i - h
      let r = 9
      for (let k = (f0 + i) * 3; k < (f0 + i) * 3 + 3; k++) if (b.c[k] > 0.1) r = Math.min(r, Math.hypot(b.x[k] - hx, b.y[k] - hy))
      if (after <= 0) z += r < 3 * OFF ? 1 - (r / OFF) ** 2 / 9 * 1.5 : seen[i] ? -1.1 : -0.5
      else z += r < 0.06 + 0.05 * after ? -1 : seen[i] ? 0.7 : 0.15 // the further on, the further off a hit ball must be
    }
    const at = h / FPS - set
    rows.push({ h, q: z + prior, x: val(px, at), y: val(py, at) })
  }
  const best = rows.reduce((p, r) => (r.q > p.q ? r : p))
  const next = Math.max(-9, ...rows.filter(r => Math.abs(r.h - best.h) / FPS > 0.1).map(r => r.q))
  return Number.isNaN(best.x) ? null : { at: (best.h + 0.5) / FPS, x: best.x, y: best.y, sure: best.q - (rows.some(r => Math.abs(r.h - best.h) / FPS > 0.1) ? next : -9) > SURE }
}

// ---- a match ---------------------------------------------------------------------------------------------------

export interface ReadRally { contacts: Contact[]; ball: Ball; prep: Prep; from: number; path?: ReturnType<typeof ballPath> } // contacts' times and the ball's frames counted from frame `from`

// A rally's detections, made ready: the slow part, the same whatever the match's delays turn out to be.
export function readRally(r: TempoRally, places: Float32Array, from: number, f: Frame): ReadRally {
  const start = from / FPS, contacts = r.contacts.map(c => ({ ...c, t: c.t - start })), ball = ballOf(places, f)
  return { contacts: withUnscouted(contacts), ball, prep: prepare(ball, f, contacts), from }
}

export interface Measured { set: number; attack: number; setPlay: number; attackPlay: number; x: number; near: boolean; sure: boolean; setSure: boolean; setAt: Pt; hitAt: Pt | null; flight?: Depth | null } // flight: far side, how far off the net by the ball's flight; plays: Contact.at; attackPlay -1: a set no attack followed
// How far off the net the ball's flights in and out put a set (setFlight.ts). set, hit: seconds in the rally.
function depthOf(r: ReadRally, f: Frame, corners: CourtFit['corners'], near: boolean, set: number, hit: number, code: string): Depth | null {
  const { ball } = r, path = (r.path ??= ballPath(ball, f))
  const seen = (from: number, to: number): Seen[] => {
    const out: Seen[] = []
    for (let i = Math.max(0, from); i <= to && i < ball.n; i++) {
      const own = [0, 1, 2].some(c => ball.c[i * 3 + c] >= GO_ON && Math.hypot(ball.x[i * 3 + c] - path.x[i], ball.y[i * 3 + c] - path.y[i]) < 0.01) // detected there, not filled in
      if (own) out.push({ t: i / FPS - set, x: f.cx + path.x[i] * f.mm, y: f.cy - path.y[i] * f.mm })
    }
    return out
  }
  const at = set * FPS
  return flightDepth(corners, near, seen(Math.ceil(at + 1.5), Math.floor(hit * FPS - 1.5)), seen(Math.ceil(at - 50), Math.floor(at - 2)), hit - set, !'234'.includes(code[9] || '~'))
}

export function measure(rallies: ReadRally[], f: Frame, corners?: CourtFit['corners']): Measured[] {
  const lags = fitLags(rallies)
  return rallies.flatMap(r => {
    const o = solve(r.contacts, r.prep, lags)
    return [...(o?.pairs ?? []).map(p => {
    const s = r.prep.breaks[p.i], a = r.prep.breaks[p.j], start = r.from / FPS
    const set = setMoment(r.ball, s.at, a.at, s.x, s.y), hit = hitMoment(r.ball, set, p.attack.hit)
    return {
      set: start + set, attack: start + (hit?.at ?? a.at), setPlay: p.set.at, attackPlay: p.attack.at, x: s.x, near: p.set.near,
      sure: p.setMargin > SURE && !!hit?.sure, setSure: p.setMargin > SURE, setAt: inPicture(f, s.x, s.y), hitAt: hit ? inPicture(f, hit.x, hit.y) : null,
      ...(corners && !p.set.near && p.setMargin > SURE ? { flight: depthOf(r, f, corners, false, set, hit?.at ?? a.at, p.attack.code) } : {}),
    }
  }), ...(o?.lone ?? []).filter(p => p.set.at >= 0).map(p => {
    const s = r.prep.breaks[p.i], set = r.from / FPS + setMoment(r.ball, s.at, Math.max(p.next, s.at + 0.6), s.x, s.y), sure = p.setMargin > SURE
    return { set, attack: set, setPlay: p.set.at, attackPlay: -1, x: s.x, near: p.set.near, sure, setSure: sure, setAt: inPicture(f, s.x, s.y), hitAt: null }
  })]
  })
}

const spotOf = (dvw: Pick<ParsedDVW, 'plays'>, o: Measured): SetSpot => {
  const e = dvw.plays[o.setPlay]
  return { setFp: e.fingerprint, setNum: e.setNum, score: e.score, side: e.side, setter: e.jersey, set: o.set, along: clamp(NET / 2 + (o.near ? o.x : -o.x), 0, NET), sure: o.sure, setSure: o.setSure, near: o.near, setAt: o.setAt, ...(o.flight ? { flight: o.flight } : {}) }
}
export const loneSets = (dvw: Pick<ParsedDVW, 'plays'>, found: Measured[]): SetSpot[] => found.filter(o => o.attackPlay < 0).map(o => spotOf(dvw, o))
export function tempoRows(dvw: Pick<ParsedDVW, 'plays'>, found: Measured[]): TempoRow[] {
  return found.filter(o => o.attackPlay >= 0).map(o => {
    const e = dvw.plays[o.setPlay], a = dvw.plays[o.attackPlay]
    return {
      ...spotOf(dvw, o), fp: a.fingerprint, setId: e.id, attackId: a.id, setNum: a.setNum, score: a.score, hitter: a.jersey,
      hit: a.code[4] ?? 'O', combo: /^[^~]{2}$/.test(a.code.slice(6, 8)) ? a.code.slice(6, 8) : '', attack: o.attack, hitAt: o.hitAt,
    }
  })
}

// ---- the report ---------------------------------------------------------------------------------------------------

export interface TempoLine { key: string; kind: string; combo: string | null; rows: TempoRow[]; mid: number; from: number; to: number; along: number } // seconds: the middle one, and what the middle half lie between
const KINDS = ['Q', 'T', 'U', 'M', 'H', 'O'] // the quickest first
const share = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b), k = (s.length - 1) * q, i = Math.floor(k); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (k - i) }

// The sets by who made them, those with the most first; the players who only now and then set (under a fifth of
// the sets) are one group, jersey null.
export function tempoSetters(rows: TempoRow[]): { jersey: number | null; rows: TempoRow[] }[] {
  const by = [...new Set(rows.map(r => r.setter))].map(jersey => ({ jersey: jersey as number | null, rows: rows.filter(r => r.setter === jersey) })).sort((a, b) => b.rows.length - a.rows.length)
  const main = by.filter(s => s.rows.length >= rows.length / 5), rest = by.slice(main.length).flatMap(s => s.rows)
  return rest.length ? [...main, { jersey: null, rows: rest }] : main
}

// A setter's sets by kind of attack, and under it by combination where there is more than one. Only the sure ones.
export function tempoLines(rows: TempoRow[]): TempoLine[] {
  const line = (kind: string, combo: string | null, list: TempoRow[]): TempoLine => {
    const s = list.map(seconds)
    return { key: `${kind}|${combo ?? ''}|${combo === null}`, kind, combo, rows: list, mid: median(s), from: share(s, 0.25), to: share(s, 0.75), along: median(list.map(r => r.along)) }
  }
  return KINDS.flatMap(kind => {
    const list = rows.filter(r => r.hit === kind)
    if (!list.length) return []
    const combos = [...new Set(list.map(r => r.combo))].map(c => line(kind, c, list.filter(r => r.combo === c))).sort((p, q) => q.rows.length - p.rows.length)
    return [line(kind, null, list), ...(combos.length > 1 || combos[0].combo ? combos : [])]
  })
}
