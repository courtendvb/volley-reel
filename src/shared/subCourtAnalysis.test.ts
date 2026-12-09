import { describe, expect, it } from 'vitest'
import { attackMark, inArea, mainSkill, passesToggles, playInArea, pressed, pointKinds, pointOf, pointsOf, serveMark, setMark, setPlace, toggleGroups } from './subCourtAnalysis'
import type { Play } from './types'

const base = { side: '*', setNum: 1, score: { home: 0, away: 0 }, rallyId: 1, playerKey: 'a', startZone: null, endZone: null, startSub: null, endSub: null, startClick: null, endClick: null }
const play = (p: Partial<Play>): Play => ({ ...base, ...p } as unknown as Play)

describe('pointKinds', () => {
  it('offers an attack its direction and its set, a set start or end, the rest both together', () => {
    expect(pointKinds('A')).toEqual(['path', 'set'])
    expect(pointKinds('S')).toEqual(['path', 'end'])
    expect(pointKinds('D')).toEqual(['path', 'end'])
    expect(pointKinds('E')).toEqual(['start', 'end'])
  })
})

describe('pointOf', () => {
  it('takes a serve\'s start and end clicks', () => {
    const s = play({ skill: 'S', code: '*01SM+', startClick: { u: 0.2, v: -0.05 }, endClick: { u: 0.7, v: 0.8 } })
    expect(pointOf(s, 'start', () => [s])).toMatchObject({ at: { u: 0.2, v: -0.05 } })
    expect(pointOf(s, 'end', () => [s])).toMatchObject({ at: { u: 0.7, v: 0.8 } })
  })
  it('finds where the set before an attack was given from', () => {
    const set = play({ skill: 'E', code: '*21EQ+K1', startClick: { u: 0.6, v: 0.45 }, endClick: { u: 0.2, v: 0.45 } })
    const attack = play({ skill: 'A', code: '*07AQ#X5', startClick: { u: 0.2, v: 0.45 }, endClick: { u: 0.5, v: 0.9 } })
    const plays = [set, attack]
    expect(pointOf(attack, 'set', () => plays)).toMatchObject({ at: { u: 0.6, v: 0.45 } })
    expect(pointOf(attack, 'end', () => plays)).toMatchObject({ at: { u: 0.5, v: 0.9 } })
  })
  it('falls back to the middle of a set\'s coded zone, marked rough', () => {
    const set = play({ skill: 'E', code: '*21EQ+K1~3B', endZone: 3, endSub: 'B' })
    const p = pointOf(set, 'start', () => [set])
    expect(p?.rough).toBe(true)
    expect(p!.at.v).toBeGreaterThan(0.3)
    expect(p!.at.v).toBeLessThan(0.5)
  })
  it('has no set point for an attack with no set before it', () => {
    const attack = play({ skill: 'A', code: '*07AQ#X5', endClick: { u: 0.5, v: 0.9 } })
    expect(pointOf(attack, 'set', () => [attack])).toBeNull()
  })
})

describe('pointsOf', () => {
  it('gives a path both ends, the start marked', () => {
    const s = play({ skill: 'S', code: '*01SQ+', startClick: { u: 0.2, v: -0.05 }, endClick: { u: 0.7, v: 0.8 } })
    const pts = pointsOf(s, 'path', () => [s])
    expect(pts.map(p => [p.at, !!p.from])).toEqual([[{ u: 0.2, v: -0.05 }, true], [{ u: 0.7, v: 0.8 }, false]])
    expect(playInArea(pts, { kind: 'path', u0: 0, v0: -0.1, u1: 0.4, v1: 0 })).toBe(true)
    expect(playInArea(pts, { kind: 'path', u0: 0.5, v0: 0.3, u1: 1, v1: 0.5 })).toBe(false)
  })
})

describe('inArea', () => {
  it('takes the box corners in any order', () => {
    const a = { kind: 'end' as const, u0: 0.8, v0: 0.9, u1: 0.4, v1: 0.6 }
    expect(inArea({ u: 0.5, v: 0.7 }, a)).toBe(true)
    expect(inArea({ u: 0.3, v: 0.7 }, a)).toBe(false)
  })
})

describe('mainSkill', () => {
  it('is the one searched, else the commonest found', () => {
    expect(mainSkill(['S'], [])).toBe('S')
    expect(mainSkill([], [{ skill: 'A' }, { skill: 'S' }, { skill: 'A' }])).toBe('A')
    expect(mainSkill(['A', 'S'], [{ skill: 'R' }, { skill: 'S' }, { skill: 'R' }])).toBe('S')
    expect(mainSkill([], [])).toBeNull()
  })
})

describe('marks', () => {
  it('colours an attack by its result and shapes it by its hit', () => {
    expect(attackMark({ code: '*07AQ#X5~36BH1', effect: '#' })).toEqual({ color: '#0F172A', shape: 'circle' })
    expect(attackMark({ code: '*07AQ!X5~36BT1', effect: '!' })).toEqual({ color: '#22C55E', shape: 'triangle' })
    expect(attackMark({ code: '*07AQ/X5~36BP1', effect: '/' })).toEqual({ color: '#991B1B', shape: 'square' })
    expect(attackMark({ code: '*07AQ-X5', effect: '-' })).toEqual({ color: '#EAB308', shape: 'circle' })
  })
  it('marks a serve by its type, an ace big', () => {
    expect(serveMark({ code: '*01SQ#', effect: '#' })).toEqual({ color: '#DC2626', shape: 'circle', big: true })
    expect(serveMark({ code: '*01SM+', effect: '+' })).toEqual({ color: '#EAB308', shape: 'circle' })
  })
  it('places a set, splitting the right side by the attack\'s zone', () => {
    const set = { code: '*21EQ+K1B', playerKey: 's' }
    expect(setPlace(set, { startZone: 1, playerKey: 'x' })).toBe('z1')
    expect(setPlace(set, { startZone: 2, playerKey: 'x' })).toBe('z2')
    expect(setPlace({ code: '*21EQ+K1F', playerKey: 's' }, { startZone: 4, playerKey: 'x' })).toBe('z4')
    expect(setPlace({ code: '*21EQ+', playerKey: 's' }, { startZone: 8, playerKey: 'x' })).toBe('pipe')
    expect(setPlace(set, { startZone: 2, playerKey: 's' })).toBe('dump')
  })
  it('shapes a set by what its attack did', () => {
    const set = play({ skill: 'E', code: '*21EQ+K1C', playerKey: 's' })
    const kill = play({ skill: 'A', code: '*07AQ#X1', effect: '#', startZone: 3 })
    const lost = play({ skill: 'A', code: '*07AQ=X1', effect: '=', startZone: 3 })
    expect(setMark(set, () => [set, kill])).toEqual({ color: '#16A34A', shape: 'circle' })
    expect(setMark(set, () => [set, lost])).toEqual({ color: '#16A34A', shape: 'crossSquare' })
    expect(setMark(set, () => [set])).toEqual({ color: '#16A34A', shape: 'ring' })
  })
})

describe('pressed', () => {
  const all = ['H', 'M', 'Q']
  it('keeps only the pressed value, and brings all back when it is pressed again', () => {
    expect(pressed(all, [], 'M', false)).toEqual(['H', 'Q'])
    expect(pressed(all, ['H', 'Q'], 'M', false)).toEqual([])
    expect(pressed(all, ['H', 'Q'], 'H', false)).toEqual(['M', 'Q'])
  })
  it('adds and takes off with more held, never leaving none', () => {
    expect(pressed(all, ['H', 'Q'], 'Q', true)).toEqual(['H'])
    expect(pressed(all, ['H', 'Q'], 'M', true)).toEqual([])
    expect(pressed(all, ['H'], 'Q', true)).toEqual(['H', 'Q'])
  })
})

describe('toggles', () => {
  const ref = (tempo: string | null, combo: string | null, phase: 'r' | 't' | null, recEffect?: string) => ({ tempo, combo, play: { phase, ...(recEffect ? { recEffect } : {}) } })
  it('lists an attack by type, combination (the commonest first), phase and reception grade', () => {
    const refs = [ref('H', 'V5', 't'), ref('Q', 'X1', 'r'), ref('Q', 'X1', 'r')]
    const g = toggleGroups('A', refs, { combo: ['V5'] })
    expect(g.map(x => [x.key, x.items.map(i => `${i.code}${i.count}${i.on ? '' : '-'}`)])).toEqual([['type', ['H1', 'Q2']], ['combo', ['X12', 'V51-']], ['phase', ['r2', 't1']], ['rec', ['2']]])
    expect(passesToggles('A', refs[0], { combo: ['V5'] })).toBe(false)
    expect(passesToggles('A', refs[1], { combo: ['V5'] })).toBe(true)
  })
  it('lists a set by phase and, after a reception, its grade', () => {
    const refs = [ref('Q', 'K1', 'r', '#'), ref('Q', 'K1', 'r', '-'), ref('H', null, 't')]
    const g = toggleGroups('E', refs, {})
    expect(g.map(x => [x.key, x.items.map(i => i.code)])).toEqual([['type', ['H', 'Q']], ['phase', ['r', 't']], ['rec', ['#', '-']]])
    expect(passesToggles('E', refs[2], { rec: ['#'] })).toBe(true) // a transition set has no reception to judge
    expect(passesToggles('E', refs[0], { rec: ['#'] })).toBe(false)
  })
})
