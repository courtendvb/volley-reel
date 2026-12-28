import type { Motion } from './serveMotion'
export const RATE = 24000
export const DEFAULT_HIT_DELAY = 1.7
const N = 256, HOP = 64 // 10.7 ms frames, every 2.7 ms
const BACK = 8 // frames back (21 ms) a frame is compared with
const LOW = Math.round(1000 * N / RATE), HIGH = Math.round(12000 * N / RATE) // the band a hit is looked for in
const APART = 0.08 // seconds: peaks closer than this are one sound

const cos = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(-2 * Math.PI * i / N))
const sin = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin(-2 * Math.PI * i / N))
const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N))

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const stride = n / len
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = cos[k * stride], s = sin[k * stride], p = i + k, q = p + len / 2
        const x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c
        re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y
      }
    }
  }
}

// How suddenly the sound grows at each frame: the mean rise, over the band, of each bin's loudness. A
// hit rises in all bins at once; a whistle or a horn only in a few, so it scores low.
function flux(x: Float64Array) {
  const re = new Float64Array(N), im = new Float64Array(N)
  const history = Array.from({ length: BACK }, () => new Float64Array(HIGH - LOW))
  const values: number[] = []
  for (let at = 0; at + N <= x.length; at += HOP) {
    for (let i = 0; i < N; i++) re[i] = hann[i] * x[at + i]
    im.fill(0)
    fft(re, im)
    const previous = history[values.length % BACK]
    let sum = 0
    for (let k = LOW; k < HIGH; k++) {
      const level = Math.log(1e-4 + Math.sqrt(re[k] * re[k] + im[k] * im[k]))
      sum += Math.max(0, level - previous[k - LOW])
      previous[k - LOW] = level
    }
    values.push(values.length < BACK ? 0 : sum / (HIGH - LOW))
  }
  return values
}

export interface TimingHint {
  hit: number
  touch: number
  source: 'audio' | 'scout' | 'video'
  contact?: { receiver?: number } // independent video evidence for the reception
}

export interface TimingRequest {
  scout: number
  type: string
  near: boolean
  mark?: { hit?: number; touch?: number }
  delay?: number
  duration?: number
  metres?: number
  receptionTime?: number
  scoutIntervals?: number[]
  setDelay?: number
}

// Search near the scout's key press. The initial estimate comes from
// annotated serves and can be replaced by a match-specific calibration.
export function serveWindow(scout: number) {
  return Math.max(0, scout - 0.5)
}

// Some DVW files round each action to whole seconds. The serve key can
// then fall after contact. Use the median interval to the set to center
// the search, keeping the existing calibration for paired S/R entries.
export function coarseServeDelay(request: TimingRequest) {
  const intervals = request.scoutIntervals ?? []
  const { setDelay, mark } = request
  if (setDelay === undefined || request.delay !== undefined || mark?.hit !== undefined || mark?.touch !== undefined ||
    intervals.length < 5 || intervals.filter(n => Number.isInteger(n)).length < intervals.length * 0.95 ||
    intervals.filter(n => n === 0).length >= intervals.length * 0.8) return undefined
  const paired = (request.receptionTime ?? Infinity) - request.scout < 0.1
  return Math.max(0, Math.min(2.5, setDelay - 2 - (paired ? 0.5 : 0)))
}

function peaks(samples: Int16Array, from: number) {
  const values = flux(Float64Array.from(samples, v => v / 32768))
  const candidates = values.flatMap((strength, i) => {
    if (i === 0 || i === values.length - 1 || strength < 0.35 || strength <= values[i - 1] || strength < values[i + 1]) return []
    return [{ time: from + (i * HOP + N / 2) / RATE, strength }]
  }).sort((a, b) => b.strength - a.strength)
  const result: typeof candidates = []
  for (const p of candidates) {
    if (result.every(q => Math.abs(q.time - p.time) > APART)) result.push(p)
    if (result.length === 40) break
  }
  return result
}

export function suggestServeTiming(request: TimingRequest, samples?: Int16Array, motion: Motion[] = []): TimingHint | null {
  const { scout, type, near, mark, duration } = request
  if (mark?.hit !== undefined && mark.touch !== undefined) return null
  const flight = type === 'M' || type === 'H' ? 1.02 : type === 'Q'
    ? Math.max(0.6, Math.min(0.95, 0.72 + (16.5 - (request.metres ?? 16.5)) * 0.055))
    : 1.1
  // Some scouts put S and R on a single key press for the whole match.
  // In that case use a short search window. A separated R is useful as
  // a fallback only when most rallies were entered independently.
  const intervals = request.scoutIntervals ?? []
  const sameTime = intervals.length >= 5 && intervals.filter(n => Math.abs(n) <= 0.1).length >= intervals.length * 0.8
  const separate = intervals.length >= 5 && intervals.filter(n => n >= 1.1).length >= intervals.length * 0.7
  const short = intervals.length >= 5 && intervals.filter(n => n >= 0.5 && n <= 1.2).length >= intervals.length * 0.9
  const setDelay = request.setDelay
  const sharedDelay = setDelay === undefined ? 0.4 : Math.max(0.4, Math.min(2.5, setDelay - 2.5))
  const spread = sameTime || short ? 0.3 : separate ? 0.75 : 0.85
  const shortDelay = type === 'O' ? 0.3 : 1.05
  const delay = request.delay ?? (sameTime ? sharedDelay : short ? shortDelay : DEFAULT_HIT_DELAY)
  const prior = mark?.hit ?? (mark?.touch !== undefined ? mark.touch - flight : scout + delay)
  const sounds = samples ? peaks(samples, serveWindow(scout)) : []
  // Sound takes longer to reach the camera from the opposite end.
  const hits = mark?.hit === undefined ? sounds.map(p => ({ ...p, time: p.time - (near ? 0.04 : 0.09) })) : [{ time: mark.hit, strength: 1 }]
  const touches = mark?.touch === undefined ? sounds.map(p => ({ ...p, time: p.time - (near ? 0.09 : 0.04) })) : [{ time: mark.touch, strength: 1 }]
  const candidates: { hit: number; touch: number; score: number }[] = []
  for (const h of hits) {
    if (mark?.hit === undefined && (h.time < scout + 0.15 || h.time > scout + 3.2)) continue
    for (const r of touches) {
      const dt = r.time - h.time
      if (dt < 0.45 || dt > 1.4) continue
      const score = Math.log(h.strength * r.strength) - 0.5 * ((dt - flight) / 0.22) ** 2 - 0.5 * ((h.time - prior) / spread) ** 2
      candidates.push({ hit: h.time, touch: r.time, score })
    }
  }
  candidates.sort((a, b) => b.score - a.score)
  const best = candidates[0]
  const rival = best && candidates.find(p => Math.abs(p.hit - best.hit) > 0.15 || Math.abs(p.touch - best.touch) > 0.15)
  const useAudio = best && best.score >= -0.35 && (!rival || best.score - rival.score >= 0.08)
  const interval = (request.receptionTime ?? scout) - scout
  const lateReception = separate && interval >= 2.3 && interval <= 3.4 && request.delay === undefined &&
    mark?.hit === undefined && mark?.touch === undefined
  const coarse = coarseServeDelay(request)
  const fallback = coarse !== undefined ? scout + coarse : lateReception ? scout + interval - flight + 0.3 : prior
  let hit = useAudio ? best.hit : fallback
  let touch = useAudio ? best.touch : mark?.touch ?? hit + flight
  let source: TimingHint['source'] = useAudio ? 'audio' : 'scout'
  if (mark?.hit === undefined && motion.length) {
    // A reliably timed scout entry limits the search. A partial manual
    // mark takes precedence over the match-wide timing estimate.
    const narrow = coarse === undefined && (sameTime || short) && request.delay === undefined && mark?.touch === undefined
    const ranked = motion.filter(p => {
      if (p.score <= 0) return false
      if (mark?.touch !== undefined) return mark.touch - p.time >= 0.45 && mark.touch - p.time <= 1.4
      return !narrow || Math.abs(p.time - prior) <= 0.25 || (p.score >= 4 && Math.abs(p.time - prior) <= 0.5)
    }).map(p => ({ ...p, rank: coarse !== undefined && !useAudio ? p.score :
      p.score - 0.4 * Math.abs(p.time - hit) - 0.7 * Math.abs(p.time - fallback) }))
      .sort((a, b) => b.rank - a.rank)
    const visual = ranked[0]
    const other = visual && ranked.find(p => Math.abs(p.time - visual.time) > 0.4)
    // A weak but isolated track can be useful when the near-side server
    // obscures the ball and the scout alone gives a wide search window.
    const isolated = !near && source === 'scout' && separate && request.delay === undefined &&
      mark?.touch === undefined && !other
    const required = isolated && coarse === undefined ? 0.5 : narrow && sameTime ? 0.7 : 2
    // A continuous toss and flight can disambiguate a late scout entry.
    // A shared S/R timestamp and an immediate set leave little time
    // for a serve. Exclude a later, stronger movement in the same rally.
    const tightlyPaired = sameTime && (setDelay ?? Infinity) < 1.5 &&
      motion.some(p => (p.impact ?? 0) > 8 && p.time > scout + 1.5)
    const turns = !useAudio && request.delay === undefined && mark?.touch === undefined
      ? motion.filter(p => (p.impact ?? 0) > 0 && (!tightlyPaired || Math.abs(p.time - prior) < 0.6) &&
        (coarse !== undefined || !short || Math.abs(p.time - prior) < 0.7))
        .sort((a, b) => (b.impact ?? 0) - (a.impact ?? 0))
      : []
    const early = coarse !== undefined && !near && turns.find(p => p.time <= scout && (p.impact ?? 0) >= 5.5)
    const turn = early || turns[0]
    const competing = turn && turns.find(p => Math.abs(p.time - turn.time) > 0.4)
    // For whole-second entries, override the local estimate only when
    // another nearby frame supports the same toss-to-flight transition.
    const supported = turn && (turn.impact ?? 0) >= 5 &&
      turns.some(p => p !== turn && Math.abs(p.time - turn.time) < 0.12 && (p.impact ?? 0) >= 4)
    // If the flight and a nearby turn agree, prefer them over a competing turn.
    const flightSupport = turn && !early && coarse !== undefined && visual && visual.score >= 7 &&
      Math.abs(visual.time - turn.time) > 0.25 && turns.some(p => Math.abs(p.time - visual.time) <= 0.1 && (p.impact ?? 0) >= 5)
    // A far-side flight may be clearest several frames after contact.
    // Prefer a repeated change of direction to the later flight peak.
    const farContact = near && coarse !== undefined && turn && (turn.impact ?? 0) >= 4 &&
      turns.some(p => p !== turn && Math.abs(p.time - turn.time) < 0.12 && (p.impact ?? 0) >= 3.5) &&
      (!visual || !turns.some(p => Math.abs(p.time - visual.time) < 0.12 && (p.impact ?? 0) >= (turn.impact ?? 0) - 0.5))
    const confirmed = (farContact || !flightSupport) && turn && (turn.impact ?? 0) >= 3.2 &&
      (early || !competing || (turn.impact ?? 0) - (competing.impact ?? 0) >= 0.5) &&
      (coarse === undefined || !visual || visual.score < required || supported || early || farContact)
    const brief = !confirmed && !useAudio && coarse === undefined && (!narrow || short || tightlyPaired) && request.delay === undefined && mark?.touch === undefined
      ? motion.filter(p => (p.brief ?? 0) > 0 && (!narrow || Math.abs(p.time - prior) < 0.55)).sort((a, b) => (b.brief ?? 0) - (a.brief ?? 0))
      : []
    const alternative = brief[0]
    const rivalTurn = alternative && brief.find(p => Math.abs(p.time - alternative.time) > 0.4)
    // A short trajectory can corroborate the scout when the longer
    // track follows the next action or the ball is briefly obscured.
    const lateTurn = separate && turn && turn.time > scout + 2.5 && (turn.impact ?? 0) < 6
    const checkBrief = !useAudio && !mark && request.delay === undefined && coarse === undefined && !near
    const local = checkBrief && (short || tightlyPaired || lateTurn)
      ? motion.filter(p => (p.brief ?? 0) >= 7 && (tightlyPaired
        ? p.time >= scout && p.time <= scout + 0.25 : Math.abs(p.time - prior) < 0.3))
        .sort((a, b) => (b.brief ?? 0) - (a.brief ?? 0))[0]
      : undefined
    const preferBrief = local && (tightlyPaired ? !confirmed || (turn.impact ?? 0) < 7 :
      short ? (local.brief ?? 0) >= 10 && (!confirmed || Math.abs(turn.time - local.time) > 0.1) :
        confirmed && Math.abs(turn.time - prior) > 0.6)
    const independent = !useAudio && !mark && request.delay === undefined
    // A whole-second timestamp can land after the hit. Keep a flight
    // near the scout entry if it agrees with the toss or is very clear.
    const earlyFlight = independent && coarse !== undefined && visual && visual.score >= 5 &&
      Math.abs(visual.time - scout) <= 0.4 &&
      ((visual.time < scout && visual.score >= 7) || turns.some(p => Math.abs(p.time - visual.time) < 0.12 && (p.impact ?? 0) >= 4)) &&
      (!supported || Math.abs(turn.time - visual.time) < 0.25 || (visual.time < scout && turn.time > scout + 1.5))
    const beforeScout = independent && coarse !== undefined && near && turn && turn.time < scout &&
      (turn.impact ?? 0) >= 5 && supported
    // When the toss is partly obscured, check the short trajectory
    // against the local scout window and, for float serves, the flight.
    const shortTracks = independent && coarse === undefined
      ? motion.filter(p => (p.brief ?? 0) >= 6.5).sort((a, b) => (b.brief ?? 0) - (a.brief ?? 0))
      : []
    const compact = shortTracks.find(p => {
      if (sameTime) return Math.abs(p.time - prior) < 0.35
      if (short) return Math.abs(p.time - prior) < 0.25
      return !turn && separate && near && type === 'M' && Math.abs(p.time - (request.receptionTime ?? scout) + flight) < 0.45
    })
    const corroborated = short && !near && type === 'M' && shortTracks.find(p =>
      (p.brief ?? 0) >= 9 && Math.abs(p.time - prior) < 0.16 &&
      turns.some(q => (q.impact ?? 0) > 4 && Math.abs(q.time - p.time) <= 0.12))
    const useCompact = compact && (!turn || (short && (turn.impact ?? 0) < 7 &&
      (compact.brief ?? 0) >= 7.5 && Math.abs(compact.time - turn.time) > 0.15))
    const consistentBrief = short && !near && (turn?.impact ?? 0) < 4 && shortTracks.find(p =>
      (p.brief ?? 0) >= 10 && p.score >= 2 && Math.abs(p.time - prior) <= 0.5 &&
      shortTracks.some(q => q !== p && Math.abs(q.time - p.time) < 0.1 && (q.brief ?? 0) >= 8))
    const selected = consistentBrief || corroborated || (beforeScout && turn) || (earlyFlight && visual) ||
      (useCompact && compact) || (preferBrief && local)
    if (selected) {
      hit = selected.time
      touch = hit + flight
      source = 'video'
    } else if (confirmed) {
      // The ball can be visible on several consecutive frames at the turn.
      // Average the comparable estimates for that same flight.
      const cluster = turns.filter(p => Math.abs(p.time - turn.time) < 0.25 && (p.impact ?? 0) >= (turn.impact ?? 0) - 1)
      hit = cluster.reduce((sum, p) => sum + p.time, 0) / cluster.length
      touch = hit + flight
      source = 'video'
    } else if (alternative && (alternative.brief ?? 0) >= 8 &&
      (!rivalTurn || (alternative.brief ?? 0) - (rivalTurn.brief ?? 0) >= 1.5) &&
      (!near || Math.abs(alternative.time - prior) < 1)) {
      hit = alternative.time
      touch = hit + flight
      source = 'video'
    } else if (visual && visual.score >= required && (!other || visual.rank - other.rank >= 0.45)) {
      hit = Math.abs(visual.time - hit) < 0.16 ? (visual.time + hit) / 2 : visual.time
      if (narrow && visual.score < 4) hit = (hit + prior) / 2
      const compatible = candidates.find(p => Math.abs(p.hit - hit) <= 0.15 && Math.abs(p.touch - hit - flight) <= 0.25)
      touch = mark?.touch ?? compatible?.touch ?? hit + flight
      source = 'video'
    }
  }
  if (!Number.isFinite(hit) || !Number.isFinite(touch) || hit < 0 || touch <= hit || (duration && touch > duration)) return null
  return { hit: Math.round(hit * 1000) / 1000, touch: Math.round(touch * 1000) / 1000, source }
}
