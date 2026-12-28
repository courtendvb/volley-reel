import { serveMotion, WIDTH, HEIGHT, FPS, type ServeView } from './serveMotion'
import { backgroundHeld, oneAtATime } from './modelThread'
import { runTool } from '../main/rallyCut'
import { homography, nearSide, project } from '../shared/courtGeometry'
import { playClicks } from '../shared/court'
import type { Match, ParsedDVW } from '../shared/types'
import { contactSpot, receptionPaths, serveDelay, SLOTS, spotAt, type ReceptionTrack, type ServeTarget, type Three } from './receptionSpots'
import { receptionContact } from './receptionContact'
import { coarseServeDelay, DEFAULT_HIT_DELAY, RATE, serveWindow, suggestServeTiming, type TimingHint, type TimingRequest } from './serveTiming'

// Limit concurrent video buffers when the selected serve changes quickly.
interface MotionJob {
  ffmpeg: string
  video: string
  from: number
  request: TimingRequest
  view: ServeView
  signal?: AbortSignal
}

const readVideo = (job: Pick<MotionJob, 'ffmpeg' | 'video' | 'from' | 'signal'>, duration: number) =>
  runTool(job.ffmpeg, ['-v', 'error', '-ss', job.from.toFixed(3), '-i', job.video,
    '-an', '-t', String(duration), '-vf', `fps=${FPS}:round=up,scale=${WIDTH}:${HEIGHT}:flags=fast_bilinear`,
    '-pix_fmt', 'bgr24', '-f', 'rawvideo', '-'], { binary: true, low: true, signal: job.signal })

const readMotion = oneAtATime(async (job: MotionJob) => {
  const video = await readVideo(job, 5)
  return serveMotion(video, job.from, job.request, job.view, job.signal)
}, backgroundHeld)

// Reuse the positions already read for the circles. The selected serve
// needs only a short silent clip and no additional model inference.
export const receptionTimingHint = oneAtATime(async ({ ffmpeg, match, k, three, track, hint }: {
  ffmpeg: string; match: Match; k: ServeTarget; three: Three; track: ReceptionTrack; hint: TimingHint
}): Promise<TimingHint> => {
  if (!match.court || !k.receiver || match.serveMarks?.[k.fp]?.touch !== undefined) return hint
  const from = Math.max(0, Math.round((hint.touch - 1.1) * 1000) / 1000)
  const h = homography(match.court.corners)
  const paths = receptionPaths(track, three, k)
  const players = SLOTS.map(slot => ({
    slot,
    jersey: slot === 'L' ? k.libero : k.outsides.find(o => o.front === (slot === 'F'))?.jersey,
    points: Array.from({ length: 72 }, (_, i) => {
      const time = from + i / FPS
      const p = k.near ? spotAt(paths[slot], track, time) : contactSpot(paths, slot, track, three, time)
      const v = project(h, k.near ? p.x / 9 : 1 - p.x / 9, 0.5 + (k.near ? 1 : -1) * p.d / 18)
      return { x: v.x * WIDTH, y: v.y * HEIGHT }
    }),
  }))
  const video = await readVideo({ ffmpeg, video: match.videoPath, from }, 2.4)
  const contact = await receptionContact(video, from, hint.hit, hint.touch, k.near, players, k.receiver)
  if (!contact || (match.durationSec && contact.time > match.durationSec)) return hint
  // Do not assign a jersey from a frozen position outside the track.
  const inTrack = contact.time >= track.from && contact.time <= track.from + (track.frames.length - 1) * track.step
  const receiver = inTrack && contact.slot && !three[contact.slot].guess ? contact.receiver : undefined
  return { ...hint, touch: contact.time, contact: { receiver } }
})

export async function serveTimingHint(ffmpeg: string, match: Match, dvw: ParsedDVW, fp: string, useSound = true,
  options: { signal?: AbortSignal; cachedHit?: number } = {}): Promise<TimingHint | null> {
  const play = dvw.plays.find(p => p.fingerprint === fp && p.skill === 'S')
  if (!play || play.rallyId === null || !match.court) return null
  const receptions = new Map<number, ParsedDVW['plays'][number]>()
  for (const p of dvw.plays) {
    if (p.skill === 'R' && p.rallyId !== null && !receptions.has(p.rallyId)) receptions.set(p.rallyId, p)
  }
  const reception = receptions.get(play.rallyId)
  if (!reception || reception.id <= play.id || reception.side === play.side) return null
  const scoutIntervals = dvw.plays.flatMap(p => {
    if (p.skill !== 'S' || p.rallyId === null) return []
    const r = receptions.get(p.rallyId)
    return r && r.id > p.id && r.side !== p.side ? [r.time - p.time] : []
  })
  // When S and R share a timestamp, the next set provides a second
  // match-level reference for how early the scout starts each rally.
  const sets = new Map<number, number>()
  for (const p of dvw.plays) {
    if (p.skill === 'E' && p.rallyId !== null && !sets.has(p.rallyId)) sets.set(p.rallyId, p.time)
  }
  const setIntervals = dvw.plays.flatMap(p => {
    if (p.skill !== 'S' || p.rallyId === null) return []
    const elapsed = (sets.get(p.rallyId) ?? NaN) - p.time
    return elapsed > 0 && elapsed < 8 ? [elapsed] : []
  }).sort((a, b) => a - b)
  const setDelay = setIntervals.length >= 5 ? setIntervals[Math.floor(setIntervals.length / 2)] : undefined
  const mark = match.serveMarks?.[fp]
  if (mark?.hit !== undefined && mark.touch !== undefined) return null
  const scout = play.time + match.offsetSec
  if (!Number.isFinite(scout) || scout < 0 || (match.durationSec && scout >= match.durationSec)) return null
  const delay = serveDelay(dvw.plays.flatMap(p => {
    const hit = p.skill === 'S' && p.fingerprint !== fp ? match.serveMarks?.[p.fingerprint]?.hit : undefined
    return hit === undefined ? [] : [hit - p.time - match.offsetSec]
  }), DEFAULT_HIT_DELAY)
  const { start, end } = playClicks(play)
  const metres = start && end ? Math.hypot((start.u - end.u) * 9, (start.v - end.v) * 18) : undefined
  const request = {
    scout, mark, metres, type: play.code[4], near: nearSide(match.court, play) !== play.side,
    duration: match.durationSec, delay: delay === DEFAULT_HIT_DELAY ? undefined : delay,
    receptionTime: reception.time + match.offsetSec, scoutIntervals, setDelay,
  }
  if (mark?.hit === undefined && options.cachedHit !== undefined) {
    const hint = suggestServeTiming({ ...request, mark: { ...mark, hit: options.cachedHit } })
    return hint && { ...hint, source: 'video' }
  }
  // A silent clip still has visual evidence. Keep the audio path for
  // missing coordinates, manual hits and cameras without a visible ball.
  const coarse = coarseServeDelay(request)
  const from = Math.max(0, scout - (coarse === undefined ? 1 : 1.5))
  const motion = start && end && mark?.hit === undefined
    ? await readMotion({ ffmpeg, video: match.videoPath, from, request, signal: options.signal, view: { court: match.court, start: start.u, end: end.u } }, !options.signal).catch(e => {
      if (options.signal) throw e
      return []
    })
    : []
  options.signal?.throwIfAborted()
  const raw = useSound ? await runTool(ffmpeg, ['-v', 'error', '-ss', serveWindow(scout).toFixed(3), '-i', match.videoPath,
    '-vn', '-t', '5', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], { binary: true, low: true }).catch(() => undefined) : undefined
  const samples = raw && raw.length > 0 ? new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 2)) : undefined
  return suggestServeTiming(request, samples, motion)
}
