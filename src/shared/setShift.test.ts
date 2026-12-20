import { describe, expect, it } from 'vitest'
import { chanceTvd, DEFAULT_SELECT, setShiftGrid, setShiftReport, setterList, setterProfile } from './setShift'
import type { ReportMatch } from './report'
import type { ParsedDVW, Play } from './types'

const play = (o: Partial<Play>): Play => ({ id: 0, fingerprint: '', code: '', time: 0, side: '*', jersey: 1, playerKey: '', skill: 'S', effect: '', setNum: 1, setsBefore: { home: 0, away: 0 }, score: { home: 3, away: 2 }, homeRot: 4, awayRot: 1, startZone: null, endZone: null, startSub: null, endSub: null, rallyId: 1, before: [], after: [], phase: null, ...o })
// a set by #5 to the target (B: Zone2/1, C: Zone3) and the attack
const rally = (id: number, tgt: string, rec: string): Play[] => [
  play({ id, skill: 'E', code: `*05EH#KA${tgt}`, jersey: 5, playerKey: '*5', phase: 'r', recEffect: rec, rallyId: id }),
  play({ id: id + 1, skill: 'A', code: '*09AH#V5', jersey: 9, playerKey: '*9', effect: '#', phase: 'r', recEffect: rec, rallyId: id }),
]
const match = (label: string, plays: Play[]): ReportMatch => ({ id: label, d: { plays, players: {}, codeNames: {}, teams: [{ code: 'AAA' }, { code: 'BBB' }], rallies: [] } as unknown as ParsedDVW, side: '*', label } as ReportMatch)

const ALL = { recs: ['#', '+', '!', '-'], trans: true }
describe('setShiftReport', () => {
  const m1 = match('m1', [...rally(1, 'B', '#'), ...rally(3, 'B', '+')])
  const m2 = match('m2', [...rally(1, 'C', '#'), ...rally(3, 'C', '!')])
  it('compares each match with the whole', () => {
    const [g] = setShiftReport([m1, m2], ALL).groups
    expect(g.base.counts).toMatchObject({ right: 2, middle: 2 })
    expect(g.lines.map(x => Math.round(x.shift!.tvd! * 100))).toEqual([50, 50])
    expect(g.lines[0].shift!.small).toBe(true)
  })
  it('keeps to the receptions ticked', () => {
    expect(setShiftReport([m1, m2], { recs: ['#', '+'], trans: false }).groups[0].base.counts).toMatchObject({ right: 2, middle: 1 })
  })
  it('compares each match in a rotation with that rotation in all matches', () => {
    const { groups } = setShiftReport([m1, m2], ALL, 'rotation')
    expect(groups.map(g => g.title)).toEqual(['P1', 'P6', 'P5', 'P4', 'P3', 'P2'])
    expect(groups[3].base.counts).toMatchObject({ right: 2, middle: 2 })
    expect(groups[3].lines.map(l => Math.round(l.shift!.tvd! * 100))).toEqual([50, 50])
    expect(groups[0].lines[0].shift).toBeNull() // nothing played in P1
  })
  it('keeps to one setter', () => {
    const other = match('m3', [play({ id: 1, skill: 'E', code: '*07EH#KAB', jersey: 7, playerKey: '*7', phase: 'r', recEffect: '#', rallyId: 1 }), play({ id: 2, skill: 'A', code: '*09AH#V5', jersey: 9, playerKey: '*9', effect: '#', phase: 'r', recEffect: '#', rallyId: 1 })])
    const sel = { ...DEFAULT_SELECT, setter: '*7' }
    expect(setShiftReport([m1, other], sel).groups[0].base.counts).toMatchObject({ right: 1, middle: 0 })
    expect(setShiftReport([m1, other], sel).groups[0].lines[0].shift).toBeNull()
    expect(setterList([m1, other]).map(x => x.key)).toEqual(['*5', '*7'])
  })
  it('has no shift for a match without sets', () => {
    expect(setShiftReport([m1, match('m2', [])]).groups[0].lines[1].shift).toBeNull()
  })
})

it('starts with the A pass', () => { expect(DEFAULT_SELECT).toMatchObject({ recs: ['#', '+'], trans: false }) })

describe('setShiftReport by situation', () => {
  // rally 1: their jump serve, our set to Zone2/1 (B), we lose it; rally 2: their float serve, our set to Zone3 (C), we win it
  const rec = (id: number, rally: number, serve: string, tgt: string, score: number): Play[] => [
    play({ id, skill: 'S', side: 'a', code: `a07S${serve}+`, rallyId: rally, score: { home: score, away: 0 } }),
    play({ id: id + 1, skill: 'E', code: `*05EH#KA${tgt}`, jersey: 5, playerKey: '*5', phase: 'r', recEffect: '#', rallyId: rally, score: { home: score, away: 0 } }),
    play({ id: id + 2, skill: 'A', code: '*09AH#V5', jersey: 9, playerKey: '*9', effect: '#', phase: 'r', recEffect: '#', rallyId: rally, score: { home: score, away: 0 } }),
  ]
  const d = { plays: [...rec(1, 1, 'Q', 'B', 4), ...rec(11, 2, 'H', 'C', 12)], players: {}, codeNames: {}, teams: [{ code: 'AAA' }, { code: 'BBB' }], rallies: [{ id: 1, setNum: 1, wonBy: 'a' }, { id: 2, setNum: 1, wonBy: '*' }] } as unknown as ParsedDVW
  const list = [{ id: 'm', d, side: '*', label: 'm' } as ReportMatch]
  const by = (b: Parameters<typeof setShiftReport>[2]) => Object.fromEntries(setShiftReport(list, DEFAULT_SELECT, b).groups.map(g => [g.title, g.base.counts]))
  it('splits by the score band', () => {
    expect(by('score')).toMatchObject({ early: { right: 1, middle: 0 }, mid: { right: 0, middle: 1 }, late: { right: 0, middle: 0 } })
  })
  it('splits the rotation\'s first reception from the one after a lost one', () => {
    expect(by('prev')).toMatchObject({ first: { right: 1 }, retry: { middle: 1 } })
  })
  it('splits by the opponent\'s serve', () => {
    expect(by('serve')).toMatchObject({ jump: { right: 1 }, float: { middle: 1 } })
  })
  it('splits by the other setter in the front row or the back', () => {
    // the plays carry awayRot 1 (back); make the second rally's front
    d.plays.forEach(q => { if (q.rallyId === 2) q.awayRot = 3 })
    expect(by('oppSetter')).toMatchObject({ back: { right: 1, middle: 0 }, front: { right: 0, middle: 1 } })
  })
  it('compares the matches of a situation with the whole, not with the column', () => {
    const g = setShiftReport(list, DEFAULT_SELECT, 'serve').groups
    expect(g[0].lines[0].shift!.tvd).toBeCloseTo(0.5, 10) // all right, against the whole's half right
    expect(setShiftReport(list, DEFAULT_SELECT, 'rotation').groups[3].lines[0].shift!.tvd).toBeCloseTo(0, 10) // against that rotation in all matches
  })
  it('compares the situations of a rotation with that rotation\'s whole', () => {
    const grid = setShiftGrid(list, DEFAULT_SELECT, 'serve')
    expect(grid.base[grid.cols.indexOf('P4')].counts).toMatchObject({ right: 1, middle: 1 })
  })
  it('compares a column with all columns together', () => {
    const g = setShiftReport(list, DEFAULT_SELECT, 'serve').groups[0]
    expect(g.overall!.counts).toMatchObject({ right: 1, middle: 1 })
    expect(g.base.shift!.tvd).toBeCloseTo(0.5, 10)
  })
  it('sees a split rotation by rotation, with a column for the total', () => {
    const g = setShiftGrid(list, DEFAULT_SELECT, 'serve')
    expect(g.cols).toEqual(['all', 'P1', 'P6', 'P5', 'P4', 'P3', 'P2'])
    expect(g.base[0].counts).toMatchObject({ right: 1, middle: 1 })
    expect(g.rows.map(r => r.key)).toEqual(['jump', 'float'])
    expect(g.rows[0].cells[0].counts).toMatchObject({ right: 1, middle: 0 })
    expect(Math.round(g.rows[0].cells[0].shift!.tvd! * 100)).toBe(50)
    expect(g.rows[0].cells[g.cols.indexOf('P4')].counts.right).toBe(1) // the plays are in rotation 4
    expect(g.rows[0].cells[g.cols.indexOf('P1')].shift).toBeNull()
  })
})

describe('setterProfile', () => {
  const ALL = { recs: ['#', '+', '!', '-'], trans: true }
  const m1 = match('m1', [...rally(1, 'B', '#'), ...rally(3, 'B', '+')])
  const m2 = match('m2', [...rally(1, 'C', '#'), ...rally(3, 'C', '!')])
  it('averages each side\'s shifts by sets, and names the one that moved most', () => {
    const l = setterProfile([m1, m2], ALL).find(x => x.by === 'match')!
    expect(l.n).toBe(4); expect(l.mean).toBeCloseTo(0.5, 10); expect(l.worst).not.toBeNull()
    expect(l.real).toBe(false) // two sets each: far too few to say it is more than chance
  })
  it('lists the units that differ by more than chance, with every move in points', () => {
    const big = (tgt: string) => Array.from({ length: 20 }, (_, i) => rally(1 + i * 2, tgt, '#')).flat()
    const mm = [match('a', big('B')), match('b', big('C'))]
    const l = setterProfile(mm, ALL).find(x => x.by === 'match')!
    expect(l.units.map(u => u.key.length > 0)).toEqual([true, true])
    expect(l.units[0].tvd).toBeCloseTo(0.5, 10)
    expect(l.units[0].deltas.map(d => Math.round(d.delta * 100)).sort((a, b) => a - b)).toEqual([-50, 50])
    expect(l.whole).toMatchObject({ right: 20, middle: 20 })
    expect(l.real).toBe(true); expect(l.p!).toBeLessThan(0.001)
  })
  it('has nothing to compare for a setter who never played', () => {
    expect(setterProfile([m1, m2], { ...ALL, setter: '*99' }).every(l => l.mean === null && !l.real && l.worst === null)).toBe(true)
  })
  it('gives less chance shift for more sets', () => {
    const q = { left: 0.4, middle: 0.3, right: 0.3, pipe: 0, dump: 0 }
    expect(chanceTvd(q, 100)).toBeLessThan(chanceTvd(q, 10)); expect(chanceTvd(q, 0)).toBe(0)
    expect(chanceTvd(q, 100)).toBeCloseTo(0.5 * Math.sqrt(2 / Math.PI) * (0.049 + 0.0458 + 0.0458), 3)
  })
})

describe('setterProfile blur between matches', () => {
  const ALL = { recs: ['#', '+', '!', '-'], trans: true }
  const big = (tgt: string) => Array.from({ length: 20 }, (_, i) => rally(1 + i * 2, tgt, '#')).flat()
  it('is the matches\' difference within the condition, one per condition', () => {
    const l = setterProfile([match('a', big('B')), match('b', big('C'))], ALL).find(x => x.by === 'serve')!
    // no serves in these fixtures: nothing to compare
    expect(l.blur.every(b => b.mean === null)).toBe(true)
    const m = setterProfile([match('a', big('B')), match('b', big('C'))], ALL).find(x => x.by === 'match')!
    expect(m.blur).toHaveLength(1); expect(m.blur[0].mean).toBeCloseTo(0.5, 10); expect(m.blur[0].real).toBe(true)
  })
  it('sees a condition whose matches differ', () => {
    const rs = (tgt: string, score: number) => Array.from({ length: 20 }, (_, i) => rally(1 + i * 2, tgt, '#').map(p => ({ ...p, score: { home: score, away: 0 } }))).flat()
    const l = setterProfile([match('a', rs('B', 3)), match('b', rs('C', 3))], ALL).find(x => x.by === 'score')!
    expect(l.blur.map(b => b.key)).toEqual(['early', 'mid', 'late'])
    expect(l.blur[0].mean).toBeCloseTo(0.5, 10); expect(l.blur[0].real).toBe(true); expect(l.blur[1].mean).toBeNull()
  })
})

