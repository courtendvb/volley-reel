// MP4 export (design §3.8), the pipeline M0 measured: each clip is trimmed and its overlay PNGs
// burnt in with one ffmpeg run, title cards are encoded from their PNG, and the segments are joined
// with the concat demuxer. Every segment uses identical encoder settings, so the join is a copy.
// Runs in the main process; the renderer only gets progress events, so the app stays usable.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import type { ExportEvent, ExportItem, ExportJob, ExportLayer } from '../shared/types'
import { chapterMetadata, chapterText } from '../shared/video'
import { compareArgs, type CompareRun } from '../shared/compareExport'
import { clipPlayedSec } from '../shared/timing'
import { zoomFilter } from '../shared/autoZoom'
import { STROBE_CHROMA, STROBE_KEY } from '../shared/strobe'
import { lookFilter } from '../shared/videoLook'
import { hasNarration } from '../shared/narration'
import { narrationAudioArgs, narratedSec, originalSoundArgs } from './exportAudio'
import { ffmpegBin } from './ffmpegPath'
import { probe } from './media'
import { fps, retime } from './retime'
import { t } from '../shared/i18n'
import { assertNotInUse, assertSafeOutputs, OutputRecoveryError, publishOrKeep } from './outputSafety'
import { checkSpace, exportMessage, flushOutput, outOfSpace, verifyVideo } from './exportCheck'
import { blankPng, layerRuns, pictureList } from './layerRuns'

class ExportCancelled extends Error {
  constructor() { super('cancelled') }
}

// Keep the final rename on the destination filesystem, even for projects on another drive.
const stagingPath = (file: string) => join(dirname(file), '.vr-' + randomUUID() + '.mp4')

// "<video> チャプター.txt" beside the MP4.
const chaptersFile = (video: string) => video.replace(/\.mp4$/i, '') + t(' チャプター.txt')

const WORK = '.vr-export-work-'
const OLD_WORK_MS = 24 * 3600 * 1000
// The work folders of exports the app didn't live to finish. A day old at least: another window may be exporting.
export async function clearOldWork(dir: string, now = Date.now()): Promise<void> {
  for (const f of await readdir(dir).catch(() => [] as string[])) {
    if (!f.startsWith(WORK)) continue
    const path = join(dir, f), info = await stat(path).catch(() => null)
    if (info?.isDirectory() && now - info.mtimeMs > OLD_WORK_MS) await rm(path, { recursive: true, force: true }).catch(() => {})
  }
}

export class Exporter {
  // The finished files into place; under a free name when another program holds the old ones.
  private async publish(temp: string, target: string, chapters?: { staged: string; target: string }): Promise<{ outPath: string; sizeBytes: number; inUse?: string; chaptersPath?: string }> {
    const { size } = await stat(temp)
    if (!size) throw new Error(t('動画ファイルが空です。'))
    const checkCancelled = () => { if (this.cancelled) throw new ExportCancelled() }
    checkCancelled()
    await flushOutput(temp)
    if (chapters) await flushOutput(chapters.staged)
    await verifyVideo(temp)
    checkCancelled()
    const [outPath, chaptersPath] = await publishOrKeep([{ staged: temp, target }, ...(chapters ? [chapters] : [])], n => {
      const other = target.replace(/(\.mp4)?$/i, (ext = '') => ` (${n})${ext}`)
      return chapters ? [other, chaptersFile(other)] : [other]
    }, checkCancelled)
    return { outPath, sizeBytes: size, ...(outPath !== target ? { inUse: target } : {}), ...(chaptersPath ? { chaptersPath } : {}) }
  }

  private child: ChildProcess | null = null
  private cancelled = false
  running = false

  // videoOf maps a match id to the file to read (the playable source or its prepared copy).
  // files.narration maps a voice-over's file name to its path (undefined: the file is gone); files.sound maps a match id to the
  // video that has its sound (the source: a prepared copy may have lost it).
  async run(job: ExportJob, workDir: string, videoOf: (matchId: string) => string | undefined, files: { narration: (file: string) => string | undefined; sound: (matchId: string) => string | undefined }, emit: (e: ExportEvent) => void, protectedPaths: () => string[] = () => []): Promise<void> {
    if (this.running) throw new Error(t('書き出し中です。終わるか、キャンセルしてからもう一度試してください'))
    this.running = true
    this.cancelled = false
    const t0 = Date.now()
    const elapsed = () => (Date.now() - t0) / 1000
    const temp = stagingPath(job.outPath)
    let result: ExportEvent | null = null
    let cleanWork = false
    const chaptersPath = job.chapters?.length && job.chaptersText ? chaptersFile(job.outPath) : null
    const chaptersTemp = chaptersPath ? `${temp}.txt` : null
    const check = () => assertSafeOutputs([job.outPath, ...(chaptersPath ? [chaptersPath] : [])], [...protectedPaths(), ...job.items.flatMap(it => it.kind === 'clip' ? [videoOf(it.matchId), files.sound(it.matchId)] : [])])
    try {
      await check()
      await assertNotInUse([job.outPath, chaptersPath])
      // A clip with a voice-over lasts as long as the voice when that is longer: its picture repeats.
      const dur = (it: ExportItem) => (it.kind === 'clip' ? narratedSec(clipPlayedSec(it, it.timing), hasNarration(it.narration) ? it.narration.sec : 0) : it.durationSec)
      const total = job.items.reduce((s, it) => s + dur(it), 0)
      // Never clear a pre-existing folder (it may contain files the user has saved there).
      await clearOldWork(dirname(workDir))
      await checkSpace(dirname(workDir))
      await checkSpace(dirname(temp))
      workDir = await mkdtemp(join(dirname(workDir), WORK))
      cleanWork = true
      if (!job.items.length) throw new Error(t('書き出すクリップがありません'))
      const enc = encoderArgs(job.fpsStr)
      // The voice-overs (none: the video stays silent, as without the setting).
      const voices = new Map<number, string>()
      const origs = new Map<number, string>() // each clip's own sound, made as it goes
      const hasSound = new Map<string, boolean>() // by video: whether it has an audio track
      for (const [i, it] of job.items.entries()) {
        if (it.kind !== 'clip' || !hasNarration(it.narration)) continue
        const path = files.narration(it.narration.file)
        if (!path) throw new Error(t('ナレーションの音声ファイルが見つかりません（{0}）', it.narration.file))
        voices.set(i, path)
      }
      const segments: string[] = []
      const segStart: number[] = [0] // with chapters: where each segment starts in the joined file
      let segmentBytes = 0
      let doneSec = 0
      for (const [i, it] of job.items.entries()) {
        const seg = join(workDir, `seg${String(i).padStart(4, '0')}.mp4`)
        const report = (sec: number) => emit({ type: 'progress', ratio: Math.min(1, (doneSec + sec) / total), item: i, items: job.items.length, elapsedSec: elapsed() })
        report(0)
        if (it.kind === 'card') {
          const png = join(workDir, `card${i}.png`)
          await writeFile(png, it.png)
          await this.ffmpeg(await cardArgs(it, png, job, workDir, i, enc, seg), report, workDir)
        } else {
          const video = videoOf(it.matchId)
          if (!video || !existsSync(video)) throw new Error(t('動画が見つかりません（試合 {0}）', it.matchId))
          await this.ffmpeg(await clipArgs(it, video, job, workDir, i, enc), report, workDir)
          if (hasNarration(it.narration) && voices.has(i) && it.narration.sec > clipPlayedSec(it, it.timing)) {
            // The voice is longer than the clip: its picture repeats until the voice ends (the pieces are the same encode, so a copy).
            const pass = join(workDir, `pass${String(i).padStart(4, '0')}.mp4`)
            await rename(seg, pass)
            await this.ffmpeg(['-stream_loop', '-1', '-i', pass, '-t', it.narration.sec.toFixed(3), '-c', 'copy', '-video_track_timescale', '15360', seg], () => {})
          }
        }
        segments.push(seg)
        segmentBytes += (await stat(seg)).size
        // With chapters, each segment's real length (whole frames) times them, so they match the file.
        if (it.kind === 'clip' && it.sound) {
          const src = files.sound(it.matchId)
          if (src && existsSync(src)) {
            if (!hasSound.has(src)) hasSound.set(src, (await probe(src)).audio.length > 0)
            if (hasSound.get(src)) {
              const orig = join(workDir, `orig${String(i).padStart(4, '0')}.m4a`)
              await this.ffmpeg(originalSoundArgs(it, src, orig, it.sound.volume), () => {})
              origs.set(i, orig)
            }
          }
        }
        if (job.chapters || voices.size || origs.size) segStart.push((segStart[i] ?? 0) + (await probe(seg)).durationSec)
        doneSec += dur(it)
      }
      const list = join(workDir, 'concat.txt')
      await writeFile(list, segments.map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n'))
      // With chapters, they go into the MP4 too (VLC and the like list them); still a stream copy.
      const chapterList = job.chapters?.length ? job.chapters.map(c => ({ startSec: segStart[c.item], title: c.title })) : null
      const meta = join(workDir, 'chapters.ffmeta')
      if (chapterList) await writeFile(meta, chapterMetadata(chapterList, segStart[segments.length]), 'utf8')
      // The sound: one track for the whole video, each voice at its clip's start and silence elsewhere.
      const sound = join(workDir, 'narration.m4a')
      const withSound = voices.size > 0 || origs.size > 0
      if (withSound) {
        await this.ffmpeg(narrationAudioArgs(segments.map((_, i) => {
          const it = job.items[i]
          const looped = it.kind === 'clip' && hasNarration(it.narration) && it.narration.sec > clipPlayedSec(it, it.timing)
          return { lenSec: segStart[i + 1] - segStart[i], file: voices.get(i), orig: origs.get(i), origLoop: looped }
        }), sound), () => {})
      }
      // Stream copy keeps the payload but replaces the individual containers.
      const bytes = segmentBytes + (withSound ? (await stat(sound)).size : 0)
      await checkSpace(dirname(temp), Math.floor(bytes * 0.95))
      const metaAt = withSound ? 2 : 1 // the chapters' input follows the sound's
      await this.ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, ...(withSound ? ['-i', sound] : []), ...(chapterList ? ['-i', meta] : []),
        ...(withSound ? ['-map', '0:v', '-map', '1:a'] : chapterList ? ['-map', '0'] : []),
        ...(chapterList ? ['-map_metadata', String(metaAt), '-map_chapters', String(metaAt)] : []),
        '-c', 'copy', '-movflags', '+faststart', temp], () => {})
      if (job.chapters?.length && chaptersPath && chaptersTemp) {
        // "<video> チャプター.txt" beside the MP4, ready to paste into a YouTube description.
        const ch = chapterText(chapterList!, segStart[segments.length])
        await writeFile(chaptersTemp, ch.text, 'utf8')
        await check()
        const made = await this.publish(temp, job.outPath, { staged: chaptersTemp, target: chaptersPath })
        result = { type: 'done', ...made, elapsedSec: elapsed(), footageSec: total, chapterCount: job.chapters.length, shortChapters: ch.short }
      } else {
        await check()
        const made = await this.publish(temp, job.outPath)
        result = { type: 'done', ...made, elapsedSec: elapsed(), footageSec: total, ...(chapterList ? { chapterCount: chapterList.length } : {}) }
      }
    } catch (e) {
      if (!(e instanceof OutputRecoveryError) && (e instanceof ExportCancelled || this.cancelled)) {
        result = { type: 'cancelled' }
      } else {
        result = { type: 'error', message: exportMessage(e) }
      }
    } finally {
      this.child = null
      await rm(temp, { force: true }).catch(() => {})
      if (chaptersTemp) await rm(chaptersTemp, { force: true }).catch(() => {})
      // The next scene can start as soon as the result is emitted. Clean up first.
      if (cleanWork) await rm(workDir, { recursive: true, force: true }).catch(() => {})
      this.running = false
      if (result) emit(result)
    }
  }

  // A video comparison (shared/compareExport.ts): one ffmpeg run, reported like any export.
  async runCompare(run: CompareRun, emit: (e: ExportEvent) => void, protectedPaths: () => string[] = () => []): Promise<void> {
    if (this.running) throw new Error(t('書き出し中です。終わるか、キャンセルしてからもう一度試してください'))
    this.running = true
    this.cancelled = false
    const t0 = Date.now()
    const elapsed = () => (Date.now() - t0) / 1000
    const temp = stagingPath(run.outPath)
    let result: ExportEvent
    try {
      const check = () => assertSafeOutputs([run.outPath], [run.left.file, run.right.file, ...protectedPaths()])
      await check()
      await assertNotInUse([run.outPath])
      await checkSpace(dirname(temp))
      emit({ type: 'progress', ratio: 0, item: 0, items: 1, elapsedSec: 0 })
      await this.ffmpeg(compareArgs({ ...run, outPath: temp }), sec => emit({ type: 'progress', ratio: Math.min(1, sec / run.durationSec), item: 0, items: 1, elapsedSec: elapsed() }))
      await check()
      result = { type: 'done', ...await this.publish(temp, run.outPath), elapsedSec: elapsed(), footageSec: run.durationSec }
    } catch (e) {
      if (!(e instanceof OutputRecoveryError) && (e instanceof ExportCancelled || this.cancelled)) result = { type: 'cancelled' }
      else result = { type: 'error', message: exportMessage(e) }
    } finally {
      this.child = null
      await rm(temp, { force: true }).catch(() => {})
      this.running = false
    }
    emit(result)
  }

  cancel(): void {
    if (!this.running) return
    this.cancelled = true
    this.child?.kill()
  }

  // cwd: the work folder, for arguments that name its files without a path (shorter: see layerRuns.ts).
  private ffmpeg(args: string[], onSec: (sec: number) => void, cwd?: string): Promise<void> {
    if (this.cancelled) return Promise.reject(new ExportCancelled())
    return new Promise((resolve, reject) => {
      const p = spawn(ffmpegBin(), ['-hide_banner', '-y', '-progress', 'pipe:1', '-nostats', ...args], { windowsHide: true, cwd })
      this.child = p
      let err = '', full = false
      p.stdout.on('data', d => { for (const m of String(d).matchAll(/out_time_us=(\d+)/g)) onSec(+m[1] / 1e6) })
      p.stderr.on('data', d => { const log = err + String(d); full ||= outOfSpace(log); err = log.slice(-4000) })
      p.on('error', reject)
      p.on('close', code => {
        this.child = null
        if (this.cancelled) reject(new ExportCancelled())
        else if (full) reject(Object.assign(new Error(), { code: 'ENOSPC' }))
        else if (code === 0) resolve()
        else reject(new Error(t('ffmpeg が失敗しました: {0}', err.trim().split('\n').slice(-10).join(' / '))))
      })
    })
  }
}

// Same settings for every segment so the concat demuxer can join them without re-encoding.
// libx264 veryfast at CRF 21 measured 5.5x realtime at 720p in M0.
function encoderArgs(fpsStr: string): string[] {
  const gop = Math.round(fps(fpsStr) * 2)
  return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', fpsStr, '-g', String(gop),
    '-video_track_timescale', '15360', '-an']
}

// The filter graph from a file: with many layers it is longer than a command line may be.
async function filterFile(dir: string, name: string, graph: string): Promise<string[]> {
  await writeFile(join(dir, `${name}-filter.txt`), graph)
  return ['-/filter_complex', `${name}-filter.txt`]
}

// A card is its picture held for its length, with any layers over it in their windows.
async function cardArgs(it: Extract<ExportItem, { kind: 'card' }>, png: string, job: ExportJob, dir: string, i: number, enc: string[], seg: string): Promise<string[]> {
  const args = ['-loop', '1', '-framerate', job.fpsStr, '-t', it.durationSec.toFixed(3), '-i', png]
  const base = `scale=${job.width}:${job.height},format=yuv420p,setsar=1`
  const f = fades(job.fadeSec, it.durationSec)
  if (!it.layers?.length) return [...args, '-vf', `${base}${f}`, ...enc, seg]
  let fc = `[0:v]${base}[v0]`, last = 'v0'
  for (const [j, l] of it.layers.entries()) {
    const file = `card${i}-layer${j}.png`
    await writeFile(join(dir, file), l.png)
    args.push('-i', file)
    fc += `;[${last}][${j + 1}:v]overlay=0:0:enable='between(t,${(l.from ?? 0).toFixed(3)},${(l.to ?? it.durationSec).toFixed(3)})'[v${j + 1}]`
    last = `v${j + 1}`
  }
  if (f) { fc += `;[${last}]${f.slice(1)}[vf]`; last = 'vf' }
  return [...args, ...await filterFile(dir, `card${i}`, fc), '-map', `[${last}]`, ...enc, seg]
}

// -ss before -i seeks fast and, because we re-encode, still cuts on the exact frame. Overlay
// filters see t from 0 at the clip's IN, as played: its slow stretches and holds (retime) come
// first, and the layers' from/to are times in the played clip.
async function clipArgs(it: Extract<ExportItem, { kind: 'clip' }>, video: string, job: ExportJob, dir: string, i: number, enc: string[]): Promise<string[]> {
  const args = ['-ss', it.in.toFixed(3), '-t', (it.out - it.in).toFixed(3), '-i', video]
  // The match's picture correction (videoLook.ts) goes on the scaled picture, under every overlay.
  let fc = `[0:v]scale=${job.width}:${job.height}:flags=lanczos,fps=${job.fpsStr}${lookFilter(it.look)},format=yuv420p,setsar=1[v0]`
  let last = 'v0'
  const rt = retime(it, job.fpsStr)
  if (rt) { fc += `;[v0]${rt}[vt]`; last = 'vt' }
  const dur = clipPlayedSec(it, it.timing)
  let inputs = 1 // the video; each picture after it is the next input
  // セットの軌道: the copies laid on in their windows, then the picture on screen laid back over them: the
  // clip's own frame kept where it differs from the floor's (the larger of the light's and the colour's difference,
  // as strobe.ts pixelDiff; soft from STROBE_KEY to twice it) inside the tube. The floor (RGB, as the page decoded
  // the HD video: BT.709) goes back to BT.709 YUV first, so its planes are read the way the clip's are.
  if (it.strobe) {
    const st = it.strobe, file = async (name: string, data: Uint8Array) => { const f = `clip${i}-${name}.png`; await writeFile(join(dir, f), data); args.push('-loop', '1', '-framerate', job.fpsStr, '-t', (dur + 1).toFixed(3), '-i', f); return inputs++ }
    const bg = await file('strobe-bg', st.bg), area = await file('strobe-area', st.area)
    fc += `;[${last}]split=3[sc][sk][sb]`
    let on = 'sb'
    for (const [k, s] of st.stamps.entries()) {
      const n = await file(`strobe${k}`, s.png)
      fc += `;[${on}][${n}:v]overlay=enable='between(t,${s.from.toFixed(3)},${s.to.toFixed(3)})':eof_action=pass[ss${k}]`
      on = `ss${k}`
    }
    fc += `;[sk]format=yuv444p[sky];[${bg}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv444p[sby];[sky][sby]blend=all_mode=difference,extractplanes=y+u+v[sdy][sdu][sdv]`
    fc += `;[sdu][sdv]blend=all_expr='max(A,B)'[sduv];[sdy][sduv]blend=all_expr='max(A,B*${STROBE_CHROMA})',lut=y='clip((val-${STROBE_KEY})*255/${STROBE_KEY},0,255)'[sd]`
    fc += `;[${area}:v]format=gray[sar];[sd][sar]blend=all_mode=multiply[sm];[sc]format=rgba[sca];[sca][sm]alphamerge[scur]`
    fc += `;[${on}][scur]overlay=enable='between(t,${st.from.toFixed(3)},${st.to.toFixed(3)})':eof_action=pass[strobe]`
    last = 'strobe'
  }
  const layOn = async (layers: readonly ExportLayer[], side: string) => {
    for (const [j, r] of layerRuns(layers, dur).entries()) {
      const name = `clip${i}-${side}${j}`, v = `${side}${j}`
      if (r.kind === 'list') {
        const files: { file: string; ms: number }[] = []
        for (const [k, p] of r.pictures.entries()) {
          const file = p.layer ? `${name}-${k}.png` : `${name}-blank.png`
          if (p.layer || !files.some(f => f.file === file)) await writeFile(join(dir, file), p.layer ? p.layer.png : blankPng(r.head))
          files.push({ file, ms: p.ms })
        }
        await writeFile(join(dir, `${name}.txt`), pictureList(files))
        args.push('-f', 'concat', '-safe', '0', '-i', `${name}.txt`)
        fc += `;[${last}][${inputs}:v]overlay=${r.x}:${r.y}:eof_action=repeat[${v}]`
      } else {
        const l = r.layer, png = `${name}.png`
        await writeFile(join(dir, png), l.png)
        const from = l.from ?? 0, to = l.to ?? dur
        const enable = layerEnable(l, from, to)
        if (l.fadeIn || l.fadeOut) {
          // A fading layer is the picture looped over the clip, its alpha faded at its window's ends.
          args.push('-loop', '1', '-framerate', job.fpsStr, '-t', dur.toFixed(3), '-i', png)
          const fi = Math.min(l.fadeIn ?? 0, (to - from) / 2), fo = Math.min(l.fadeOut ?? 0, (to - from) / 2)
          const f = [fi > 0 ? `fade=t=in:st=${from.toFixed(3)}:d=${fi.toFixed(3)}:alpha=1` : '', fo > 0 ? `fade=t=out:st=${(to - fo).toFixed(3)}:d=${fo.toFixed(3)}:alpha=1` : ''].filter(Boolean).join(',')
          fc += `;[${inputs}:v]format=rgba,${f}[f${inputs}];[${last}][f${inputs}]overlay=${l.x ?? 0}:${l.y ?? 0}${enable}[${v}]`
        } else {
          args.push('-i', png)
          fc += `;[${last}][${inputs}:v]overlay=${l.x ?? 0}:${l.y ?? 0}${enable}[${v}]`
        }
      }
      last = v
      inputs++
    }
  }
  // With a zoom, the layers on the picture go on first and close in with it; the screen's go over the zoomed picture.
  if (it.zoom) {
    await layOn(it.layers.filter(l => !l.screen), 'pic')
    fc += `;[${last}]${zoomFilter(it.zoom.at, it.zoom.keys, it.zoom.scale, fps(job.fpsStr))}[vz]`
    last = 'vz'
    await layOn(it.layers.filter(l => l.screen), 'scr')
  } else await layOn(it.layers, 'lay')
  const f = fades(job.fadeSec, dur)
  if (f) { fc += `;[${last}]${f.slice(1)}[vf]`; last = 'vf' }
  return [...args, ...await filterFile(dir, `clip${i}`, fc), '-map', `[${last}]`, ...enc, join(dir, `seg${String(i).padStart(4, '0')}.mp4`)]
}

// ":enable='…'" for a layer with a window (and a share of each period in it), or ''.
export function layerEnable(l: Pick<ExportLayer, 'from' | 'to' | 'every'>, from: number, to: number): string {
  const f = (n: number) => n.toFixed(3)
  const parts = [...(l.from !== undefined || l.to !== undefined || l.every ? [`between(t,${f(from)},${f(to)})`] : [])]
  if (l.every) {
    const m = `mod(t-${f(from)},${f(l.every.period)})`
    parts.push(`gte(${m},${f(l.every.at)})`, `lt(${m},${f(l.every.at + l.every.len)})`)
  }
  return parts.length ? `:enable='${parts.join('*')}'` : ''
}

// ",fade=in…,fade=out…" for an item of dur seconds (at most a third of it each), or ''.
function fades(sec: number | undefined, dur: number): string {
  const d = Math.min(sec ?? 0, dur / 3)
  if (!(d > 0.01)) return ''
  return `,fade=t=in:st=0:d=${d.toFixed(3)},fade=t=out:st=${(dur - d).toFixed(3)}:d=${d.toFixed(3)}`
}
