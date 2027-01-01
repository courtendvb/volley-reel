import { describe, expect, it } from 'vitest'
import { matchCam, shown, type V3 } from './eyeCam'
import type { Placed } from './eyeCourt'
import { kept, moveTo, placeBy, type Move } from './eyePlace'

const A = 16 / 9, cam = matchCam([{ x: 0.317, y: 0.344 }, { x: 0.69, y: 0.348 }, { x: 0.219, y: 0.916 }, { x: 0.792, y: 0.923 }], A, true)!
const at = (x: number, y: number, more: Partial<Placed> = {}): Placed => ({ foot: [x, y, 0], lift: 0, half: 0.25, height: 1.8, go: [0, 0], color: [], libero: false, box: null, ...more })
const feet = (list: { p: Placed }[]) => list.map(({ p }) => [p.foot[0], p.foot[1]])
const put = (read: Placed[], moves: Move[], most = 4) => placeBy(read, -1, moves, most, cam, A)

describe('選手の位置の直し', () => {
  const read = [at(2, 3), at(7, 5)]
  it('leaves everybody where they were read without a move, and the other side alone', () => {
    expect(put(read, [])).toEqual(read.map(p => ({ p })))
    expect(feet(put(read, [{ side: 1, from: [2, 3], to: [4, 12] }]))).toEqual([[2, 3], [7, 5]])
  })
  it('moves one, takes one away and puts one in', () => {
    const got = put(read, [{ side: -1, from: [2, 3], to: [3, 2] }, { side: -1, from: [7, 5], to: null }, { side: -1, from: null, to: [5, 6] }])
    expect(feet(got)).toEqual([[3, 2], [5, 6]])
    expect(got.map(v => v.moved)).toEqual([{ by: 0, off: [1, -1] }, { by: 2, off: null }])
  })
  it('knows a player read again a little elsewhere, and drops a move whose player is gone', () => {
    expect(feet(put([at(2.2, 3.1)], [{ side: -1, from: [2, 3], to: [3, 2] }]))).toEqual([[3, 2]])
    expect(feet(put([at(7, 5)], [{ side: -1, from: [2, 3], to: [3, 2] }]))).toEqual([[7, 5]])
  })
  it('puts in no more than a side has', () => {
    expect(put(read, [{ side: -1, from: null, to: [5, 6] }], 2)).toHaveLength(2)
  })
  it('reads the height again from where they stand', () => {
    // 1.8 m tall at 3 m, and read at 2 m because their feet were hidden.
    const top = shown(cam, [2, 3, 1.8], A)!, foot = shown(cam, [2, 3, 0], A)!
    const hidden = at(2, 2, { height: 1.3, box: [foot.x - 0.02, top.y, foot.x + 0.02, foot.y - 0.02] })
    expect(put([hidden], [{ side: -1, from: [2, 2], to: [2, 3] }])[0].p.height).toBeCloseTo(1.8, 1)
  })
  it('keeps one move to a player, and forgets one put in and taken away again', () => {
    const who = { side: -1 as const, at: [2, 3] as [number, number] }, one = moveTo([], who, [3, 2])
    expect(one).toEqual([{ side: -1, from: [2, 3], to: [3, 2] }])
    expect(moveTo(one, { ...who, at: [3, 2], moved: { by: 0, off: [1, -1] } }, [4, 2])).toEqual([{ side: -1, from: [2, 3], to: [4, 2] }])
    expect(moveTo(one, { ...who, at: [3, 2], moved: { by: 0, off: [1, -1] } }, null)).toEqual([{ side: -1, from: [2, 3], to: null }])
    expect(moveTo([{ side: -1, from: null, to: [3, 2] }], { ...who, moved: { by: 0, off: null } }, null)).toEqual([])
  })
  it('keeps them on their own side and within reach of the court', () => {
    expect(kept([4, 11], -1)[1]).toBeLessThan(9)
    expect(kept([4, 2], 1)[1]).toBeGreaterThan(9)
    const far: V3 = [...kept([40, 40], 1), 0]
    expect(far[0]).toBeLessThan(12); expect(far[1]).toBeLessThan(22)
  })
})
