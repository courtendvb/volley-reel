// レセプション位置 (チーム専用), the main process's part: reads a match's serves in the background, one
// match at a time, and keeps what the pictures showed in the library (reception/<match id>.json), so a
// serve is looked at once. Stopping keeps what is done; running again goes on from there.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ffmpegBin } from '../main/ffmpegPath'
import { t } from '../shared/i18n'
import type { Match, ParsedDVW } from '../shared/types'
import { modelPath, openDetector, runtimePath } from './receptionDetect.ts'
import { receptionTargets, type ReceptionEvent, type ReceptionRow, type ReceptionState } from './receptionSpots.ts'

interface Stored { stamp: string; rows: ReceptionRow[] }

// What the rows were read with: another court or offset makes them another picture's.
const stampOf = (m: Match) => JSON.stringify([m.court?.corners, m.court?.nearSet1, m.court?.changeRule, m.offsetSec])

export class ReceptionJob {
  private ctl: AbortController | null = null
  private now: ReceptionState['running'] = null
  private detector: ReturnType<typeof openDetector> | null = null // the model is opened once

  // dir: where the model and the runtime are (null: not offered). store: the library's folder.
  constructor(private readonly dir: () => string | null, private readonly store: () => string) {}

  available(): boolean {
    const d = this.dir()
    return !!d && existsSync(modelPath(d)) && existsSync(runtimePath(d))
  }

  cancel(): void { this.ctl?.abort() }

  private file(matchId: string) { return join(this.store(), 'reception', `${matchId.replace(/[^\w-]/g, '_')}.json`) }

  private async load(m: Match): Promise<Stored> {
    const stamp = stampOf(m)
    const s = await readFile(this.file(m.id), 'utf8').then(x => JSON.parse(x) as Stored, () => null)
    return s && s.stamp === stamp ? s : { stamp, rows: [] }
  }

  async state(m: Match): Promise<ReceptionState> {
    return { rows: (await this.load(m)).rows, running: this.now }
  }

  // The match's serves that are not read yet.
  async run(m: Match, dvw: ParsedDVW, emit: (e: ReceptionEvent) => void): Promise<void> {
    if (this.ctl) throw new Error(t('解析中です。終わるか、中止してからもう一度試してください'))
    const d = this.dir(), court = m.court
    if (!d || !this.available()) throw new Error(t('解析に使うモデルが、このPCにありません'))
    if (!court) throw new Error(t('先にコートの四隅を合わせてください'))
    if (!existsSync(m.videoPath)) throw new Error(t('動画が見つかりません'))
    const ctl = new AbortController()
    this.ctl = ctl
    let error: string | undefined
    try {
      const stored = await this.load(m)
      // A serve read at another moment (its hit marked since) is read again.
      const done = new Set(stored.rows.map(r => `${r.fp}@${r.at}`))
      const todo = receptionTargets(dvw, court, m.offsetSec, undefined, m.serveMarks).filter(k => !done.has(`${k.fp}@${k.at}`))
      this.now = { matchId: m.id, done: 0, total: todo.length }
      const detect = await (this.detector ??= openDetector(d).catch(e => { this.detector = null; throw e }))
      await mkdir(join(this.store(), 'reception'), { recursive: true })
      for (const [i, k] of todo.entries()) {
        ctl.signal.throwIfAborted()
        const row = await detect(ffmpegBin(), m.videoPath, court, k, ctl.signal)
        stored.rows = [...stored.rows.filter(r => r.fp !== row.fp), row]
        await writeFile(this.file(m.id), JSON.stringify(stored))
        this.now = { matchId: m.id, done: i + 1, total: todo.length }
        emit({ kind: 'row', matchId: m.id, done: i + 1, total: todo.length, row })
      }
    } catch (e) {
      if (!ctl.signal.aborted) error = (e as Error).message
    } finally {
      this.ctl = null
      this.now = null
      emit({ kind: 'end', matchId: m.id, ...(error ? { error } : {}) })
    }
  }
}
