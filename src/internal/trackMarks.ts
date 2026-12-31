// The circles that follow the three passers and the three at the net (レセプション位置・ブロック位置の印):
// where they are at a moment, and how they are drawn. The player and the export both draw them here, so a
// written video looks like the screen.
import { homography, project, shownAbove } from '../shared/courtGeometry.ts'
import { NET_TOP_Z } from '../shared/court.ts'
import type { CourtFit } from '../shared/court'
import type { PackInfo } from '../shared/pack'
import type { ParsedDVW } from '../shared/types'
import { defendersAtNet, follow, NET, standsAt, stepAt, TRACK_AFTER as BLOCK_AFTER, TRACK_BEFORE as BLOCK_BEFORE, type BlockRead, type BlockTarget, type Followed } from './blockSpots.ts'
import { blockPlay, gapLight, movedAt, type BlockPlay } from './blockGap.ts'
import { headPhotoOf, PHOTO_GAP, PHOTO_RADIUS, type HeadPhotoRef, type PhotoSize } from './headPhoto.ts'
import { COURT_W, HALF_L, SLOTS, spotAt, swapping, trackAfter, TRACK_BEFORE, type Paths, type ReceptionTrack, type ServeTarget, type Slot, type Spot, type Three } from './receptionSpots.ts'
import type { BlockView } from './useBlockSpots.ts'
import type { ReceptionView } from './useReceptionSpots.ts'

export const SLOT_COLORS: Record<Slot, string> = { F: '#DC2626', L: '#0891B2', B: '#D97706' }
const BLOCK_COLORS = ['#2FC4FF', '#FFD21F', '#FF5CA8'] // from the camera's left
export const RADIUS = 0.55 // metres, a passer's circle
const BLOCK_RADIUS = 0.45 // metres
const CROUCHED = 1.7 // metres a waiting passer stands, where no box says
const JUMP_SHOWN = 0.3 // seconds before the block's frame the jumpers are picked out
const FONT = '"Segoe UI", "Yu Gothic UI", "Helvetica Neue", "Hiragino Sans", sans-serif'

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type Pt = readonly [number, number]
interface Size { w: number; h: number }
export type PhotoLookup = (r: HeadPhotoRef) => CanvasImageSource & { width: number; height: number } | null

// Lines, letters and photos are sized for a picture 540 high and grow with it.
export const markUnit = (size: Size) => size.h / 540

// ---- which play's marks are up at a moment

type Window = { from: number; to: number }
export const receptionWindow = (k: ServeTarget, view: Pick<ReceptionView, 'follow'>): Window => ({ from: k.at - TRACK_BEFORE, to: k.at + trackAfter(view.follow && k.earlyScout) })
export const blockWindow = (k: BlockTarget): Window => ({ from: k.time - BLOCK_BEFORE, to: k.time + BLOCK_AFTER })
const within = (w: Window, time: number) => time > w.from && time < w.to

export const receptionOn = (targets: ServeTarget[], view: ReceptionView, time: number): ServeTarget | undefined =>
  view.marks ? targets.find(k => within(receptionWindow(k, view), time)) : undefined
// The closest, where two attacks' windows overlap.
export const blockOn = (targets: BlockTarget[], view: BlockView, time: number): BlockTarget | undefined =>
  view.marks ? targets.filter(k => within(blockWindow(k), time)).sort((p, q) => Math.abs(p.time - time) - Math.abs(q.time - time))[0] : undefined

// ---- the picture

function shape(ctx: Ctx, points: Pt[], close = true): void {
  ctx.beginPath()
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (close) ctx.closePath()
}

function stroke(ctx: Ctx, color: string, width: number, o: { alpha?: number; dash?: number[] } = {}): void {
  ctx.save()
  ctx.globalAlpha *= o.alpha ?? 1
  ctx.setLineDash(o.dash ?? [])
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
  ctx.restore()
}

function fill(ctx: Ctx, color: string | CanvasGradient, alpha = 1): void {
  if (!alpha) return
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function label(ctx: Ctx, text: string, x: number, y: number, px: number, u: number): void {
  if (!text) return
  ctx.save()
  ctx.font = `700 ${px * u}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3 * u
  ctx.strokeStyle = '#000'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = '#FFF'
  ctx.fillText(text, x, y)
  ctx.restore()
}

// Two people joined on the floor, with the metres between them.
function link(ctx: Ctx, a: Pt, b: Pt, text: string, u: number, dash?: number[]): void {
  shape(ctx, [a, b], false)
  stroke(ctx, '#000', 5 * u, { alpha: 0.45 })
  stroke(ctx, '#FFF', 2.5 * u, { dash })
  label(ctx, text, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 7 * u, 14, u)
}

function headPhoto(ctx: Ctx, img: NonNullable<ReturnType<PhotoLookup>>, size: PhotoSize, x: number, top: number, color: string, u: number): void {
  const r = PHOTO_RADIUS[size] * u, cy = top - PHOTO_GAP * u - r
  ctx.beginPath()
  ctx.arc(x, cy, r + 3 * u, 0, Math.PI * 2)
  fill(ctx, color)
  stroke(ctx, '#FFF', 2 * u)
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, cy, r, 0, Math.PI * 2)
  ctx.clip()
  // Fills the round frame; a tall photo keeps its top, where the face is.
  const k = Math.max((2 * r) / img.width, (2 * r) / img.height)
  ctx.drawImage(img, x - (img.width * k) / 2, cy - r, img.width * k, img.height * k)
  ctx.restore()
}
// Where a label goes above the mark: over the photo when there is one, else over the triangle.
const labelAbove = (top: number, photo: boolean, size: PhotoSize, triangle: number, u: number) => (photo ? top - (PHOTO_GAP + 2 * PHOTO_RADIUS[size] + 6) * u : top - triangle * u)

const circle = (at: (dx: number, dy: number) => Pt, radius: number): Pt[] =>
  Array.from({ length: 32 }, (_, i) => at(radius * Math.cos((i * Math.PI) / 16), radius * Math.sin((i * Math.PI) / 16)))

// Room round where people stand, for all that is drawn on one: the circle, the mark over the head and the label.
export interface MarkBox { left: number; top: number; right: number; bottom: number }
interface Standing { x: number; low: number; top: number; half: number } // half: the circle's half width
function boxOf(people: Standing[], dvw: ParsedDVW, view: Pick<ReceptionView, 'label' | 'head' | 'headKind' | 'photoSize'>, u: number): MarkBox {
  const letters = view.label === 'name' ? 5 + Math.max(0, ...Object.values(dvw.players).map(p => p.lastName.length)) : 4 // with the number, a space and a ?
  const photo = view.head && view.headKind === 'photo' ? PHOTO_RADIUS[view.photoSize] : 0
  const side = Math.max((15 * letters) / 2 + 4, photo + 6) * u // a letter is at most as wide as it is high
  const over = (photo ? PHOTO_GAP + 2 * photo + 30 : view.head ? 48 : 30) * u // the line between two people has its metres above it
  return {
    left: Math.min(...people.map(p => p.x - Math.max(side, p.half + 6 * u))), right: Math.max(...people.map(p => p.x + Math.max(side, p.half + 6 * u))),
    top: Math.min(...people.map(p => p.top)) - over, bottom: Math.max(...people.map(p => p.low)) + 26 * u,
  }
}
export const joinBoxes = (a: MarkBox | null, b: MarkBox | null): MarkBox | null =>
  (a && b ? { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) } : a ?? b)
const standing = (ring: Pt[], x: number, top: number): Standing => {
  const ys = ring.map(p => p[1])
  return { x, low: Math.max(...ys), top: Math.min(top, ...ys), half: Math.max(...ring.map(p => Math.abs(p[0] - x))) }
}

// ---- the passers

// One serve's three, ready to be placed at any moment. track: null while they stand still.
export interface ReceptionScene { k: ServeTarget; court: CourtFit; stood: Three; moving: { paths: Paths; track: ReceptionTrack } | null; fixed: boolean }

export const receptionPlaces = (s: ReceptionScene, time: number): Record<Slot, Spot> =>
  Object.fromEntries(SLOTS.map(x => [x, s.moving ? spotAt(s.moving.paths[x], s.moving.track, time) : s.stood[x]])) as Record<Slot, Spot>

// The receiving team's own metres onto the picture.
export function receptionFloor(court: CourtFit, near: boolean, size: Size): (p: Spot) => Pt {
  const h = homography(court.corners)
  return p => {
    const u = p.x / COURT_W, v = p.d / (2 * HALF_L)
    const q = project(h, near ? u : 1 - u, near ? 0.5 + v : 0.5 - v)
    return [q.x * size.w, q.y * size.h]
  }
}
export const receptionRing = (floor: (p: Spot) => Pt, p: Spot, radius: number): Pt[] => circle((dx, dy) => floor({ x: p.x + dx, d: p.d + dy }), radius)

// The libero: the one the scout says is on (one of two told by who played the balls; receptionSpots liberoOn).
const jerseyOf = (k: ServeTarget, s: Slot) => (s === 'L' ? k.libero : k.outsides.find(o => o.front === (s === 'F'))?.jersey)

const receptionPhoto = (s: ReceptionScene, slot: Slot, dvw: ParsedDVW, view: ReceptionView, packs: PackInfo[]) =>
  (view.head && view.headKind === 'photo' ? headPhotoOf(packs, dvw, s.k.side, jerseyOf(s.k, slot)) : null)
export const receptionPhotos = (s: ReceptionScene, dvw: ParsedDVW, view: ReceptionView, packs: PackInfo[]): HeadPhotoRef[] =>
  SLOTS.flatMap(x => receptionPhoto(s, x, dvw, view, packs) ?? [])

const metreAt = (floor: (p: Spot) => Pt, p: Spot) => { const a = floor({ x: p.x - 0.5, d: p.d }), b = floor({ x: p.x + 0.5, d: p.d }); return Math.hypot(b[0] - a[0], b[1] - a[1]) }
const TALLEST = 2.4 // metres a box is taken for at most

export function receptionBox(size: Size, s: ReceptionScene, time: number, dvw: ParsedDVW, view: ReceptionView): MarkBox {
  const at = receptionPlaces(s, time), floor = receptionFloor(s.court, s.k.near, size)
  return boxOf(SLOTS.map(x => {
    const [cx, cy] = floor(at[x])
    return standing(receptionRing(floor, at[x], 0.8), cx, view.head ? cy - TALLEST * metreAt(floor, at[x]) : cy)
  }), dvw, view, markUnit(size))
}

export function drawReception(ctx: Ctx, size: Size, s: ReceptionScene, time: number, dvw: ParsedDVW, view: ReceptionView, packs: PackInfo[], photos: PhotoLookup): void {
  const { k, stood } = s, u = markUnit(size)
  const at = receptionPlaces(s, time), floor = receptionFloor(s.court, k.near, size)
  const unsure = !s.fixed && swapping(stood) // one put right by hand is sure
  const dash = [9 * u, 7 * u]
  // How tall each stands, in metres of floor at their feet, from their box at the serve: a guess has none, and
  // takes the others'. The mark goes that far above wherever their feet are now.
  const metre = (p: Spot) => metreAt(floor, p)
  const own = (x: Slot) => (stood[x].guess ? null : Math.min(TALLEST, Math.max(1.2, ((stood[x].box[3] - stood[x].box[1]) * size.h) / metre(stood[x]))))
  const others = SLOTS.map(own).filter(h => h !== null).sort((p, q) => p - q)
  const usual = others[others.length >> 1] ?? CROUCHED
  const linked = view.shape === 'link'
  const radius = linked ? 0.35 : view.shape === 'glow' ? 0.8 : RADIUS
  if (linked) {
    const across = [...SLOTS].sort((p, q) => at[p].x - at[q].x)
    across.slice(1).forEach((x, i) => {
      const p = at[across[i]], q = at[x], guess = stood[x].guess || stood[across[i]].guess
      link(ctx, floor(p), floor(q), `${Math.hypot(p.x - q.x, p.d - q.d).toFixed(1)}m${guess ? '?' : ''}`, u, guess ? dash : undefined)
    })
  }
  for (const x of SLOTS) {
    const color = SLOT_COLORS[x], outer = receptionRing(floor, at[x], radius)
    const guess = stood[x].guess || (unsure && x !== 'F') // the libero and the back outside, when they stand so close they may be taken for each other
    const [cx, cy] = floor(at[x]), low = Math.max(...outer.map(p => p[1]))
    const top = cy - (own(x) ?? usual) * metre(at[x])
    if (view.shape === 'glow') {
      // Round in its own frame, then laid on the floor: as wide and as high as the circle is there.
      const xs = outer.map(p => p[0]), ys = outer.map(p => p[1])
      const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys)
      const g = ctx.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, 0.5)
      g.addColorStop(0, 'rgba(255,255,255,0.85)')
      g.addColorStop(0.45, `${color}99`)
      g.addColorStop(1, `${color}00`)
      ctx.save()
      shape(ctx, outer)
      ctx.clip()
      ctx.translate(l, t)
      ctx.scale(r - l, low - t)
      ctx.globalAlpha *= guess ? 0.55 : 1
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 1, 1)
      ctx.restore()
    }
    if (view.shape !== 'none') {
      // A guess: a broken ring, white under it so it shows on any floor, and a ? by the label.
      shape(ctx, outer)
      if (guess || view.shape === 'ring') stroke(ctx, guess ? '#FFF' : '#000', (guess ? 5 : 7) * u, { alpha: guess ? 1 : 0.45 })
      if (guess || view.shape !== 'glow') {
        fill(ctx, color, view.shape === 'ring' || view.shape === 'glow' ? 0 : guess ? 0.15 : 0.3)
        stroke(ctx, color, (guess ? 5 : view.shape === 'ring' ? 4 : 3) * u, { dash: guess ? dash : undefined })
      }
      if (view.shape === 'disc') { ctx.beginPath(); ctx.arc(cx, cy, 3 * u, 0, Math.PI * 2); fill(ctx, '#FFF') }
    }
    const ref = guess ? null : receptionPhoto(s, x, dvw, view, packs), img = ref && photos(ref)
    if (img) headPhoto(ctx, img, view.photoSize, cx, top, color, u)
    else if (view.head) {
      shape(ctx, [[cx - 10 * u, top - 22 * u], [cx + 10 * u, top - 22 * u], [cx, top - 7 * u]])
      ctx.lineJoin = 'round'
      stroke(ctx, '#FFF', (guess ? 5 : 4) * u)
      fill(ctx, color, guess ? 0.25 : 1)
      if (guess) stroke(ctx, color, 3 * u, { dash: [5 * u, 4 * u] })
    }
    // Above the head's mark when there is one, else under the feet.
    const jersey = jerseyOf(k, x), who = jersey === undefined ? undefined : Object.values(dvw.players).find(p => p.side === k.side && p.jersey === jersey)
    const text = view.label === 'none' ? '' : view.label === 'name' && who ? `${who.jersey} ${who.lastName}` : x === 'L' ? 'L' : String(jersey ?? '')
    label(ctx, `${text}${guess ? '?' : ''}`, cx, view.head ? labelAbove(top, !!img, view.photoSize, 27, u) : low + 16 * u, 15, u)
  }
}

// ---- the three at the net

export interface BlockScene { k: BlockTarget; court: CourtFit; read: BlockRead; three: Followed[]; play: BlockPlay }
export const blockScene = (k: BlockTarget, court: CourtFit, read: BlockRead): BlockScene => {
  const three = follow(k, read.track, read.row)
  return { k, court, read, three, play: blockPlay(three, read.track, read.row, defendersAtNet(k, read.track)) }
}

const defenders = (k: BlockTarget) => (k.side === '*' ? 'a' : '*') // the side not attacking
const blockPhoto = (s: BlockScene, jersey: number | undefined, dvw: ParsedDVW, view: BlockView, packs: PackInfo[]) =>
  (view.head && view.headKind === 'photo' ? headPhotoOf(packs, dvw, defenders(s.k), jersey) : null)
export const blockPhotos = (s: BlockScene, dvw: ParsedDVW, view: BlockView, packs: PackInfo[]): HeadPhotoRef[] =>
  s.three.flatMap(x => blockPhoto(s, x.jersey, dvw, view, packs) ?? [])

const blockFloor = (s: BlockScene, size: Size) => {
  const h = homography(s.court.corners), side = s.k.near ? 1 : -1
  return (across: number, off: number): Pt => { const q = project(h, across / NET, 0.5 + (side * off) / 18); return [q.x * size.w, q.y * size.h] }
}

// Off the net where the arrows run: on the line the circles stay at (standsAt).
const ARROW_OFF = 0.5
const GAP_COLOR = '#FF4D2E', GAP_OVER = 0.6 // metres the light rises over the net
const SHOULDER = 0.25 // metres from the middle of a body to its side
// The open part of the net: its two ends on the floor and as high as the light goes (left bottom, right bottom, right top, left top).
const gapWall = (s: BlockScene, size: Size, g: { from: number; to: number }): Pt[] => {
  const a = (g.from + SHOULDER) / NET, b = (g.to - SHOULDER) / NET, z = NET_TOP_Z + GAP_OVER
  return ([[a, 0], [b, 0], [b, z], [a, z]] as const).map(([u, up]) => { const p = shownAbove(s.court.corners, size.w, size.h, u, 0.5, up); return [p.x * size.w, p.y * size.h] })
}

// Where the open part and the arrows are drawn at a moment.
function playBox(size: Size, s: BlockScene, time: number): MarkBox | null {
  const u = markUnit(size), floor = blockFloor(s, size), points: Pt[] = []
  if (gapLight(s.play, time)) for (const g of s.play.gaps) points.push(...gapWall(s, size, g))
  if (movedAt(s.play, time)) for (const m of s.play.moves) points.push(floor(m.from, ARROW_OFF), floor(m.to, ARROW_OFF))
  if (!points.length) return null
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  return { left: Math.min(...xs) - 50 * u, right: Math.max(...xs) + 50 * u, top: Math.min(...ys) - 40 * u, bottom: Math.max(...ys) + 16 * u }
}

function drawGaps(ctx: Ctx, size: Size, s: BlockScene, time: number): void {
  const light = gapLight(s.play, time), u = markUnit(size)
  if (!light) return
  for (const g of s.play.gaps) {
    const [lb, rb, rt, lt] = gapWall(s, size, g)
    ctx.save()
    ctx.globalAlpha *= light
    const shade = ctx.createLinearGradient(0, Math.max(lb[1], rb[1]), 0, Math.min(lt[1], rt[1]))
    shade.addColorStop(0, `${GAP_COLOR}73`)
    shade.addColorStop(1, `${GAP_COLOR}26`)
    shape(ctx, [lb, rb, rt, lt])
    fill(ctx, shade)
    for (const side of [[lb, lt], [rb, rt]]) { shape(ctx, side, false); stroke(ctx, '#FFF', 2.5 * u, { alpha: 0.9 }) }
    label(ctx, `${g.metres.toFixed(1)}m`, (lt[0] + rt[0]) / 2, Math.min(lt[1], rt[1]) - 8 * u, 24, u)
    ctx.restore()
  }
}

// From where each jumper stood at the set to where they went up; the metres once they are there.
function drawMoves(ctx: Ctx, size: Size, s: BlockScene, time: number): void {
  const now = movedAt(s.play, time), u = markUnit(size), floor = blockFloor(s, size)
  if (!now) return
  for (const m of s.play.moves) {
    const way = Math.sign(m.to - m.from), color = BLOCK_COLORS[m.who]
    // With the player, and up to the circle's edge.
    const here = now.done < 1 ? stepAt(s.three[m.who].path, s.read.track, time).across : m.to
    const tip = here - way * BLOCK_RADIUS
    if ((tip - m.from) * way < 0.15) continue
    const a = floor(m.from, ARROW_OFF), b = floor(tip, ARROW_OFF), w = Math.hypot(b[0] - a[0], b[1] - a[1])
    const dx = (b[0] - a[0]) / w, dy = (b[1] - a[1]) / w, head = Math.min(13 * u, w), half = 7 * u
    const neck: Pt = [b[0] - dx * head, b[1] - dy * head]
    ctx.save()
    ctx.globalAlpha *= now.alpha
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const tri: Pt[] = [b, [neck[0] - dy * half, neck[1] + dx * half], [neck[0] + dy * half, neck[1] - dx * half]]
    shape(ctx, [a, neck], false); stroke(ctx, '#000', 8 * u, { alpha: 0.45 })
    shape(ctx, tri); stroke(ctx, '#000', 3 * u, { alpha: 0.45 })
    shape(ctx, [a, neck], false); stroke(ctx, color, 5 * u)
    shape(ctx, tri); fill(ctx, color)
    if (now.done >= 1) label(ctx, `${m.metres.toFixed(1)}m`, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 10 * u, 16, u)
    ctx.restore()
  }
}

export function blockBox(size: Size, s: BlockScene, time: number, dvw: ParsedDVW, view: BlockView): MarkBox {
  const floor = blockFloor(s, size)
  const people = boxOf(s.three.map(x => {
    const at = stepAt(x.path, s.read.track, time), on = standsAt(s.court, s.k.near, at)
    return standing(circle((dx, dy) => floor(on.across + dx, on.off + dy), BLOCK_RADIUS), floor(on.across, on.off)[0], view.head ? at.top * size.h : Infinity)
  }), dvw, view, markUnit(size))
  return view.play ? joinBoxes(people, playBox(size, s, time))! : people
}

// Those who jump are filled in from the jump, the others fade.
export function drawBlock(ctx: Ctx, size: Size, s: BlockScene, time: number, dvw: ParsedDVW, view: BlockView, packs: PackInfo[], photos: PhotoLookup): void {
  const { k, court, read } = s, u = markUnit(size), floor = blockFloor(s, size)
  // Behind the circles: they and the numbers stay in front.
  if (view.play) { drawGaps(ctx, size, s, time); drawMoves(ctx, size, s, time) }
  const jumping = time >= read.row.blockTime - JUMP_SHOWN
  const shown = s.three.map((x, i) => {
    const at = stepAt(x.path, read.track, time)
    return { ...x, at, floor: standsAt(court, k.near, at), color: BLOCK_COLORS[i] }
  }).sort((p, q) => p.at.across - q.at.across)
  const linked = view.shape === 'link', radius = linked ? 0.3 : BLOCK_RADIUS
  if (linked) shown.slice(1).forEach((q, i) => {
    const p = shown[i]
    link(ctx, floor(p.floor.across, p.floor.off), floor(q.floor.across, q.floor.off), `${Math.hypot(q.floor.across - p.floor.across, q.floor.off - p.floor.off).toFixed(1)}m`, u)
  })
  for (const x of shown) {
    const ring = circle((dx, dy) => floor(x.floor.across + dx, x.floor.off + dy), radius)
    const [cx, cy] = floor(x.floor.across, x.floor.off), low = Math.max(...ring.map(p => p[1])), top = x.at.top * size.h
    const up = jumping && x.jumped
    ctx.save()
    if (jumping && !x.jumped) ctx.globalAlpha *= 0.5
    if (view.shape !== 'none') {
      // Not seen in this frame: a broken ring, where it was on the way.
      shape(ctx, ring)
      stroke(ctx, '#000', (up ? 8 : 6) * u, { alpha: 0.45 })
      fill(ctx, x.color, view.shape === 'disc' ? (up ? 0.55 : 0.25) : up ? 0.35 : 0)
      stroke(ctx, x.color, (up ? 5 : 3) * u, { dash: x.at.seen ? undefined : [9 * u, 7 * u] })
      if (view.shape === 'disc') { ctx.beginPath(); ctx.arc(cx, cy, 3 * u, 0, Math.PI * 2); fill(ctx, '#FFF') }
    }
    const ref = blockPhoto(s, x.jersey, dvw, view, packs), img = ref && photos(ref)
    if (img) headPhoto(ctx, img, view.photoSize, cx, top, x.color, u)
    else if (view.head) {
      shape(ctx, [[cx - 10 * u, top - 20 * u], [cx + 10 * u, top - 20 * u], [cx, top - 5 * u]])
      ctx.lineJoin = 'round'
      fill(ctx, x.color)
      stroke(ctx, '#FFF', 2 * u)
    }
    const who = view.label === 'name' ? Object.values(dvw.players).find(p => p.side === defenders(k) && p.jersey === x.jersey) : undefined
    const text = view.label === 'none' || x.jersey === undefined ? '' : `${x.jersey}${who ? ` ${who.lastName}` : ''}`
    label(ctx, text, cx, view.head ? labelAbove(top, !!img, view.photoSize, 25, u) : low + 16 * u, 15, u)
    ctx.restore()
  }
}
