// ブロック位置 (チーム専用), the main process's part: runs the detection for a match in the background, one
// match at a time, and keeps what it finds in the library (blocker/<match id>.json), so a match is looked
// at once. Stopping keeps what is done; running again goes on from there.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { ffmpegBin } from '../main/ffmpegPath'
import { runTool } from '../main/rallyCut.ts'
import { writeJSON } from '../main/store' // whole or not at all: the screen reads these while they are written
import { t } from '../shared/i18n'
import type { Match, ParsedDVW, PlayerRole, Side } from '../shared/types'
import { modelPath, openDetector, runtimePath, type Whole } from './blockDetect.ts'
import { BLOCK_ROW_VERSION, blockStamp, blockTargets, matchShift, readRow, trackFrom, type BlockData, type BlockEvent, type BlockRow, type BlockRead, type BlockState, type BlockTarget, type BlockTrack } from './blockSpots.ts'

interface Stored extends BlockData { stamp: string }
interface StoredTrack { stamp: string; track: BlockTrack }

export class BlockJob {
  private ctl: AbortController | null = null
  private now: BlockState['running'] = null
  private writes: Promise<unknown> = Promise.resolve()
  private detector: ReturnType<typeof openDetector> | null = null // the model is opened once

  // dir: where the model and the runtime are (null: not offered). store: the library's folder.
  constructor(private readonly dir: () => string | null, private readonly store: () => string) {}

  available(): boolean {
    const d = this.dir()
    return !!d && existsSync(modelPath(d)) && existsSync(runtimePath(d))
  }

  cancel(): void { this.ctl?.abort() }

  private open(): ReturnType<typeof openDetector> {
    const d = this.dir()
    if (!d || !this.available()) throw new Error(t('解析に使うモデルが、このPCにありません'))
    return (this.detector ??= openDetector(d).catch(e => { this.detector = null; throw e }))
  }

  private check(m: Match): NonNullable<Match['court']> {
    if (!m.court) throw new Error(t('先にコートの四隅を合わせてください'))
    if (!existsSync(m.videoPath)) throw new Error(t('動画が見つかりません'))
    return m.court
  }

  // Reads one attack's frames and keeps them, with what they say of the blockers.
  private async read(m: Match, court: NonNullable<Match['court']>, k: BlockTarget, signal: AbortSignal, urgent: boolean): Promise<BlockRead> {
    const track = await (await this.open())(ffmpegBin(), m.videoPath, court, k, signal, urgent)
    const row = readRow(k, track, await this.shift(m))
    await this.change(m, s => { s.rows = [...s.rows.filter(r => r.fp !== row.fp), row] })
    const file = this.trackFile(m.id, k.fp)
    await mkdir(dirname(file), { recursive: true })
    await writeJSON(file, { stamp: this.stamp(m), track } satisfies StoredTrack)
    return { row, track }
  }

  // How long after the scout's time this match's blocks are, from those read so far (the video and the scout
  // are not in step by a fixed amount; the blocks of one match keep the same distance from the scout's time).
  private async shift(m: Match): Promise<number | undefined> {
    const { rows } = await this.load(m)
    return matchShift(rows.map(r => r.blockTime - r.time))
  }

  private target(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, fp: string) {
    const court = this.check(m)
    const k = blockTargets(dvw, court, m.offsetSec, roles).find(o => o.fp === fp)
    if (!k) throw new Error(t('このアタックが見つかりません'))
    return { court, k }
  }

  private tracking: Promise<unknown> = Promise.resolve() // one attack after another

  // The frames round an attack, for the circles that follow the blockers: read when asked for, and kept.
  track(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, fp: string): Promise<BlockRead> {
    const next = this.tracking.catch(() => {}).then(async () => {
      const { court, k } = this.target(m, dvw, roles, fp)
      const track = await this.kept(m, k)
      return track ? { row: readRow(k, track, await this.shift(m)), track } : this.read(m, court, k, new AbortController().signal, true)
    })
    this.tracking = next
    return next
  }

  private file(matchId: string, kind = '') { return join(this.store(), 'blocker', `${matchId.replace(/[^\w-]/g, '_')}${kind}.json`) }

  private stamp(m: Match) { return m.court ? blockStamp(m.court, m.offsetSec) : '' }

  // The frames round an attack, one file each: a whole match's in one would be read and written over and
  // over, on the thread that also serves the video.
  private trackFile(matchId: string, fp: string) {
    return join(this.file(matchId, '.frames').replace(/\.json$/, ''), `${createHash('sha1').update(fp).digest('hex').slice(0, 20)}.json`)
  }

  // Those kept for this court and offset, over this stretch of time; else null.
  private async kept(m: Match, k: BlockTarget): Promise<BlockTrack | null> {
    const s = await readFile(this.trackFile(m.id, k.fp), 'utf8').then(x => JSON.parse(x) as StoredTrack, () => null)
    return s && s.stamp === this.stamp(m) && s.track.fp === k.fp && s.track.from === trackFrom(k.time) ? s.track : null
  }

  private async load(m: Match): Promise<Stored> {
    const stamp = this.stamp(m)
    const s = await readFile(this.file(m.id), 'utf8').then(x => JSON.parse(x) as Stored, () => null)
    return s && s.stamp === stamp ? s : { stamp, rows: [], excluded: [] }
  }

  // One write after another, each reading what the last one left.
  private queue(write: () => Promise<void>): Promise<void> {
    const next = this.writes.catch(() => {}).then(write)
    this.writes = next
    return next
  }

  private change(m: Match, edit: (s: Stored) => void): Promise<void> {
    return this.queue(async () => {
      const s = await this.load(m)
      edit(s)
      await mkdir(join(this.store(), 'blocker'), { recursive: true })
      await writeJSON(this.file(m.id), s)
    })
  }

  async state(m: Match): Promise<BlockState> {
    const { rows, excluded } = await this.load(m)
    return { rows, excluded, running: this.now }
  }

  exclude(m: Match, fp: string, on: boolean): Promise<void> {
    return this.change(m, s => { s.excluded = [...s.excluded.filter(x => x !== fp), ...(on ? [fp] : [])] })
  }

  // Everybody on the court, in frames counted from `time` (打つ瞬間の目線, eyeJob.ts).
  async people(m: Match, time: number, whole: Whole): Promise<BlockTrack['frames']> {
    const court = this.check(m)
    return (await (await this.open())(ffmpegBin(), m.videoPath, court, { fp: '', near: true, time }, new AbortController().signal, true, whole)).frames
  }

  // The match's attacks whose frames are not kept yet; defend: only one side's blockers.
  async run(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, defend: Side | null, emit: (e: BlockEvent) => void): Promise<void> {
    if (this.ctl) throw new Error(t('解析中です。終わるか、中止してからもう一度試してください'))
    const court = this.check(m)
    const ctl = new AbortController()
    this.ctl = ctl
    let error: string | undefined
    try {
      const stored = await this.load(m)
      const done = new Map(stored.rows.map(r => [r.fp, r]))
      const shift = matchShift(stored.rows.map(r => r.blockTime - r.time))
      const refreshed = new Map<string, BlockRow>()
      const todo: BlockTarget[] = []
      for (const k of blockTargets(dvw, court, m.offsetSec, roles)) {
        ctl.signal.throwIfAborted()
        if (defend && k.side === defend) continue
        const track = await this.kept(m, k)
        if (!track) todo.push(k)
        else if (done.get(k.fp)?.v !== BLOCK_ROW_VERSION) refreshed.set(k.fp, readRow(k, track, shift))
      }
      if (refreshed.size) {
        ctl.signal.throwIfAborted()
        await this.change(m, s => {
          s.rows = [...s.rows.filter(r => !refreshed.has(r.fp)), ...refreshed.values()]
        })
        for (const row of refreshed.values()) emit({ kind: 'row', matchId: m.id, done: 0, total: todo.length, row })
      }
      this.now = { matchId: m.id, done: 0, total: todo.length }
      if (todo.length) await this.open()
      // The next attack's frames are taken out of the video while the model is at this one's.
      const start = (i: number) => {
        const p = i < todo.length ? this.read(m, court, todo[i], ctl.signal, false) : null
        p?.catch(() => {}) // heard of when its turn comes
        return p
      }
      let ahead = start(0)
      for (let i = 0; i < todo.length; i++) {
        ctl.signal.throwIfAborted()
        const now = ahead!
        ahead = start(i + 1)
        const { row } = await now
        this.now = { matchId: m.id, done: i + 1, total: todo.length }
        emit({ kind: 'row', matchId: m.id, done: i + 1, total: todo.length, row })
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') error = (e as Error).message
    } finally {
      ctl.abort() // one read ahead of where it stopped goes no further
      this.ctl = null
      this.now = null
      emit({ kind: 'end', matchId: m.id, ...(error ? { error } : {}) })
    }
  }

  // The picture at a time of the match's video, as a data: URL (what the page's content policy lets it show).
  async frame(m: Match, time: number): Promise<string> {
    const jpeg = await runTool(ffmpegBin(), ['-v', 'error', '-ss', Math.max(0, time).toFixed(3), '-i', m.videoPath, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '4', '-f', 'image2pipe', '-c:v', 'mjpeg', '-'], { binary: true })
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`
  }
}
