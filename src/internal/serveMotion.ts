import type { CourtFit } from '../shared/courtGeometry'
import { coarseServeDelay, type TimingRequest } from './serveTiming'

export const WIDTH = 480, HEIGHT = 270, FPS = 30
const pixels = WIDTH * HEIGHT
const bytes = pixels * 3
interface Point { x: number; y: number }
export interface Patch extends Point { area: number; size: number }
export interface Motion { time: number; score: number; impact?: number; brief?: number }
export interface ServeView {
  court: CourtFit
  start: number
  end: number
}

// Look for small moving regions of the yellow panels. Compare both
// neighbouring frames to suppress static court markings and advertising.
type Contrast = 'normal' | 'dim' | 'faint' | 'neutral'

export function patches(video: Uint8Array, frame: number, mask: Uint8Array, wide: boolean, contrast: Contrast): Patch[] {
  const offset = frame * bytes
  for (let i = 0; i < pixels; i++) {
    const j = offset + i * 3
    const blue = video[j], green = video[j + 1], red = video[j + 2]
    if (contrast === 'neutral') {
      if (green < 65 || red < 45 || blue < 30 || green > red * 1.5) continue
    } else if (contrast === 'faint') {
      if (red < 38 || green < 40 || red - blue < 7 || green - blue < 9 || green < red * 0.75) continue
    } else if (contrast === 'dim') {
      if (red < 73 || green < 70 || red - blue < 22 || green - blue < 18 || green < red * 0.68) continue
    } else if (red < 105 || green < 80 || red - blue < 44 || green - blue < 24 || green < red * 0.59) continue
    let change = 0
    for (let c = j; c < j + 3; c++) {
      change += Math.abs(video[c] - video[c - bytes]) + Math.abs(video[c] - video[c + bytes])
    }
    if (change > (contrast === 'neutral' ? 95 : contrast === 'faint' ? 49 : contrast === 'dim' ? 75 : 110)) mask[i] = 1
  }
  const result: Patch[] = []
  for (let i = 0; i < pixels; i++) {
    if (!mask[i]) continue
    const queue = [i]
    mask[i] = 0
    let left = WIDTH, right = 0, top = HEIGHT, bottom = 0, x = 0, y = 0
    for (let k = 0; k < queue.length; k++) {
      const index = queue[k], u = index % WIDTH, v = Math.floor(index / WIDTH)
      x += u
      y += v
      left = Math.min(left, u)
      right = Math.max(right, u)
      top = Math.min(top, v)
      bottom = Math.max(bottom, v)
      for (const next of [index - WIDTH, index + WIDTH, index - 1, index + 1]) {
        if (!mask[next] || (Math.abs(next - index) === 1 && Math.abs(next % WIDTH - u) > 1)) continue
        queue.push(next)
        mask[next] = 0
      }
    }
    const area = queue.length, size = Math.max(right - left, bottom - top) + 1
    const minArea = contrast === 'faint' || contrast === 'neutral' ? 2 : contrast === 'dim' ? 3 : 4
    if (area >= minArea && area <= (wide ? 130 : 80) && size < (wide ? 19 : 14)) result.push({ x: Math.round(x / area), y: Math.round(y / area), area, size })
  }
  return result
}

function nearest(frame: Patch[], point: Point, radius: number) {
  let found: Patch | undefined
  for (const p of frame) {
    const distance = Math.hypot(p.x - point.x, p.y - point.y)
    if (distance <= radius) {
      radius = distance
      found = p
    }
  }
  return found
}

// Follow the first few frames of flight. A change in velocity from the
// toss is stronger evidence than a patch already moving on the same line.
function scoreFlight(frames: Patch[][], i: number, p: Patch, q: Patch, target: number, flight: number, far: boolean) {
  const dx = q.x - p.x, dy = q.y - p.y
  const speed = Math.hypot(dx, dy)
  if (speed < 3 || speed > 20 || Math.abs(dx) > 16 || Math.abs(dy) > 19 || (far ? dy : -dy) < 1) return
  let vx = dx, vy = dy, count = 2, missed = 0, error = 0
  for (let j = 2; j <= 8; j++) {
    const expected = { x: p.x + j * vx, y: p.y + j * vy }
    const next = nearest(frames[i + j], expected, 2.5 + j * 0.5)
    if (!next) {
      if (++missed > 1) break
      continue
    }
    count++
    error += Math.abs(next.x - expected.x) + Math.abs(next.y - expected.y)
    vx = (2 * vx + (next.x - p.x) / j) / 3
    vy = (2 * vy + (next.y - p.y) / j) / 3
  }
  if (count < 4) return
  const previous = nearest(frames[i - 1], p, 9)
  const change = previous ? Math.min(1.5, Math.hypot(dx - p.x + previous.x, dy - p.y + previous.y) / 8) : 0
  const alreadyFlying = nearest(frames[i - 1], { x: p.x - dx, y: p.y - dy }, 3.5)
  let prior = p, seen = 0
  for (let j = 1; j <= 3; j++) {
    const next = nearest(frames[i - j], prior, 8)
    if (!next) break
    seen++
    prior = next
  }
  const vertical = Math.abs((far ? vy : -vy) - (far ? 3.8 : 6.5))
  const lateral = Math.abs(vx - (target - p.x) / FPS / flight)
  const sizeChange = Math.abs(p.area - q.area) / Math.max(p.area, q.area)
  return Math.min(count, 7) * 0.8 - error / count * 0.2 - vertical * 0.65 - lateral * 0.45 +
    change + seen * 0.25 + (previous && previous.y < p.y && nearest(frames[i - 1], p, 8) ? 0.65 : 0) -
    (alreadyFlying ? 1.5 : 0) + (1 - sizeChange) * 0.4 - (Math.abs(vx - dx) + Math.abs(vy - dy)) * 0.1 -
    Math.max(0, p.size - 10) * 0.2
}

// Some far-side serves travel almost horizontally in the image. For a
// visible toss, look for the transition from a falling ball to lateral
// travel. The two sides of the turn must both have a consistent path.
function turnScore(frames: Patch[][], i: number, p: Patch, target: number) {
  const previous = nearest(frames[i - 1], p, 7)
  const next = nearest(frames[i + 1], p, 7)
  if (!previous || !next || p.y - previous.y < 1 || next.y - p.y > 2) return
  const earlier = nearest(frames[i - 2], previous, 7)
  if (!earlier || previous.y - earlier.y < 2) return
  const direction = Math.sign(target - p.x)
  const dx = next.x - p.x, dy = next.y - p.y
  if (dx * direction <= 0) return
  let last = next
  for (let j = 2; j <= 5; j++) {
    const q = nearest(frames[i + j], { x: last.x + dx, y: last.y + dy }, 5)
    if (!q || (q.x - last.x) * direction < 0 || Math.abs(q.area - p.area) > p.area) return
    last = q
  }
  if (Math.abs(last.x - p.x) < 5 || last.y - p.y > 12) return
  return 5 + Math.min(1, (p.y - earlier.y - (last.y - p.y) / 2) / 8)
}

// Follow the falling toss through a brief occlusion by the hand. A
// near-side flight rises in the image, while a far-side flight can
// flatten out or move sideways. Check several frames of both paths.
function impactScore(frames: Patch[][], i: number, p: Patch, far: boolean, target: number) {
  const prev = nearest(frames[i - 1].filter(q => q.area >= p.area / 3), p, 14)
  if (!prev || prev.y > p.y + 2) return
  const before = nearest(frames[i - 2].filter(q => q.area >= prev.area / 3), prev, far ? 14 : 26)
  if (!before || before.y > prev.y + 2) return
  const direction = Math.sign(target - p.x)
  for (let gap = 1; gap <= 3; gap++) {
    const next = nearest(frames[i + gap].filter(q => far || q.y < p.y - gap), p, 15 * gap)
    if (!next) continue
    let dx = (next.x - p.x) / gap, dy = (next.y - p.y) / gap
    if (far && (dy > 2 || dx * direction < 0)) continue
    const change = (p.y - before.y) / 2 - dy
    if (change < 1 && Math.abs(dx - (p.x - before.x) / 2) < 2) continue
    let last = next, count = 1
    for (let j = gap + 1; j <= 7; j++) {
      const q = nearest(frames[i + j], { x: last.x + dx, y: last.y + dy }, far ? 7 : 10)
      if (!q && j === gap + 1) continue
      if (!q) break
      dx = (dx + q.x - last.x) / 2
      dy = (dy + q.y - last.y) / 2
      last = q
      count++
    }
    if (count < 3 || (far ? (last.x - p.x) * direction < 4 && change < 4 : last.y > p.y - 10)) continue
    const toss = nearest(frames[i - 3], before, 14)
    const falling = toss && toss.y < before.y && before.y < prev.y ? 1 : 0
    const size = far ? 0 : Math.min(2, p.area / 30)
    const drift = far ? Math.max(0, Math.abs(last.y - p.y) - 6) * 0.3 : 0
    return 4 + falling + size + Math.min(4, change * 0.35) + count * 0.3 +
      Math.min(1, Math.abs(dx - (p.x - before.x) / 2) * 0.2) - 0.35 * (gap - 1) - drift
  }
}

// Confirm a serve by following the toss and the first part of the flight.
// A short gap can occur when the hand obscures the ball. In that case
// estimate the contact halfway between the last toss and first flight patch.
function contactTrack(frames: Patch[][], i: number, p: Patch, far: boolean, x: number, y: number, target: number, dim: boolean) {
  const minArea = far ? (dim ? 3 : 10) : (dim ? 7 : 18)
  const contactArea = far ? (dim ? 4 : 12) : (dim ? 9 : 24)
  const heightLimit = far ? (dim ? 26 : 18) : (dim ? 5 : -10)
  if (p.area < contactArea || p.y > y + heightLimit) return
  let last = p, pre = 0, total = p.area
  for (let j = 1; j <= 6; j++) {
    // The near-side toss can overlap the hand or advertising. Search
    // slightly above the last patch to follow the falling ball backwards.
    const expected = { x: last.x, y: last.y - (far ? 0 : 5) }
    const q = nearest(frames[i - j].filter(q => q.area >= minArea && q.y <= last.y + 1), expected, far ? (dim ? 14 : 10) : 20)
    if (!q) continue
    pre++
    total += q.area
    last = q
  }
  if (pre < (dim ? 2 : 3) || p.y - last.y < (dim ? 4 : 5)) return
  const incoming = (p.y - last.y) / pre
  let best = 0, shift = 0
  for (let gap = 1; gap <= 3; gap++) {
    for (const q of frames[i + gap]) {
      if (q.area < minArea || Math.hypot(q.x - p.x, q.y - p.y) > 16 * gap) continue
      if (!far && q.y > p.y + 6) continue
      let postArea = q.area
      let vx = (q.x - p.x) / gap, vy = (q.y - p.y) / gap, end = q, error = 0, count = 1
      for (let j = gap + 1; j <= gap + 6; j++) {
        const point = { x: end.x + vx, y: end.y + vy }
        const next = nearest(frames[i + j].filter(z => z.area >= minArea), point, far ? 5 : 9)
        if (!next && j === gap + 1) continue
        if (!next) break
        error += Math.hypot(next.x - point.x, next.y - point.y)
        vx = (vx + next.x - end.x) / 2
        vy = (vy + next.y - end.y) / 2
        end = next
        postArea += next.area
        count++
      }
      if (count < 3) continue
      // With a low camera angle, the flight can be almost horizontal.
      const lateralFlight = dim && pre >= 4 && incoming >= 5 && Math.abs(end.x - p.x) >= 15 && end.y <= p.y + 12
      if (!far && end.y > p.y - 8 && !lateralFlight) continue
      const outgoing = (end.y - p.y) / (gap + count - 1)
      const change = incoming - outgoing
      const lateral = (end.x - p.x) / (gap + count - 1)
      // A far-side ball may continue downwards. Look for a brief slowdown
      // followed by acceleration towards the camera over a longer track.
      // The scout destination is approximate. A sustained change in
      // velocity can outweigh a mismatch in the initial lateral direction.
      const wrongDirection = lateral * Math.sign(target - p.x) < -1.5
      const sustained = pre >= 5 && count >= 5 && change >= 3
      if (far && (change < 1 || (wrongDirection && !sustained))) {
        if (pre < 5 || count < 5 || incoming < 1.5 || outgoing < 1.5 || outgoing > 8 || gap !== 1) continue
        const middle = nearest(frames[i + 2], q, 9)
        if (!middle || (middle.y - p.y) / 2 > incoming - 0.5 || end.y - middle.y < 6) continue
      }
      const expectedArea = dim ? (far ? 11 : 33) : (far ? 22 : 55)
      const consistency = Math.abs(Math.log((total / (pre + 1)) / expectedArea))
      const size = far ? 0 : Math.min(2, (p.area + postArea / count) / 70) + Math.min(2, p.area / 50)
      const position = Math.abs(p.x - x) * (dim ? 0.015 : 0.02) + Math.abs(p.y - y) * (dim ? 0.015 : 0.03)
      const value = pre * 0.5 + count * 0.4 + Math.min(4, Math.abs(change) * 0.4) - error / count * 0.45 - consistency -
        position - 0.25 * (gap - 1) + size
      if (value > best) {
        best = value
        // When the distant ball briefly slows, the acceleration is
        // visible a frame after the change in velocity.
        shift = far && outgoing > incoming + 2 && pre >= 5 && count >= 5 ? -1 : (gap - 1) / 2
      }
    }
  }
  if (best > 0) return { score: best, shift }
}

export async function serveMotion(video: Uint8Array, from: number, request: TimingRequest, view: ServeView, signal?: AbortSignal): Promise<Motion[]> {
  const primary = await scanMotion(video, from, request, view, 'normal', signal)
  const intervals = request.scoutIntervals ?? []
  const shortEntries = intervals.length >= 5 && intervals.filter(n => n >= 0.5 && n <= 1.2).length >= intervals.length * 0.8
  const coarse = coarseServeDelay(request) !== undefined
  const shared = intervals.length >= 5 && intervals.filter(n => Math.abs(n) <= 0.1).length >= intervals.length * 0.8
  const weakShared = shared && !request.near && !primary.some(p => p.score >= 2 || (p.brief ?? 0) >= 6)
  if (!coarse && (!shortEntries && !weakShared || request.delay !== undefined || request.mark)) return primary
  if (primary.some(p => (p.impact ?? 0) >= (coarse ? 3.2 : 5))) return primary
  // A low-contrast ball can disappear entirely from the yellow mask.
  // Retry on the same decoded frames without seeking or decoding again.
  const fallback = await scanMotion(video, from, request, view, 'dim', signal)
  if (!coarse) {
    if (!fallback.some(p => (p.impact ?? 0) >= 4)) return primary
    // Prefer the trajectory seen in both masks over an unrelated patch
    // introduced by the more permissive colour threshold.
    const flight = primary.filter(p => p.score >= 2.5).sort((a, b) => b.score - a.score)[0]
    const strongest = Math.max(...fallback.map(p => p.impact ?? 0))
    if (flight && fallback.some(p => (p.impact ?? 0) >= Math.max(5, strongest - 0.5) &&
      Math.abs(p.time - flight.time) < 0.15)) {
      return fallback.filter(p => Math.abs(p.time - flight.time) < 0.25)
    }
    return fallback
  }
  if (fallback.some(p => (p.impact ?? 0) >= 4 || p.score >= 4)) return fallback
  if (primary.length || fallback.length) return primary
  const faint = await scanMotion(video, from, request, view, 'faint', signal)
  if (faint.some(p => (p.impact ?? 0) >= 4)) return faint
  // A distant ball can lose its yellow tint against a dark background.
  // Require a continuous toss and flight before accepting neutral motion.
  if (!request.near || faint.length) return primary
  const neutral = await scanMotion(video, from, request, view, 'neutral', signal)
  const tracks = neutral.filter(p => (p.impact ?? 0) >= 4)
  return tracks.some(p => (p.impact ?? 0) >= 5 &&
    tracks.some(q => q !== p && Math.abs(q.time - p.time) < 0.12)) ? tracks : primary
}

async function scanMotion(video: Uint8Array, from: number, request: TimingRequest, view: ServeView, contrast: Contrast, signal?: AbortSignal) {
  const dim = contrast !== 'normal'
  const { corners } = view.court
  const far = request.near // the server is on the opposite end from the receiving side
  const side = far ? 0 : 2
  const horizontal = (edge: number, u: number) => WIDTH * (corners[edge].x + (corners[edge + 1].x - corners[edge].x) * (far ? 1 - u : u))
  const x = horizontal(side, view.start), target = horizontal(2 - side, view.end)
  const y = HEIGHT * corners[side].y - (far ? 75 : 110)
  const flight = request.type === 'M' || request.type === 'H' ? 1.02 : 0.72
  const coarse = coarseServeDelay(request)
  const prior = coarse ?? ((request.receptionTime ?? Infinity) - request.scout < 0.11 ? 0.4 : 1.7)
  const lookForImpact = !request.mark && request.delay === undefined
  const frames: Patch[][] = [[]]
  const mask = new Uint8Array(pixels)
  const count = Math.floor(video.length / bytes)
  for (let i = 1; i < count - 1; i++) {
    signal?.throwIfAborted()
    frames.push(patches(video, i, mask, lookForImpact, contrast))
    // Keep the Electron main loop available for playback.
    if (i % 4 === 0) await new Promise<void>(resolve => setImmediate(resolve))
  }
  // The recorded origin can be on the wrong side of the court. Search
  // the opposite side only when the original position has no clear trace.
  const regular = lookForImpact && coarse === undefined
    ? frames.map(frame => frame.filter(p => p.area <= 80 && p.size < 14)) : frames
  const results: Motion[] = [], opposite: Motion[] = []
  const mirror = horizontal(side, 1 - view.start)
  const checkOtherSide = lookForImpact && far && !coarse && Math.abs(mirror - x) > 150
  for (let i = 7; i < frames.length - 10; i++) {
    signal?.throwIfAborted()
    const time = from + i / FPS
    const distance = Math.abs(time - request.scout - prior)
    if (time < request.scout - 0.7 || time > request.scout + 3.2) continue
    let best = -Infinity, brief = -Infinity
    for (const p of frames[i]) {
      if (Math.abs(p.y - y) > (far ? 50 : 80)) continue
      if (Math.abs(p.x - x) > 95) {
        if (checkOtherSide && Math.abs(p.x - mirror) <= 95) {
          const track = contactTrack(frames, i, p, far, mirror, y, target, dim)
          if (track && track.score >= 3.5) opposite.push({ time: time + track.shift / FPS, score: 0, impact: track.score })
        }
        continue
      }
      if (lookForImpact) {
        const track = contactTrack(frames, i, p, far, x, y, target, dim)
        if (track) results.push({ time: time + track.shift / FPS, score: 0, impact: track.score })
      }
      if (coarse !== undefined && distance > 1.1) continue
      if (lookForImpact && (far || (p.y < y - 10 && p.area >= 10))) {
        const contact = impactScore(frames, i, p, far, target)
        if (contact !== undefined) brief = Math.max(brief, contact - Math.abs(p.x - x) * 0.015 - Math.abs(p.y - y) * 0.015)
      }
      if (coarse === undefined && (time < request.scout + 0.1 || p.area > 80 || p.size >= 14)) continue
      if (far && (coarse === undefined || distance < 0.6)) {
        const turn = turnScore(regular, i, p, target)
        if (turn !== undefined) best = Math.max(best, turn - Math.abs(p.x - x) * 0.025 - Math.abs(p.y - y) * 0.04)
      }
      for (const q of regular[i + 1]) {
        const score = scoreFlight(regular, i, p, q, target, flight, far)
        if (score === undefined) continue
        best = Math.max(best, score - Math.abs(p.x - x) * 0.025 - Math.abs(p.y - y) * 0.04 -
          distance * (coarse === undefined ? 0.5 : 1.2))
      }
    }
    if (coarse !== undefined) best = Math.max(best, brief) - distance
    if (best > 0 || brief > 0) results.push({ time, score: Math.max(0, best), brief: coarse === undefined && brief > 0 ? brief : undefined })
    if (i % 8 === 0) await new Promise<void>(resolve => setImmediate(resolve))
  }
  if (opposite.length && !results.some(p => (p.impact ?? 0) >= 3.2 || (p.brief ?? 0) >= 6 || p.score >= 2)) {
    const strongest = opposite.sort((a, b) => (b.impact ?? 0) - (a.impact ?? 0))[0]
    if ((strongest.impact ?? 0) >= 4 && opposite.some(p => p !== strongest && Math.abs(p.time - strongest.time) < 0.12)) return opposite
  }
  return results
}
