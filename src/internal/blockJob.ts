// ブロック位置 (チーム専用), the main process's part: runs the detection for a match in the background, one
// match at a time, and keeps what it finds in the library (blocker/<match id>.json), so a match is looked
// at once. Stopping keeps what is done; running again goes on from there.
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ffmpegBin } from '../main/ffmpegPath'
import { runTool } from '../main/rallyCut.ts'
import { writeJSON } from '../main/store' // whole or not at all: the screen reads these while they are written
import { t } from '../shared/i18n'
import type { Match, ParsedDVW, PlayerRole, Side } from '../shared/types'
import { modelPath, openDetector, runtimePath } from './blockDetect.ts'
import { blockStamp, blockTargets, readRow, trackFrom, type BlockData, type BlockEvent, type BlockRead, type BlockRow, type BlockState, type BlockTarget, type BlockTrack } from './blockSpots.ts'

interface Stored extends BlockData { stamp: string }
interface Tracks { stamp: string; tracks: Record<string, BlockTrack> }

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
    const row = readRow(k, track)
    await this.change(m, s => { s.rows = [...s.rows.filter(r => r.fp !== row.fp), row] })
    await this.queue(async () => {
      const tracks = await this.tracks(m)
      await mkdir(join(this.store(), 'blocker'), { recursive: true })
      await writeJSON(this.file(m.id, '.tracks'), { stamp: tracks.stamp, tracks: { ...tracks.tracks, [k.fp]: track } } satisfies Tracks)
    })
    return { row, track }
  }

  private target(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, fp: string) {
    const court = this.check(m)
    const k = blockTargets(dvw, court, m.offsetSec, roles).find(o => o.fp === fp)
    if (!k) throw new Error(t('ブロックが2枚か3枚のアタックではありません'))
    return { court, k }
  }

  private tracking: Promise<unknown> = Promise.resolve() // one attack after another

  // The frames round an attack, for the circles that follow the blockers: read when asked for, and kept.
  track(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, fp: string): Promise<BlockRead> {
    const next = this.tracking.catch(() => {}).then(async () => {
      const { court, k } = this.target(m, dvw, roles, fp)
      const track = (await this.tracks(m)).tracks[fp]
      // One kept over another stretch of time is read again.
      return track?.from === trackFrom(k.time) ? { row: readRow(k, track), track } : this.read(m, court, k, new AbortController().signal, true)
    })
    this.tracking = next
    return next
  }

  // One attack, now (the card on the main screen); a match's run going on is left alone.
  async one(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, fp: string): Promise<BlockRow> {
    const { court, k } = this.target(m, dvw, roles, fp)
    return (await this.read(m, court, k, new AbortController().signal, true)).row
  }

  private file(matchId: string, kind = '') { return join(this.store(), 'blocker', `${matchId.replace(/[^\w-]/g, '_')}${kind}.json`) }

  private stamp(m: Match) { return m.court ? blockStamp(m.court, m.offsetSec) : '' }

  private async tracks(m: Match): Promise<Tracks> {
    const stamp = this.stamp(m)
    const s = await readFile(this.file(m.id, '.tracks'), 'utf8').then(x => JSON.parse(x) as Tracks, () => null)
    return s && s.stamp === stamp ? s : { stamp, tracks: {} }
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

  // The match's attacks with two or three blockers that are not done yet; defend: only one side's blockers.
  async run(m: Match, dvw: ParsedDVW, roles: Record<string, PlayerRole>, defend: Side | null, emit: (e: BlockEvent) => void): Promise<void> {
    if (this.ctl) throw new Error(t('解析中です。終わるか、中止してからもう一度試してください'))
    const court = this.check(m)
    const opening = this.open()
    const ctl = new AbortController()
    this.ctl = ctl
    let error: string | undefined
    try {
      const done = new Set((await this.load(m)).rows.map(r => r.fp))
      const todo = blockTargets(dvw, court, m.offsetSec, roles).filter(k => !done.has(k.fp) && (!defend || k.side !== defend))
      this.now = { matchId: m.id, done: 0, total: todo.length }
      await opening
      for (const [i, k] of todo.entries()) {
        ctl.signal.throwIfAborted()
        const { row } = await this.read(m, court, k, ctl.signal, false)
        this.now = { matchId: m.id, done: i + 1, total: todo.length }
        emit({ kind: 'row', matchId: m.id, done: i + 1, total: todo.length, row })
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') error = (e as Error).message
    } finally {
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
