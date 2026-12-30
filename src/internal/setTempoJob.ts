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
import { setKinds, teamShirts, placeOf, type Body } from './setPlace.ts'
import { askThread, ThreadGone } from './askThread.ts'
import { lookAhead } from './lookAhead.ts'
import { openPlaces } from './setPlaceDetect.ts'
import { openBallReader, type BallReader } from './ballDetect.ts'
import { runtimePath } from './blockDetect.ts'
import { blockStamp } from './blockSpots.ts'
import { rallyFrames, tempoRallies, loneSets, tempoRows, type Measured, type TempoData, type TempoEvent, type SetSpot, type TempoRow, type TempoState } from './setTempo.ts'
import makeWorker from './setTempoWorker?nodeWorker'

interface Stored extends TempoData { stamp: string }
interface People { [fp: string]: { time: number; x: number; frames: Body[][] } } // round each set: when, and where across the picture the ball was
const VERSION = 6 // of the way the sets are worked out
// What there is so far can be checked while the rest is read: worked out after the first rally, then every so often.
const EVERY_MS = 20_000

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

  // Where each set whose moment is sure was made, from the people round it, those kept first. final: every rally is
  // in; before that the shirts may not be told apart yet, and then no place is clear.
  private async place<T extends SetSpot>(m: Match, dvw: ParsedDVW, sets: T[], final: boolean, open: () => ReturnType<typeof openPlaces>, signal: AbortSignal): Promise<T[]> {
    const sure = sets.filter(r => r.setSure), file = this.file(m.id, '.people.json')
    const people: People = await readFile(file, 'utf8').then(x => JSON.parse(x) as People, () => ({}))
    const short = (v: number) => Math.round(v * 10) / 10
    let unsaved = 0
    try {
      const todo = sure.filter(r => {
        const had = people[r.setFp]
        return !(had && Math.abs(had.time - r.set) <= 0.02 && Math.abs(had.x - r.setAt.x) <= 0.02)
      })
      for await (const [r, frames] of lookAhead(todo, 2, async r => (await open())(ffmpegBin(), m.videoPath, r.set, r.setAt, signal))) {
        signal.throwIfAborted()
        people[r.setFp] = { time: r.set, x: r.setAt.x, frames: frames.map(f => f.map(b => ({ x0: short(b.x0), y0: short(b.y0), x1: short(b.x1), y1: short(b.y1), color: b.color }))) }
        unsaved++
      }
    } finally { if (unsaved) await writeJSON(file, people) }
    const how = setKinds(dvw), around = (r: SetSpot) => ({ side: r.side, near: r.near, ball: r.setAt, flight: r.flight, frames: people[r.setFp].frames, ...how(r) }), shirts = teamShirts(m.court!, sure.map(around))
    return sets.map(r => {
      const place = r.setSure ? placeOf(m.court!, around(r), shirts) : null
      return { ...r, place: place && !final && !shirts ? { ...place, clear: false } : place }
    })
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
      const rallies = tempoRallies(dvw, m.court, m.offsetSec), total = rallies.length
      this.now = { matchId: m.id, done: 0, total }
      emit({ kind: 'progress', ...this.now })
      const w = worker = makeWorker({ workerData: { corners: m.court.corners } })
      const ask = askThread<Measured[]>(w)
      ctl.signal.addEventListener('abort', () => void w.terminate(), { once: true }) // 中止 waits for no answer
      const d = this.dir()!
      const open = () => { ctl.signal.throwIfAborted(); return (reader ??= openBallReader(ffmpegBin(), join(d, 'runtime', 'package.json'), this.model())) }

      let look: ReturnType<typeof openPlaces> | null = null
      const before = (await this.load(m)).read // a reading taken up again: nothing new to show until it is past this
      let shown = 0
      let working: Promise<unknown> = Promise.resolve() // on the rally before, while the next one's frames are read
      const show = async (read: number) => {
        const found = await ask('measure'), sets = tempoRows(dvw, found), alone = loneSets(dvw, found), placed = read === total
        const all = await this.place<SetSpot>(m, dvw, [...sets, ...alone], placed, () => (look ??= openPlaces(d)), ctl.signal)
        const rows = all.slice(0, sets.length) as TempoRow[], lone = all.slice(sets.length)
        await this.change(m, s => { Object.assign(s, { rows, lone, read, total, placed }) })
        shown = Date.now()
        emit({ kind: 'rows', matchId: m.id })
      }
      let done = 0
      const read = async (r: (typeof rallies)[number]) => {
        const { from, count } = rallyFrames(r)
        return { from, places: await this.places(m, r.key, from, count, open, ctl.signal) }
      }
      for await (const [r, { from, places }] of lookAhead(rallies, 1, read)) {
        ctl.signal.throwIfAborted()
        await working
        const now = ++done
        working = ask({ rally: r, places, from }).then(() => (now === total || (now > before && Date.now() - shown > EVERY_MS) ? show(now) : undefined))
        working.catch(() => {}) // heard of when its turn comes
        this.now = { matchId: m.id, done, total }
        emit({ kind: 'progress', ...this.now })
      }
      await working
    } catch (e) {
      if (!ctl.signal.aborted) {
        console.error(e)
        error = e instanceof ThreadGone ? t('解析の処理が止まりました。もう一度解析し、それでも止まるときはアプリを開き直してください') : (e as Error).message
      }
    } finally {
      ctl.abort() // the rally read ahead of where it stopped goes no further
      ;(reader as BallReader | null)?.close()
      void (worker as Worker | null)?.terminate()
      this.ctl = null
      this.now = null
      emit({ kind: 'end', matchId: m.id, ...(error ? { error } : {}) })
    }
  }
}
