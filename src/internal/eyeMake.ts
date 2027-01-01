// 打つ瞬間の目線 (チーム専用), the page's part of the work: the empty hall of a match, what is known of one attack, and the
// video, frame by frame, to the main process (eyeJob.ts).
import { grabFrames, pixelsOf } from '../renderer/src/frameGrab'
import { getStrikeHeights, nearSide, playPoints, type Pt } from '../shared/court'
import { t } from '../shared/i18n'
import type { Match, ParsedDVW, Play } from '../shared/types'
import { digFrame, digFrames, digOf, followDigger, riseOf, type Dig } from './digShot.ts'
import { matchCam } from './eyeCam.ts'
import { EyeDrawer, type Hall } from './eyeDraw.ts'
import { wornBy } from './eyeHall.ts'
import HallWorker from './eyeHallWorker?worker&inline'
import type { HallJob } from './eyeHallWorker.ts'
import type { EyeLook, EyeMade } from './eyeJob.ts'
import { BACK, eyeFrame, eyeFrames, hitDepth, type EyeScene, type Seen, type ShotInput } from './eyeShot.ts'

export const aspectOf = (m: Match) => (m.width && m.height ? m.width / m.height : 16 / 9)
const HALL_W = 1280, HALL_FRAMES = 31
const INTO = 0.004 // a little into a frame: asked for at its very start the one before may come

// The hall of the set the attack is in (the light and the benches change over a match), kept for the next attack of it.
let kept: { key: string; hall: Promise<Hall> } | null = null
export function hallOf(m: Match, dvw: ParsedDVW, setNum: number): Promise<Hall> {
  const net = getStrikeHeights().net, key = JSON.stringify([m.id, m.videoPath, m.court?.corners, m.offsetSec, setNum, net])
  if (kept?.key === key) return kept.hall
  const hall = makeHall(m, dvw, setNum, net)
  kept = { key, hall }
  hall.catch(() => { if (kept?.key === key) kept = null })
  return hall
}

async function makeHall(m: Match, dvw: ParsedDVW, setNum: number, net: number): Promise<Hall> {
  const w = HALL_W, h = Math.round(w / aspectOf(m)), cam = matchCam(m.court!.corners, w / h, true)
  if (!cam) throw new Error(t('四隅からカメラの位置が分かりません。コートの四隅を合わせ直してください'))
  const times = [...new Set(dvw.plays.filter(p => p.setNum === setNum).map(p => Math.round(p.time + m.offsetSec)))], n = Math.min(HALL_FRAMES, times.length)
  const secs = Array.from({ length: n }, (_, i) => times[Math.floor((i + 0.5) * times.length / n)])
  const frames = (await grabFrames(m.id, secs, w, h, { x: 0, y: 0, w, h })).filter(f => !!f)
  if (frames.length < 3) throw new Error(t('動画のコマを読めませんでした'))
  return new Promise((done, fail) => {
    const worker = new HallWorker()
    const end = () => { clearTimeout(timer); worker.terminate() }
    const timer = setTimeout(() => { end(); fail(new Error(t('会場の画を作れませんでした'))) }, 60_000)
    worker.onmessage = (e: MessageEvent<Hall>) => { end(); done(e.data) }
    worker.onerror = e => { end(); fail(new Error(e.message || t('会場の画を作れませんでした'))) }
    worker.postMessage({ frames, w, h, cam, net } satisfies HallJob, frames)
  })
}

// The people found in the frame of the hit, with what they wear.
export async function seenIn(m: Match, time: number, look: EyeLook): Promise<Seen[]> {
  if (!look.around) return []
  const w = HALL_W, h = Math.round(w / aspectOf(m)), [frame] = await grabFrames(m.id, [time + INTO], w, h, { x: 0, y: 0, w, h })
  if (!frame) return []
  const px = pixelsOf(frame)
  frame.close()
  return look.around!.frames[look.around!.hit].map(({ box }) => ({ box, ...wornBy(px, w, h, box) }))
}

// The attack as the scout has it: which way, from how deep, where to, whether the block touched it.
export function attackShot(m: Match, p: Play): Pick<ShotInput, 'corners' | 'aspect' | 'near' | 'net' | 'depth' | 'end' | 'touched'> {
  const court = m.court!, end = playPoints(p, court).end, next = p.after[0] ?? ''
  return {
    corners: court.corners, aspect: aspectOf(m), near: nearSide(court, p) === p.side, net: getStrikeHeights().net, depth: hitDepth(p.code[4] ?? '', p.startZone),
    end: end && { ...end, z: p.effect === '#' ? 0.12 : 0.7 }, touched: next[0] !== p.side && next[3] === 'B',
  }
}

export const ballPath = (look: EyeLook): NonNullable<ShotInput['path']> => look.ball.filter(b => b.sec > 0.04 && b.sec < 0.5).map(b => ({ sec: b.sec, at: b.at.filter(p => p.sure > 0.3) }))

// The match's own rate, halved from 50 or 60: the drawn part has nothing finer to show. text: for ffmpeg.
export function rateOf(m: Pick<Match, 'fps' | 'fpsStr'>): { fps: number; text: string } {
  const [a, b = 1] = m.fpsStr.split('/').map(Number), num = a > 0 ? a : Math.round((m.fps || 30) * 1000), den = a > 0 ? b : 1000
  const half = num / den > 40 ? 2 : 1
  return { fps: num / den / half, text: `${num}/${den * half}` }
}

// The dig as marked: hit, time: of the frames of the two; at: the ball on the arms; look: round the dig.
export const digShot = (scene: EyeScene, o: { hit: number; time: number; at: Pt; ball: EyeLook['ball']; look: EyeLook; touched: boolean; by?: number }, rate?: number): Dig => {
  const sec = Math.max(0.1, o.time - o.hit)
  return digOf(scene, { sec, at: o.at, heads: followDigger(scene, o.look.around, sec, o.at), rise: riseOf(scene, o.ball), touched: o.touched, ...(o.by === undefined ? {} : { by: o.by }) }, rate)
}

// The video of either, frame by frame: whether it is the match's alone, which moment of the match it shows (null none), which of the poses
// everybody is in (they are built once each), and its drawing.
export interface Film { total: number; real: (i: number) => boolean; at: (i: number) => number | null; pose: (i: number) => number; draw: (d: EyeDrawer, out: CanvasRenderingContext2D, i: number, real: CanvasImageSource | null) => void }
export function filmOf(scene: EyeScene, dig: Dig | null, fps: number, jersey: number): Film {
  const frame = (i: number) => (dig ? digFrame(i, dig, fps) : eyeFrame(i, scene.near, fps))
  return {
    total: dig ? digFrames(dig, fps) : eyeFrames(scene.near), real: i => frame(i).kind === 'real',
    at: i => { const f = frame(i); return f.kind === 'real' ? f.at : f.kind === 'in' ? 0 : 'out' in f && f.out > 0 ? -BACK / fps : null },
    pose: i => { const f = dig && digFrame(i, dig, fps); return f && 'sec' in f ? dig.cast(f.sec).key : 0 },
    draw: (d, out, i, real) => (dig ? d.digs(out, dig, digFrame(i, dig, fps), real, jersey) : d.frame(out, eyeFrame(i, scene.near, fps), real, jersey)),
  }
}

export async function makeEyeVideo(o: { match: Match; scene: EyeScene; dig: Dig | null; numbers: string[]; hall: Hall; jersey: number; time: number; outPath: string; stopped: () => boolean; onProgress: (ratio: number) => void }): Promise<EyeMade | null> {
  const { match: m, scene } = o, rate = rateOf(m), aspect = aspectOf(m)
  const w = Math.min(1920, m.width || 1280) & ~1, h = Math.round(w / aspect) & ~1
  const drawer = new EyeDrawer(w, h, true)
  window.api.exportPreparing(true) // closing the window asks first
  try {
    drawer.setHall(o.hall)
    drawer.setScene(scene, o.numbers)
    const out = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = out.getContext('2d', { alpha: false })!
    await window.api.eyeStart({ matchId: m.id, outPath: o.outPath, fps: rate.text })
    const film = filmOf(scene, o.dig, rate.fps, o.jersey), { total } = film
    let real: ImageBitmap | null = null, realAt = NaN
    const picture = async (at: number) => {
      if (at === realAt) return real
      const [got] = await grabFrames(m.id, [Math.max(0, o.time + at) + INTO], w, h, { x: 0, y: 0, w, h })
      if (got) { real?.close(); real = got; realAt = at }
      return real // past the end of the video: the last one stays
    }
    for (let i = 0; i < total; i++) {
      if (o.stopped()) { await window.api.eyeCancel(); return null }
      const at = film.at(i)
      film.draw(drawer, ctx, i, at === null ? null : await picture(at))
      const jpeg = await new Promise<Blob | null>(done => out.toBlob(done, 'image/jpeg', 0.95))
      if (!jpeg) throw new Error(t('動画のコマを作れませんでした'))
      await window.api.eyeFrame(await jpeg.arrayBuffer())
      o.onProgress((i + 1) / total)
    }
    real = null
    return await window.api.eyeFinish()
  } catch (e) {
    await window.api.eyeCancel().catch(() => {})
    throw e
  } finally {
    window.api.exportPreparing(false)
    drawer.dispose()
  }
}
