import { describe, expect, it } from 'vitest'
import { clipsOn, moveClipsToCut, playInCut, serveMarksToCut, type CutSide } from './moveToCut'
import { newReel, type Clip, type Reel } from './reel'
import type { Segment } from './rallyCut'
import type { ParsedDVW, Play } from './types'

// Two rallies kept: 100–130 s of the full video (0–30 of the cut) and 200–240 s (30–70).
const SEGS: Segment[] = [{ srcStart: 100, srcEnd: 130, outStart: 0, outEnd: 30 }, { srcStart: 200, srcEnd: 240, outStart: 30, outEnd: 70 }]

const play = (id: number, code: string, time: number, home: number, away: number): Play =>
  ({ id, code, time, setNum: 1, score: { home, away }, fingerprint: `1|${home}-${away}|${code}|${time}` }) as Play
const dvw = (plays: Play[]) => ({ plays }) as ParsedDVW

// The full scout (offset 2: video time = scout time + 2) and the cut's (offset 0, times rounded to seconds).
const FULL: CutSide = { id: 'full', offsetSec: 2, dvw: dvw([play(0, '*13SM-', 103, 0, 0), play(1, 'a07RM+', 104, 0, 0), play(2, '*13SM-', 203, 1, 0), play(3, 'a05AH#', 210, 1, 0)]) }
const CUT: CutSide = { id: 'cut', offsetSec: 0, dvw: dvw([play(0, '*13SM-', 5, 0, 0), play(1, 'a07RM+', 6, 0, 0), play(2, '*13SM-', 35, 1, 0), play(3, 'a05AH#', 42, 1, 0)]) }

const clip = (id: string, p: Play, extra: Partial<Clip> = {}): Clip =>
  ({ id, matchId: 'full', playId: p.id, fingerprint: p.fingerprint, inSec: null, outSec: null, annotations: [], ...extra })
const scene = (clips: Clip[], name = 'S'): Reel => ({ ...newReel(name), clips: Object.fromEntries(clips.map(c => [c.id, c])), groups: { 1: clips.map(c => c.id), 2: [], 3: [], 4: [], 5: [], 6: [], none: [] } })

describe('playInCut', () => {
  it('finds the same play at its moved time', () => {
    expect(playInCut(FULL.dvw.plays[3], FULL, CUT, SEGS)?.id).toBe(3)
    expect(playInCut(FULL.dvw.plays[0], FULL, CUT, SEGS)?.id).toBe(0)
  })
  it('finds nothing when the code or score differs', () => {
    const other = { ...CUT, dvw: dvw([play(0, '*13SM=', 5, 0, 0)]) }
    expect(playInCut(FULL.dvw.plays[0], FULL, other, SEGS)).toBeNull()
  })
})

describe('moveClipsToCut', () => {
  it('puts the clip on the cut match and moves every video time', () => {
    const c = clip('a', FULL.dvw.plays[3], {
      inSec: 205, outSec: 215,
      annotations: [{ id: 'x', kind: 'text', color: '#fff', x: 0, y: 0, text: 'hi', size: 20, showFrom: 211, showTo: 213 }],
      timing: { slows: [{ from: 211, to: 212, rate: 0.5 }], holds: [{ at: 212, sec: 1 }] },
      setSpan: { from: 209 }, skillSec: 212.2,
    })
    const r = moveClipsToCut([scene([c])], FULL, CUT, SEGS)
    const m = r.reels[0].clips.a
    expect(m).toMatchObject({ matchId: 'cut', playId: 3, fingerprint: CUT.dvw.plays[3].fingerprint, inSec: 35, outSec: 45, setSpan: { from: 39 }, skillSec: 42.2 })
    expect(m.annotations[0]).toMatchObject({ showFrom: 41, showTo: 43 })
    expect(m.timing).toEqual({ slows: [{ from: 41, to: 42, rate: 0.5 }], holds: [{ at: 42, sec: 1 }] })
    expect(r.moved).toBe(1)
    expect(r.problems).toEqual([])
    expect(r.changed).toHaveLength(1)
  })
  it('moves what a pick of representative clips keeps, so taking it back stays on the cut', () => {
    const c = clip('a', FULL.dvw.plays[3]), gone = clip('b', FULL.dvw.plays[0], { skillSec: 212.2 })
    const { matchId, playId, fingerprint } = gone
    const pick = { pool: [{ matchId, playId, fingerprint }], pins: [], anchors: {}, originals: [c, gone], archived: [], unmarked: [], limit: 1, own: '', far: true, since: matchId }
    const m = moveClipsToCut([{ ...scene([c]), attackSelections: { 1: pick } }], FULL, CUT, SEGS).reels[0].attackSelections![1]!
    expect(m.pool).toEqual([{ matchId: 'cut', playId: 0, fingerprint: CUT.dvw.plays[0].fingerprint }])
    expect(m.since).toBe('cut')
    expect(m.originals.map(x => x.matchId)).toEqual(['cut', 'cut'])
    expect(m.originals[1].skillSec).toBe(42.2)
  })
  it('keeps a clip whose range is the rule (no IN / OUT of its own) on the rule', () => {
    const r = moveClipsToCut([scene([clip('a', FULL.dvw.plays[0])])], FULL, CUT, SEGS)
    expect(r.reels[0].clips.a).toMatchObject({ matchId: 'cut', playId: 0, inSec: null, outSec: null })
  })
  it('reports a clip that runs over a cut stretch, and moves it', () => {
    const r = moveClipsToCut([scene([clip('a', FULL.dvw.plays[1], { inSec: 90, outSec: 120 }), clip('b', FULL.dvw.plays[2], { inSec: 125, outSec: 210 })])], FULL, CUT, SEGS)
    expect(r.problems.map(p => [p.clipId, p.kind])).toEqual([['a', 'cut'], ['b', 'cut']])
    expect(r.reels[0].clips.a).toMatchObject({ matchId: 'cut', inSec: 0, outSec: 20 })
  })
  it('leaves a clip whose play is not in the cut on the full video, and says so', () => {
    const cut = { ...CUT, dvw: dvw(CUT.dvw.plays.slice(0, 3)) }
    const s = scene([clip('a', FULL.dvw.plays[3])])
    const r = moveClipsToCut([s], FULL, cut, SEGS)
    expect(r.reels[0]).toBe(s)
    expect(r.problems).toMatchObject([{ clipId: 'a', kind: 'noPlay', code: 'a05AH#', score: '1-0' }])
    expect(r.moved).toBe(0)
  })
  it('leaves other matches and untouched scenes as they were', () => {
    const other = scene([{ ...clip('o', FULL.dvw.plays[0]), matchId: 'else' }], 'other')
    const r = moveClipsToCut([other, scene([clip('a', FULL.dvw.plays[0])])], FULL, CUT, SEGS)
    expect(r.reels[0]).toBe(other)
    expect(r.changed.map(x => x.name)).toEqual(['S'])
    expect(clipsOn(r.reels, 'full')).toBe(0)
    expect(clipsOn(r.reels, 'cut')).toBe(1)
  })
})

describe('moving clips when the full video is gone', () => {
  // The full match was deleted with its files: no scout to read, only the clips' fingerprints.
  const GONE: CutSide = { ...FULL, dvw: dvw([]) }
  it('finds each play by its fingerprint and moves its times', () => {
    const r = moveClipsToCut([scene([clip('a', FULL.dvw.plays[3], { inSec: 205, outSec: 215 }), clip('b', FULL.dvw.plays[0])])], GONE, CUT, SEGS)
    expect(r.moved).toBe(2)
    expect(r.problems).toEqual([])
    expect(r.reels[0].clips.a).toMatchObject({ matchId: 'cut', playId: 3, fingerprint: CUT.dvw.plays[3].fingerprint, inSec: 35, outSec: 45 })
    expect(r.reels[0].clips.b).toMatchObject({ matchId: 'cut', playId: 0 })
  })
  it('leaves a clip whose fingerprint finds nothing on the full video', () => {
    const r = moveClipsToCut([scene([clip('a', play(9, 'a09AH#', 400, 9, 9))])], GONE, CUT, SEGS)
    expect(r.moved).toBe(0)
    expect(r.problems).toMatchObject([{ kind: 'noPlay', code: 'a09AH#', score: '9-9', setNum: 1 }])
    expect(r.reels[0].clips.a.matchId).toBe('full')
  })
})

describe('serveMarksToCut', () => {
  it("puts each serve's hit and touch on the same serve in the cut, in the cut's time", () => {
    // Serve 2 (scout 203, video 205) hit at 205.4 and touched at 206.6: in the cut, serve 2 is at 35.
    const r = serveMarksToCut({ [FULL.dvw.plays[2].fingerprint]: { hit: 205.4, touch: 206.6 } }, FULL, CUT, SEGS)
    expect(r).toEqual({ marks: { [CUT.dvw.plays[2].fingerprint]: { hit: 35.4, touch: 36.6 } }, lost: 0 })
  })
  it('finds the serve by its fingerprint when the full scout is gone, and counts the ones it cannot place', () => {
    const r = serveMarksToCut({ [FULL.dvw.plays[0].fingerprint]: { hit: 105.2 }, '1|9-9|*13SM-|500': { hit: 502 } }, { ...FULL, dvw: dvw([]) }, CUT, SEGS)
    expect(r).toEqual({ marks: { [CUT.dvw.plays[0].fingerprint]: { hit: 5.2 } }, lost: 1 })
  })
})
