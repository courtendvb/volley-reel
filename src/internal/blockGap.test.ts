import { describe, expect, it } from 'vitest'
import { blockPlay, gapLight, movedAt } from './blockGap.ts'
import type { Followed } from './blockSpots.ts'

const track = { from: 0, step: 0.1 }, row = { setTime: 1, blockTime: 2 }
// Standing at `a` to the set, running to `b` by the block. hidden: frames not seen in.
const one = (a: number, b: number, jumped = true, hidden: (f: number) => boolean = () => false): Followed => ({
  jumped, rose: jumped, path: Array.from({ length: 35 }, (_, f) => ({ across: a + (b - a) * Math.max(0, Math.min(1, (f - 11) / 7)), x: 0, depth: 0.5, top: jumped && f >= 18 && f <= 23 ? 0.3 : 0.4, height: 0, seen: !hidden(f) })),
})

describe('割れと移動', () => {
  it('measures how far each jumper came and the open part between two', () => {
    const p = blockPlay([one(1.5, 1.2), one(4.5, 3), one(7, 7, false)], track, row, [])
    expect(p.moves).toEqual([{ who: 1, from: 4.5, to: 3, metres: 1.5 }]) // 0.3 m is not a move
    expect(p.gaps).toHaveLength(1)
    expect(p.gaps[0]).toMatchObject({ from: 1.2, to: 3 })
    expect(p.gaps[0].metres).toBeCloseTo(1.8)
  })
  it('sees no gap in a closed block, across one who stayed down, or between two far apart', () => {
    expect(blockPlay([one(2, 2), one(3, 3)], track, row, []).gaps).toEqual([])
    expect(blockPlay([one(2, 2), one(3, 3, false), one(4, 4)], track, row, []).gaps).toEqual([])
    expect(blockPlay([one(1, 1), one(5, 5)], track, row, []).gaps).toEqual([])
  })
  it('sees no gap with a team-mate in it, for one not seen to rise, or once the two have closed up in the air', () => {
    const net = Array.from({ length: 35 }, () => [1, 1.9, 3])
    expect(blockPlay([one(1, 1), one(3, 3)], track, row, []).gaps).toHaveLength(1)
    expect(blockPlay([one(1, 1), one(3, 3)], track, row, net).gaps).toEqual([])
    expect(blockPlay([one(1, 1), { ...one(3, 3), rose: false }], track, row, []).gaps).toEqual([])
    const down = one(3, 3) // up only later, or taken for someone else
    down.path = down.path.map(p => ({ ...p, top: 0.4 }))
    expect(blockPlay([one(1, 1), down], track, row, [])).toMatchObject({ moves: [], gaps: [] })
    expect(blockPlay([one(1, 1), one(3, 3), { ...down, path: down.path.map(p => ({ ...p, across: 3.4 })) }], track, row, []).gaps).toEqual([])
    const late = one(3, 3)
    late.path = late.path.map((p, f) => (f > 20 ? { ...p, across: 2.2 } : p))
    expect(blockPlay([one(1, 1), late], track, row, []).gaps).toEqual([])
  })
  it('gives no number for one not seen at the moment', () => {
    const p = blockPlay([one(1, 1), one(4.5, 3, true, f => f >= 19 && f <= 21)], track, row, [])
    expect(p.moves).toEqual([])
    expect(p.gaps).toEqual([])
  })
  it('lights the gap about the block and draws the arrows from the set', () => {
    const p = blockPlay([one(1, 1), one(4.5, 3)], track, row, [])
    expect([1.8, 2, 2.5, 3.4].map(t => +gapLight(p, t).toFixed(6))).toEqual([0, 1, 1, 0])
    expect(movedAt(p, 0.9)).toBeNull()
    expect(movedAt(p, 1.5)!.done).toBeCloseTo(0.5)
    expect(movedAt(p, 2.5)).toEqual({ done: 1, alpha: 1 })
    expect(movedAt(p, 3.4)).toBeNull()
  })
})
