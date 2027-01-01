// 打つ瞬間の目線, the main process's part: what is in the frame of the hit (the people, and the ball there and
// just after), and the finished frames, which the page draws, into an MP4.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { checkSpace, exportMessage, flushOutput, verifyVideo } from '../main/exportCheck'
import { ffmpegBin } from '../main/ffmpegPath'
import { assertNotInUse, assertSafeOutputs, publishOrKeep } from '../main/outputSafety'
import type { Pt } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { openBallReader, type BallReader } from './ballDetect.ts'
import { runtimePath } from './blockDetect.ts'
import type { BlockJob } from './blockJob.ts'
import type { Spotted } from './eyeCourt.ts'
import { hitFrames, hitTime } from './eyeHit.ts'
import { FPS } from './setTempo.ts'

// around: the people in the frames round the hit, `hit` the hit's own. ball: by seconds from the hit, the likeliest places first.
export interface EyeLook { around: { frames: Spotted[][]; hit: number; step: number } | null; ball: { sec: number; at: (Pt & { sure: number })[] }[] }
export interface EyeVideo { matchId: string; outPath: string; fps: string } // fps: as ffmpeg takes it
export interface EyeMade { outPath: string; inUse?: string }

const BEFORE = 8, FRAMES = 27 // of the ball: three nines, the hit among them
const LOOK_FPS = 10, LOOK_BEFORE = 12, LOOK_AFTER = 6 // frames looked at for the people
const REST_MS = 60_000 // the ball's model is let go when it has not been asked for this long
const HALF_FRAME = 0.005 // a frame's time is rounded somewhere on the way: from just before it, so it is not passed over

export class EyeJob {
  private reader: BallReader | null = null
  private rest: ReturnType<typeof setTimeout> | null = null
  private making: { child: ChildProcess; temp: string; to: EyeVideo; ended: Promise<void>; gone: Error | null } | null = null

  // dir, model: where the runtime and the ball's model are.
  constructor(private readonly dir: () => string | null, private readonly model: () => string, private readonly blocks: BlockJob) {}

  // time: the frame's own, as the video has it. What can't be read is left out: the marks can be set without it.
  async look(m: Match, time: number): Promise<EyeLook> {
    const [around, ball] = await Promise.all([
      this.blocks.available() ? this.people(m, time).catch(e => { console.warn('eye: people', e); return null }) : null,
      this.ball(m, time).catch(e => { console.warn('eye: ball', e); return [] }),
    ])
    return { around, ball }
  }

  // Everybody on the court through a second and a bit before the hit and just after it.
  private async people(m: Match, time: number): Promise<EyeLook['around']> {
    const fps = m.fps || 30, every = Math.max(1, Math.round(fps / LOOK_FPS)), step = every / fps, hit = Math.min(LOOK_BEFORE, Math.floor((time + HALF_FRAME) / step))
    const frames = await this.blocks.people(m, Math.max(0, time - hit * step - HALF_FRAME), { every, frames: hit + LOOK_AFTER + 1, step })
    return frames.length > hit ? { frames: frames.map(f => f.map(({ box, color, worn, trousers }) => ({ box, color, trousers, ...(worn ? { worn } : {}) }))), hit, step } : null
  }

  private async ball(m: Match, time: number): Promise<EyeLook['ball']> {
    const hit = Math.round(time * FPS), from = Math.max(0, hit - BEFORE), v = await this.places(m, from, FRAMES)
    return v ? Array.from({ length: FRAMES }, (_, i) => ({
      sec: (from + i - hit) / FPS,
      at: [0, 1, 2].map(k => ({ x: v[i * 9 + k * 3], y: v[i * 9 + k * 3 + 1], sure: v[i * 9 + k * 3 + 2] })).filter(p => p.sure > 0),
    })) : []
  }

  // Where the ball may be, 9 numbers a frame; null without the model.
  private reads = 0
  private async places(m: Match, from: number, count: number): Promise<Float32Array | null> {
    const d = this.dir()
    if (!d || !existsSync(this.model()) || !existsSync(runtimePath(d))) return null
    if (this.rest) clearTimeout(this.rest)
    this.reads++
    try {
      return await (this.reader ??= openBallReader(ffmpegBin(), join(d, 'runtime', 'package.json'), this.model())).read(m.videoPath, from, count, new AbortController().signal)
    } catch (e) {
      this.letGo()
      throw e
    } finally {
      this.reads--
      if (this.rest) clearTimeout(this.rest)
      if (!this.reads) this.rest = setTimeout(() => this.letGo(), REST_MS)
    }
  }

  // When an attack was hit, seconds in the video, to begin from; null when it can't be told, or another has been asked for since.
  private asked = 0
  private last: Promise<unknown> = Promise.resolve()
  hit(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, fp: string): Promise<number | null> {
    const mine = ++this.asked
    const next = this.last.catch(() => {}).then(async () => {
      const court = m.court, want = court && mine === this.asked && this.blocks.available() ? hitFrames(dvw, court, m.offsetSec, fp) : null
      if (!court || !want) return null
      const [{ row }, places] = await Promise.all([this.blocks.track(m, dvw, roles, fp), this.places(m, want.from, want.count).catch(e => { console.warn('eye: ball', e); return null })])
      return places ? hitTime({ jump: row.blockTime, places, from: want.from, rally: want.rally, at: want.at, corners: court.corners }) : row.blockTime
    })
    this.last = next
    return next
  }
  private letGo() { this.reader?.close(); this.reader = null }

  private clearing = false
  get running(): boolean { return !!this.making || this.clearing } // also until a stopped one's file is gone

  // protectedPaths: the library's own videos, never written over.
  async start(to: EyeVideo, protectedPaths: string[]): Promise<void> {
    if (this.making) throw new Error(t('書き出し中です。終わるか、キャンセルしてからもう一度試してください'))
    await assertSafeOutputs([to.outPath], protectedPaths)
    await assertNotInUse([to.outPath])
    await checkSpace(dirname(to.outPath))
    const temp = join(dirname(to.outPath), `.vr-${randomUUID()}.mp4`)
    // The page's JPEGs have the whole range of 601; the video says what it is: 709, as the match's own.
    const child = spawn(ffmpegBin(), ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', to.fps, '-i', '-', '-an',
      '-vf', 'scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', temp],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] })
    let err = ''
    child.stderr!.on('data', (b: Buffer) => { err = (err + b.toString('utf8')).slice(-2000) })
    child.stdin!.on('error', () => {}) // told by how it ended
    const now: NonNullable<EyeJob['making']> = { child, temp, to, gone: null, ended: Promise.resolve() }
    now.ended = new Promise<void>((done, fail) => {
      child.on('error', fail)
      child.on('close', code => (code === 0 ? done() : fail(new Error(t('ffmpeg が失敗しました: {0}', err.trim().split('\n').slice(-5).join(' / '))))))
    })
    now.ended.catch(e => { now.gone = e as Error })
    this.making = now
  }

  async frame(jpeg: Uint8Array): Promise<void> {
    const now = this.making
    if (!now) throw new Error(t('キャンセルしました'))
    if (now.gone) { await this.cancel(); throw now.gone }
    if (!now.child.stdin!.write(jpeg)) await Promise.race([once(now.child.stdin!, 'drain'), now.ended.catch(() => {})])
  }

  async finish(): Promise<EyeMade> {
    const now = this.making
    if (!now) throw new Error(t('キャンセルしました'))
    try {
      now.child.stdin!.end()
      await now.ended
      const mine = () => { if (this.making !== now) throw new Error(t('キャンセルしました')) }
      mine()
      if (!(await stat(now.temp)).size) throw new Error(t('動画ファイルが空です。'))
      await flushOutput(now.temp)
      await verifyVideo(now.temp)
      const target = now.to.outPath
      const [outPath] = await publishOrKeep([{ staged: now.temp, target }], n => [target.replace(/(\.mp4)?$/i, (ext = '') => ` (${n})${ext}`)], mine)
      return { outPath, ...(outPath === target ? {} : { inUse: target }) }
    } catch (e) {
      throw new Error(exportMessage(e))
    } finally {
      await rm(now.temp, { force: true }).catch(() => {})
      if (this.making === now) this.making = null
    }
  }

  async cancel(): Promise<void> {
    const now = this.making
    if (!now) return
    this.clearing = true
    this.making = null
    now.child.kill()
    await now.ended.catch(() => {})
    await rm(now.temp, { force: true }).catch(() => {})
    this.clearing = false
  }
}
