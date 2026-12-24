// Make → a video of the rallies only: one match's video cut down to its rallies (rallyCut.ts), its scout
// (with the app's corrections and roster laid in) moved into the cut video's time, and the pair taken
// into the library as a new match with offset 0. Runs in the background, one at a time, and can be stopped.
import { existsSync } from 'node:fs'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join } from 'node:path'
import { ffmpegBin, ffprobeBin } from './ffmpegPath'
import { cutCopy, cutEncode, measureStarts, planCut, probeCut, startPoints, type Bins, type Timed } from './rallyCut.ts'
import type { Library } from './library'
import { t } from '../shared/i18n'
import { rallyCutReportPath, remap, rewriteScout, rewriteVsm, scoutRallies, segments, type RallyCutEstimate, type RallyCutEvent, type RallyCutJob } from '../shared/rallyCut.ts'
import { assertNotInUse, assertSafeOutputs, matchSourcePaths, publishFiles } from './outputSafety'

const bins = (): Bins => ({ ffmpeg: ffmpegBin(), ffprobe: ffprobeBin() })

// The scout file goes beside the video, under the same name.
export const scoutPathFor = (videoPath: string, kind: 'dvw' | 'vsm') => join(dirname(videoPath), `${basename(videoPath, extname(videoPath))}.${kind}`)

// What the cut would keep, at whole seconds (the cut itself starts on keyframes, a little wider).
export async function estimateRallyCut(lib: Library, matchId: string, pre: number, post: number): Promise<RallyCutEstimate> {
  const m = lib.getMatch(matchId)
  if (!m) throw new Error(t('試合が見つかりません: {0}', matchId))
  const scout = await lib.correctedScout(matchId)
  const rs = scoutRallies(scout.text)
  const { sum } = planCut(rs, m.durationSec, { offset: m.offsetSec, pre: clampMargin(pre), post: clampMargin(post) })
  const sizeBytes = await stat(m.sourceVideoPath).then(s => s.size, () => 0)
  return { rallies: sum.rallies, segments: sum.segments, duration: sum.duration, kept: sum.kept, saved: sum.saved, sizeBytes, offset: m.offsetSec, kind: scout.kind }
}

const clampMargin = (s: number) => (Number.isFinite(s) ? Math.min(60, Math.max(0, s)) : 0)

export class RallyCutter {
  private ctl: AbortController | null = null
  get running(): boolean { return this.ctl !== null }
  cancel(): void { this.ctl?.abort() }

  async run(job: RallyCutJob, lib: Library, emit: (e: RallyCutEvent) => void): Promise<void> {
    if (this.ctl) throw new Error(t('作成中です。終わるか、キャンセルしてからもう一度試してください'))
    const ctl = new AbortController()
    this.ctl = ctl
    let tmp: string | null = null
    let staging: string | null = null
    try {
      const m = lib.getMatch(job.matchId)
      if (!m) throw new Error(t('試合が見つかりません: {0}', job.matchId))
      const src = m.sourceVideoPath
      if (!existsSync(src)) throw new Error(t('{0}: 動画が見つかりません（{1}）', m.name, src))
      const scout = await lib.correctedScout(job.matchId)
      const scoutPath = scoutPathFor(job.outPath, scout.kind)
      const reportPath = rallyCutReportPath(job.outPath)
      const check = () => assertSafeOutputs([job.outPath, scoutPath, reportPath], matchSourcePaths([m, ...lib.list()]))
      await check()
      await assertNotInUse([job.outPath, scoutPath, reportPath])
      const rs = scoutRallies(scout.text)
      if (!rs.length) throw new Error(t('{0} にラリーが見つかりません', basename(m.dvwPath)))

      const b = bins(), signal = ctl.signal
      emit({ kind: 'progress', stage: 'scan' })
      const info = await probeCut(b, src)
      // With a scoreboard to burn in, the picture is encoded again and the cut falls on any second; without
      // one it is copied as it is, from a keyframe.
      const boards = job.boards?.length ? [...job.boards].sort((x, y) => x.from - y.from) : null
      const starts = boards ? null : await startPoints(b, src, info.codec, signal)
      const { iv, sum } = planCut(rs, info.duration, { offset: m.offsetSec, pre: clampMargin(job.pre), post: clampMargin(job.post) }, starts?.times)

      tmp = await mkdtemp(join(tmpdir(), 'vr-rallycut-'))
      // Keep all three new files on the destination filesystem, away from existing outputs.
      staging = await mkdtemp(join(dirname(job.outPath), '.vr-rallycut-'))
      const stagedVideo = join(staging, 'video.mp4'), stagedScout = join(staging, `scout.${scout.kind}`), stagedReport = join(staging, 'segments.json')
      emit({ kind: 'progress', stage: 'cut', ratio: 0 })
      const onProgress = (ratio: number) => emit({ kind: 'progress', stage: 'cut', ratio })
      let lengths: number[]
      if (boards) {
        const planned = segments(iv)
        const over: Timed[] = []
        for (const [i, board] of boards.entries()) {
          const path = join(tmp, `board${i}.png`)
          await writeFile(path, board.png)
          const at = i ? remap(board.from, planned).time : 0
          // Two that land on the same moment (the one before fell in a cut stretch): the later one stands.
          if (over.length && at - over[over.length - 1].at < 0.001) over[over.length - 1].path = path
          else over.push({ at, path })
        }
        lengths = await cutEncode(b, src, iv, info, stagedVideo, tmp, { vcodec: 'libx264', crf: 20, preset: 'veryfast', gop: Math.round(info.fps * 2), acodec: 'aac', abitrate: '192k' }, { signal, onProgress, over })
      } else lengths = await cutCopy(b, src, iv, info, stagedVideo, tmp, starts!, { signal, onProgress })

      emit({ kind: 'progress', stage: 'scout' })
      const segs = boards ? segments(iv, lengths) : (await measureStarts(b, stagedVideo, segments(iv, lengths), signal)).segs
      const rw = scout.kind === 'vsm' ? rewriteVsm(scout.text, segs, m.offsetSec, job.outPath) : rewriteScout(scout.text, segs, m.offsetSec)
      await writeFile(stagedScout, Buffer.from(rw.text, scout.encoding))
      // The report beside it, as the command line writes it: the library reads it to tell the cut from the full video.
      const pre = clampMargin(job.pre), post = clampMargin(job.post)
      await writeFile(stagedReport, JSON.stringify({
        source: { video: src, scout: m.dvwPath }, output: { mp4: job.outPath, scout: scoutPath }, mode: boards ? 'encode' : 'copy', scoreboard: !!boards || !!m.rallyCut?.scoreboard, offset: m.offsetSec, pre, post, mergeGap: 0,
        sourceDuration: info.duration, fps: info.fpsStr, summary: sum, note: 'scout times in the output are seconds of the cut video (read with offset 0)',
        segments: segs, scoutWarnings: rw.warnings,
      }, null, 2))

      const warnings: string[] = []
      const plays = rw.warnings.filter(w => w.contact).length
      if (plays) warnings.push(t('カットした部分にあるプレーが {0} 件ありました。近い方のラリーの端に寄せています', plays))
      const out = await probeCut(b, stagedVideo)
      const expect = segs.length ? segs[segs.length - 1].outEnd : 0
      if (Math.abs(out.vDuration - expect) > 0.1) warnings.push(t('動画の長さが見込みと {0} 秒ずれています', (out.vDuration - expect).toFixed(2)))

      await check()
      // Cancellation is honored up to publication. Once committed, keep the complete set even if import fails.
      if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
      await publishFiles([{ staged: stagedVideo, target: job.outPath }, { staged: stagedScout, target: scoutPath }, { staged: stagedReport, target: reportPath }])

      let matchId: string | null = null
      if (job.addToProject) {
        emit({ kind: 'progress', stage: 'import' })
        const made = await lib.importMatch(job.outPath, scoutPath, p => emit({ kind: 'progress', stage: 'import', ratio: p.ratio }))
        matchId = (await lib.adoptFrom(made.id, m, `${m.name} ${t('ラリーのみ')}`, segs)).id
      }
      const [srcBytes, outBytes] = await Promise.all([src, job.outPath].map(p => stat(p).then(s => s.size, () => 0)))
      emit({ kind: 'done', videoPath: job.outPath, scoutPath, matchId, duration: sum.duration, kept: expect, srcBytes, outBytes, warnings, spans: segs.map(g => ({ start: g.outStart, end: g.outEnd })) })
    } catch (e) {
      if ((e as Error).name === 'AbortError') emit({ kind: 'cancelled' })
      else emit({ kind: 'error', message: (e as Error).message })
    } finally {
      if (tmp) await rm(tmp, { recursive: true, force: true }).catch(() => {})
      if (staging) await rm(staging, { recursive: true, force: true }).catch(() => {})
      this.ctl = null
    }
  }
}
