// Moving a project's clips from a match's full video to its rallies-only cut (rallyCut.ts): each clip is
// put on the cut match, at the same play in the cut's scout, and every video time it holds (IN / OUT, its
// objects' show times, slow and hold stretches, the set distribution's span, the hand-moved play time)
// is moved into the cut video's time. Pure: returns new scenes and what could not be moved cleanly.
import type { Annotation } from './annotation'
import type { Selection, Source } from './attackSelection'
import { parseFingerprint, type Clip, type Reel } from './reel'
import { remap, type Segment } from './rallyCut'
import type { ParsedDVW, Play, ServeMark } from './types'

// dvw: the side's scout; for the full video it may hold no plays (its scout gone with it), and the clips' own
// fingerprints stand in.
export interface CutSide { id: string; offsetSec: number; dvw: Pick<ParsedDVW, 'plays'> }

// noPlay: the play was not found in the cut's scout, so the clip stays on the full video.
// cut: its IN–OUT runs over a stretch that is not in the cut video, so there it is shorter, or runs on
// into the next rally (moved all the same).
export interface MoveProblem { reelId: string; reelName: string; clipId: string; kind: 'noPlay' | 'cut'; setNum: number; score: string; code: string }

export interface MoveResult { reels: Reel[]; changed: Reel[]; moved: number; problems: MoveProblem[] }

const NEAR_SEC = 2

// The file's time of a play (in its fingerprint): Play.time may carry a correction by skill (skillShift.ts).
const fileTime = (p: Play) => parseFingerprint(p.fingerprint)?.time ?? p.time

// The kept stretch a full-video time falls in (-1: in a stretch that was cut).
function segmentAt(t: number, segs: Segment[]): number {
  return segs.findIndex(g => t >= g.srcStart - 1e-6 && t <= g.srcEnd + 1e-6)
}

// The same play in the cut's scout: same set, score and code, at the time it moved to (within 2 s; the
// nearest, if it is the only one that near).
export function playInCut(p: Play, from: CutSide, to: CutSide, segs: Segment[]): Play | null {
  const want = remap(fileTime(p) + from.offsetSec, segs).time - to.offsetSec
  const near = to.dvw.plays
    .filter(q => q.code === p.code && q.setNum === p.setNum && q.score.home === p.score.home && q.score.away === p.score.away)
    .map(q => ({ q, dt: Math.abs(fileTime(q) - want) }))
    .filter(x => x.dt <= NEAR_SEC)
    .sort((a, b) => a.dt - b.dt)
  if (!near.length || (near.length > 1 && near[0].dt === near[1].dt)) return null
  return near[0].q
}

// A play as a clip's fingerprint holds it (set|score|code|file time), for when the full video's scout is
// gone: enough to find the same play in the cut.
export function playFromFingerprint(fp: string, id: number): Play | null {
  const f = parseFingerprint(fp)
  const score = /^(\d+)-(\d+)$/.exec(fp.split('|')[1] ?? '')
  if (!f || !score || f.code.startsWith('+')) return null // an inserted play has no code to match by
  return { id, code: f.code, setNum: f.setNum, score: { home: +score[1], away: +score[2] }, time: f.time, fingerprint: fp } as Play
}

const round = (t: number) => Math.round(t * 1000) / 1000

export function moveClipsToCut(reels: Reel[], from: CutSide, to: CutSide, segs: Segment[]): MoveResult {
  const at = (t: number) => round(remap(t, segs).time)
  const atOpt = (t: number | undefined) => (t === undefined ? undefined : at(t))
  const ann = (a: Annotation): Annotation => ({ ...a, ...(a.showFrom !== undefined ? { showFrom: at(a.showFrom) } : {}), ...(a.showTo !== undefined ? { showTo: at(a.showTo) } : {}) })
  const problems: MoveProblem[] = []
  let moved = 0
  const changed: Reel[] = []
  const playOf = (c: Pick<Clip, 'playId' | 'fingerprint'>) => (from.dvw.plays[c.playId]?.fingerprint === c.fingerprint ? from.dvw.plays[c.playId] : null) ?? from.dvw.plays.find(x => x.fingerprint === c.fingerprint) ?? playFromFingerprint(c.fingerprint, c.playId)
  const put = (c: Clip, q: Play): Clip => ({
    ...c,
    matchId: to.id, playId: q.id, fingerprint: q.fingerprint,
    inSec: c.inSec === null ? null : at(c.inSec),
    outSec: c.outSec === null ? null : at(c.outSec),
    annotations: c.annotations.map(ann),
    ...(c.timing ? { timing: { ...(c.timing.slows ? { slows: c.timing.slows.map(s => ({ ...s, from: at(s.from), to: at(s.to) })) } : {}), ...(c.timing.holds ? { holds: c.timing.holds.map(h => ({ ...h, at: at(h.at) })) } : {}) } } : {}),
    ...(c.setSpan ? { setSpan: { ...(c.setSpan.from !== undefined ? { from: atOpt(c.setSpan.from) } : {}), ...(c.setSpan.to !== undefined ? { to: atOpt(c.setSpan.to) } : {}) } } : {}),
    ...(c.skillSec !== undefined ? { skillSec: at(c.skillSec) } : {}),
  })
  // What a pick of representative clips keeps (attackSelection.ts) moves with the scene's clips: taking the
  // pick back must not bring clips of the full video. A play not in the cut stays as it is.
  const found = new Map<string, Play | null>()
  const inCut = (s: Source): Play | null => {
    if (s.matchId !== from.id) return null
    if (!found.has(s.fingerprint)) { const p = playOf(s); found.set(s.fingerprint, p && playInCut(p, from, to, segs)) }
    return found.get(s.fingerprint)!
  }
  const source = (s: Source): Source => { const q = inCut(s); return q ? { matchId: to.id, playId: q.id, fingerprint: q.fingerprint } : s }
  const kept = (c: Clip): Clip => { const q = inCut(c); return q ? put(c, q) : c }
  const selection = (s: Selection): Selection => ({
    ...s, ...(s.since === from.id ? { since: to.id } : {}), pool: s.pool.map(source), pins: s.pins.map(source), originals: s.originals.map(kept), archived: s.archived.map(kept),
    unmarked: s.unmarked.map(u => ({ ...u, clip: kept(u.clip) })),
  })
  const out = reels.map(r => {
    let clips: Record<string, Clip> | null = null
    for (const c of Object.values(r.clips)) {
      if (c.matchId !== from.id) continue
      const p = playOf(c)
      const q = p ? playInCut(p, from, to, segs) : null
      const about = { reelId: r.id, reelName: r.name, clipId: c.id, setNum: p?.setNum ?? 0, score: p ? `${p.score.home}-${p.score.away}` : '', code: p?.code ?? c.fingerprint.split('|')[2] ?? '' }
      if (!q) { problems.push({ ...about, kind: 'noPlay' }); continue }
      if (c.inSec !== null || c.outSec !== null) {
        const ends = [c.inSec, c.outSec].filter((x): x is number => x !== null).map(t => segmentAt(t, segs))
        if (ends.some(i => i < 0) || new Set(ends).size > 1) problems.push({ ...about, kind: 'cut' })
      }
      clips = { ...(clips ?? r.clips), [c.id]: put(c, q) }
      moved++
    }
    if (!clips) return r
    const picks = r.attackSelections && Object.fromEntries(Object.entries(r.attackSelections).map(([m, s]) => [m, selection(s)]))
    const n = { ...r, clips, ...(picks ? { attackSelections: picks } : {}), updatedAt: new Date().toISOString() }
    changed.push(n)
    return n
  })
  return { reels: out, changed, moved, problems }
}

// A match's serve marks (serveMark.ts: hit and touch, video times, by the serve's fingerprint) for its cut:
// each under the same serve in the cut's scout, its times moved into the cut video's time. lost: marks
// whose serve was not found there.
export function serveMarksToCut(marks: Record<string, ServeMark>, from: CutSide, to: CutSide, segs: Segment[]): { marks: Record<string, ServeMark>; lost: number } {
  const out: Record<string, ServeMark> = {}
  let lost = 0
  for (const [fp, mark] of Object.entries(marks)) {
    const p = from.dvw.plays.find(x => x.fingerprint === fp) ?? playFromFingerprint(fp, -1)
    const q = p ? playInCut(p, from, to, segs) : null
    if (!q) { lost++; continue }
    out[q.fingerprint] = { ...(mark.hit !== undefined ? { hit: round(remap(mark.hit, segs).time) } : {}), ...(mark.touch !== undefined ? { touch: round(remap(mark.touch, segs).time) } : {}) }
  }
  return { marks: out, lost }
}

// How many clips of a project's scenes are on this match's video.
export const clipsOn = (reels: Reel[], matchId: string) => reels.reduce((n, r) => n + Object.values(r.clips).filter(c => c.matchId === matchId).length, 0)
