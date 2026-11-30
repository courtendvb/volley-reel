import { describe, expect, it } from 'vitest'
import { areaName, areaOf, distance, setterPages, setterScout, share } from './setterScout'
import { setterScoutHtml } from './setterScoutHtml'
import { setterScoutXlsx } from './setterScoutXlsx'
import type { ParsedDVW, Play } from '../shared/types'

// A rally of the away team (IRI): their reception (its evaluation), the setter's set (jersey, the
// middle's call, the zone set from) and the attack after it (attacker, start zone).
let rally = 0
const sideOut = (rec: string, setter: number, call: string, from: number, attacker: number, start: number, sub = 'B'): Partial<Play>[] => {
  const r = ++rally
  return [
    { side: 'a', skill: 'R', jersey: 7, playerKey: 'IRI7', effect: rec, code: `a07RM${rec}`, rallyId: r },
    { side: 'a', skill: 'E', jersey: setter, playerKey: `IRI${setter}`, effect: '+', code: `a${String(setter).padStart(2, '0')}EH+${call || '~~'}~~${from}${sub}`, endZone: from, endSub: sub, phase: 'r', recEffect: rec, rallyId: r },
    { side: 'a', skill: 'A', jersey: attacker, playerKey: `IRI${attacker}`, effect: '#', code: `a${String(attacker).padStart(2, '0')}AH#~~~${start}`, startZone: start, phase: 'r', rallyId: r },
  ]
}
const match = (plays: Partial<Play>[]) => ({
  date: '2026-10-02', teams: [{ code: 'jpn', name: 'Japan' }, { code: 'iri', name: 'Iran' }], codeNames: {},
  players: {
    a11: { key: 'IRI11', side: 'a', jersey: 11, firstName: 'Saeid', lastName: 'Marouf', role: 'S' },
    a3: { key: 'IRI3', side: 'a', jersey: 3, firstName: 'Second', lastName: 'Setter', role: 'S' },
    a5: { key: 'IRI5', side: 'a', jersey: 5, firstName: 'O', lastName: 'H', role: 'OH' },
  },
  plays: plays.map((p, i) => ({ id: i, setNum: 1, startZone: null, endZone: null, endSub: null, ...p })),
}) as unknown as ParsedDVW

describe('setter scouting sheet', () => {
  const d = match([
    ...sideOut('#', 11, 'KA', 3, 20, 3), ...sideOut('#', 11, 'KA', 3, 5, 4), ...sideOut('#', 11, 'KB', 2, 10, 2), ...sideOut('#', 11, '', 3, 5, 8),
    ...sideOut('+', 11, 'KB', 4, 5, 4), ...sideOut('!', 11, '', 7, 5, 4), ...sideOut('-', 11, '', 8, 10, 9),
    ...sideOut('+', 11, 'KA', 3, 11, 2), // the setter's own attack: counts in the sets, in no place
    ...sideOut('#', 3, 'KA', 3, 5, 4),
  ])
  const r = setterScout([d], 'IRI')!
  const s = r.setters.find(x => x.jersey === 11)!
  it('splits the sets after reception by where they went', () => {
    expect(s.total.n).toBe(8)
    expect(s.total.by).toEqual({ pipe: 1, right: 2, middle: 1, left: 3 })
    expect(share(s.total, 'left')).toBeCloseTo(3 / 8)
  })
  it('by the pass, the middle\'s call and where the setter set from', () => {
    expect(s.passes['#'].n).toBe(4)
    expect(s.passes['+'].n).toBe(2)
    expect(s.passes['!'].by.left).toBe(1)
    expect(s.passes['-']).toBeUndefined() // only #, + and ! are split out
    expect(s.calls.KA.by).toEqual({ pipe: 0, right: 0, middle: 1, left: 1 }) // and the dump
    expect(s.calls.KA.n).toBe(3)
    expect(s.calls.KB.n).toBe(2)
    expect(s.areas.option.n).toBe(4)
    expect(s.areas.short1.n).toBe(1)
    expect(s.areas.long1.n).toBe(1)
    expect(s.areas.long2.n).toBe(1)
    expect(areaOf(8)).toBeNull()
  })
  it('halves the depth of the option zone when the quick off a + pass is 28% or less: sets from its half away from the net are in no area', () => {
    expect(s.narrow).toBe(true) // no quick off its two + passes (its sets from zone 3 are by the net, so they stay)
    const few = setterScout([match([...sideOut('+', 11, '', 3, 5, 4, 'C'), ...sideOut('+', 11, '', 3, 5, 4, 'B'), ...sideOut('+', 11, '', 3, 5, 4, 'D'), ...sideOut('+', 11, 'KA', 3, 20, 3, 'A')])], 'IRI')!.setters[0]
    expect(few.narrow).toBe(true) // 1 quick in 4
    expect([few.areas.option.n, few.areas.long1.n]).toEqual([2, 0]) // B and C stay; D and A are in no area
    const many = setterScout([match([...sideOut('+', 11, '', 3, 5, 4, 'C'), ...sideOut('+', 11, 'KA', 3, 20, 3, 'B')])], 'IRI')!.setters[0]
    expect(many.narrow).toBe(false)
    expect(many.areas.option.n).toBe(2)
    expect(setterScoutHtml({ code: 'IRI', name: 'Iran', matches: 1, dates: [], setters: [few] })).toContain('option zone halved')
  })
  it('calls a side area SHORT when more of its sets went to its own side, else LONG', () => {
    const d = (right: number, left: number) => ({ n: right + left + 5, by: { pipe: 0, right, middle: 5, left } })
    expect(distance('short1', d(5, 2))).toEqual({ kind: 'short', clear: 3 / 7 })
    expect(distance('short1', d(2, 5))?.kind).toBe('long')
    expect(distance('long1', d(2, 5))?.kind).toBe('short')
    expect(distance('option', d(2, 5))).toBeNull()
    expect([areaName('short1', d(5, 2)), areaName('long2', d(5, 2)), areaName('short2', d(0, 0))]).toEqual(['SHORT / 1st tempo', 'LONG', 'Zone 9'])
  })
  it('shows the setters, most sets first, two to a page', () => {
    expect(setterPages(r.setters).map(p => p.map(x => x.jersey))).toEqual([[11, 3]])
    const html = setterScoutHtml(r)
    expect(html).toContain('OPTION AREA')
    expect(html).toContain('CALL A')
    expect(html).toContain('Saeid Marouf')
    expect(setterScoutXlsx(r, {}).length).toBeGreaterThan(1000)
  })
})
