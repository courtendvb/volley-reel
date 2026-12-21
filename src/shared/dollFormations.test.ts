import { describe, expect, it } from 'vitest'
import { makeDollAt, type Doll } from './courtDoll'
import { FORMATIONS, formationSpots, placeFormation, sidesShown } from './dollFormations'
import type { Annotation } from './annotation'
import type { CourtView } from './reportBoard'

const view: CourtView = { angle: 'tilt', range: 'full' }
let n = 0
const id = () => `d${n++}`
const dolls = (list: Annotation[]): Doll[] => list.flatMap(a => (a.kind === 'polygon' && a.doll ? [a.doll] : []))
const poses = (f: typeof FORMATIONS[number]) => formationSpots(f).map(s => s.pose).sort().join(' ')

describe('formations of mannequins', () => {
  it('have who each phase needs, on their own side and apart from each other', () => {
    for (const f of FORMATIONS) {
      const list = formationSpots(f)
      expect(list.length, f).toBe(f === 'back' || f === 'front' ? 3 : 6)
      for (const s of list) { expect(s.x).toBeGreaterThan(0); expect(s.x).toBeLessThan(9); expect(s.z).toBeGreaterThan(0); expect(s.z).toBeLessThan(9) }
      list.forEach((a, i) => list.slice(i + 1).forEach(b => expect(Math.hypot(a.x - b.x, a.z - b.z), f).toBeGreaterThan(0.7)))
    }
    for (const r of [1, 2, 3, 4, 5, 6] as const) expect(poses(`so${r}`)).toBe('stand stand stand wait wait wait')
    expect(poses('base')).toBe('ready ready ready wait wait wait')
    for (const f of ['vs4', 'vs2'] as const) expect(poses(f)).toBe('block block wait wait wait wait')
    for (const f of ['cover4', 'cover2'] as const) expect(poses(f)).toBe('spike wait wait wait wait wait')
  })
  it('lines up within the overlap rule in every rotation', () => {
    for (const r of [1, 2, 3, 4, 5, 6] as const) {
      const at: Record<number, { x: number; z: number }> = {}
      formationSpots(`so${r}`).forEach((s, d) => { at[((r - 1 + d) % 6) + 1] = s })
      for (const [front, back] of [[4, 5], [3, 6], [2, 1]]) expect(at[front].z, `P${r} ${front}/${back}`).toBeGreaterThan(at[back].z)
      for (const [left, right] of [[4, 3], [3, 2], [5, 6], [6, 1]]) expect(at[left].x, `P${r} ${left}/${right}`).toBeLessThan(at[right].x)
    }
  })
  it('blocks their zone 4 on our right, and covers our own zone 4 on our left', () => {
    expect(formationSpots('vs4').filter(s => s.pose === 'block').every(s => s.x > 6)).toBe(true)
    expect(formationSpots('cover4').find(s => s.pose === 'spike')!.x).toBeLessThan(3)
  })
  it('covers zone 2 as zone 4 turned over', () => {
    const four = formationSpots('cover4'), two = formationSpots('cover2')
    two.forEach((s, i) => { expect(s.x).toBeCloseTo(9 - four[i].x); expect([s.z, s.face, s.pose]).toEqual([four[i].z, -four[i].face, four[i].pose]) })
  })
  it('stands on the far side turned round, facing the net', () => {
    const [near] = dolls(placeFormation([], view, 'front', 'near', id).list), [far] = dolls(placeFormation([], view, 'front', 'far', id).list)
    expect(far.at[0]).toBeCloseTo(9 - near.at[0]); expect(far.at[1]).toBeCloseTo(18 - near.at[1])
    expect([near.face, far.face]).toEqual([0, 180])
  })
  it('takes the place of the mannequins on that side only, and leaves a ball', () => {
    const ball = makeDollAt(view, [4, 4], 'ball', 'ball')
    const both = placeFormation(placeFormation([ball], view, 'vs4', 'near', id).list, view, 'approach', 'far', id).list
    expect(both.length).toBe(13)
    const next = placeFormation(both, view, 'cover2', 'near', id).list
    expect(next.length).toBe(13); expect(next).toContain(ball)
    expect(dolls(next).filter(d => d.pose === 'approach').length).toBe(4)
  })
  it('keeps the setter in the air on either side', () => {
    for (const side of ['near', 'far'] as const) expect(dolls(placeFormation([], view, 'approach', side, id).list).find(d => d.pose === 'set')!.lift).toBe(0.7)
  })
  it('puts the front three with the back three', () => {
    const back = placeFormation([], view, 'back', 'far', id).list
    expect(dolls(placeFormation(back, view, 'front', 'far', id).list).map(d => d.pose).sort()).toEqual(['ready', 'ready', 'ready', 'wait', 'wait', 'wait'])
  })
  it('is offered for the sides the court shows', () => {
    expect(sidesShown(view)).toEqual(['near', 'far'])
    expect(sidesShown({ ...view, range: 'far' })).toEqual(['far'])
  })
})
