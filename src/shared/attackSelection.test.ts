import { describe, expect, it } from 'vitest'
import { applySelection, attacks, buckets, markerSkill, restoreSelection, select, resolve, source } from './attackSelection'
import { addClips, addClipsToMarker, newReel } from './reel'
import type { PlayRef } from './filter'
import type { Match } from './types'

function row(id: number, zone = 4, tempo = 'M', combo = 'X1', u = id / 10): PlayRef {
  return { matchId: 'm', personKey: 'p', teamCode: 'A', tempo, combo, dir: null, play: { id, skill: 'A', startZone: zone, after: [], effect: '#', fingerprint: 'f' + id, startClick: { u: .1, v: .4 }, endClick: { u, v: .9 } } } as unknown as PlayRef
}
const prefs = { limit: 1, own: '', far: true }
describe('attack selection', () => {
  it('uses the zone 9 start for OP and the H tempo for high balls', () => {
    const rows = [row(1, 2), row(2, 2, 'H'), row(3, 9), row(4, 9, 'H')]
    expect(buckets(rows, 'OP').map(b => b.limit)).toEqual([9, 4, 9, 4])
    expect(buckets(rows, 'OH')).toEqual([])
  })
  it('adds frequent pipes and ranks middle combinations', () => {
    const rows = [row(1), row(2, 8, 'M', 'X2'), row(3, 4, 'H', 'X2')]
    expect(buckets(rows, 'OH').map(b => b.limit)).toEqual([9, 4, 5])
    expect(buckets(rows, 'MB').map(b => b.name)).toEqual(['X2', 'X1'])
    expect(buckets([...rows, ...Array(6).fill(row(4))], 'OH')).toHaveLength(2)
  })
  it('prefers far attacks, leaves duplicates out and honors pins', () => {
    const pool = attacks([row(1), row(2, 4, 'M', 'X1', .1)], {})
    pool[0].r.dir = 'up'; pool[1].r.dir = 'down'
    expect(select(pool, 9, [], {})).toEqual([pool[1]])
    expect(select(pool, 9, [pool[0]], {})).toEqual([pool[0]])
  })
  it('prefers a chosen opponent for equivalent attacks', () => {
    const pool = attacks([row(1), { ...row(2, 4, 'M', 'X1', .1), matchId: 'other' }], {})
    expect(select(pool, 1, [], { m: { teams: [{ code: 'B' }, { code: 'A' }] } as Match }, 'B')[0].r.matchId).toBe('m')
  })
  it('keeps all effects and identifies opponent digs', () => {
    const rows = ['#', '/', '=', '+', '-', '!'].map((effect, i) => { const r = row(i); r.play.effect = effect; r.play.side = '*'; r.play.after = ['a02DH+']; return r })
    const pool = attacks(rows, {})
    expect(pool).toHaveLength(6)
    expect(pool.filter(p => p.dig)).toHaveLength(3)
  })
  it('restores unmarked clips after search selection', () => {
    const rows = [row(0), row(1)]
    const { reel } = addClips(newReel('OH'), rows)
    const pool = attacks(rows, {})
    const selected = applySelection(reel, 1, pool, pool, prefs, [], false)
    expect(selected.groups.none).toEqual([])
    expect(restoreSelection(selected, 1).groups).toEqual(reel.groups)
  })
  it('restores edits and order after persistence without removing shared clips', () => {
    const rows = [row(0), row(1), row(2)]
    const scene = addClipsToMarker(addClipsToMarker(newReel('OH'), rows, 1), [rows[1]], 2)
    const first = scene.clips[scene.groups[1][0]]
    first.inSec = 14; first.outSec = 20; first.tag = 'keep'
    const pool = attacks(rows, {})
    const selected = applySelection(scene, 1, pool, [pool[0]], prefs, [pool[0]], true)
    expect(selected.groups[1]).toEqual([scene.groups[1][2]])
    expect(selected.clips[first.id]).toBeUndefined()
    expect(selected.groups[2]).toEqual(scene.groups[2])
    expect(selected.clips[scene.groups[2][0]]).toBeDefined()
    const restored = restoreSelection(JSON.parse(JSON.stringify(selected)), 1)
    expect(restored.clips).toEqual(scene.clips)
    expect(restored.groups).toEqual(scene.groups)
    expect(resolve(source(rows[0]), { m: [rows[1], rows[0]] })).toBe(rows[0])
  })
})

describe('taking a pick back', () => {
  const rows = [row(0), row(1)]
  const picked = () => {
    const pool = attacks(rows, {})
    return applySelection(addClipsToMarker(newReel('OH'), rows, 1), 1, pool, [pool[0]], prefs, [], true)
  }
  it('does not leave a clip both unmarked and in the marker', () => {
    const scene = picked(), id = scene.groups[1][0]
    const moved = { ...scene, groups: { ...scene.groups, 1: [], none: [id] } }
    const back = restoreSelection(moved, 1)
    expect(back.groups[1]).toContain(id)
    expect(back.groups.none).toEqual([])
  })
  it('uses the clip a play was given elsewhere since, with no second one', () => {
    const scene = addClipsToMarker(picked(), rows, 2), back = restoreSelection(scene, 1)
    expect(back.groups[1]).toHaveLength(2)
    expect(Object.keys(back.clips)).toHaveLength(2)
    expect(new Set(back.groups[1])).toEqual(new Set(back.groups[2]))
  })
})

describe('markerSkill', () => {
  it('is the one skill of the marker\'s clips', () => {
    const scene = addClipsToMarker(newReel('OH'), [row(0), row(1)], 1)
    expect(markerSkill(scene, 1, () => 'A')).toBe('A')
    expect(markerSkill(scene, 1, () => 'B')).toBeNull()
    expect(markerSkill(scene, 1, c => (c.playId ? 'A' : 'S'))).toBeNull()
    expect(markerSkill(scene, 2, () => 'A')).toBeNull()
  })
  it('stays what a pick was made from, whatever is in the marker now', () => {
    const r = row(0); r.play.fingerprint = '1|0-0|*01AM#|10'
    const pool = attacks([r], {}), scene = applySelection(newReel('OH'), 1, pool, pool, prefs, [], false)
    expect(markerSkill({ ...scene, groups: { ...scene.groups, 1: [] } }, 1, () => undefined)).toBe('A')
  })
})

it('cuts the clips it adds as the search does', () => {
  const pool = attacks([row(0)], {})
  const scene = applySelection(newReel('OH'), 1, pool, pool, prefs, [], false, { mode: 'toEnd' })
  expect(Object.values(scene.clips)[0].mode).toBe('toEnd')
})

it('places an attack clicked on the wrong side of the net by its zone', () => {
  const r = row(1); r.play.endClick = { u: .5, v: .2 }; r.play.endZone = 6
  expect(attacks([r], {})[0].x![1]).toBeGreaterThan(9)
})
