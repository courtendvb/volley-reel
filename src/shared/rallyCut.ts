// A match video cut down to its rallies (each with a margin before the serve and after the last play),
// and its scout's video times moved into the cut video. The pure part: no files, no ffmpeg. Run by the
// app (src/main/rallyCut.ts) and by scripts/rally-cut.mjs, which loads this file as it is (Node strips
// the types), so it imports nothing.
//
// Times: a DataVolley scout line has its video time in seconds in field 12 (counting from 0, fields split
// by ';'); a VolleyStation .vsm play has `time` in tenths of a second. Video time = scout time + offset.
// The rewritten scout has cut-video times: it is read with offset 0.

export type Interval = [number, number]
export interface Rally { start: number; end: number; served: boolean; line: number | string }
export interface Segment { srcStart: number; srcEnd: number; outStart: number; outEnd: number }
export interface ScoutEntry { index: number; code: string; time: number | null }
export interface CutWarning { line: number | string; code: string; contact: boolean; time: number; videoTime: number; newTime: number }
export interface Rewrite { text: string; warnings: CutWarning[]; maxRound: number; changed: number }
export interface CutSummary { rallies: number; segments: number; duration: number; kept: number; ratio: number; saved: number }

const SKILLS = 'SRABDEF'

// The scout's [3SCOUT] lines: line number in the file (from 0), code, and time (DVW seconds; null when the
// field is empty). Kept apart from the parser in dvw.ts on purpose: the rewrite has to touch the raw lines
// and nothing else.
export function scoutEntries(text: string): ScoutEntry[] {
  const out: ScoutEntry[] = []
  let inScout = false
  text.split('\n').forEach((raw, index) => {
    const l = raw.replace(/\r$/, '')
    if (l.startsWith('[')) { inScout = l.trim() === '[3SCOUT]'; return }
    if (!inScout || !l.trim()) return
    const f = l.split(';')
    const t = (f[12] ?? '').trim()
    const time = t !== '' && !isNaN(Number(t)) ? Number(t) : null
    out.push({ index, code: f[0], time })
  })
  return out
}

const isContact = (code: string) => /^[*a]\d{2}/.test(code) && SKILLS.includes(code.charAt(3))
const isServe = (code: string) => isContact(code) && code.charAt(3) === 'S'
// Lower-case p with the score ('*p01:00'): '*P06' is the setter's position, not a point.
const isPoint = (code: string) => /^[*a]p\d{1,2}:\d{1,2}/.test(code)
const isSetEnd = (code: string) => code.startsWith('**') && /set/i.test(code)

// One rally per point line: from its first serve (or, with no serve scouted, its first contact) to its
// last contact. The point line (the rally-end key) is not used for the end: it is often keyed well after
// the ball is dead. With no contact at all, the rally is the point line's moment. DVW seconds.
export function rallies(entries: ScoutEntry[]): Rally[] {
  const out: Rally[] = []
  let serve: number | null = null, first: number | null = null, last: number | null = null
  const reset = () => { serve = null; first = null; last = null }
  for (const e of entries) {
    if (isSetEnd(e.code)) { reset(); continue }
    if (e.time === null) continue
    if (isContact(e.code)) {
      if (isServe(e.code) && serve === null) serve = e.time
      if (first === null) first = e.time
      last = last === null ? e.time : Math.max(last, e.time)
      continue
    }
    if (isPoint(e.code)) {
      const start: number = serve ?? first ?? e.time
      const end: number = last ?? e.time
      out.push({ start: Math.min(start, end), end, served: serve !== null, line: e.index })
      reset()
    }
  }
  return out
}

// The stretches to keep, in video seconds: each rally plus its margins, clipped to [0, duration], and
// joined where they overlap or the gap between them is at most mergeGap. Sorted.
export function keepIntervals(rs: Rally[], o: { offset?: number; pre: number; post: number; mergeGap?: number; duration: number }): Interval[] {
  const offset = o.offset ?? 0
  const iv = rs
    .map((r): Interval => [Math.max(0, r.start + offset - o.pre), Math.min(o.duration, r.end + offset + o.post)])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0])
  return merge(iv, o.mergeGap ?? 0)
}

export function merge(iv: Interval[], gap = 0): Interval[] {
  const out: Interval[] = []
  for (const [s, e] of iv) {
    const last = out[out.length - 1]
    if (last && s - last[1] <= gap + 1e-9) last[1] = Math.max(last[1], e)
    else out.push([s, e])
  }
  return out
}

// Widens each stretch to points of the grid (sorted times: the frames a copy can start on, or whole
// seconds): the start down to the last point at or before it, the end up to the first point at or after
// it (the video's end when there is none). Stretches that then touch are joined.
export function snapOut(iv: Interval[], grid: number[], duration: number): Interval[] {
  const eps = 1e-6
  const down = (t: number) => {
    let lo = 0, hi = grid.length - 1, best = 0
    while (lo <= hi) { const m = (lo + hi) >> 1; if (grid[m] <= t + eps) { best = grid[m]; lo = m + 1 } else hi = m - 1 }
    return best
  }
  const up = (t: number) => {
    let lo = 0, hi = grid.length - 1, best = duration
    while (lo <= hi) { const m = (lo + hi) >> 1; if (grid[m] >= t - eps) { best = grid[m]; hi = m - 1 } else lo = m + 1 }
    return Math.min(best, duration)
  }
  return merge(iv.map(([s, e]): Interval => [down(s), up(e)]), 0)
}

// Whole seconds from 0 to the video's end.
export function secondGrid(duration: number): number[] {
  return Array.from({ length: Math.floor(duration) + 1 }, (_, i) => i)
}

// Segments with their place in the cut video. lengths: the length each really has in the output; by
// default its source length.
export function segments(iv: Interval[], lengths?: number[]): Segment[] {
  let at = 0
  return iv.map(([s, e], i) => {
    const len = lengths ? lengths[i] : e - s
    const seg = { srcStart: s, srcEnd: e, outStart: at, outEnd: at + len }
    at += len
    return seg
  })
}

// Source video time -> cut video time: new = source − seconds cut before it. A time inside a cut
// stretch has no place in the cut video: it goes to the nearer edge of the kept video around it (the
// end of the segment before, or the start of the one after; the earlier on a tie), with inside: true.
// So a point line keyed after the rally's margin stays with its rally, not with the next one.
export function remap(t: number, segs: Segment[]): { time: number; inside: boolean } {
  let prev: Segment | null = null
  for (const g of segs) {
    if (t < g.srcStart - 1e-9) {
      if (prev && t - prev.srcEnd <= g.srcStart - t) return { time: prev.outEnd, inside: true }
      return { time: g.outStart, inside: true }
    }
    if (t <= g.srcEnd + 1e-9) return { time: g.outStart + Math.min(t - g.srcStart, g.outEnd - g.outStart), inside: false }
    prev = g
  }
  return { time: prev ? prev.outEnd : 0, inside: true }
}

// The scout with every video time moved to the cut video (offset folded in). Only field 12 of [3SCOUT]
// lines changes; every other byte stays (read and write the text as latin1 to keep them). Times stay
// whole numbers, as DVW keeps them; the rounding is reported.
export function rewriteScout(text: string, segs: Segment[], offset: number): Rewrite {
  const lines = text.split('\n')
  const warnings: CutWarning[] = []
  let maxRound = 0, changed = 0
  for (const e of scoutEntries(text)) {
    if (e.time === null) continue
    const raw = lines[e.index]
    const cr = raw.endsWith('\r') ? '\r' : ''
    const f = raw.slice(0, raw.length - cr.length).split(';')
    const r = remap(e.time + offset, segs)
    const rounded = Math.round(r.time)
    maxRound = Math.max(maxRound, Math.abs(rounded - r.time))
    if (r.inside) warnings.push({ line: e.index + 1, code: e.code, contact: isContact(e.code), time: e.time, videoTime: e.time + offset, newTime: rounded })
    f[12] = String(rounded)
    lines[e.index] = f.join(';') + cr
    changed++
  }
  return { text: lines.join('\n'), warnings, maxRound, changed }
}

// ---- VolleyStation .vsm (JSON) ----
// Each rally is an event with an exchange: its plays carry `time`, the video time in tenths of a second
// (vsm.ts reads it the same way). `originalTime` is when the play was scouted, not a video time, and is
// left alone.

interface VsmPlayLike { time?: number; skill?: string; code?: string; team?: string }
interface VsmLike { scout?: { video?: { path?: string }; sets?: { events?: { exchange?: { plays?: VsmPlayLike[] } }[] }[] } }

export const isVsmText = (text: string) => /^\s*\{/.test(text) && /"scout"\s*:/.test(text)

const vsmPlays = (v: VsmLike) => (v.scout?.sets ?? []).flatMap((s, si) => (s.events ?? []).flatMap((e, ei) =>
  (e.exchange?.plays ?? []).map((p, pi) => ({ p, si, ei, pi }))))

// One rally per exchange with timed plays: its first serve (or first play) to its last play. Seconds.
export function vsmRallies(v: VsmLike): Rally[] {
  const out: Rally[] = []
  ;(v.scout?.sets ?? []).forEach((s, si) => (s.events ?? []).forEach((e, ei) => {
    const ps = (e.exchange?.plays ?? []).filter((p): p is VsmPlayLike & { time: number } => typeof p.time === 'number')
    if (!ps.length) return
    const serve = ps.find(p => p.skill === 'S')
    const times = ps.map(p => p.time / 10)
    out.push({ start: Math.min(serve ? serve.time / 10 : times[0], ...times), end: Math.max(...times), served: !!serve, line: `set ${si + 1} event ${ei + 1}` })
  }))
  return out
}

// The contacts, for checking frames: label, code and time (seconds).
export function vsmContacts(v: VsmLike): { label: string; code: string; time: number }[] {
  return vsmPlays(v).filter(x => typeof x.p.time === 'number')
    .map(x => ({ label: `${x.si + 1}-${x.ei + 1}-${x.pi + 1}`, code: `${x.p.team ?? ''}${x.p.code ?? x.p.skill ?? ''}`, time: (x.p.time as number) / 10 }))
}

// A copy with every play's time moved into the cut video (offset folded in, tenths), and scout.video.path
// pointing at the cut video when given. Nothing else changes.
export function rewriteVsm(text: string, segs: Segment[], offset: number, videoPath?: string | null): Rewrite {
  const v = JSON.parse(text) as VsmLike
  const warnings: CutWarning[] = []
  let maxRound = 0, changed = 0
  for (const x of vsmPlays(v)) {
    if (typeof x.p.time !== 'number') continue
    const src = x.p.time / 10
    const r = remap(src + offset, segs)
    const tenths = Math.round(r.time * 10)
    maxRound = Math.max(maxRound, Math.abs(tenths / 10 - r.time))
    if (r.inside) warnings.push({ line: `set ${x.si + 1} event ${x.ei + 1} play ${x.pi + 1}`, code: x.p.code ?? '', contact: true, time: src, videoTime: src + offset, newTime: tenths / 10 })
    x.p.time = tenths
    changed++
  }
  if (videoPath && v.scout?.video) v.scout.video.path = videoPath
  return { text: JSON.stringify(v), warnings, maxRound, changed }
}

// The rallies of either kind of scout text.
export function scoutRallies(text: string): Rally[] {
  return isVsmText(text) ? vsmRallies(JSON.parse(text) as VsmLike) : rallies(scoutEntries(text))
}

// What a cut keeps: counts, lengths and the share kept (size scales with it at a steady bit rate).
export function summary(rs: Rally[], iv: Interval[], duration: number): CutSummary {
  const kept = iv.reduce((a, [s, e]) => a + e - s, 0)
  return { rallies: rs.length, segments: iv.length, duration, kept, ratio: duration ? kept / duration : 0, saved: duration ? 1 - kept / duration : 0 }
}

// '3,5,7,10' or '3:5,4:6' (pre:post) -> [{ pre, post }].
export function parseCompare(s: string): { pre: number; post: number }[] {
  return s.split(',').map(x => x.trim()).filter(Boolean).map(x => {
    const [a, b] = x.split(':').map(Number)
    if (isNaN(a) || (b !== undefined && isNaN(b))) throw new Error(`--compare: bad item "${x}"`)
    return { pre: a, post: b ?? a }
  })
}

// 'C:\v\a.mp4@5.5' -> { path, offset }; no '@number': the default offset.
export function parseVideoArg(s: string, defOffset: number): { path: string; offset: number } {
  const at = s.lastIndexOf('@')
  if (at > 0 && /^-?\d+(\.\d+)?$/.test(s.slice(at + 1))) return { path: s.slice(0, at), offset: Number(s.slice(at + 1)) }
  return { path: s, offset: defOffset }
}

export function hms(sec: number): string {
  const s = Math.round(sec)
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

// Frames of a constant-rate source (first frame at start) whose time lies in [s, e).
export function framesIn(s: number, e: number, fps: number, start = 0): number {
  const eps = 1e-6
  return Math.max(0, Math.ceil((e - start) * fps - eps) - Math.ceil((s - start) * fps - eps))
}

// ffmpeg's select expression for the stretches: 'between(t,a,b)' each, added up as a balanced tree
// (its expression parser runs out of nesting on a flat chain of a hundred or more terms).
export function selectExpr(iv: Interval[]): string {
  const terms = iv.map(([s, e]) => `between(t,${(s - 1e-4).toFixed(4)},${(e - 1e-4).toFixed(4)})`)
  const tree = (a: number, b: number): string => (b - a === 1 ? terms[a] : `(${tree(a, (a + b) >> 1)}+${tree((a + b) >> 1, b)})`)
  return terms.length ? tree(0, terms.length) : '0'
}

// ---- the app's dialog (Make → a video of the rallies only) ----

export const RALLY_CUT_DEFAULTS = { pre: 5, post: 7 }

// What a cut of a match would keep, before it is made (whole seconds; the cut itself starts on keyframes).
export interface RallyCutEstimate { rallies: number; segments: number; duration: number; kept: number; saved: number; sizeBytes: number; offset: number; kind: 'dvw' | 'vsm' }

export interface RallyCutJob { matchId: string; pre: number; post: number; outPath: string; addToProject: boolean; boards?: Board[] }

// A scoreboard to burn into the cut: a frame-sized transparent PNG, shown from `from` (source video seconds)
// until the next one's.
export interface Board { from: number; png: Uint8Array }

// When each rally's scoreboard comes up, in source video seconds: with its stretch (pre before the serve), but
// not while the rally before is still being played (a second after its last play), and never after its own serve.
// rallies: each one's first and last play, in playing order. The first is up from the start.
export function boardTimes(rallies: { start: number; last: number }[], pre: number): number[] {
  return rallies.map((r, i) => (i === 0 ? 0 : Math.min(r.start, Math.max(rallies[i - 1].last + 1, r.start - pre))))
}

export type RallyCutEvent =
  | { kind: 'progress'; stage: 'scan' | 'cut' | 'scout' | 'import'; ratio?: number }
  // spans: the kept stretches in the cut video's time (for the preview); previewId: how media:// serves the cut
  | { kind: 'done'; videoPath: string; scoutPath: string; matchId: string | null; duration: number; kept: number; srcBytes: number; outBytes: number; warnings: string[]; spans: { start: number; end: number }[]; previewId?: string }
  | { kind: 'error'; message: string }
  | { kind: 'cancelled' }

// ---- telling a cut video in the library ----

// What a match's video is cut from (read from the .segments.json beside it, which the app and the command
// line both write): the full video it came from, that one's length, and the margins.
// scoreboard: the scoreboard is burned into its picture, so the app doesn't draw its own over it.
export interface RallyCutMark { sourceVideo: string; sourceSec: number; pre: number; post: number; scoreboard?: boolean }

// The report beside a cut video: <video without its extension>.segments.json.
export const rallyCutReportPath = (videoPath: string) => `${videoPath.replace(/\.[^.\\/]*$/, '')}.segments.json`

// The mark from that report; null when it is not one.
export function rallyCutMark(report: unknown): RallyCutMark | null {
  const r = report as { source?: { video?: unknown }; sourceDuration?: unknown; pre?: unknown; post?: unknown; segments?: unknown; scoreboard?: unknown } | null
  if (!r || typeof r !== 'object' || typeof r.source?.video !== 'string' || !Array.isArray(r.segments)) return null
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  return { sourceVideo: r.source.video, sourceSec: num(r.sourceDuration), pre: num(r.pre), post: num(r.post), ...(r.scoreboard === true ? { scoreboard: true } : {}) }
}

// The same file, whatever the slashes and letter case (Windows paths).
export const samePath = (a: string, b: string) => a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase()

// The kept stretches from a cut's report (the order they play in); null when there are none to trust.
export function reportSegments(report: unknown): Segment[] | null {
  const list = (report as { segments?: unknown } | null)?.segments
  if (!Array.isArray(list) || !list.length) return null
  const ok = (g: unknown): g is Segment => !!g && typeof g === 'object' && ['srcStart', 'srcEnd', 'outStart', 'outEnd'].every(k => Number.isFinite((g as Record<string, unknown>)[k]))
  return list.every(ok) ? list.map(g => ({ srcStart: g.srcStart, srcEnd: g.srcEnd, outStart: g.outStart, outEnd: g.outEnd })) : null
}
