import { describe, expect, it } from 'vitest'
import { moveClip, newReel, removeClip, toggleMarker, type Clip, type Group, type Reel } from './reel'
import { stepScene, trackPlace } from './sceneStep'

const when = () => (c: Clip): [string, number] => ['', c.playId]
// Marker 1: a b c, marker 2: d, unmarked: e f (in time order).
const scene = (): Reel => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const clips = Object.fromEntries(ids.map((id, i): [string, Clip] => [id, { id, matchId: 'A', playId: i, fingerprint: '', inSec: null, outSec: null, annotations: [] }]))
  const r = newReel('r')
  return { ...r, clips, groups: { ...r.groups, 1: ['a', 'b', 'c'], 2: ['d'], none: ['e', 'f'] } }
}
// The clip opened in g, then the scene changed step by step; the row ↓ or ↑ opens.
const step = (id: string, g: Group | null, down: boolean, ...edits: ((r: Reel) => Reel)[]) => {
  let r = scene(), place = trackPlace(null, r, id, g)
  for (const e of edits) { r = e(r); place = trackPlace(place, r, id, g) }
  return stepScene(r, place, down, when)
}

describe('stepScene', () => {
  it('walks the rows as shown, and stops at the ends', () => {
    expect(step('a', 1, true)).toEqual({ id: 'b', g: 1 })
    expect(step('c', 1, true)).toEqual({ id: 'd', g: 2 })
    expect(step('d', 2, true)).toEqual({ id: 'e', g: 'none' })
    expect(step('f', 'none', true)).toBeUndefined()
    expect(step('a', 1, false)).toBeUndefined()
    expect(stepScene(scene(), null, true, when)).toEqual({ id: 'a', g: 1 })
  })
  it('goes on from where the clip was when it is moved to the unmarked ones', () => {
    const off = (r: Reel) => toggleMarker(r, 'b', null)
    expect(step('b', 1, true, off)).toEqual({ id: 'c', g: 1 })
    expect(step('b', 1, false, off)).toEqual({ id: 'a', g: 1 })
    expect(step('b', null, true, off)).toEqual({ id: 'c', g: 1 })
    expect(step('b', 1, true, r => moveClip(r, 'b', 'none', undefined, 1))).toEqual({ id: 'c', g: 1 })
  })
  it('does the same into another marker, and out of the scene', () => {
    expect(step('e', 'none', true, r => toggleMarker(r, 'e', 1))).toEqual({ id: 'f', g: 'none' })
    expect(step('b', 1, true, r => removeClip(r, 'b'))).toEqual({ id: 'c', g: 1 })
  })
  it('skips rows that have gone since', () => {
    expect(step('b', 1, true, r => toggleMarker(r, 'b', null), r => removeClip(r, 'c'))).toEqual({ id: 'd', g: 2 })
  })
  it('follows the clip again once it is back, or when a marker is only added', () => {
    expect(step('b', 1, true, r => toggleMarker(r, 'b', null), r => moveClip(r, 'b', 1))).toEqual({ id: 'd', g: 2 })
    expect(step('b', 1, true, r => toggleMarker(r, 'b', 2))).toEqual({ id: 'c', g: 1 })
  })
  it('starts afresh when the moved clip is opened in its new place', () => {
    const r = toggleMarker(scene(), 'b', null)
    const place = trackPlace(trackPlace(null, scene(), 'b', 1), r, 'b', 'none')
    expect(stepScene(r, place, true, when)).toEqual({ id: 'e', g: 'none' })
  })
})
