/// <reference types="electron-vite/node" />
// セットのタイミング (チーム専用), the main process's part: reads a match's rallies in the background, one match at a
// time, and keeps what it finds in the library (tempo/<match id>.json). The ball's places are kept too, a file
// for each rally (tempo/<match id>.ball/), so stopping loses nothing, and a court fitted again or a better way of
// working the sets out does not mean reading the video again.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Worker } from 'node:worker_threads'
import { ffmpegBin } from '../main/ffmpegPath'
import { writeJSON } from '../main/store'
import { t } from '../shared/i18n'
import type { Match, ParsedDVW } from '../shared/types'
import { teamShirts, placeOf, type Body } from './setPlace.ts'
import { openPlaces } from './setPlaceDetect.ts'
import { openBallReader, type BallReader } from './ballDetect.ts'
import { runtimePath } from './blockDetect.ts'
import { blockStamp } from './blockSpots.ts'
import { rallyFrames, tempoRallies, loneSets, tempoRows, type Measured, type TempoData, type TempoEvent, type SetSpot, type TempoState } from './setTempo.ts'
import makeWorker from './setTempoWorker?nodeWorker'

interface Stored extends TempoData { stamp: string }
interface People { [fp: string]: { time: number; x: number; frames: Body[][] } } // round each set: when, and where across the picture the ball was
const VERSION = 3 // of the way the sets are worked out
const EVERY = 15 // rallies between two looks at what there is so far

export class SetTempoJob {
  private ctl: AbortController | null = null
  private now: TempoState['running'] = null
  private writes: Promise<unknown> = Promise.resolve()

  // dir: where the runtime is. model: the ball model's file. store: the library's folder.
  constructor(private readonly dir: () => string | null, private readonly model: () => string, private readonly store: () => string) {}

  available(): boolean { const d = this.dir(); return !!d && existsSync(this.model()) && existsSync(runtimePath(d)) }
  cancel(): void { this.ctl?.abort() }

  private file(id: string, kind: string) { return join(this.store(), 'tempo', `${id.replace(/[^\w-]/g, '_')}${kind}`) }
  private stamp(m: Match) { return m.court ? `${VERSION}|${blockStamp(m.court, m.offsetSec)}` : '' }

  private async load(m: Match): Promise<Stored> {
    const s = await readFile(this.file(m.id, '.json'), 'utf8').then(x => JSON.parse(x) as Stored, () => null)
    const stamp = this.stamp(m)
    return s && s.stamp === stamp ? s : { stamp, rows: [], lone: [], read: 0, total: 0, placed: false, excluded: s?.excluded ?? [] } // the exclusions name plays, not places: they stay
  }

  // One write after another, each reading what the last one left.
  private change(m: Match, edit: (s: Stored) => void): Promise<void> {
    const next = this.writes.catch(() => {}).then(async () => {
      const s = await this.load(m)
      edit(s)
      await mkdir(join(this.store(), 'tempo'), { recursive: true })
      await writeJSON(this.file(m.id, '.json'), s)
    })
    this.writes = next
    return next
  }

  async state(m: Match): Promise<TempoState> {
    const { rows, lone, read, total, placed, excluded } = await this.load(m)
    return { rows, lone, read, total, placed, excluded, running: this.now }
  }

  exclude(m: Match, fp: string, on: boolean): Promise<void> {
    return this.change(m, s => { s.excluded = [...s.excluded.filter(x => x !== fp), ...(on ? [fp] : [])] })
  }

  // The ball's places over a rally: those kept for this video and these frames, else read now and kept.
  private async places(m: Match, key: string, from: number, count: number, reader: () => BallReader, signal: AbortSignal): Promise<Float32Array> {
    const dir = this.file(m.id, '.ball')
    const file = join(dir, `${createHash('sha1').update(JSON.stringify([m.videoPath, key, from, count])).digest('hex').slice(0, 20)}.bin`)
    const kept = await readFile(file).catch(() => null)
    if (kept?.length === count * 36) return new Float32Array(Uint8Array.from(kept).buffer)
    const made = await reader().read(m.videoPath, from, count, signal)
    await mkdir(dir, { recursive: true })
    await writeFile(`${file}.tmp`, new Uint8Array(made.buffer, made.byteOffset, made.byteLength))
    await rename(`${file}.tmp`, file)
    return made
  }

  // The people round the sets whose moment is sure, those kept first; then where each set was made.
  private async place(m: Match, signal: AbortSignal, step: (done: number, of: number) => void): Promise<void> {
    const { rows, lone } = await this.load(m), sure = [...rows, ...lone].filter(r => r.setSure), file = this.file(m.id, '.people.json')
    const people: People = await readFile(file, 'utf8').then(x => JSON.parse(x) as People, () => ({}))
    const short = (v: number) => Math.round(v * 10) / 10
    let look: Awaited<ReturnType<typeof openPlaces>> | null = null, unsaved = 0
    try {
      for (const [i, r] of sure.entries()) {
        signal.throwIfAborted()
        const had = people[r.setFp]
        if (!had || Math.abs(had.time - r.set) > 0.02 || Math.abs(had.x - r.setAt.x) > 0.02) {
          look ??= await openPlaces(this.dir()!)
          const frames = await look(ffmpegBin(), m.videoPath, r.set, r.setAt, signal)
          people[r.setFp] = { time: r.set, x: r.setAt.x, frames: frames.map(f => f.map(b => ({ x0: short(b.x0), y0: short(b.y0), x1: short(b.x1), y1: short(b.y1), color: b.color }))) }
          unsaved++
        }
        step(i + 1, sure.length)
      }
    } finally { if (unsaved) await writeJSON(file, people) }
    const around = (r: SetSpot) => ({ side: r.side, near: r.near, ball: r.setAt, frames: people[r.setFp].frames }), shirts = teamShirts(m.court!, sure.map(around))
    const places = new Map(sure.map(r => [r.setFp, placeOf(m.court!, around(r), shirts)]))
    await this.change(m, s => { const put = <T extends SetSpot>(r: T): T => ({ ...r, place: places.get(r.setFp) ?? null }); s.rows = s.rows.map(put); s.lone = s.lone.map(put); s.placed = true })
  }

  async run(m: Match, dvw: ParsedDVW, emit: (e: TempoEvent) => void): Promise<void> {
    if (this.ctl) throw new Error(t('解析中です。終わるか、中止してからもう一度試してください'))
    if (!m.court) throw new Error(t('先にコートの四隅を合わせてください'))
    if (!existsSync(m.videoPath)) throw new Error(t('動画が見つかりません'))
    if (!this.available()) throw new Error(t('解析に使うモデルが、このPCにありません'))
    const ctl = new AbortController()
    this.ctl = ctl
    let error: string | undefined, reader: BallReader | null = null, worker: Worker | null = null
    try {
      const rallies = tempoRallies(dvw, m.court, m.offsetSec), total = rallies.length, steps = Math.round(total * 1.1) // the last tenth: the setters' places
      this.now = { matchId: m.id, done: 0, total: steps }
      emit({ kind: 'progress', ...this.now })
      const w = worker = makeWorker({ workerData: { corners: m.court.corners } })
      let answer: { done: (f: Measured[]) => void; fail: (e: Error) => void } | null = null
      const lose = (e: Error) => { answer?.fail(e); answer = null }
      w.on('message', ({ found, error: e }: { found?: Measured[]; error?: string }) => { if (e) lose(new Error(e)); else { answer?.done(found!); answer = null } })
      w.on('error', e => lose(e as Error))
      w.on('exit', () => lose(new Error('the timing thread stopped')))
      const ask = (msg: unknown) => new Promise<Measured[]>((done, fail) => { answer = { done, fail }; w.postMessage(msg) })
      const d = this.dir()!
      const open = () => (reader ??= openBallReader(ffmpegBin(), join(d, 'runtime', 'package.json'), this.model()))

      let working: Promise<unknown> = Promise.resolve() // on the rally before, while the next one's frames are read
      const show = async (read: number) => {
        const found = await ask('measure'), rows = tempoRows(dvw, found), lone = loneSets(dvw, found)
        await this.change(m, s => { s.rows = rows; s.lone = lone; s.read = read; s.total = total; s.placed = false })
        emit({ kind: 'rows', matchId: m.id })
      }
      for (const [i, r] of rallies.entries()) {
        ctl.signal.throwIfAborted()
        const { from, count } = rallyFrames(r)
        const places = await this.places(m, r.key, from, count, open, ctl.signal)
        await working
        const done = i + 1
        working = ask({ rally: r, places, from }).then(() => (done % EVERY === 0 || done === total ? show(done) : undefined))
        working.catch(() => {}) // heard of when its turn comes
        this.now = { matchId: m.id, done, total: steps }
        emit({ kind: 'progress', ...this.now })
      }
      await working
      await this.place(m, ctl.signal, (i, of) => { this.now = { matchId: m.id, done: total + Math.floor((steps - total) * i / of), total: steps }; emit({ kind: 'progress', ...this.now }) })
    } catch (e) {
      if (!ctl.signal.aborted) error = (e as Error).message
    } finally {
      ;(reader as BallReader | null)?.close()
      void (worker as Worker | null)?.terminate()
      this.ctl = null
      this.now = null
      emit({ kind: 'end', matchId: m.id, ...(error ? { error } : {}) })
    }
  }
}
