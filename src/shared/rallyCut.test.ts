import { describe, expect, it } from 'vitest'
import {
  framesIn, isVsmText, keepIntervals, merge, parseCompare, parseVideoArg, rallies, remap, rewriteScout, rewriteVsm,
  scoutEntries, secondGrid, segments, snapOut, summary, vsmContacts, vsmRallies,
  boardTimes, rallyCutMark, rallyCutReportPath, samePath, type Rally,
} from './rallyCut'

// A scout line: code, then field 12 = time; the other fields as DataVolley leaves them.
const line = (code: string, t?: number | string) => `${code};;;;;;;;1;6;6;1;${t ?? ''};;10;17;11;7;4;6;22;18;20;13;4;8;`
const dvw = (...ls: string[]) => ['[3DATAVOLLEYSCOUT]', 'FILEFORMAT: 2.0', '[3SCOUT]', ...ls].join('\r\n') + '\r\n'

describe('rallies', () => {
  it('runs from the serve to the point line, and the setter lines (*P) are not points', () => {
    const t = dvw(line('*P06>LUp', 370), line('*z6>LUp', 370), line('*10SQ-~~~66B', 370), line('a01RQ+', 371),
      line('a20AT#', 374), line('ap00:01', 374), line('aP08', 400), line('a18SM-', 400), line('*07AT#', 403), line('*p01:01', 404))
    expect(rallies(scoutEntries(t)).map(r => [r.start, r.end, r.served])).toEqual([[370, 374, true], [400, 403, true]])
  })

  it('starts at the first contact with no serve scouted, and resets at the end of a set', () => {
    const t = dvw(line('a07ET#', 238), line('a17AT#', 239), line('ap00:02', 240), line('*10SQ-', 300), line('**1set', 310),
      line('a05SQ-', 400), line('*p00:01', 405))
    expect(rallies(scoutEntries(t)).map(r => [r.start, r.end, r.served])).toEqual([[238, 239, false], [400, 400, true]])
  })

  it('ends at the last contact, not at the point line (the rally-end key)', () => {
    expect(rallies(scoutEntries(dvw(line('*10SQ-', 100), line('a01AQ#', 109), line('ap00:01', 108))))[0]).toMatchObject({ start: 100, end: 109 })
    expect(rallies(scoutEntries(dvw(line('*10SQ-', 100), line('a01AQ#', 103), line('ap00:01', 115))))[0]).toMatchObject({ start: 100, end: 103 })
  })
  it('takes the point line moment for a point with no contact', () => {
    expect(rallies(scoutEntries(dvw(line('*p01:00', 50))))[0]).toMatchObject({ start: 50, end: 50, served: false })
  })

  it('skips lines with no time', () => {
    const t = dvw(line('*10SQ-', ''), line('*10SQ-', 50), line('*p01:00', 55))
    expect(rallies(scoutEntries(t))[0]).toMatchObject({ start: 50, end: 50 })
  })
})

const R = (start: number, end: number): Rally => ({ start, end, served: true, line: 0 })

describe('keepIntervals', () => {
  const rs = [R(10, 20), R(25, 30), R(100, 110)]
  it('adds the margins and the offset, and joins overlapping stretches', () => {
    expect(keepIntervals(rs, { offset: 5, pre: 4, post: 6, duration: 1000 })).toEqual([[11, 41], [101, 121]])
  })
  it('keeps a gap over merge-gap and joins one at or under it', () => {
    const r2 = [R(10, 20), R(30, 40)]
    expect(keepIntervals(r2, { pre: 0, post: 0, mergeGap: 9.9, duration: 100 })).toEqual([[10, 20], [30, 40]])
    expect(keepIntervals(r2, { pre: 0, post: 0, mergeGap: 10, duration: 100 })).toEqual([[10, 40]])
  })
  it('joins stretches that only touch at merge-gap 0', () => {
    expect(merge([[0, 5], [5, 8]], 0)).toEqual([[0, 8]])
  })
  it('clips to the video, and drops a rally past its end', () => {
    const r3 = [R(1, 5), R(95, 99), R(200, 210)]
    expect(keepIntervals(r3, { pre: 4, post: 6, duration: 100 })).toEqual([[0, 11], [91, 100]])
  })
  it('allows different margins before and after', () => {
    expect(keepIntervals([R(50, 60)], { pre: 2.5, post: 7, duration: 100 })).toEqual([[47.5, 67]])
  })
})

describe('snapOut', () => {
  const kf = [0, 2, 4, 6, 8, 10, 12]
  it('widens to the keyframe before the start and after the end', () => {
    expect(snapOut([[3, 7]], kf, 13)).toEqual([[2, 8]])
  })
  it('leaves points already on a keyframe', () => {
    expect(snapOut([[4, 6]], kf, 13)).toEqual([[4, 6]])
  })
  it('ends at the video end past the last keyframe', () => {
    expect(snapOut([[11, 12.5]], kf, 13)).toEqual([[10, 13]])
  })
  it('joins stretches that meet after rounding', () => {
    expect(snapOut([[1, 3], [5, 7]], kf, 13)).toEqual([[0, 8]])
  })
  it('rounds to whole seconds on the second grid', () => {
    expect(snapOut([[10.3, 20.2]], secondGrid(30.5), 30.5)).toEqual([[10, 21]])
  })
})

describe('remap', () => {
  const segs = segments([[10, 20], [50, 60], [100, 105]])
  it('lays the segments back to back', () => {
    expect(segs.map(g => [g.outStart, g.outEnd])).toEqual([[0, 10], [10, 20], [20, 25]])
  })
  it('maps the start, inside and end of a segment', () => {
    expect(remap(10, segs)).toEqual({ time: 0, inside: false })
    expect(remap(15, segs)).toEqual({ time: 5, inside: false })
    expect(remap(20, segs)).toEqual({ time: 10, inside: false })
    expect(remap(50, segs)).toEqual({ time: 10, inside: false })
    expect(remap(59, segs)).toEqual({ time: 19, inside: false })
    expect(remap(105, segs)).toEqual({ time: 25, inside: false })
  })
  it('sends a cut time to the nearer edge of the kept video, flagged', () => {
    expect(remap(5, segs)).toEqual({ time: 0, inside: true }) // before the first segment
    expect(remap(30, segs)).toEqual({ time: 10, inside: true }) // 10 after the first, 20 before the second: end of the first
    expect(remap(45, segs)).toEqual({ time: 10, inside: true }) // start of the second (the same place here)
    expect(remap(200, segs)).toEqual({ time: 25, inside: true })
    const s2 = segments([[10, 20], [50, 60]])
    expect(remap(27, s2)).toEqual({ time: 10, inside: true })
    expect(remap(35, s2)).toEqual({ time: 10, inside: true }) // a tie goes to the earlier
  })
  it('keeps a point line keyed after the margin with its own rally', () => {
    const t = dvw(line('*10SQ-', 20), line('a01AQ#', 25), line('*p01:00', 35), line('a05SQ-', 48), line('*09AQ#', 52), line('*p02:00', 62))
    const iv = keepIntervals(rallies(scoutEntries(t)), { pre: 5, post: 7, duration: 100 }) // [15,32], [43,59]
    const r = rewriteScout(t, segments(iv), 0)
    expect(scoutEntries(r.text).map(e => e.time)).toEqual([5, 10, 17, 22, 26, 33])
    expect(r.warnings).toMatchObject([{ code: '*p01:00', contact: false, newTime: 17 }, { code: '*p02:00', contact: false, newTime: 33 }])
  })
  it('uses the measured lengths when given', () => {
    const s2 = segments([[10, 20], [50, 60]], [10.5, 10])
    expect(remap(50, s2).time).toBe(10.5)
    expect(remap(55, s2).time).toBe(15.5)
  })
  it('new = source − seconds cut before it', () => {
    for (const t of [12, 33, 57.5, 101]) {
      const cutBefore = t < 20 ? 10 : t < 60 ? 40 : 80
      if (!remap(t, segs).inside) expect(remap(t, segs).time).toBeCloseTo(t - cutBefore, 9)
    }
  })
})

describe('rewriteScout', () => {
  it('changes only field 12 of scout lines, with the offset folded in, and keeps CRLF', () => {
    const t = '[3MATCH]\r\n15/06/2019;12.00;x;\r\n' + dvw(line('*10SQ-', 20), line('*p01:00', 25), line('*z1', ''), line('a05SQ', 60))
    const segs = segments([[20, 35], [60, 75]]) // video time; offset 5 → DVW 15..30 and 55..70
    const r = rewriteScout(t, segs, 5)
    const out = r.text.split('\r\n')
    expect(out[0]).toBe('[3MATCH]')
    expect(out[1]).toBe('15/06/2019;12.00;x;')
    expect(scoutEntries(r.text).map(e => e.time)).toEqual([5, 10, null, 20])
    expect(r.text.replace(/;\d*;;10;/g, ';;;10;')).toBe(t.replace(/;\d*;;10;/g, ';;;10;'))
    expect(r.warnings).toEqual([])
    expect(r.maxRound).toBe(0)
  })
  it('lists times inside a cut stretch', () => {
    const t = dvw(line('**1set', 45), line('*10SQ-', 60))
    const r = rewriteScout(t, segments([[20, 35], [60, 75]]), 0)
    expect(r.warnings).toEqual([{ line: 4, code: '**1set', contact: false, time: 45, videoTime: 45, newTime: 15 }])
  })
})

describe('.vsm', () => {
  const play = (skill: string, time: number, extra = {}) => ({ team: '*', player: '07', skill, code: `07${skill}`, time, originalTime: time + 11770, ...extra })
  const vsm = {
    gameType: 'indoor', version: 1,
    scout: {
      video: { path: 'C:\\x\\match.mp4' },
      sets: [{ events: [
        { _id: 'a', exchange: { plays: [play('S', 1086), play('R', 1101), play('A', 1125)], point: '*' }, score: { home: 1, away: 0 } },
        { _id: 'b', score: { home: 1, away: 0 }, timeout: { team: '*' } },
        { _id: 'c', exchange: { plays: [play('E', 1500), play('S', 1490), play('A', 1520)], point: 'a' }, score: { home: 1, away: 1 } },
      ] }],
    },
  }
  const text = JSON.stringify(vsm)

  it('is told from a .dvw by its content', () => {
    expect(isVsmText(text)).toBe(true)
    expect(isVsmText(dvw(line('*10SQ', 1)))).toBe(false)
  })
  it('one rally per exchange: first serve to last play, in seconds', () => {
    expect(vsmRallies(vsm).map(r => [r.start, r.end, r.served])).toEqual([[108.6, 112.5, true], [149, 152, true]])
  })
  it('rewrites only play times (tenths, offset folded in), keeps originalTime, points at the cut video', () => {
    const segs = segments([[110, 120], [150, 160]]) // video seconds; offset 5 → scout 105..115 and 145..155
    const r = rewriteVsm(text, segs, 5, 'D:\\out\\cut.mp4')
    const out = JSON.parse(r.text)
    const ps: { time: number; originalTime: number }[] = out.scout.sets[0].events.flatMap((e: { exchange?: { plays: unknown[] } }) => e.exchange?.plays ?? [])
    expect(ps.map(p => p.time)).toEqual([36, 51, 75, 150, 140, 170])
    expect(ps.map(p => p.originalTime)).toEqual([1086, 1101, 1125, 1500, 1490, 1520].map(t => t + 11770))
    expect(out.scout.video.path).toBe('D:\\out\\cut.mp4')
    const strip = (o: unknown) => JSON.stringify(o, (k, v) => (k === 'time' || k === 'path' ? 0 : v))
    expect(strip(out)).toBe(strip(vsm))
    expect(r.changed).toBe(6)
    expect(r.warnings).toEqual([])
  })
  it('rounds to tenths and reports it, and lists plays inside a cut stretch', () => {
    const r = rewriteVsm(text, segments([[114.05, 120], [150, 160]]), 5, null) // the serve (video 113.6) is cut
    expect(r.maxRound).toBeCloseTo(0.05, 6)
    expect(r.warnings.map(w => w.line)).toEqual(['set 1 event 1 play 1'])
    expect(JSON.parse(r.text).scout.video.path).toBe('C:\\x\\match.mp4')
  })
  it('contacts for the frame check', () => {
    expect(vsmContacts(vsm)[0]).toEqual({ label: '1-1-1', code: '*07S', time: 108.6 })
  })
})

describe('the rest', () => {
  it('summary: share kept and saved', () => {
    expect(summary([R(0, 1), R(2, 3)], [[0, 25], [50, 75]], 100)).toMatchObject({ rallies: 2, segments: 2, kept: 50, ratio: 0.5, saved: 0.5 })
  })
  it('parseCompare: same or separate margins', () => {
    expect(parseCompare('3, 5,4:6')).toEqual([{ pre: 3, post: 3 }, { pre: 5, post: 5 }, { pre: 4, post: 6 }])
    expect(() => parseCompare('x')).toThrow()
  })
  it('parseVideoArg: a per-video offset after @, and a Windows path left whole', () => {
    expect(parseVideoArg('C:\\v\\a.mp4@7.5', 5)).toEqual({ path: 'C:\\v\\a.mp4', offset: 7.5 })
    expect(parseVideoArg('C:\\v\\a@b.mp4', 5)).toEqual({ path: 'C:\\v\\a@b.mp4', offset: 5 })
  })
  it('framesIn: frames in [s, e) at 30 and 29.97 fps', () => {
    expect(framesIn(10, 20, 30)).toBe(300)
    expect(framesIn(0, 1, 30000 / 1001)).toBe(30)
    expect(framesIn(1, 2, 30000 / 1001)).toBe(30)
  })
})

describe('rally cut mark', () => {
  it('names the report beside the video', () => {
    expect(rallyCutReportPath('C:\\video\\rally-cut\\a.rallycut-copy.mp4')).toBe('C:\\video\\rally-cut\\a.rallycut-copy.segments.json')
    expect(rallyCutReportPath('/v/x y.mov')).toBe('/v/x y.segments.json')
  })
  it('reads the source and margins, and refuses other files', () => {
    expect(rallyCutMark({ source: { video: 'C:\\v\\a.mp4' }, sourceDuration: 5560.7, pre: 5, post: 7, segments: [] })).toEqual({ sourceVideo: 'C:\\v\\a.mp4', sourceSec: 5560.7, pre: 5, post: 7 })
    expect(rallyCutMark({ source: { video: 'a.mp4' } })).toBeNull()
    expect(rallyCutMark(null)).toBeNull()
    expect(rallyCutMark([1, 2])).toBeNull()
  })
  it('compares Windows paths whatever the slashes and case', () => {
    expect(samePath('C:\\Video\\A.mp4', 'c:/video/a.MP4')).toBe(true)
    expect(samePath('C:/video/a.mp4', 'C:/video/b.mp4')).toBe(false)
  })
})

describe('boardTimes', () => {
  it('brings each scoreboard up with its stretch, after the rally before and no later than its serve', () => {
    // the first from the start; the second with its margin; the third waits for the second to be over;
    // the fourth has no room left and comes with its serve
    expect(boardTimes([{ start: 10, last: 18 }, { start: 40, last: 45 }, { start: 48, last: 52 }, { start: 52.5, last: 60 }], 5)).toEqual([0, 35, 46, 52.5])
  })
})

describe('rallyCutMark', () => {
  it('says when the scoreboard is in the picture', () => {
    const report = { source: { video: 'a.mp4' }, sourceDuration: 100, pre: 5, post: 7, segments: [] }
    expect(rallyCutMark({ ...report, scoreboard: true })?.scoreboard).toBe(true)
    expect(rallyCutMark({ ...report, scoreboard: false })).not.toHaveProperty('scoreboard')
  })
})
