import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import type { Play } from './types'
import {
  addClips, addClipsToMarker, copyClipTo, copySlideTo, clipRange, defaultRange, groupOf, markersOf, moveClip, newReel, placeGroup, playOrder, relink, relinkCount, removeClip,
  setServeSpeed, setSkillTime, setClipCourt, setOverlayOverride, toggleMarker, trimClip, findOverlaps, rangeDefaults, DEFAULT_RANGE, MIN_CLIP_SEC, parseFingerprint, type Reel,
  chronological, groupRows, newSlide, putSlides, removeSlide, setSlide, spotAt, setTag, sortByTag, clipEdits, withAllMarkers, cleanRange, cleanSkillSec, soleSkillSec,
  newSlideScene, slidesOnly, slidesSec, nameByCard,
} from './reel'

const DVW = `[3TEAMS]
HTH;HOME;;;;
OPP;AWAY;;;;
[3SCOUT]
*01SQ-~~~16A;;;;;;;;1;1;1;1;100;;
a09RQ+~~~16AR;;;;;;;;1;1;1;1;102;;
a01AQ#PA~36BH1;;;;;;;;1;1;1;1;104;;
ap00:01;;;;;;;;1;1;1;1;114;;
a01SQ=~~~15B;;;;;;;;1;1;2;1;130;;
*p01:01;;;;;;;;1;1;2;1;140;;
*02SM#~~~16D;;;;;;;;1;1;2;1;150;;
`
const d = parseDVW(DVW)
const items = (ids: number[], matchId = 'A') => ids.map(i => ({ matchId, play: d.plays[i] }))

it('adds a search result to the chosen marker in order and preserves other marker assignments', () => {
  const existing = addClips(newReel('r'), items([0, 1]))
  const marked = toggleMarker(toggleMarker(existing.reel, existing.ids[0], 1), existing.ids[0], 2)
  const result = addClipsToMarker(marked, items([2, 0, 1, 2]), 2)
  expect(result.groups[1]).toEqual([existing.ids[0]])
  expect(result.groups[2].map(id => result.clips[id].playId)).toEqual([0, 2, 1])
  expect(result.groups.none).toEqual([])
  expect(addClipsToMarker(result, items([0, 1, 2]), 2)).toBe(result)
})

function reelWith(ids: number[]): { reel: Reel; c: string[] } {
  const { reel, ids: c } = addClips(newReel('r'), items(ids))
  return { reel, c }
}

describe('adding clips', () => {

  it('deduplicates a repeated play in one bulk addition and preserves input order', () => {
    const result = addClips(newReel('r'), [...items([0, 2, 0, 4]), ...items([0], 'B')])
    expect(result.ids[0]).toBe(result.ids[2])
    expect(result.ids[0]).not.toBe(result.ids[4])
    expect(result.reel.groups.none).toEqual([result.ids[0], result.ids[1], result.ids[3], result.ids[4]])
  })
  it('puts new clips in the unmarked group and skips plays already in the reel', () => {
    const { reel, c } = reelWith([0, 2])
    const again = addClips(reel, items([2, 4]))
    expect(Object.keys(again.reel.clips)).toHaveLength(3)
    expect(again.ids[0]).toBe(c[1])
    expect(again.reel.groups.none).toHaveLength(3)
  })

  it('treats the same play id in another match as a different clip', () => {
    const { reel } = reelWith([0])
    expect(Object.keys(addClips(reel, items([0], 'B')).reel.clips)).toHaveLength(2)
  })
})

describe('markers', () => {
  it('moves a clip into a marker group, and the same number again clears it', () => {
    const { reel, c } = reelWith([0, 2])
    const r1 = toggleMarker(reel, c[0], 3)
    expect(groupOf(r1, c[0])).toBe(3)
    expect(groupOf(toggleMarker(r1, c[0], 3), c[0])).toBe('none')
    expect(groupOf(toggleMarker(r1, c[0], null), c[0])).toBe('none')
  })

  it('adds a second marker at the end of that group and keeps the first', () => {
    let { reel, c } = reelWith([0, 2, 4])
    reel = toggleMarker(toggleMarker(reel, c[0], 1), c[1], 2)
    reel = toggleMarker(reel, c[2], 1)
    reel = toggleMarker(reel, c[1], 1)
    expect(reel.groups[1]).toEqual([c[0], c[2], c[1]])
    expect(reel.groups[2]).toEqual([c[1]])
    expect(markersOf(reel, c[1])).toEqual([1, 2])
    expect(reel.groups.none).toEqual([])
  })

  it('puts a newly marked clip into the group in time order', () => {
    let { reel, c } = reelWith([0, 2, 4])
    const when = (cl: { playId: number }): [string, number] => ['2026-10-11', d.plays[cl.playId].time]
    reel = toggleMarker(toggleMarker(reel, c[0], 1, when), c[2], 1, when)
    reel = toggleMarker(reel, c[1], 1, when) // between the two in time
    expect(reel.groups[1]).toEqual([c[0], c[1], c[2]])
  })

  it('takes one marker off and keeps the other; with none left the clip is unmarked', () => {
    let { reel, c } = reelWith([0])
    reel = toggleMarker(toggleMarker(reel, c[0], 1), c[0], 3)
    expect(markersOf(toggleMarker(reel, c[0], 1), c[0])).toEqual([3])
    expect(toggleMarker(toggleMarker(reel, c[0], 1), c[0], 3).groups.none).toEqual([c[0]])
    expect(toggleMarker(reel, c[0], null).groups.none).toEqual([c[0]])
  })

  it('plays a clip once in each of its groups', () => {
    let { reel, c } = reelWith([0, 2])
    reel = toggleMarker(toggleMarker(toggleMarker(reel, c[0], 1), c[0], 2), c[1], 1)
    expect(playOrder(reel, cl => ['2026-10-11', d.plays[cl.playId].time], 'marked').map(x => x.playId)).toEqual([0, 2, 0])
  })

  it('moves a clip out of one group by dragging, keeping its other marker', () => {
    let { reel, c } = reelWith([0])
    reel = toggleMarker(toggleMarker(reel, c[0], 1), c[0], 2)
    const r = moveClip(reel, c[0], 4, undefined, 2)
    expect(markersOf(r, c[0])).toEqual([1, 4])
  })
})

describe('reordering', () => {
  it('moves a clip inside its group and clamps at the ends', () => {
    let { reel, c } = reelWith([0, 2, 4])
    for (const id of c) reel = toggleMarker(reel, id, 1)
    expect(moveClip(reel, c[2], 1, 1).groups[1]).toEqual([c[0], c[2], c[1]])
    expect(moveClip(reel, c[0], 1, -1).groups[1]).toEqual(c)
  })

  it('drops a clip at an index in another group', () => {
    let { reel, c } = reelWith([0, 2, 4])
    reel = toggleMarker(toggleMarker(toggleMarker(reel, c[0], 1), c[1], 1), c[2], 2)
    expect(moveClip(reel, c[2], 1, 1).groups[1]).toEqual([c[0], c[2], c[1]])
  })

  it('gives a scene saved with five markers the sixth, empty and last', () => {
    const { reel } = reelWith([0])
    const { 6: _g, ...groups } = reel.groups, { 6: _n, ...markerNames } = reel.markerNames
    const old = { ...reel, groups, markerNames, groupOrder: [3, 1, 2, 4, 5] } as unknown as Reel
    const r = withAllMarkers(old)
    expect([r.groupOrder, r.groups[6], r.markerNames[6], r.groups[1]]).toEqual([[3, 1, 2, 4, 5, 6], [], '', reel.groups[1]])
    expect(withAllMarkers(reel)).toBe(reel)
  })

  it('reorders marker groups', () => {
    const { reel } = reelWith([0])
    expect(placeGroup(reel, 1, 4).groupOrder).toEqual([2, 3, 1, 4, 5, 6])
    expect(placeGroup(reel, 1, null).groupOrder).toEqual([2, 3, 4, 5, 6, 1])
  })

  it('removes a clip from the reel and its group', () => {
    let { reel, c } = reelWith([0, 2])
    reel = toggleMarker(reel, c[0], 1)
    reel = removeClip(reel, c[0])
    expect(reel.clips[c[0]]).toBeUndefined()
    expect(reel.groups[1]).toEqual([])
  })
})

describe('play order', () => {
  it('plays marker groups in group order, then unmarked clips chronologically when scope is all', () => {
    let { reel, c } = reelWith([4, 0, 2, 1])
    reel = toggleMarker(reel, c[2], 2)
    reel = toggleMarker(reel, c[0], 1)
    reel = placeGroup(reel, 2, 1) // 2 before 1
    const when = (x: { playId: number }) => ['2026-10-11', d.plays[x.playId].time] as [string, number]
    expect(playOrder(reel, when, 'marked').map(x => x.playId)).toEqual([2, 4])
    expect(playOrder(reel, when, 'all').map(x => x.playId)).toEqual([2, 4, 0, 1])
  })
})

describe('marker groups switched off', () => {
  it('are left out of the play order but keep their clips', () => {
    const { reel, c } = reelWith([2, 4])
    let r = toggleMarker(toggleMarker(reel, c[0], 1), c[1], 2)
    r = { ...r, markerOff: { 1: true } }
    expect(playOrder(r, cl => ['2026-10-11', d.plays[cl.playId].time], 'all').map(x => x.playId)).toEqual([4])
    expect(r.groups[1]).toEqual([c[0]])
  })
})

describe('relink', () => {
  it('re-points clips by fingerprint when ids shift and reports the ones that vanished', () => {
    const { reel, c } = reelWith([2, 4])
    const edited = parseDVW(DVW.replace('*01SQ-', '*01SQ-~~~16A;;;;;;;;1;1;1;1;99;;\n*03SQ-'))
    const r = relink(reel, { A: edited })
    expect(r.changed).toBe(true)
    expect(edited.plays[r.reel.clips[c[0]].playId].fingerprint).toBe(d.plays[2].fingerprint)
    expect(relink(reel, { A: parseDVW(DVW.replace(/a01AQ#.*\n/, '')) }).missing.has(c[0])).toBe(true)
    expect(relink(reel, {}).missing.size).toBe(2)
  })

  it('counts per match the clips kept, found again and not found', () => {
    const { reel } = reelWith([2, 4])
    const shifted = parseDVW(DVW.replace('*01SQ-', '*01SQ-~~~16A;;;;;;;;1;1;1;1;99;;\n*03SQ-'))
    expect(relinkCount([relink(reel, { A: d })], 'A')).toEqual({ kept: 2, moved: 0, missing: 0 })
    const moved = relinkCount([relink(reel, { A: shifted })], 'A')
    expect(moved.kept + moved.moved).toBe(2)
    expect(moved.moved).toBeGreaterThan(0)
    expect(relinkCount([relink(reel, {})], 'A')).toEqual({ kept: 0, moved: 0, missing: 2 })
    expect(relinkCount([relink(reel, { A: d })], 'B')).toEqual({ kept: 0, moved: 0, missing: 0 })
  })
})

describe('clip ranges', () => {
  it('defaults to serve - 1.5s → last contact + 2.5s, ignoring the late point line', () => {
    expect(defaultRange(d, d.plays[2], 0)).toEqual({ in: 98.5, out: 106.5 })
    expect(defaultRange(d, d.plays[2], 10)).toEqual({ in: 108.5, out: 116.5 })
  })

  it('uses per-clip IN/OUT when set', () => {
    const { reel, c } = reelWith([2])
    expect(clipRange({ ...reel.clips[c[0]], outSec: 110 }, d, 0)).toEqual({ in: 98.5, out: 110 })
  })
})

describe('range defaults and trimming', () => {
  const play = d.plays[2] // attack at 104 in the rally served at 100, last contact 104

  it('switches between rally and key-play defaults', () => {
    expect(defaultRange(d, play, 0, { ...DEFAULT_RANGE, mode: 'keyplay' })).toEqual({ in: 101, out: 108 })
    expect(defaultRange(d, play, 0, { ...DEFAULT_RANGE, rallyLead: 3, rallyTail: 1 })).toEqual({ in: 97, out: 105 })
  })

  it('cuts a clip by its own mode when it has one', () => {
    expect(defaultRange(d, d.plays[0], 0, DEFAULT_RANGE, 'toEnd')).toEqual({ in: 97, out: 106.5 }) // serve at 100 → rally end
    const { reel, c } = reelWith([2])
    expect(clipRange({ ...reel.clips[c[0]], mode: 'keyplay' }, d, 0)).toEqual({ in: 101, out: 108 })
  })

  it('cuts a clip by the seconds of its skill when it was added with them', () => {
    const { reel, c } = reelWith([2])
    expect(clipRange({ ...reel.clips[c[0]], mode: 'keyplay', keySec: { before: 1, after: 2 } }, d, 0)).toEqual({ in: 103, out: 106 })
    const added = addClips(newReel('k'), [{ matchId: 'm', play }], 'none', 'keyplay', { before: 1, after: 2 })
    expect(added.reel.clips[added.ids[0]].keySec).toEqual({ before: 1, after: 2 })
  })

  it("takes the settings' seconds by skill only when the search picks that one skill", () => {
    expect(cleanSkillSec({ A: { before: 1, after: 2 }, S: { before: 1, after: 31 }, X: { before: 1, after: 1 }, R: 3 }, ['S', 'R', 'A'])).toEqual({ A: { before: 1, after: 2 } })
    expect(cleanSkillSec(null, ['A'])).toEqual({})
    const sec = { A: { before: 1, after: 2 } }
    expect(soleSkillSec(['A'], sec)).toEqual({ before: 1, after: 2 })
    expect(soleSkillSec(['A', 'S'], sec)).toBeUndefined()
    expect(soleSkillSec(['S'], sec)).toBeUndefined()
  })

  it('reads reels saved before range defaults existed', () => {
    const { reel } = reelWith([2])
    const { rangeDefaults: _, ...old } = reel
    expect(rangeDefaults(old as Reel)).toEqual(DEFAULT_RANGE)
  })

  it('sets IN/OUT, clamps to keep a minimum length, and stores the default as null', () => {
    const { reel, c } = reelWith([2])
    const def = defaultRange(d, play, 0)
    const cur = { ...def }
    let r = trimClip(reel, c[0], 'in', 100.25, cur, def)
    expect(r.clips[c[0]].inSec).toBe(100.25)
    r = trimClip(reel, c[0], 'in', 200, cur, def)
    expect(r.clips[c[0]].inSec).toBe(def.out - MIN_CLIP_SEC)
    r = trimClip(reel, c[0], 'out', 50, cur, def, 105)
    expect(r.clips[c[0]].outSec).toBe(def.in + MIN_CLIP_SEC)
    expect(trimClip(reel, c[0], 'out', 999, cur, def, 105).clips[c[0]].outSec).toBe(105)
    expect(trimClip(reel, c[0], 'in', def.in, cur, def).clips[c[0]].inSec).toBeNull()
    expect(trimClip(r, c[0], 'out', null, cur, def).clips[c[0]].outSec).toBeNull()
  })

  it('finds overlapping clips within a match only', () => {
    const o = findOverlaps([
      { id: 'a', matchId: 'M', in: 0, out: 10 },
      { id: 'b', matchId: 'M', in: 8, out: 12 },
      { id: 'c', matchId: 'M', in: 12, out: 15 },
      { id: 'd', matchId: 'N', in: 9, out: 11 },
    ])
    expect(o.get('a')).toEqual(['b'])
    expect(o.get('b')).toEqual(['a'])
    expect(o.has('c')).toBe(false)
    expect(o.has('d')).toBe(false)
  })
})


describe('large scene indexing', () => {
  it('relinks thousands of shifted clips without changing their identity or marker order', () => {
    // Repeated codes in a long scout make a linear code/time scan per clip especially expensive.
    const plays: Play[] = Array.from({ length: 10000 }, (_, id) => ({ ...d.plays[0], id, time: id * 4, fingerprint: `1|0-0|${d.plays[0].code}|${id * 4}` }))
    const { reel, ids } = addClips(newReel('large'), plays.slice(0, 6000).map(play => ({ matchId: 'A', play })), 1)
    const shifted = [{ ...plays[0], id: 0, code: 'extra', fingerprint: 'extra' }, ...plays.map((p, id) => ({ ...p, id: id + 1, fingerprint: `1|1-0|${p.code}|${p.time}` }))]
    const fixed = relink(reel, { A: { ...d, plays: shifted } })
    expect(fixed.missing.size).toBe(0)
    expect(fixed.reel.groups[1]).toEqual(ids)
    expect(fixed.reel.clips[ids[5999]].playId).toBe(6000)
    for (const id of ids) expect(markersOf(fixed.reel, id)).toEqual([1])
  })
  it('does not guess between duplicate exact fingerprints after the old ID no longer matches', () => {
    const { reel, c } = reelWith([2])
    const play = d.plays[2]
    const changed = { ...d, plays: [{ ...play, id: 0 }, { ...play, id: 1 }] }
    expect(relink(reel, { A: changed }).missing.has(c[0])).toBe(true)
  })
  it('invalidates marker lookup when a reel changes and does not expose the cached marker array', () => {
    const { reel, c } = reelWith([0])
    const one = toggleMarker(reel, c[0], 1)
    const list = markersOf(one, c[0]); list.push(2)
    expect(markersOf(one, c[0])).toEqual([1])
    expect(markersOf(toggleMarker(one, c[0], 2), c[0])).toEqual([1, 2])
    expect(groupOf(reel, c[0])).toBe('none')
  })
  it('computes sort keys only once per clip', () => {
    const { reel } = reelWith([3, 2, 1, 0])
    let calls = 0
    const rows = chronological(reel, reel.groups.none, c => { calls++; return [c.matchId, c.playId] })
    expect(rows.map(c => c.playId)).toEqual([0, 1, 2, 3])
    expect(calls).toBe(4)
  })
})
describe('relink after scout fixes', () => {
  const ids = (r: Reel) => Object.values(r.clips).map(c => c.playId)

  it('follows plays when an added point shifts every later score', () => {
    const { reel } = reelWith([3, 4]) // a01S= (130) and *02S# in the next rally
    // A missed point inserted before the second rally: later scores move by one.
    const fixed = parseDVW(DVW.replace('a01SQ=~~~15B', '*p01:00;;;;;;;;1;1;1;1;125;;\na01SQ=~~~15B'))
    const r = relink(reel, { A: fixed })
    expect(r.missing.size).toBe(0)
    expect([...r.how.values()]).toContain('code+time')
    expect(ids(r.reel).map(i => fixed.plays[i].code.slice(0, 6))).toEqual(['a01SQ=', '*02SM#'])
  })

  it('follows a play whose timestamp was nudged, and updates the stored fingerprint', () => {
    const { reel, c } = reelWith([2])
    const fixed = parseDVW(DVW.replace(';1;1;1;1;104;;\nap00:01', ';1;1;1;1;105;;\nap00:01'))
    const r = relink(reel, { A: fixed })
    expect(r.how.get(c[0])).toBe('code+near-time')
    expect(r.reel.clips[c[0]].fingerprint).toBe(fixed.plays[r.reel.clips[c[0]].playId].fingerprint)
    expect(relink(r.reel, { A: fixed }).how.get(c[0])).toBe('id') // exact from now on
  })

  it.each([['evaluation', 'a01AQ+PA~36BH1'], ['jersey', 'a07AQ#PA~36BH1'], ['combination and zones', 'a01AQ#PB~45CH1']])('follows a play whose %s was corrected', (_, code) => {
    const { reel, c } = reelWith([2, 4])
    // A point added before it as well: the score in the fingerprint is off too.
    const fixed = parseDVW(DVW.replace('a01AQ#PA~36BH1', code).replace('*01SQ-', '*p01:00;;;;;;;;1;1;1;1;90;;\n*01SQ-'))
    const r = relink(reel, { A: fixed })
    expect(r.how.get(c[0])).toBe('skill+time')
    expect(fixed.plays[r.reel.clips[c[0]].playId].code).toBe(code)
    expect(relink(r.reel, { A: fixed }).how.get(c[0])).toBe('id')
  })

  it('does not follow a corrected code to one of several plays, or to a play another clip has', () => {
    const line = 'a01AQ#PA~36BH1;;;;;;;;1;1;1;1;104;;\n'
    const other = (jersey: string, time: number) => line.replace('a01AQ#', `a${jersey}AQ+`).replace(';104;', `;${time};`)
    const { reel, c } = reelWith([2])
    const two = parseDVW(DVW.replace(line, other('01', 104) + other('07', 105)))
    expect(relink(reel, { A: two }).missing.has(c[0])).toBe(true)
    // Both attacks clipped, one of them then taken out of the scout: the other keeps its own clip only.
    const both = parseDVW(DVW.replace(line, line + other('07', 105)))
    const { reel: pair, ids } = addClips(newReel('r'), [2, 3].map(i => ({ matchId: 'A', play: both.plays[i] })))
    const r = relink(pair, { A: parseDVW(DVW.replace(line, other('07', 105))) })
    expect(r.missing).toEqual(new Set([ids[0]]))
    // Both lost, one play left that either could be.
    expect(relink(pair, { A: parseDVW(DVW.replace(line, other('09', 104))) }).missing).toEqual(new Set(ids))
  })

  it('reports plays that were deleted or moved far rather than guessing', () => {
    const { reel, c } = reelWith([2])
    expect(relink(reel, { A: parseDVW(DVW.replace(/a01AQ#.*\n/, '')) }).missing.has(c[0])).toBe(true)
    expect(relink(reel, { A: parseDVW(DVW.replace(';1;1;1;1;104;;\nap00:01', ';1;1;1;1;109;;\nap00:01')) }).missing.has(c[0])).toBe(true)
  })

  it('parses fingerprints', () => {
    expect(parseFingerprint('2|10-08|*01SQ#~~~16D|1234.5')).toEqual({ setNum: 2, code: '*01SQ#~~~16D', time: 1234.5 })
    expect(parseFingerprint('junk')).toBeNull()
  })
})

// Real files stay out of git; point VR_DVW_DIR at a folder of .dvw to run this.
const realDir = process.env.VR_DVW_DIR
describe.skipIf(!realDir)('relink on real DVW files after an added point', () => {
  const fs = require('node:fs') as typeof import('node:fs')
  const path = require('node:path') as typeof import('node:path')
  const files = realDir ? fs.readdirSync(realDir).filter(f => f.toLowerCase().endsWith('.dvw')) : []
  it.each(files)('%s', f => {
    const text = fs.readFileSync(path.join(realDir!, f), 'latin1')
    const before = parseDVW(text)
    // Insert a home point right after the first point line of the file: every later score shifts.
    const lines = text.split(/\r?\n/)
    const at = lines.findIndex(l => /^[*a]p\d+:\d+/i.test(l))
    if (at < 0) return
    const extra = lines[at].replace(/^[*a]p(\d+):(\d+)/i, (_, h, a) => `*p${String(+h + 1).padStart(2, '0')}:${a}`)
    const after = parseDVW([...lines.slice(0, at + 1), extra, ...lines.slice(at + 1)].join('\n'))
    const { reel } = addClips(newReel('r'), before.plays.map(p => ({ matchId: 'M', play: p })))
    const r = relink(reel, { M: after })
    const lost = r.missing.size / before.plays.length
    expect(lost).toBeLessThan(0.01) // ambiguous duplicates (same code, same second) may stay unresolved
    for (const c of Object.values(r.reel.clips)) {
      if (r.missing.has(c.id)) continue
      const was = before.plays[reel.clips[c.id].playId], now = after.plays[c.playId]
      expect([now.code, now.time]).toEqual([was.code, was.time])
    }
  })
})

describe('slides', () => {
  const blank = () => newSlide({ kind: 'blank' })
  const marked = () => {
    let { reel, c } = reelWith([0, 2, 4])
    for (const id of c) reel = toggleMarker(reel, id, 1)
    return { reel, c }
  }
  const listed = (r: Reel, g: 1 | 'none' = 1) => groupRows(r, g).map(x => (x.kind === 'clip' ? x.id : `s:${x.slide.id}`))

  it('sits after a clip (or at the head) and lists in place', () => {
    const { reel, c } = marked()
    const [a, b] = [blank(), blank()]
    let r = putSlides(reel, [a], { group: 1, after: c[0], index: 0 })
    r = putSlides(r, [b], { group: 1, after: null, index: 0 })
    expect(listed(r)).toEqual([`s:${b.id}`, c[0], `s:${a.id}`, c[1], c[2]])
  })

  it('turns a row position into a spot, counting slides after the clip above', () => {
    const { reel, c } = marked()
    const [a, b] = [blank(), blank()]
    const r = putSlides(reel, [a, b], { group: 1, after: c[0], index: 0 })
    const rows = groupRows(r, 1)
    expect(spotAt(rows, 1, 0)).toEqual({ group: 1, after: null, index: 0 })
    expect(spotAt(rows, 1, 2)).toEqual({ group: 1, after: c[0], index: 1 })
    expect(spotAt(rows, 1, 4)).toEqual({ group: 1, after: c[1], index: 0 })
  })

  it('moves a slide to another spot', () => {
    const { reel, c } = marked()
    const a = blank()
    let r = putSlides(reel, [a], { group: 1, after: c[0], index: 0 })
    r = putSlides(r, [r.slides![0]], { group: 1, after: c[2], index: 0 })
    expect(listed(r)).toEqual([c[0], c[1], c[2], `s:${a.id}`])
    expect(r.slides).toHaveLength(1)
  })

  it('follows its clip when the clip is reordered', () => {
    const { reel, c } = marked()
    const a = blank()
    const r = moveClip(putSlides(reel, [a], { group: 1, after: c[0], index: 0 }), c[0], 1, 3)
    expect(listed(r)).toEqual([c[1], c[2], c[0], `s:${a.id}`])
  })

  it('stays in place, after the clip before, when its clip leaves the group', () => {
    const { reel, c } = marked()
    const [a, b] = [blank(), blank()]
    let r = putSlides(reel, [a], { group: 1, after: c[0], index: 0 })
    r = putSlides(r, [b], { group: 1, after: c[1], index: 0 })
    r = removeClip(r, c[1])
    expect(listed(r)).toEqual([c[0], `s:${a.id}`, `s:${b.id}`, c[2]])
    r = toggleMarker(r, c[0], 1) // the first clip loses marker 1: its slides go to the head
    expect(listed(r)).toEqual([`s:${a.id}`, `s:${b.id}`, c[2]])
  })

  it('is removed and changed by id', () => {
    const { reel, c } = marked()
    const a = blank()
    let r = putSlides(reel, [a], { group: 1, after: c[0], index: 0 })
    r = setSlide(r, { ...r.slides![0], durationSec: 5 })
    expect(r.slides![0].durationSec).toBe(5)
    expect(removeSlide(r, a.id).slides).toEqual([])
  })
})

describe('tags', () => {
  it('sets, trims and clears a tag', () => {
    const { reel, c } = reelWith([1, 2])
    const r = setTag(reel, c[0], '  A12345 ')
    expect(r.clips[c[0]].tag).toBe('A123')
    expect('tag' in setTag(r, c[0], '').clips[c[0]]).toBe(false)
    expect(setTag(r, c[0], 'A123')).toBe(r)
  })
  it('sorts a group by tag, numbers in number order, untagged last, ties kept', () => {
    let { reel, c } = reelWith([0, 1, 2, 3, 4])
    for (const id of c) reel = toggleMarker(reel, id, 1)
    reel = setTag(reel, c[0], '10')
    reel = setTag(reel, c[2], '2')
    reel = setTag(reel, c[3], '2')
    reel = setTag(reel, c[4], 'A')
    const r = sortByTag(reel, 1)
    expect(r.groups[1]).toEqual([c[2], c[3], c[0], c[4], c[1]])
    expect(sortByTag(r, 1)).toBe(r)
  })
})

describe('setSkillTime', () => {
  it('moves the red line of a clip and puts it back', () => {
    const { reel, ids } = addClips(newReel('x'), [{ matchId: 'm', play: { id: 1, fingerprint: 'f', time: 10, rallyId: 1 } as never }])
    const moved = setSkillTime(reel, ids[0], 12.4)
    expect(moved.clips[ids[0]].skillSec).toBe(12.4)
    expect('skillSec' in setSkillTime(moved, ids[0], null).clips[ids[0]]).toBe(false)
    expect(setSkillTime(reel, 'nope', 1)).toBe(reel)
  })
})

describe('setServeSpeed', () => {
  it('sets a clip serve speed and takes it off', () => {
    const { reel, ids } = addClips(newReel('x'), [{ matchId: 'm', play: { id: 1, fingerprint: 'f', time: 10, rallyId: 1 } as never }])
    const fast = setServeSpeed(reel, ids[0], 95)
    expect(fast.clips[ids[0]].speedKmh).toBe(95)
    expect('speedKmh' in setServeSpeed(fast, ids[0], null).clips[ids[0]]).toBe(false)
  })
})

describe('ungrouped clips by tag', () => {
  const reel = (noneByTag: boolean) => {
    let r = addClips(newReel('t'), [10, 20, 30, 40].map(id => ({ matchId: 'm', play: { id, time: id, fingerprint: `f${id}` } as never }))).reel
    const ids = r.groups.none
    r = setTag(setTag(setTag(r, ids[0], 'B'), ids[1], '10'), ids[3], '2')
    return { ...r, noneByTag }
  }
  const when = (c: { playId: number }): [string, number] => ['m', c.playId]
  const tags = (r: ReturnType<typeof reel>) => chronological(r, r.groups.none, when).map(c => c.tag ?? '')
  it('goes numbers, letters, then untagged, and back to time order when off', () => {
    expect(tags(reel(true))).toEqual(['2', '10', 'B', ''])
    expect(tags(reel(false))).toEqual(['B', '10', '', '2'])
  })
})

describe('marks of what was done to a clip', () => {
  it('names the headline, counts the other objects, and notes slow / hold and overlay changes', () => {
    const { reel, c } = reelWith([0])
    const clip = reel.clips[c[0]]
    expect(clipEdits(clip)).toEqual({ headline: null, objects: 0, timing: false, overlay: false })
    const done = {
      ...clip,
      annotations: [
        { id: 'h', kind: 'text', color: '#FFF', x: 0.5, y: 0.05, text: 'SIDE OUT', size: 48, quick: true },
        { id: 'a', kind: 'arrow', color: '#FFF', width: 4, from: [0, 0], to: [1, 1] },
      ],
      timing: { holds: [{ at: 101, sec: 1 }] },
      overlayOverride: { scoreboard: { hidden: true } },
    } as unknown as typeof clip
    expect(clipEdits(done)).toEqual({ headline: 'SIDE OUT', objects: 1, timing: true, overlay: true })
  })
})

describe('a clip into another scene', () => {
  it('copies the clip with its edits and markers, or only adds markers when the play is there', () => {
    const { reel: from, c } = reelWith([0, 2])
    let src = toggleMarker(toggleMarker({ ...from, clips: { ...from.clips, [c[0]]: { ...from.clips[c[0]], inSec: 99, outSec: 105 } } }, c[0], 2), c[0], 4)
    src = setTag(src, c[0], 'A')
    const { reel: to0, c: tc } = reelWith([2])
    const { reel: to, existed } = copyClipTo(src.clips[c[0]], to0, markersOf(src, c[0]))
    expect(existed).toBe(false)
    const copy = Object.values(to.clips).find(x => x.playId === src.clips[c[0]].playId)!
    expect(copy.id).not.toBe(c[0])
    expect([copy.inSec, copy.outSec, copy.tag]).toEqual([99, 105, 'A'])
    expect(markersOf(to, copy.id)).toEqual([2, 4])
    expect(to.groups.none).toEqual([tc[0]])
    const again = copyClipTo(src.clips[c[1]], toggleMarker(to0, tc[0], 1), [3])
    expect(again.existed).toBe(true)
    expect(markersOf(again.reel, tc[0])).toEqual([1, 3])
    expect(Object.keys(again.reel.clips)).toHaveLength(1)
    expect(copyClipTo(src.clips[c[1]], to0, []).reel.groups.none).toEqual([tc[0]])
  })
})

describe('a slide into another scene', () => {
  const when = (r: Reel) => (x: { playId: number }) => ['A', r.clips ? x.playId : 0] as [string, number]
  const ids = (r: Reel, g: 'head' | 'none' | 1) => groupRows(r, g, g === 'none' ? chronological(r, r.groups.none, when(r)).map(x => x.id) : undefined)
    .map(x => (x.kind === 'clip' ? r.clips[x.id].playId : x.slide.annotations.length ? 'S*' : 's'))
  it('goes behind the same play when the scene has it, else to the end of the group, with a new id', () => {
    const { reel: f0, c } = reelWith([0, 2])
    const s = { ...newSlide({ kind: 'blank' }), annotations: [{ id: 'a' }] as unknown as ReturnType<typeof newSlide>['annotations'] }
    const from = putSlides(f0, [s], { group: 'none', after: c[0], index: 0 })
    const { reel: t0 } = reelWith([0, 2, 4])
    const to = copySlideTo(from.slides![0], from, t0, when(t0))
    expect(ids(to, 'none')).toEqual([0, 'S*', 2, 4])
    expect(to.slides![0].id).not.toBe(s.id)
    expect(to.slides![0].annotations).toEqual(s.annotations)
    const { reel: other } = reelWith([4])
    expect(ids(copySlideTo(from.slides![0], from, other, when(other)), 'none')).toEqual([4, 'S*'])
  })
  it('keeps a slide at the top of its group, or in the scene head, after the slides already there', () => {
    const { reel: f0 } = reelWith([0])
    const top = putSlides(f0, [{ ...newSlide({ kind: 'blank' }), annotations: [{ id: 'a' }] as never }], { group: 1, after: null, index: 0 })
    const { reel: t0, c: tc } = reelWith([2])
    const t1 = putSlides(toggleMarker(t0, tc[0], 1), [newSlide({ kind: 'blank' })], { group: 1, after: null, index: 0 })
    expect(ids(copySlideTo(top.slides![0], top, t1, when(t1)), 1)).toEqual(['s', 'S*', 2])
    const head = putSlides(f0, [newSlide({ kind: 'blank' })], { group: 'head', after: null, index: 0 })
    expect(copySlideTo(head.slides![0], head, t1, when(t1)).slides!.filter(x => x.group === 'head')).toHaveLength(1)
  })
})

describe('setClipCourt', () => {
  const base = () => {
    const { reel, ids } = addClips(newReel('r'), [{ matchId: 'M', play: parseDVW(DVW).plays[0] }])
    return { r: reel, id: ids[0] }
  }
  it('pins a look to one clip and takes it away again', () => {
    const { r, id } = base()
    const pinned = setClipCourt(r, id, { detail: 'point', effect: { on: true } })
    expect(pinned.clips[id].overlayOverride?.court).toEqual({ detail: 'point', effect: { on: true } })
    const back = setClipCourt(pinned, id, undefined)
    expect(back.clips[id].overlayOverride).toBeUndefined() // nothing else was set: no override left
    expect(clipEdits(pinned.clips[id]).overlay).toBe(true)
    expect(clipEdits(back.clips[id]).overlay).toBe(false)
  })

  it('keeps the clip\'s other exceptions', () => {
    const { r, id } = base()
    const hidden = setOverlayOverride(r, id, { scoreboard: { hidden: true } })
    const pinned = setClipCourt(hidden, id, { effect: { on: false } })
    expect(pinned.clips[id].overlayOverride).toEqual({ scoreboard: { hidden: true }, court: { effect: { on: false } } })
    expect(setClipCourt(pinned, id, undefined).clips[id].overlayOverride).toEqual({ scoreboard: { hidden: true } })
  })
})

describe('the project\'s clip seconds', () => {
  it('keeps only known fields, numbers from 0 to 30', () => {
    expect(cleanRange({ keyBefore: 2, keyAfter: 31, rallyTail: -1, mode: 'keyplay', x: 1 })).toEqual({ keyBefore: 2, mode: 'keyplay' })
    expect(cleanRange(null)).toEqual({})
  })
  it('start a new scene', () => {
    expect(rangeDefaults(newReel('a', { keyBefore: 5, keyAfter: 6 }))).toEqual({ ...DEFAULT_RANGE, keyBefore: 5, keyAfter: 6 })
    expect(rangeDefaults(newReel('b'))).toEqual(DEFAULT_RANGE)
  })
})

describe('scenes of slides alone', () => {
  it('makes one with its slide at the head and its title card off', () => {
    const r = newSlideScene('スライド 1', newSlide({ kind: 'blank' }))
    expect(r.sceneCard).toBe(false)
    expect(r.slides).toMatchObject([{ group: 'head', after: null }])
    expect(slidesOnly(r)).toBe(true)
  })

  it('is no longer one once it holds a clip, a slide in a marker, or nothing', () => {
    const r = newSlideScene('s', newSlide({ kind: 'blank' }))
    expect(slidesOnly(addClips(r, items([0])).reel)).toBe(false)
    expect(slidesOnly(putSlides(r, [newSlide({ kind: 'blank' })], { group: 1, after: null, index: 0 }))).toBe(false)
    expect(slidesOnly({ ...r, slides: [] })).toBe(false)
    expect(slidesOnly(newReel('empty'))).toBe(false)
  })

  it('counts the seconds of its slides that play', () => {
    const r = newSlideScene('s', newSlide({ kind: 'blank' }, 4))
    const two = putSlides(r, [{ ...newSlide({ kind: 'blank' }, 2), hidden: true }, newSlide({ kind: 'blank' }, 3)], { group: 'head', after: null, index: 1 })
    expect(slidesSec(two)).toBe(7)
  })
})

describe('a title typed in the look before an export', () => {
  const base: Reel = { ...newReel('Attack'), cardTitle: 'Old', markerCardTitles: { 1: 'Old', 2: 'Kept' } }
  it('names the scene, and the card follows the name', () => {
    expect(nameByCard(base, undefined, ' Kills ')).toMatchObject({ name: 'Kills', cardTitle: undefined })
  })
  it('names the marker alone', () => {
    const r = nameByCard(base, 1, 'Serve')
    expect(r.name).toBe('Attack')
    expect(r.markerNames[1]).toBe('Serve')
    expect(r.markerCardTitles).toEqual({ 1: undefined, 2: 'Kept' })
  })
  it('keeps several lines on the card, on one line in the name', () => {
    expect(nameByCard(base, undefined, 'Two\nlines')).toMatchObject({ name: 'Two lines', cardTitle: 'Two\nlines' })
    expect(nameByCard(base, 1, 'Two\nlines').markerNames[1]).toBe('Two lines')
  })
  it('keeps the name when emptied', () => {
    expect(nameByCard(base, undefined, ' ')).toMatchObject({ name: 'Attack', cardTitle: undefined })
  })
})
