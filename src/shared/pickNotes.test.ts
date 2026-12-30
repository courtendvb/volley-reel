import { describe, expect, it } from 'vitest'
import { applySelection, attacks, key } from './attackSelection'
import type { PlayRef } from './filter'
import { clipFor, marksOf, trimmed, turned, withNotes, type Notes } from './pickNotes'
import { addClipsToMarker, findClip, newReel, type Reel } from './reel'

const row = (id: number) => ({ matchId: 'm', personKey: 'p', teamCode: 'A', tempo: 'M', combo: 'X1', dir: null, play: { id, skill: 'A', startZone: 4, after: [], effect: '#', fingerprint: 'f' + id } }) as unknown as PlayRef
const rows = [row(0), row(1), row(2)], pool = attacks(rows, {}), at = (id: number) => pool.find(q => q.r.play.id === id)!
const prefs = { limit: 1, own: '', far: true }
const pick = (ids: number[], replace: boolean) => (r: Reel) => applySelection(r, 1, pool, ids.map(at), prefs, [], replace)
const notes = (...list: Notes[string][]): Notes => Object.fromEntries(list.map(n => [key(n.r), n]))

describe('pick notes', () => {
  it('puts IN / OUT and the memo on the clips picked, and leaves the others out', () => {
    const out = withNotes(newReel('x'), 1, notes({ r: rows[0], in: 3, tag: '2' }, { r: rows[1], out: 9 }), pick([0], false))
    expect(findClip(out, 'm', 0)).toMatchObject({ inSec: 3, outSec: null, tag: '2' })
    expect(findClip(out, 'm', 1)).toBeUndefined()
  })
  it('keeps the edits of a clip that leaves for another marker', () => {
    const reel = addClipsToMarker(newReel('x'), rows, 1), c = findClip(reel, 'm', 1)!
    c.inSec = 5
    const out = withNotes(reel, 1, notes(turned({ r: rows[1] }, 3)), pick([0], true))
    expect(out.groups[3]).toEqual([c.id])
    expect(out.groups[1]).toHaveLength(1)
    expect(out.clips[c.id].inSec).toBe(5)
  })
  it('takes another marker off, and ignores the one picked for', () => {
    const reel = addClipsToMarker(newReel('x'), [rows[0]], 2)
    const note = turned(turned({ r: rows[0] }, 2), 1)
    expect(marksOf(reel, clipFor(reel, 1, rows[0]), 1, note)).toEqual([])
    const out = withNotes(reel, 1, notes(note), pick([0], false))
    expect(out.groups[2]).toEqual([])
    expect(out.groups[1]).toHaveLength(1)
    expect(turned(turned({ r: rows[0] }, 2), 2).marks).toEqual([])
  })
  it('keeps a clip from being turned inside out', () => {
    const range = { in: 10, out: 17 }
    expect(trimmed({ r: rows[0] }, 'in', 30, range).in).toBe(16.5)
    expect(trimmed({ r: rows[0], in: 12 }, 'out', 1, range).out).toBe(12.5)
  })
  it('gives a play picked before the clip it had', () => {
    const reel = addClipsToMarker(newReel('x'), rows, 1), c = findClip(reel, 'm', 2)!
    c.tag = '4'
    expect(clipFor(pick([0], true)(reel), 1, rows[2])).toMatchObject({ id: c.id, tag: '4' })
  })
})
