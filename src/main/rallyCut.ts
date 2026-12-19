// A match video cut down to its rallies: the ffmpeg side of shared/rallyCut.ts. No Electron here (the
// binaries come in as arguments), so scripts/rally-cut.mjs runs the same code; imports name their .ts
// file for that reason (Node loads them as they are).
import { spawn } from 'node:child_process'
import { constants, setPriority } from 'node:os'
import { writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { framesIn, keepIntervals, secondGrid, selectExpr, snapOut, summary, type CutSummary, type Interval, type Rally, type Segment } from '../shared/rallyCut.ts'

export interface Bins { ffmpeg: string; ffprobe: string }

export interface CutInfo {
  duration: number; bitRate: number; fpsStr: string; fps: number; avgFps: number; vStart: number; vDuration: number
  width: number; height: number; codec: string
  audio: { codec: string; sampleRate: number; channels: number; duration: number; start: number } | null
}

// Where a copy may start (see startPoints), with each start's B-frame delay.
export interface Starts { times: number[]; delay: Map<string, number>; flagged: number; codec: string }

// low: the process runs at the lowest priority, so it only takes the processor when nothing else wants it
// (reading in the background, which must not slow what the user is doing).
interface RunOpts { binary?: boolean; signal?: AbortSignal; onStdout?: (chunk: string) => void; low?: boolean }

// Runs a tool and gives its standard output (text, or bytes with binary). Rejects on a non-zero exit, or
// with an AbortError when the signal fires (the process is killed).
export function runTool(bin: string, args: string[], o: RunOpts & { binary: true }): Promise<Buffer>
export function runTool(bin: string, args: string[], o?: RunOpts): Promise<string>
export function runTool(bin: string, args: string[], o: RunOpts = {}): Promise<string | Buffer> {
  return new Promise((res, rej) => {
    if (o.signal?.aborted) { rej(abortError()); return }
    const p = spawn(bin, args, { windowsHide: true })
    if (o.low && p.pid) { try { setPriority(p.pid, constants.priority.PRIORITY_LOW) } catch { /* it may already have ended */ } }
    const out: Buffer[] = []
    let err = ''
    const onAbort = () => p.kill()
    o.signal?.addEventListener('abort', onAbort, { once: true })
    p.stdout.on('data', (b: Buffer) => { out.push(b); o.onStdout?.(b.toString('utf8')) })
    p.stderr.on('data', (b: Buffer) => { err = (err + b.toString('utf8')).slice(-4000) })
    p.on('error', e => { o.signal?.removeEventListener('abort', onAbort); rej(e) })
    p.on('close', code => {
      o.signal?.removeEventListener('abort', onAbort)
      if (o.signal?.aborted) rej(abortError())
      else if (code !== 0) rej(new Error(`${bin.split(/[\\/]/).pop()} (${code}): ${err.trim().split('\n').slice(-3).join(' ')}`))
      else { const b = Buffer.concat(out); res(o.binary ? b : b.toString('utf8')) }
    })
  })
}

const abortError = () => Object.assign(new Error('aborted'), { name: 'AbortError' })
const rate = (s: string) => { const [n, d] = String(s).split('/').map(Number); return d ? n / d : n }

export async function probeCut(b: Bins, path: string): Promise<CutInfo> {
  const j = JSON.parse(await runTool(b.ffprobe, ['-v', 'error', '-show_entries',
    'format=duration,bit_rate:stream=index,codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,sample_rate,channels,duration,start_time',
    '-of', 'json', path]))
  type S = Record<string, string | number>
  const v = (j.streams as S[]).find(s => s.codec_type === 'video')
  const a = (j.streams as S[]).find(s => s.codec_type === 'audio')
  if (!v) throw new Error(`no video stream: ${path}`)
  return {
    duration: Number(j.format.duration), bitRate: Number(j.format.bit_rate),
    fpsStr: String(v.r_frame_rate), fps: rate(String(v.r_frame_rate)), avgFps: rate(String(v.avg_frame_rate)), vStart: Number(v.start_time) || 0,
    vDuration: Number(v.duration), width: Number(v.width), height: Number(v.height), codec: String(v.codec_name),
    audio: a ? { codec: String(a.codec_name), sampleRate: Number(a.sample_rate), channels: Number(a.channels), duration: Number(a.duration), start: Number(a.start_time) || 0 } : null,
  }
}

// Video packets in presentation order. extra: more ffprobe arguments (-read_intervals).
export async function packets(b: Bins, path: string, extra: string[] = [], signal?: AbortSignal): Promise<{ pts: number; dts: number; key: boolean }[]> {
  return (await runTool(b.ffprobe, ['-v', 'error', '-select_streams', 'v:0', ...extra, '-show_entries', 'packet=pts_time,dts_time,flags', '-of', 'csv=p=0', path], { signal }))
    .split(/\r?\n/).filter(Boolean).map(l => { const [p, d, f] = l.split(','); return { pts: Number(p), dts: Number(d), key: (f || '').includes('K') } })
    .filter(p => !isNaN(p.pts)).sort((x, y) => x.pts - y.pts)
}

// Where a copy may start: keyframes the demuxer can seek to and decode from. The container's keyframe
// flag is not enough: a phone video seen here flags an I-frame every 0.5 s but has an IDR frame only
// every 1 s, and a stretch started on a plain I-frame is read from the IDR before it, its extra half
// second squeezed into the join. For H.264 only IDR frames count (HEVC: IRAP frames); other codecs go
// by the flag. Also how far each start's decode time runs ahead of its picture time (B-frame delay).
const START_NALS: Record<string, string> = { h264: '5', hevc: '16-21' }
export async function startPoints(b: Bins, path: string, codec: string, signal?: AbortSignal): Promise<Starts> {
  const key = (await packets(b, path, [], signal)).filter(p => p.key)
  const delay = new Map(key.map(p => [p.pts.toFixed(6), isNaN(p.dts) ? 0 : Math.max(0, p.pts - p.dts)]))
  let times = key.map(p => p.pts)
  const nals = START_NALS[codec]
  if (nals) {
    // filter_units keeps only the start NAL units; framemd5 then lists the packets that still hold one.
    const txt = await runTool(b.ffmpeg, ['-v', 'error', '-i', path, '-map', '0:v:0', '-c', 'copy', '-bsf:v', `filter_units=pass_types=${nals}`, '-f', 'framemd5', '-'], { signal })
    const tb = txt.match(/#tb 0: (\d+)\/(\d+)/)
    if (tb) {
      const [n, d] = [Number(tb[1]), Number(tb[2])]
      const starts = new Set(txt.split(/\r?\n/).filter(l => l && !l.startsWith('#')).map(l => l.split(',')).filter(f => Number(f[4]) > 0).map(f => (Number(f[2]) * n / d).toFixed(6)))
      const sure = times.filter(t => starts.has(t.toFixed(6)))
      if (sure.length) times = sure
    }
  }
  return { times, delay, flagged: key.length, codec }
}

export interface PlanOpts { offset: number; pre: number; post: number; mergeGap?: number }

// The stretches to keep, widened to the grid (start points, or whole seconds), and what that keeps.
export function planCut(rs: Rally[], duration: number, o: PlanOpts, grid: number[] = secondGrid(duration)): { iv: Interval[]; sum: CutSummary } {
  const raw = keepIntervals(rs, { offset: o.offset, pre: o.pre, post: o.post, mergeGap: o.mergeGap ?? 0, duration })
  const iv = snapOut(raw, grid, duration)
  return { iv, sum: summary(rs, iv, duration) }
}

const quote = (p: string) => `'${p.replace(/'/g, "'\\''")}'`
const kept = (iv: Interval[]) => iv.reduce((a, [s, e]) => a + e - s, 0)
// ffmpeg's -progress lines: out_time_us over the length being written.
const progressOf = (total: number, on?: (r: number) => void) => (chunk: string) => {
  if (!on || total <= 0) return
  for (const m of chunk.matchAll(/out_time_us=(\d+)/g)) on(Math.min(1, Number(m[1]) / 1e6 / total))
}

// copy: the concat demuxer reads each kept stretch straight from the source, starting on a start point.
// Its outpoint drops packets by decode time, so with B-frames (decode time ahead of picture time) an
// outpoint on the closing start point would still let that frame in, doubling a frame at each join: the
// outpoint goes just before its decode time, and duration keeps each stretch its full length. With
// B-frames the demuxer also starts the picture a little late (0.04–0.05 s seen) while the sound starts at
// 0: the picture is moved back by what is measured. Returns each stretch's length in the output.
export async function cutCopy(b: Bins, src: string, iv: Interval[], info: CutInfo, out: string, tmp: string, starts: Starts,
  o: { onProgress?: (r: number) => void; signal?: AbortSignal; onShift?: (sec: number) => void } = {}): Promise<number[]> {
  const list = iv.map(([s, e]) => {
    let l = `file ${quote(resolve(src))}\ninpoint ${s.toFixed(6)}\n`
    if (e < info.duration - 1e-6) l += `outpoint ${(e - (starts.delay.get(e.toFixed(6)) ?? 0) - 0.001).toFixed(6)}\nduration ${(e - s).toFixed(6)}\n`
    return l
  }).join('')
  const lp = join(tmp, 'concat.txt'), part = join(tmp, 'part.mp4')
  await writeFile(lp, list)
  await runTool(b.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-y', '-f', 'concat', '-safe', '0', '-i', lp,
    '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', part], { signal: o.signal, onStdout: progressOf(kept(iv), r => o.onProgress?.(r * 0.9)) })
  const first = (await packets(b, part, ['-read_intervals', '%+2'], o.signal))[0]?.pts ?? 0
  const shift = Math.abs(first) > 0.0005 ? first : 0
  if (shift) o.onShift?.(shift)
  await runTool(b.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...(shift ? ['-itsoffset', (-shift).toFixed(6)] : []), '-i', part, '-i', part,
    '-map', '0:v:0', '-map', '1:a:0?', '-c', 'copy', '-movflags', '+faststart', out], { signal: o.signal })
  o.onProgress?.(1)
  return iv.map(([s, e]) => e - s)
}

// gop: a keyframe at least every this many frames.
export interface EncodeOpts { vcodec: string; crf: number; preset: string; scale?: string; fps?: string; gop?: number; acodec: string; abitrate: string }

// Pictures laid over the cut: each from its time in the cut video (seconds, ascending, the first at 0) to the next's.
export interface Timed { at: number; path: string }

// The concat demuxer's list of those pictures, as one video stream. The last is named twice: its duration is
// read only when a file follows it.
export function timedList(pictures: Timed[], total: number): string {
  const lines = pictures.map((p, i) => `file ${quote(resolve(p.path))}\nduration ${Math.max(0.001, (pictures[i + 1]?.at ?? total) - p.at).toFixed(6)}\n`)
  return lines.join('') + `file ${quote(resolve(pictures[pictures.length - 1].path))}\n`
}

// encode: one pass over the source keeping the frames (and 10 ms audio slices) inside the stretches,
// stamped back to back, so every kept frame lands exactly where the map says. Constant frame rate out.
export async function cutEncode(b: Bins, src: string, iv: Interval[], info: CutInfo, out: string, tmp: string, e: EncodeOpts,
  o: { onProgress?: (r: number) => void; signal?: AbortSignal; over?: Timed[] } = {}): Promise<number[]> {
  const sel = selectExpr(iv)
  const outFps = e.fps ? e.fps : info.fpsStr
  const over = o.over?.length ? o.over : null
  // With pictures over it, a source of uneven frame rate is evened first: the kept frames are counted to
  // time them, and the pictures' times are the cut video's.
  let graph = `[0:v:0]${over ? `fps=${info.fpsStr},` : ''}select='${sel}',setpts=N/FRAME_RATE/TB${e.scale ? `,scale=${e.scale}` : ''},fps=${outFps}${over ? '[c];[c][1:v]overlay=0:0:eof_action=repeat' : ''}[v]`
  if (info.audio) graph += `;[0:a:0]asetnsamples=n=${Math.max(1, Math.round(info.audio.sampleRate / 100))}:p=0,aselect='${sel}',asetpts=N/SR/TB[a]`
  const gp = join(tmp, 'graph.txt')
  await writeFile(gp, graph)
  const pictures: string[] = []
  if (over) {
    const lp = join(tmp, 'over.txt')
    await writeFile(lp, timedList(over, kept(iv)))
    pictures.push('-f', 'concat', '-safe', '0', '-i', lp)
  }
  const args = ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-y', '-i', src, ...pictures, '-/filter_complex', gp, '-map', '[v]',
    ...(e.gop ? ['-g', String(e.gop)] : []),
    '-c:v', e.vcodec, '-crf', String(e.crf), '-preset', e.preset, '-pix_fmt', 'yuv420p', '-fps_mode', 'cfr', '-r', String(outFps)]
  if (info.audio) args.push('-map', '[a]', '-c:a', e.acodec, '-b:a', e.abitrate)
  args.push('-movflags', '+faststart', out)
  await runTool(b.ffmpeg, args, { signal: o.signal, onStdout: progressOf(kept(iv), o.onProgress) })
  o.onProgress?.(1)
  return iv.map(([s, t]) => framesIn(s, t, info.fps, info.vStart) / info.fps)
}

// Where each segment's first keyframe really is in the cut video: segments moved by what is found
// (within a quarter second of where they should be), and the largest move.
export async function measureStarts(b: Bins, out: string, segs: Segment[], signal?: AbortSignal): Promise<{ segs: Segment[]; worst: number; missing: number }> {
  const ks = (await packets(b, out, [], signal)).filter(p => p.key).map(p => p.pts)
  let worst = 0, missing = 0
  const moved = segs.map(g => {
    let best: number | null = null
    for (const t of ks) if (Math.abs(t - g.outStart) < 0.25 && (best === null || Math.abs(t - g.outStart) < Math.abs(best - g.outStart))) best = t
    if (best === null) { missing++; return g }
    const d = best - g.outStart
    worst = Math.max(worst, Math.abs(d))
    return { ...g, outStart: g.outStart + d, outEnd: g.outEnd + d }
  })
  return { segs: moved, worst, missing }
}

