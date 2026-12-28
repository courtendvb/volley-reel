import { FPS, HEIGHT, WIDTH, patches, type Patch } from './serveMotion'
import type { Slot } from './receptionSpots'

export interface ReceiverPath {
  slot: Slot
  jersey?: number
  points: { x: number; y: number }[] // feet in the downscaled video
}

export interface Contact {
  time: number
  receiver?: ReceiverPath['jersey']
  slot?: Slot
}

interface Flight { score: number; rise: number; continuous: boolean }

// Follow the ball backwards into the serve and forwards into the pass.
// Both paths rise as we move away from contact. Allow a short gap when
// the player's arms cover the ball, but require several agreeing frames.
function flight(frames: Patch[][], n: number, p: Patch, step: -1 | 1, area: number): Flight | undefined {
  let best: Flight | undefined
  for (let gap = 1; gap <= 2; gap++) {
    for (const b of frames[n + gap * step]) {
      let dx = (b.x - p.x) / gap, dy = (b.y - p.y) / gap
      if (dy > -1.5 || dy < -19 || Math.abs(dx) > 15 || b.area > 115) continue
      let count = 1, error = 0, total = b.area, rise = 0, last = gap
      for (let j = gap + 1; j <= 8; j++) {
        let match: Patch | undefined
        let distance = 3.5 + 0.65 * j
        for (const c of frames[n + j * step]) {
          const d = Math.hypot(c.x - p.x - j * dx, c.y - p.y - j * dy)
          if (d < distance) { match = c; distance = d }
        }
        if (!match) {
          if (j > last + 2) break
          continue
        }
        count++
        error += distance
        total += match.area
        rise = p.y - match.y
        last = j
        dx = (dx * 2 + (match.x - p.x) / j) / 3
        dy = (dy * 2 + (match.y - p.y) / j) / 3
      }
      if (count < 3 || rise < 10) continue
      const score = count - error / count * 0.7 + Math.min(4, rise / 12) -
        Math.abs(Math.log(total / count / area)) * 0.65 - gap * 0.3
      const continuous = count >= 6 && error / count < 3.5 && total / count >= p.area * 0.5 && total / count <= p.area * 2
      if (!best || score > best.score) best = { score, rise, continuous }
    }
  }
  return best
}

// The scout narrows the search. Identify the receiver separately by
// comparing the visual contact with all three tracked players.
export async function receptionContact(video: Uint8Array, from: number, hit: number, expected: number,
  near: boolean, paths: ReceiverPath[], scout?: Slot): Promise<Contact | undefined> {
  const anchor = paths.find(path => path.slot === scout)
  if (!anchor) return
  const count = Math.floor(video.length / (WIDTH * HEIGHT * 3))
  const center = (expected - from) * FPS
  const mask = new Uint8Array(WIDTH * HEIGHT)
  const frames: Patch[][] = [[]]
  for (let i = 1; i < count - 1; i++) {
    frames.push(patches(video, i, mask, true, 'dim'))
    if (i % 4 === 0) await new Promise<void>(resolve => setImmediate(resolve))
  }
  const area = near ? 24 : 12
  const height = near ? 38 : 22
  const contacts: { n: number; p: Patch; score: number }[] = []
  for (let n = Math.max(9, Math.ceil(center - 12)); n < Math.min(count - 9, center + 12.1); n++) {
    const foot = anchor.points[n]
    const elapsed = from + n / FPS - hit
    if (!foot || elapsed <= 0.35 || elapsed > 1.4) continue
    for (const p of frames[n]) {
      const dy = foot.y - p.y
      if (p.area > 100 || dy < 10 || (near && dy < 18 && Math.abs(p.x - foot.x) > 30)) continue
      const distance = Math.hypot((p.x - foot.x) / (near ? 32 : 21), (dy - height) / (near ? 30 : 17))
      if (distance > 2.2) continue
      const incoming = flight(frames, n, p, -1, area)
      if (!incoming) continue
      const outgoing = flight(frames, n, p, 1, area)
      if (!outgoing) continue
      // Short, slow movements are common on shirts and shoes. Require a
      // sustained rise on at least one side of the contact.
      const travel = Math.min(incoming.rise, outgoing.rise)
      const continuous = incoming.continuous && outgoing.continuous
      if (Math.max(incoming.rise, outgoing.rise) < 30 && (near || travel < 16 || !continuous)) continue
      const score = incoming.score + outgoing.score - distance * 2.4 - Math.abs(n - center) * 0.16 -
        Math.abs(Math.log(p.area / area)) * 0.7 + (travel > 50 ? 1 : 0)
      if (score < 8.5 && (travel < 25 || outgoing.rise < 50 || score < 7.5)) continue
      if (near && Math.abs(n - center) > 6 && score < 10 && travel < 35) continue
      contacts.push({ n, p, score })
    }
  }
  contacts.sort((a, b) => b.score - a.score)
  const best = contacts[0]
  if (!best) return
  // Two equally strong turns well apart can be different players moving.
  // Leave the flight estimate in place when neither has a clear lead.
  if (contacts.some(c => Math.abs(c.n - best.n) > 0.3 * FPS && best.score - c.score < 0.25)) return
  const { n, p } = best
  const time = Math.round((from + n / FPS) * 1000) / 1000
  const candidates = paths.map(path => {
    const foot = path.points[n]
    return { path, distance: Math.hypot(foot.x - p.x, foot.y - p.y - height) }
  }).sort((a, b) => a.distance - b.distance)
  const [first, second] = candidates
  if (!second || second.distance - first.distance < (near ? 12 : 8) || first.distance > (near ? 45 : 31)) return { time }
  if (first.path !== anchor && candidates.find(c => c.path === anchor)!.distance < (near ? 55 : 45)) return { time }
  return { time, slot: first.path.slot, receiver: first.path.jersey }
}
