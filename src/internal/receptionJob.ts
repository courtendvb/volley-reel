// レセプション位置 (チーム専用), the main process's part: reads a match's serves in the background, one
// match at a time, and keeps what the pictures showed in the library (reception/<match id>.json), so a
// serve is looked at once. Stopping keeps what is done; running again goes on from there.
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ffmpegBin } from '../main/ffmpegPath'
import { writeJSON } from '../main/store' // whole or not at all: the screen reads these while they are written
import { t } from '../shared/i18n'
import type { Segment } from '../shared/rallyCut'
import type { Match, ParsedDVW } from '../shared/types'
import { carryReception, SLIP_SEC } from './receptionCarry.ts'
import { lookAhead } from './lookAhead.ts'
import { modelPath, openDetector, runtimePath } from './receptionDetect.ts'
import { contactSpot, COURT_W, HALF_L, pendingReceptions, receptionPaths, receptionTargets, settle, spotAt, trackFrom, ROW_VERSION, type ReceptionEvent, type ReceptionRow, type ReceptionState, type ReceptionTrack } from './receptionSpots.ts'
import type { ServeRead } from './serveRead'
import { serveStart } from './serveStart'
import { openStarts } from './serveStartDetect'
import { receptionTimingHint, serveTimingHint } from './serveTimingHint'

interface Stored { stamp: string; rows: ReceptionRow[] }

// What the rows were read with: another court or offset makes them another picture's.
const stampOf = (m: Match) => JSON.stringify([m.court?.corners, m.court?.nearSet1, m.court?.changeRule, m.offsetSec, ...(m.court?.set3Change ? [m.court.set3Change] : [])])

// 「トラッキング」's serves, each with the marks it was read under.
interface KeptServes { stamp: string; serves: Record<string, { mark: string; read: ServeRead | null }> }
const SERVES_VERSION = 2 // raise when the reading changes
const servesStamp = (m: Match) => `${SERVES_VERSION}|${ROW_VERSION}|${stampOf(m)}`
const markKey = (m: Match, fp: string) => JSON.stringify([m.serveMarks?.[fp]?.hit, m.serveMarks?.[fp]?.touch])

// The full match a rallies-only cut was made from, its scout, and the stretches the cut kept.
export interface CutSource { match: Match; dvw: Pick<ParsedDVW, 'plays'>; segs: Segment[] }

// The same camera: what was read of one holds for the other.
const viewOf = (m: Match) => JSON.stringify([m.court?.corners, m.court?.nearSet1, m.court?.changeRule, ...(m.court?.set3Change ? [m.court.set3Change] : [])])

const readJSONOr = <T>(file: string): Promise<T | null> => readFile(file, 'utf8').then(x => JSON.parse(x) as T, () => null).catch(() => null)

// Is a kept movement over the stretch round this moment? One taken over from the full video may start a
// fraction of a second off.
const sameStretch = (tr: ReceptionTrack, at: number, earlyScout?: boolean) => Math.abs(tr.from - trackFrom(at, earlyScout)) < SLIP_SEC

export class ReceptionJob {
  private ctl: AbortController | null = null
  private now: ReceptionState['running'] = null
  private detector: ReturnType<typeof openDetector> | null = null // the model is opened once

  // dir: where the model and the runtime are (null: not offered). store: the library's folder. source: what a
  // rallies-only cut was made from (null for any other match).
  constructor(private readonly dir: () => string | null, private readonly store: () => string, private readonly source: (m: Match) => Promise<CutSource | null> = async () => null) {}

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

  private starts: ReturnType<typeof openStarts> | null = null
  private openStarts(): ReturnType<typeof openStarts> {
    const d = this.dir()
    if (!d || !this.available()) throw new Error(t('解析に使うモデルが、このPCにありません'))
    return (this.starts ??= openStarts(d).catch(e => { this.starts = null; throw e }))
  }

  private tracking: Promise<unknown> = Promise.resolve() // one serve's movement after another

  // The movement round one serve, for the circles that follow: read when asked for, and kept.
  track(m: Match, dvw: ParsedDVW, fp: string): Promise<ReceptionTrack> {
    const next = this.tracking.catch(() => {}).then(async () => {
      const court = m.court
      if (!court || !existsSync(m.videoPath)) throw new Error(t('動画が見つかりません'))
      const { rows } = await this.load(m)
      const k = receptionTargets(dvw, court, m.offsetSec, undefined, m.serveMarks, rows).find(o => o.fp === fp)
      if (!k) throw new Error(t('サーブが見つかりません'))
      const file = this.file(m.id).replace(/\.json$/, '.tracks.json'), stamp = stampOf(m)
      const saved = await readFile(file, 'utf8').then(x => JSON.parse(x) as { stamp: string; tracks: Record<string, ReceptionTrack> }, () => null)
      const tracks = saved?.stamp === stamp ? saved.tracks : {}
      // One kept over another stretch of time is read again.
      if (tracks[fp]?.at === k.at && sameStretch(tracks[fp], k.at, k.earlyScout)) return tracks[fp]
      const made = await (await this.open()).track(ffmpegBin(), m.videoPath, court, k, new AbortController().signal, tracks[fp])
      await mkdir(join(this.store(), 'reception'), { recursive: true })
      await writeJSON(file, { stamp, tracks: { ...tracks, [fp]: made } })
      return made
    })
    this.tracking = next
    return next
  }

  // The serves whose movement is already kept.
  async tracked(m: Match, dvw: ParsedDVW): Promise<string[]> {
    if (!m.court) return []
    const file = this.file(m.id).replace(/\.json$/, '.tracks.json'), stamp = stampOf(m)
    const saved = await readFile(file, 'utf8').then(x => JSON.parse(x) as { stamp: string; tracks: Record<string, ReceptionTrack> }, () => null).catch(() => null)
    if (saved?.stamp !== stamp) return []
    const { rows } = await this.load(m)
    return receptionTargets(dvw, m.court, m.offsetSec, undefined, m.serveMarks, rows).filter(k => saved.tracks[k.fp]?.at === k.at && sameStretch(saved.tracks[k.fp], k.at, k.earlyScout)).map(k => k.fp)
  }

  // What the full video's reading holds for its cut, put beside what the cut has: nothing is read twice.
  private async carry(m: Match, dvw: ParsedDVW, stored: Stored): Promise<void> {
    const src = await this.source(m)
    if (!src || !m.court || !src.match.court || viewOf(src.match) !== viewOf(m)) return
    const base = this.file(src.match.id), stamp = stampOf(src.match)
    const rows = await readJSONOr<Stored>(base)
    const tracks = await readJSONOr<{ stamp: string; tracks: Record<string, ReceptionTrack> }>(base.replace(/\.json$/, '.tracks.json'))
    const got = carryReception(
      { rows: rows?.stamp === stamp ? rows.rows : [], tracks: tracks?.stamp === stamp ? tracks.tracks : {} },
      { id: src.match.id, offsetSec: src.match.offsetSec, dvw: src.dvw }, { id: m.id, offsetSec: m.offsetSec, dvw }, src.segs,
      receptionTargets(dvw, m.court, m.offsetSec, undefined, m.serveMarks, stored.rows))
    await mkdir(join(this.store(), 'reception'), { recursive: true })
    const have = new Set(stored.rows.filter(r => r.v === ROW_VERSION).map(r => r.fp))
    const added = got.rows.filter(r => !have.has(r.fp))
    if (added.length) {
      stored.rows = [...stored.rows.filter(r => !added.some(a => a.fp === r.fp)), ...added]
      await writeJSON(this.file(m.id), stored)
    }
    const file = this.file(m.id).replace(/\.json$/, '.tracks.json')
    const mine = await readJSONOr<{ stamp: string; tracks: Record<string, ReceptionTrack> }>(file)
    const kept = mine?.stamp === stampOf(m) ? mine.tracks : {}
    if (Object.keys(got.tracks).some(fp => !kept[fp])) await writeJSON(file, { stamp: stampOf(m), tracks: { ...got.tracks, ...kept } })
  }

  private file(matchId: string) { return join(this.store(), 'reception', `${matchId.replace(/[^\w-]/g, '_')}.json`) }

  private async load(m: Match): Promise<Stored> {
    const stamp = stampOf(m)
    const s = await readFile(this.file(m.id), 'utf8').then(x => JSON.parse(x) as Stored, () => null)
    return s && s.stamp === stamp ? s : { stamp, rows: [] }
  }

  async state(m: Match): Promise<ReceptionState> {
    return { rows: (await this.load(m)).rows, running: this.now }
  }

  async timing(m: Match, dvw: ParsedDVW, fp: string) {
    const { rows } = await this.load(m)
    const auto = rows.find(r => r.fp === fp)?.auto
    const cachedHit = auto?.touch === m.serveMarks?.[fp]?.touch ? auto?.hit : undefined
    const hint = await serveTimingHint(ffmpegBin(), m, dvw, fp, true, { cachedHit })
    if (!hint || !m.court || m.serveMarks?.[fp]?.touch !== undefined) return hint
    const saved = await readJSONOr<{ stamp: string; tracks: Record<string, ReceptionTrack> }>(this.file(m.id).replace(/\.json$/, '.tracks.json'))
    const track = saved?.stamp === stampOf(m) ? saved.tracks[fp] : undefined
    if (!track) return hint
    const targets = receptionTargets(dvw, m.court, m.offsetSec, undefined, m.serveMarks, rows)
    const k = targets.find(o => o.fp === fp)
    if (!k?.receiver) return hint
    const three = settle(targets, rows).get(fp)
    if (!three) return hint
    return receptionTimingHint({ ffmpeg: ffmpegBin(), match: m, k, three, track, hint }).catch(() => hint)
  }

  // A serve for 「トラッキング」: its two moments, where the server stood and where the receiver did at the touch, kept once read. null: the
  // video gave nothing. undefined: the run through the match has not come to it yet.
  async serve(m: Match, dvw: ParsedDVW, fp: string): Promise<ServeRead | null | undefined> {
    if (!m.court) return null
    const { rows } = await this.load(m)
    const targets = receptionTargets(dvw, m.court, m.offsetSec, undefined, m.serveMarks, rows), k = targets.find(o => o.fp === fp)
    if (!k) return null
    if (pendingReceptions([k], rows).length) return undefined
    const kept = await this.serves(m)
    if (kept[fp] !== undefined) return kept[fp]
    const three = settle(targets, rows).get(fp), slot = k.receiver
    // Followed first: the touch is looked for round the three as they move.
    const track = three && slot ? await this.track(m, dvw, fp).catch(() => null) : null
    const mark = m.serveMarks?.[fp], hint = await this.timing(m, dvw, fp)
    const hit = mark?.hit ?? hint?.hit, touch = mark?.touch ?? hint?.touch
    let read: ServeRead | null = null
    if (hit !== undefined && touch !== undefined) {
      let spot: ServeRead['spot'] = null
      if (track && three && slot && !three[slot].guess && touch >= track.from && touch <= track.from + (track.frames.length - 1) * track.step) {
        const paths = receptionPaths(track, three, k), p = k.near ? spotAt(paths[slot], track, touch) : contactSpot(paths, slot, track, three, touch)
        spot = { u: Math.max(0, Math.min(1, p.x / COURT_W)), v: Math.max(0, Math.min(0.4999, 0.5 - p.d / (2 * HALF_L))) }
      }
      const from = await (await this.openStarts())(ffmpegBin(), m.videoPath, m.court, !k.near, hit)
      read = { hit, touch, start: serveStart(m.court, !k.near, from), source: hint?.source ?? 'scout', contact: !!hint?.contact, ...(hint?.contact?.receiver !== undefined ? { receiver: hint.contact.receiver } : {}), spot }
    }
    const save = this.saving.catch(() => {}).then(async () => {
      const file = this.servesFile(m.id), had = await readJSONOr<KeptServes>(file)
      await mkdir(join(this.store(), 'reception'), { recursive: true })
      await writeJSON(file, { stamp: servesStamp(m), serves: { ...(had?.stamp === servesStamp(m) ? had.serves : {}), [fp]: { mark: markKey(m, fp), read } } })
    })
    this.saving = save
    await save
    return read
  }

  // Those read so far, but for the ones marked otherwise since.
  async serves(m: Match): Promise<Record<string, ServeRead | null>> {
    const kept = await readJSONOr<KeptServes>(this.servesFile(m.id))
    if (kept?.stamp !== servesStamp(m)) return {}
    return Object.fromEntries(Object.entries(kept.serves).filter(([fp, s]) => s.mark === markKey(m, fp)).map(([fp, s]) => [fp, s.read]))
  }

  private saving: Promise<unknown> = Promise.resolve()
  private servesFile(matchId: string) { return this.file(matchId).replace(/\.json$/, '.serves.json') }

  // The match's serves that are not read yet.
  async run(m: Match, dvw: ParsedDVW, emit: (e: ReceptionEvent) => void): Promise<void> {
    if (this.ctl) throw new Error(t('解析中です。終わるか、中止してからもう一度試してください'))
    const court = m.court
    if (!this.available()) throw new Error(t('解析に使うモデルが、このPCにありません'))
    if (!court) throw new Error(t('先にコートの四隅を合わせてください'))
    if (!existsSync(m.videoPath)) throw new Error(t('動画が見つかりません'))
    const ctl = new AbortController()
    this.ctl = ctl
    let error: string | undefined
    try {
      const stored = await this.load(m)
      // Failing to take over only means reading those serves again.
      if (m.rallyCut) await this.carry(m, dvw, stored).catch(e => console.error(e))
      const targets = receptionTargets(dvw, court, m.offsetSec, undefined, m.serveMarks, stored.rows)
      const todo = pendingReceptions(targets, stored.rows)
      const saved = new Map(stored.rows.map(r => [r.fp, r]))
      this.now = { matchId: m.id, done: 0, total: todo.length }
      const detector = await this.open()
      await mkdir(join(this.store(), 'reception'), { recursive: true })
      // The next serve's hit and frames are looked for while the model is at this one's.
      const read = async (k: (typeof todo)[number]): Promise<ReceptionRow> => {
        ctl.signal.throwIfAborted()
        if (!k.manual && !k.auto) {
          const hint = await serveTimingHint(ffmpegBin(), m, dvw, k.fp, false, { signal: ctl.signal })
          k.auto = { touch: m.serveMarks?.[k.fp]?.touch }
          if (hint?.source === 'video') {
            k.auto.hit = hint.hit
            k.at = hint.hit
            k.earlyScout = false
          }
        }
        ctl.signal.throwIfAborted()
        const old = saved.get(k.fp)
        const positions = old?.v === ROW_VERSION && old.at === k.at ? old
          : await detector.detect(ffmpegBin(), m.videoPath, court, k, ctl.signal)
        return { ...positions, auto: k.auto }
      }
      let done = 0
      for await (const [, row] of lookAhead(todo, 1, read)) {
        ctl.signal.throwIfAborted()
        done++
        stored.rows = [...stored.rows.filter(r => r.fp !== row.fp), row]
        await writeJSON(this.file(m.id), stored)
        this.now = { matchId: m.id, done, total: todo.length }
        emit({ kind: 'row', matchId: m.id, done, total: todo.length, row })
      }
    } catch (e) {
      if (!ctl.signal.aborted) error = (e as Error).message
    } finally {
      ctl.abort() // the serve read ahead of where it stopped goes no further
      this.ctl = null
      this.now = null
      emit({ kind: 'end', matchId: m.id, ...(error ? { error } : {}) })
    }
  }
}
