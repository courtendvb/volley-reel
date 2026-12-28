import { describe, expect, it } from 'vitest'
import { pointOf, withLineEdit, zoneOfClick } from '../shared/codeEdit'
import { homography, project, shownAbove, type CourtFit } from '../shared/courtGeometry'
import type { Play } from '../shared/types'
import { editedCode, takenAsRead, withSetter, PLACE_FRAMES, PLACE_H, PLACE_W, ballHeight, floorOfSpot, placeCode, placeFixes, placeOf, setItems, setKinds, spotIn, spotOf, spotOnHalf, teamShirts, zoneOfSpot, type Around, type Body } from './setPlace'
import type { TempoRow } from './setTempo'

const court: CourtFit = { corners: [{ x: 0.3, y: 0.4 }, { x: 0.7, y: 0.4 }, { x: 0.15, y: 0.95 }, { x: 0.85, y: 0.95 }], nearSet1: '*' }
const RED = [30, 30, 200], BLUE = [200, 60, 30]
const body = (u: number, v: number, color: number[], h = 150): Body => { const p = project(homography(court.corners), u, v); return { x0: p.x * PLACE_W - 25, x1: p.x * PLACE_W + 25, y1: p.y * PLACE_H, y0: p.y * PLACE_H - h, color } }

describe('where a set was made', () => {
  const others = [body(0.2, 0.7, RED), body(0.8, 0.8, RED), body(0.3, 0.9, RED), body(0.6, 0.8, RED), body(0.2, 0.3, BLUE), body(0.8, 0.2, BLUE), body(0.5, 0.25, BLUE), body(0.4, 0.3, BLUE)]
  const at = (setter: Body, near = true): Around => ({ side: near ? '*' : 'a', near, ball: { x: (setter.x0 + 25) / PLACE_W, y: (setter.y0 - 5) / PLACE_H }, frames: Array.from({ length: PLACE_FRAMES }, () => [...others, setter]) })

  it('takes the feet of the one under the ball, as the setting team sees its half', () => {
    const s = at(body(0.75, 0.5 + 2 / 18, RED)), p = placeOf(court, s, teamShirts(court, [s]))!
    expect(p.across).toBeCloseTo(6.75, 1)
    expect(p.off).toBeCloseTo(2, 1)
    expect(p.clear).toBe(true)
    const far = at(body(0.25, 0.5 - 2 / 18, BLUE), false)
    expect(placeOf(court, far, teamShirts(court, [far]))!.across).toBeCloseTo(6.75, 1) // the far team's left is the camera's right
  })

  it('says when far-side feet are hidden, and finds no one where there is none', () => {
    const whole = body(0.5, 0.5 - 1 / 18, BLUE), cut = { ...whole, y1: whole.y1 - 70 }
    expect(placeOf(court, at(cut, false), null)?.clear).toBe(false)
    expect(placeOf(court, { ...at(whole), frames: Array.from({ length: PLACE_FRAMES }, () => []) }, null)).toBeNull()
  })
})

describe('where a set on the far side was made', () => {
  // A person 1.85 m tall and a ball over the same place, as the camera shows them.
  const person = (u: number, off: number, color = BLUE, tall = 1.85): Body => {
    const feet = project(homography(court.corners), u, 0.5 - off / 18), head = shownAbove(court.corners, PLACE_W, PLACE_H, u, 0.5 - off / 18, tall)
    return { x0: feet.x * PLACE_W - 25, x1: feet.x * PLACE_W + 25, y0: head.y * PLACE_H, y1: feet.y * PLACE_H, color }
  }
  const set = (off: number, people: Body[], z = 2.33): Around => ({ side: 'a', near: false, ball: shownAbove(court.corners, PLACE_W, PLACE_H, 0.5, 0.5 - off / 18, z), frames: Array.from({ length: PLACE_FRAMES }, () => people) })

  it('tells the height of the ball from the depth', () => {
    expect(ballHeight(court, set(2, []))!(2)).toBeCloseTo(2.33, 1)
    expect(ballHeight(court, set(5, [], 1.2))!(5)).toBeCloseTo(1.2, 1)
  })

  it('is clear where feet, head and ball agree', () => {
    const p = placeOf(court, set(3, [person(0.5, 3)]), null)!
    expect(Math.abs(p.off - 3)).toBeLessThan(0.3)
    expect(p.across).toBeCloseTo(4.5, 1)
    expect(p.clear).toBe(true)
  })

  it('goes by the head and the ball when the feet are hidden', () => {
    const who = person(0.5, 1.5), p = placeOf(court, set(1.5, [{ ...who, y1: who.y1 - 22 }]), null)!
    expect(Math.abs(p.off - 1.5)).toBeLessThan(0.7)
  })

  it('is not clear when two may be the setter, or with only one in the other shirt', () => {
    const two = (tall: number) => placeOf(court, set(3, [person(0.5, 4.4, BLUE, tall), person(0.5, 2, BLUE, tall)]), null)!.clear // tall: with the arms up
    expect(two(2.2)).toBe(false)
    expect(placeOf(court, set(3, [person(0.5, 3)]), { '*': RED, a: BLUE })?.clear).toBe(true)
    expect(placeOf(court, set(3, [person(0.5, 3, RED)]), { '*': RED, a: BLUE })?.clear).not.toBe(true)
  })
})

describe('who made a set, put right', () => {
  const play = (code: string, more: Partial<Play> = {}) => ({ id: 0, line: 0, fingerprint: 'f0', code, jersey: +code.slice(1, 3), side: code[0], skill: 'E', cells: { start: '', end: '' }, ...more } as Play)
  const row = (across: number) => ({ fp: 'a0', setFp: 'f0', along: across, sure: true, setSure: true, place: { across, off: 1, clear: true } } as TempoRow)
  const item = (p: Play, across: number) => setItems({ plays: [p] }, [row(across)], [])[0]

  it('changes the number alone when the zone read is not taken', () => {
    const i = item(play('*21EH+KAF~3B'), 6.9)
    expect(i.kind).toBe('differs')
    expect(editedCode(i, withSetter(i, undefined, 7, false), true)).toEqual({ play: i.play, to: '*07EH+KAF~3B' })
  })

  it('goes with a zone put right too, in either order, and is nothing when put back', () => {
    const i = item(play('*21EH+KAF~3B'), 5), zone = { zone: '2C', spot: null }
    expect(editedCode(i, withSetter(i, zone, 7, true), false)?.to).toBe('*07EH+KAF~2C')
    expect(editedCode(i, withSetter(i, withSetter(i, undefined, 7, false), 21, false), true)).toBeNull()
  })

  it('takes the zone read along when it was to be written', () => {
    const i = item(play('*21EH+KAF'), 5.2)
    expect(editedCode(i, withSetter(i, undefined, 7, true), false)?.to).toBe('*07EH+KAF~3B')
    const unsure = { ...i, clear: false }
    expect(editedCode(unsure, withSetter(unsure, undefined, 7, false), false)?.to).toBe('*07EH+KAF')
  })

  it('is written as read from the start, if only the sub-zone differs, but not when unclear or put right by hand', () => {
    const as = (code: string, across: number, more: Partial<Play> = {}, r: Partial<TempoRow> = {}) => takenAsRead(setItems({ plays: [play(code, more)] }, [{ ...row(across), ...r }], [])[0])
    expect(as('*21EH+KAF', 5.2)).toBe(true)
    expect(as('*21EH+KAF~3B', 6.9)).toBe(true)
    expect(as('*21EH+KAF~3C', 5.2)).toBe(true)
    expect(as('*21EH+KAF~3B', 5.2)).toBe(false)
    expect(as('*21EH+KAF~3C', 4.8)).toBe(false) // 0.3 m over the edge: listed, but the scout may well be right
    expect(as('*21EH+KAF~3B', 5.2, {}, { place: { across: 5.2, off: 1.8, clear: true } })).toBe(false)
    expect(as('*21EH+KAF~3B', 5.2, {}, { place: { across: 5.2, off: 2.2, clear: true } })).toBe(true)
    expect(as('*21EH+KAF~3', 6.3)).toBe(false) // no sub-zone in the code: the whole zone counts
    expect(as('*21EH+KAF~3', 6.6)).toBe(true)
    expect(as('*21EH+KAF', 4.6)).toBe(true) // nothing written yet: filled in all the same
    expect(as('*21EH+KAF~3C', 5.2, {}, { place: { across: 5.2, off: 1, clear: false } })).toBe(false)
    expect(as('*21EH+KAF~3C', 5.2, {}, { sure: false })).toBe(false)
    expect(as('*21EH+KAF~3C', 5.2, { original: '*21EH+KAF' })).toBe(false)
    expect(as('*07EH+KAF~3B', 6.9, { original: '*21EH+KAF~3B' })).toBe(false)
    expect(as('*07EH+KAF', 5.2, { original: '*21EH+KAF' })).toBe(true)
  })

  it('leaves the zone still to be put right', () => {
    expect(item(play('*07EH+KAF', { original: '*21EH+KAF' }), 5.2).kind).toBe('blank')
    expect(item(play('*07EH+KAF~3B', { original: '*21EH+KAF~3B' }), 5).kind).toBe('fixed')
  })
})

describe('a set made by a libero', () => {
  it('goes by the shirt that is not the team\'s', () => {
    const at = (off: number, color: number[]) => { // both with the arms up, under the ball
      const feet = project(homography(court.corners), 0.5, 0.5 - off / 18), top = shownAbove(court.corners, PLACE_W, PLACE_H, 0.5, 0.5 - off / 18, 2.2)
      return { x0: feet.x * PLACE_W - 25, x1: feet.x * PLACE_W + 25, y0: top.y * PLACE_H, y1: feet.y * PLACE_H, color }
    }
    const people = [at(4.2, RED), at(1.8, BLUE)]
    const s: Around = { side: 'a', near: false, ball: shownAbove(court.corners, PLACE_W, PLACE_H, 0.5, 0.5 - 3 / 18, 2.33), frames: Array.from({ length: PLACE_FRAMES }, () => people) }
    expect(placeOf(court, s, { '*': RED, a: BLUE })!.off).toBeLessThan(3)
    expect(placeOf(court, { ...s, libero: true }, { '*': RED, a: BLUE })!.off).toBeGreaterThan(3)
  })

  it('is told from the scout file, as is a high ball', () => {
    const plays = [{ fingerprint: 'x', code: '*10EH+~~F~8C' }, { fingerprint: 'y', code: '*21EQ+KAF~3B' }] as Play[]
    const how = setKinds({ plays, players: { a: { side: '*', jersey: 10, libero: true }, b: { side: '*', jersey: 21 } } as never })
    expect(how({ setFp: 'x', side: '*', setter: 10 })).toEqual({ high: true, libero: true })
    expect(how({ setFp: 'y', side: '*', setter: 21 })).toEqual({ high: false, libero: false })
  })
})

describe('the codes to put it in', () => {
  const play = (id: number, code: string, more: Partial<Play> = {}) => ({ id, line: id, fingerprint: `f${id}`, code, skill: 'E', cells: { start: '', end: '' }, ...more } as Play)
  const row = (id: number, across: number, off: number, more: Partial<TempoRow> = {}) => ({ fp: `a${id}`, setFp: `f${id}`, along: across, sure: true, setSure: true, place: { across, off, clear: true }, ...more } as TempoRow)

  it('lists the missing zones, and those clearly elsewhere along the net', () => {
    const plays = [play(0, '*21EH+KAF'), play(1, 'a06ET+KAF~3B'), play(2, '*06EM+KAF~3B'), play(3, '*06EM+KAF~8B'), play(4, '*06EM+KAF~3B', { original: '*06EM+KAF~2B' }), play(5, '*06EH+~~B~2A')]
    const rows = [row(0, 5.2, 0.8), row(1, 6.9, 1), row(2, 6.3, 1), row(3, 5, 1), row(4, 1, 1), row(5, 11, 2)] // 2: too little; 3: only the depth; 4: corrected by hand; 5: off the court beside its own zone
    const fixes = placeFixes({ plays }, rows, [])
    expect(fixes.map(f => [f.play.id, f.kind, f.had, f.has])).toEqual([[0, 'blank', '', '3B'], [1, 'differs', '3B', '2C']])
    expect(placeFixes({ plays }, [row(0, 5.2, 0.8, { setSure: false }), row(1, 6.9, 1, { sure: false }), row(0, 5, 1, { place: null })], [])).toEqual([])
  })

  it('takes a set no attack followed only where the zone is missing, and never as clear', () => {
    const plays = [play(0, 'a12EO+'), play(1, 'a12EO+~~~~9A')], lone = [row(0, 4, 2), row(1, 1, 2)]
    expect(placeFixes({ plays }, [], lone).map(f => [f.play.id, f.kind, f.has, f.clear])).toEqual([[0, 'blank', '3D', false]])
  })

  it('writes the zone, and the click where this scout has them', () => {
    const [f] = placeFixes({ plays: [play(0, '*21EH+KAF')] }, [row(0, 5.2, 0.8)], [])
    const at = spotOf(f.row.place!)
    expect(placeCode(f.play, '3B', at, false)).toEqual({ play: f.play, to: '*21EH+KAF~3B' })
    const read = placeCode(f.play, '3B', at, true), typed = placeCode(f.play, '7D', at, true)
    expect(pointOf(read.start)!.u * 9).toBeCloseTo(5.2, 0)
    expect(typed.to).toBe('*21EH+KAF~7D')
    expect(zoneOfClick(pointOf(typed.start)!)).toEqual({ zone: 7, sub: 'D' })
  })
})

describe('every set of a match', () => {
  const play = (id: number, code: string, more: Partial<Play> = {}) => ({ id, line: id, fingerprint: `f${id}`, code, skill: code[3], ...more } as Play)
  const row = (id: number, across: number, off: number, more: Partial<TempoRow> = {}) => ({ setFp: `f${id}`, along: across, sure: true, setSure: true, place: { across, off, clear: true }, ...more } as TempoRow)

  it('says what each needs', () => {
    const plays = [play(0, '*21EH+KAF'), play(1, 'a06ET+KAF~3B'), play(2, '*06EM+KAF~3B'), play(3, '*06EM+KAF'), play(4, '*06EM+KAF~3B', { original: '*06EM+KAF' }), play(5, '*07AH#'), play(6, '*06EM+', { inserted: 'x' }), play(7, '*06EM+KAF~3B')]
    const items = setItems({ plays }, [row(0, 5.2, 0.8), row(1, 6.9, 1), row(2, 5, 1), row(3, 5, 1, { place: null })], [])
    expect(items.map(i => [i.play.id, i.kind, i.had, i.has])).toEqual([[0, 'blank', '', '3B'], [1, 'differs', '3B', '2C'], [2, 'same', '3B', '3B'], [3, 'unread', '', ''], [4, 'fixed', '3B', ''], [7, 'unread', '3B', '']])
  })

  it('tells the ones not read yet from those the video gave no place for', () => {
    const plays = [play(0, '*21EH+KAF'), play(1, '*06EM+KAF'), play(2, '*06EM+KAF'), play(3, '*06EM+KAF~3B')]
    const items = setItems({ plays }, [row(0, 5.2, 0.8)], [], new Set(['f0', 'f1']))
    expect(items.map(i => i.kind)).toEqual(['blank', 'unread', 'waiting', 'waiting'])
  })

  it('puts a point of the picture on the setting team\'s half, either way round', () => {
    for (const near of [true, false]) {
      const floor = near ? { x: 0.75, y: 0.6 } : { x: 0.25, y: 0.4 }, s = spotOnHalf(floor, near)
      expect(zoneOfSpot(s)).toBe('2D') // 1.8 m off the net
      expect(floorOfSpot(s, near).x).toBeCloseTo(floor.x)
      expect(floorOfSpot(s, near).y).toBeCloseTo(floor.y)
    }
    expect(spotOnHalf({ x: 0.5, y: 0.3 }, true).v).toBeLessThan(0.5) // beyond the net: at it
  })

  it('may be off the court, as far as a click goes, in the nearest zone', () => {
    for (const near of [true, false]) {
      const s = spotOnHalf(near ? { x: 1.1, y: 1.05 } : { x: -0.1, y: -0.05 }, near)
      expect(zoneOfSpot(s)).toBe('1A')
      expect(floorOfSpot(s, near).x).toBeCloseTo(near ? 1.1 : -0.1)
      const fix = placeCode({ code: '*21EH+KAF' } as Play, '1A', s, true), back = pointOf(fix.start)!
      expect(fix.to).toBe('*21EH+KAF~1A')
      expect(Math.abs(back.u - 1.1) * 9).toBeLessThan(0.1)
      expect(Math.abs(back.v + 0.05) * 18).toBeLessThan(0.13)
    }
    const far = spotOnHalf({ x: 3, y: 3 }, true), kept = pointOf(placeCode({ code: '*21EH+KAF' } as Play, '1A', far, true).start)!
    expect(Math.abs(kept.u - far.u) * 9).toBeLessThan(0.13)
  })

  it('reads the far half turned round, its front row next to the net', () => {
    const row = (y: number, near: boolean) => [1, 3, 5].map(c => zoneOfSpot(spotOnHalf({ x: c / 6, y }, near))[0]).join('')
    expect([row(0.58, true), row(0.92, true)]).toEqual(['432', '561'])
    expect([row(0.08, false), row(0.42, false)]).toEqual(['165', '234'])
  })

  it('shows a zone typed over the point in the middle of that zone', () => {
    const read = { u: 0.6, v: 0.45 }
    expect(spotIn(zoneOfSpot(read), read)).toBe(read)
    expect(zoneOfSpot(spotIn('7D', read))).toBe('7D')
  })
})

describe('taken back', () => {
  it('leaves no trace of the corrections', () => {
    const was = '*21EH+KAF', put = withLineEdit(undefined, 7, was, { to: '*21EH+KAF~3B', start: '4959' })
    expect(put).toHaveLength(1)
    expect(withLineEdit(put, 7, was, { to: was, start: null, end: null })).toEqual([])
  })
})
