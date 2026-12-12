import { describe, expect, it } from 'vitest'
import { drawSetChart, SET_TARGETS, cleanSetChart, foldBack, setCurrentArea, setPlaceArea, setPlaceName, SET_AREAS, cleanSetCourt, cleanSetFilter, setBefore, setChart, setForReception, setChartShows, setExtremes, setTarget, setterCall, setPlayKept } from './setChart'
import type { SetChart } from './setChart'
import type { Play } from './types'

let id = 0
const play = (over: Partial<Play>): Play => ({
  id: id++, side: '*', jersey: 9, playerKey: 'S', skill: 'E', effect: '+', rallyId: 0, setNum: 1, homeRot: 1, awayRot: 3,
  startZone: null, endZone: null, startClick: null, endClick: null, code: '', time: 0, ...over,
}) as Play
const set = (rallyId: number, over: Partial<Play> = {}) => play({ rallyId, startClick: { u: 0.6, v: 0.45 }, ...over })
const hit = (rallyId: number, startZone: number, effect: string, over: Partial<Play> = {}) => play({ skill: 'A', rallyId, startZone, effect, jersey: 4, playerKey: 'H', ...over })

describe('where a set went', () => {
  it("counts a saved chart's Zone1 in Zone2/1", () => {
    const by = { left: { n: 1, kills: 0 }, middle: { n: 0, kills: 0 }, right: { n: 2, kills: 1 }, back: { n: 3, kills: 2 }, pipe: { n: 0, kills: 0 }, dump: { n: 0, kills: 0 } }
    const old = { title: '', rotation: 1, rotLabel: 'S1', filtered: '', total: 6, kills: 3, errors: 0, by, dots: [{ at: null, click: null, target: 'back', result: 'kill' }] } as unknown as SetChart
    const c = foldBack(old)
    expect(c.by.right).toEqual({ n: 5, kills: 3 })
    expect('back' in c.by).toBe(false)
    expect(c.dots[0].target).toBe('right')
  })
  it('names the place by the attack\'s start zone, and the setter\'s own attack a dump', () => {
    expect([4, 3, 2, 1, 9, 8, 7].map(z => setTarget({ startZone: z, playerKey: 'H' }, 'S'))).toEqual(['left', 'middle', 'right', 'right', 'right', 'pipe', 'left']) // Zone2 and Zone1 one place: the opposite's
    expect(setTarget({ startZone: 2, playerKey: 'S' }, 'S')).toBe('dump')
  })
  it('takes the target attacker coded on the set, not the start zone of the attack', () => {
    const at = (code: string, startZone: number | null) => setTarget({ startZone, playerKey: 'H' }, 'S', { skill: 'E', code })
    expect(at('*09EHQKQF', 3)).toBe('left') // F: left, even if the attack came from the middle
    expect(at('*09EHQKQC', 4)).toBe('middle')
    expect(at('*09EHQKQB', 2)).toBe('right')
    expect(at('*09EHQKQB', 9)).toBe('right') // B from the back right: still Zone2/1
    expect(at('*09EHQKQP', 4)).toBe('pipe')
    expect(at('*09EHQKQf', 3)).toBe('left') // either case
  })
  it('falls back to the attack when no target attacker was coded or it is not one of these', () => {
    const at = (code: string, startZone: number | null) => setTarget({ startZone, playerKey: 'H' }, 'S', { skill: 'E', code })
    expect(at('*09EHQ', 4)).toBe('left')
    expect(at('*09EHQKQ~', 3)).toBe('middle')
    expect(at('*09EHQKQS', 2)).toBe('right')
    expect(setTarget({ startZone: 4, playerKey: 'H' }, 'S', { skill: 'A', code: '*09AHQKQC' })).toBe('left') // only a set code counts
    expect(setTarget({ startZone: 3, playerKey: 'S' }, 'S', { skill: 'E', code: '*09EHQKQF' })).toBe('dump') // the setter's own attack
  })
})

describe('the set chart', () => {
  const plays = [
    set(0), hit(0, 4, '#'), // left, kill
    set(1), hit(1, 4, '='), // left, lost
    set(2), hit(2, 3, '+'), // middle, in play
    set(3), play({ side: 'a', skill: 'D', rallyId: 3, playerKey: 'X' }), // the other team next: no attack
    hit(4, 2, '#', { playerKey: 'S', jersey: 9, startClick: { u: 0.7, v: 0.48 } }), // a dump
    set(5, { homeRot: 2 }), hit(5, 2, '#', { homeRot: 2 }), // another rotation: left out
    set(6, { playerKey: 'T', jersey: 1 }), hit(6, 8, '#'), // another setter: left out
  ]
  it('counts the setter\'s sets in the rotation by where they went, and the dumps', () => {
    const c = setChart(plays[0], plays, s => `#${s.jersey}`)!
    expect(c.title).toBe('#9')
    expect(c.rotation).toBe(1)
    expect(c.total).toBe(4)
    expect([c.kills, c.errors]).toEqual([2, 1])
    expect(c.by.left).toEqual({ n: 2, kills: 1 })
    expect(c.by.middle).toEqual({ n: 1, kills: 0 })
    expect(c.by.dump).toEqual({ n: 1, kills: 1 })
    expect(c.dots.map(d => [d.target, d.result])).toEqual([['left', 'kill'], ['left', 'lost'], ['middle', 'play'], ['dump', 'kill']])
  })
  it('puts each set where it was given, seen across the net', () => {
    const c = setChart(plays[0], plays)!
    expect(c.dots[0].at!.x).toBeCloseTo(0.4)
    expect(c.dots[0].at!.y).toBeCloseTo(0.9)
  })
  it('opens from the attack after a set too', () => {
    expect(setBefore(plays, plays[1])).toBe(plays[0])
    expect(setChart(plays[1], plays)?.total).toBe(4)
    expect(setChart(plays[8], plays)).toBeNull() // a dump has no set before it
  })
  it('reads its setting back safely', () => {
    expect(cleanSetChart({ corner: 'br', scale: 1.2 })).toEqual({ corner: 'br', scale: 1.2 })
    expect(cleanSetChart({ corner: 'x', scale: 9, view: 'nope' })).toEqual({ corner: 'tl', scale: 1 })
    expect(cleanSetChart({ view: 'zones' }).view).toBe('zones')
  })
  it('falls back to the zones alone when most sets have no click', () => {
    const c = setChart(plays[0], plays)!
    expect(setChartShows(c)).toBe('points')
    const bare = plays.map(p => (p.skill === 'E' ? { ...p, startClick: null } : p))
    const b = setChart(bare[0], bare)!
    expect(b.total).toBe(4) // counted all the same
    expect(setChartShows(b)).toBe('zones')
    expect(setChartShows(b, 'points')).toBe('points')
  })
  it("writes each place's share on the court when no set has a click", () => {
    const texts: string[] = []
    const ctx = new Proxy({ fillText: (t: string) => texts.push(t), strokeText: () => {}, measureText: () => ({ width: 10 }) } as Record<string, unknown>, {
      get: (o, k) => (k in o ? o[k as string] : () => {}), set: () => true,
    }) as unknown as CanvasRenderingContext2D
    const bare = plays.map(p => (p.skill === 'E' ? { ...p, startClick: null } : p))
    const b = setChart(bare[0], bare)!, withClicks = setChart(plays[0], plays)!
    drawSetChart(ctx, b, { x: 0, y: 0, h: 480 })
    const onCourt = texts.filter(t => /^n=\d+$/.test(t))
    expect(onCourt.length).toBe(SET_TARGETS.filter(k => k !== 'dump' && b.by[k].n > 0).length)
    texts.length = 0
    drawSetChart(ctx, withClicks, { x: 0, y: 0, h: 480 })
    expect(texts.some(t => /^n=\d+$/.test(t))).toBe(false) // with the points, none
  })
  it('names the places most and least set to', () => {
    const c = setChart(plays[0], plays)!
    expect(setExtremes(c)).toEqual({ most: 'left', least: 'dump' }) // left 2; middle and the dump 1 each: the last of the least
    const one = setChart(plays[2], plays.slice(4, 6))!
    expect(setExtremes(one)).toEqual({ most: 'middle', least: null })
  })
  it('keeps the click of each set for the court, and its flip and layer settings', () => {
    const c = setChart(plays[0], plays)!
    expect(c.dots[0].click).toEqual({ u: 0.6, v: 0.45 })
    expect(cleanSetChart({ flip: true }).flip).toBe(true)
    expect(cleanSetChart({}).flip).toBeUndefined()
    expect(cleanSetCourt({ layer: 'spots' })).toEqual({ layer: 'spots' })
    expect(cleanSetCourt({ layer: 'x' })).toEqual({ layer: 'shares' })
    expect(cleanSetCourt({ layer: 'shares', look: 'stand' })).toEqual({ layer: 'shares', look: 'stand' })
    expect(cleanSetCourt({ layer: 'shares', look: 'curtain' })).toEqual({ layer: 'shares', look: 'curtain' })
    expect(cleanSetCourt({ layer: 'shares', look: 'up' })).toEqual({ layer: 'shares' })
    expect(cleanSetCourt({ layer: 'shares', opacity: 0.4 })).toEqual({ layer: 'shares', opacity: 0.4 })
    expect(cleanSetCourt({ layer: 'shares', opacity: 0 })).toEqual({ layer: 'shares' })
    expect(cleanSetCourt({ layer: 'shares', size: 1.6 })).toEqual({ layer: 'shares', size: 1.6 })
    expect(cleanSetCourt({ layer: 'shares', size: 1 })).toEqual({ layer: 'shares' })
    expect(cleanSetCourt({ layer: 'shares', size: 9 })).toEqual({ layer: 'shares' })
  })
  it('names Zone2/1 as Zone2 or Zone1 when its sets were all from one row, and draws that zone alone', () => {
    const rows = [
      set(20), hit(20, 2, '#'), // rotation 1: the opposite in the front
      set(21), hit(21, 2, '+'),
      set(22, { homeRot: 4 }), hit(22, 1, '#', { homeRot: 4 }), // rotation 4: in the back
      set(23, { homeRot: 4 }), hit(23, null as never, '#', { homeRot: 4, code: '' }), // no zone: by the rotation (S4, the back)
    ]
    const front = setChart(rows[0], rows)!, back = setChart(rows[4], rows)!, both = setChart(rows[0], rows, () => '', { rot: 'all' })!
    expect([front.rightRow, back.rightRow, both.rightRow]).toEqual(['front', 'back', undefined])
    expect([setPlaceName(front, 'right'), setPlaceName(back, 'right'), setPlaceName(both, 'right')]).toEqual(['Zone2', 'Zone1', 'Zone2/1'])
    expect(setPlaceArea(both, 'right')).toEqual(SET_AREAS.right)
    expect(setPlaceArea(front, 'right')!.v).toEqual([1 / 3, 0.5])
    expect(setPlaceArea(back, 'right')!.v).toEqual([1 / 6, 1 / 3])
  })
  it("knows where the play's own set went, for the court to pick out", () => {
    expect(setChart(plays[0], plays)!.current).toEqual({ target: 'left' })
    expect(setChart(plays[5], plays)!.current).toEqual({ target: 'middle' }) // from the attack after the set
    const rows = [set(30), hit(30, 2, '#'), set(31, { homeRot: 4 }), hit(31, 1, '#', { homeRot: 4 })]
    const both = setChart(rows[0], rows, () => '', { rot: 'all' })!
    expect([both.rightRow, both.current]).toEqual([undefined, { target: 'right', row: 'front' }])
    expect(setCurrentArea(both)!.v).toEqual([1 / 3, 0.5]) // Zone2 alone, though the chart has Zone2/1
    expect(setCurrentArea(setChart(rows[2], rows, () => '', { rot: 'all' })!)!.v).toEqual([1 / 6, 1 / 3])
  })
  it('keeps to the rotations, setter calls and the other team rotations asked for', () => {
    const coded = [
      set(10, { code: '*09EH+KA~~3B' }), hit(10, 4, '#'),
      set(11, { code: '*09EH+K1~~3B', awayRot: 5 }), hit(11, 3, '#'),
      set(12, { code: '*09EH+KA~~3B', homeRot: 4 }), hit(12, 2, '=', { homeRot: 4 }),
      hit(13, 2, '#', { playerKey: 'S', jersey: 9 }), // a dump
    ]
    expect(setterCall(coded[0])).toBe('KA')
    expect(setChart(coded[0], coded)!.total).toBe(3) // rotation 1: two sets and the dump
    expect(setChart(coded[0], coded, () => '', { rot: 'all' })!.total).toBe(4)
    expect(setChart(coded[0], coded, () => '', { rot: 'all' })!.rotLabel).toBe('All')
    const ka = setChart(coded[0], coded, () => '', { rot: 'all', calls: ['KA'] })!
    expect([ka.total, ka.by.dump.n, ka.filtered]).toEqual([2, 0, 'KA'])
    const opp = setChart(coded[0], coded, () => '', { oppRots: [5] })!
    expect([opp.total, opp.by.middle.n, opp.filtered]).toEqual([1, 1, 'Opp P5'])
    expect(setChart(coded[0], coded, () => '', { rot: [1, 4] })!.rotLabel).toBe('P1/P4')
  })
  it('reads the filter back safely', () => {
    expect(cleanSetFilter({ rot: [9, 2, 2, 'x'], calls: ['KA', 'bad', 3], oppRots: [] })).toEqual({ rot: [2], calls: ['KA'] })
    expect(cleanSetFilter({ rot: 'all' })).toEqual({ rot: 'all' })
    expect(cleanSetFilter(null)).toEqual({})
  })
  it('keeps to the phase, the reception it came from and the score', () => {
    const list = [
      set(20, { phase: 'r', recEffect: '#', score: { home: 3, away: 5 } }), hit(20, 4, '#'),
      set(21, { phase: 'r', recEffect: '-', score: { home: 12, away: 5 } }), hit(21, 3, '#'),
      set(22, { phase: 't', score: { home: 21, away: 20 } }), hit(22, 2, '='),
    ]
    // Never both phases: none asked, the set's own (here the reception's two).
    const own = setChart(list[0], list)!
    expect([own.total, own.kept?.phases]).toEqual([2, ['r']])
    expect(setChart(list[4], list)!.kept?.phases).toEqual(['t'])
    expect(setChart(list[0], list, () => '', { phases: ['t'] })!.by.right.n).toBe(1)
    const good = setChart(list[4], list, () => '', { recs: ['#', '+'] })! // kept to receptions: the reception phase, whatever the play's
    expect([good.total, good.by.left.n, good.filtered]).toEqual([1, 1, 'Rec · R #+'])
    const late = setChart(list[0], list, () => '', { scores: ['mid', 'late'] })!
    expect([late.total, late.filtered]).toEqual([1, 'Rec · Pts 10–19, 20–'])
    const bare = list.map(p => ({ ...p, phase: null }))
    expect(setChart(bare[0], bare)!.total).toBe(3) // no phases in the DVW: all
    expect(setChart(list[0], list, () => '', { phases: ['r'] })!.filtered).toBe('Rec')
    expect(cleanSetFilter({ phases: ['r', 'x'], recs: ['#', '?'], scores: ['late', 'soon'] })).toEqual({ phases: ['r'], recs: ['#'], scores: ['late'] })
    expect(cleanSetFilter({ phases: ['r', 't'] })).toEqual({}) // both, from before: the play's own
  })
})

describe('a reception\'s set distribution', () => {
  const rec = (rallyId: number, over: Partial<Play> = {}) => play({ skill: 'R', rallyId, jersey: 7, playerKey: 'P', ...over })
  it('is the chart of the set played after it, in its rotation', () => {
    const r0 = rec(0), s0 = set(0), plays = [r0, s0, hit(0, 4, '#'), rec(1), set(1), hit(1, 3, '-'), rec(2, { homeRot: 2 }), set(2, { homeRot: 2 }), hit(2, 2, '#')]
    expect(setForReception(plays, r0)).toBe(s0)
    const c = setChart(r0, plays)!
    expect(c.total).toBe(2) // rotation 1 only
    expect(c.by.left.n).toBe(1)
    expect(c.by.middle.n).toBe(1)
  })
  it('takes the setter who set most in that rotation when no set came after it', () => {
    const err = rec(5, { effect: '=' }), other = set(6, { playerKey: 'S2', jersey: 3 })
    const plays = [set(3), hit(3, 4, '#'), set(4), hit(4, 4, '-'), other, hit(6, 2, '#'), err]
    expect(setForReception(plays, err)?.playerKey).toBe('S')
    expect(setChart(err, plays)!.total).toBe(2)
  })
  it('none when the team set nothing in that rotation', () => {
    const r = rec(9, { homeRot: 6 })
    expect(setForReception([r, set(1)], r)).toBeNull()
  })
})

describe('the play on screen and the set filter', () => {
  const rec = (rallyId: number, effect: string, over: Partial<Play> = {}) => play({ skill: 'R', rallyId, effect, jersey: 5, playerKey: 'R', ...over })
  const plays = [
    rec(0, '#'), set(0, { code: '*09EHQK1F', phase: 'r', recEffect: '#' }), hit(0, 4, '#'),
    rec(1, '-'), set(1, { code: '*09EHQK2C', phase: 'r', recEffect: '-' }), hit(1, 3, '+'),
    rec(2, '='),
  ]
  it('keeps everything with no filter, and other skills always', () => {
    expect(plays.every(p => setPlayKept(p, plays, {}))).toBe(true)
    expect(setPlayKept(play({ skill: 'S', rallyId: 9 }), plays, { calls: ['K1'] })).toBe(true)
  })
  it('judges a set, an attack and a reception by the set in their rally', () => {
    const f = { recs: ['#'] }
    expect(plays.slice(0, 6).map(p => setPlayKept(p, plays, f))).toEqual([true, true, true, false, false, false])
    expect(plays.slice(0, 6).map(p => setPlayKept(p, plays, { calls: ['K2'] }))).toEqual([false, false, false, true, true, true])
    expect(setPlayKept(plays[0], plays, { rot: [2] })).toBe(false) // the set was in rotation 1
    expect(setPlayKept(plays[0], plays, { rot: 'all' })).toBe(true)
  })
  it('judges a reception with no set after it by the reception itself', () => {
    expect(setPlayKept(plays[6], plays, { recs: ['='] })).toBe(true)
    expect(setPlayKept(plays[6], plays, { recs: ['#'] })).toBe(false)
    expect(setPlayKept(plays[6], plays, { calls: ['K1'] })).toBe(false)
  })
})
