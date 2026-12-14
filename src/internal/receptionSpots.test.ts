import { describe, expect, it } from 'vitest'
import { formation, settle, type Dot, type ReceptionRow, type ServeTarget } from './receptionSpots.ts'

const dot = (x: number, d: number, libero?: true): Dot => ({ x, d, box: [0, 0, 0, 0], ...(libero ? { libero } : {}) })
const serve = (n: number, over: Partial<ServeTarget> = {}): ServeTarget => ({
  fp: `s${n}`, playId: n, at: n, near: true, side: '*', rotation: 1,
  outsides: [{ jersey: 4, front: true }, { jersey: 6, front: false }], receiver: null, ball: null, ...over,
})
// The front outside at 1.5, the back one at 4.5, the libero at 7; a middle in front of the front outside,
// and the setter and opposite at the net.
const six = (): Dot[] => [dot(1.5, 7), dot(4.5, 7.5), dot(7, 7.2, true), dot(1.8, 3), dot(6, 0.5), dot(8.5, 2)]
const rows = (list: ServeTarget[], make: () => Dot[] = six): ReceptionRow[] => list.map(k => ({ fp: k.fp, at: k.at, near: true, six: make() }))

describe('レセプション位置', () => {
  it('takes the libero and the two who stand as deep, not a middle in front, whatever the balls say', () => {
    // The front outside took short balls, near where the middle stands.
    const list = [serve(1, { receiver: 'F', ball: { x: 1.8, d: 3 } }), serve(2, { receiver: 'F', ball: { x: 1.9, d: 3.2 } }), serve(3, { receiver: 'B', ball: { x: 4.4, d: 8 } })]
    const three = settle(list, rows(list))
    for (const k of list) expect([three.get(k.fp)!.F.x, three.get(k.fp)!.L.x, three.get(k.fp)!.B.x]).toEqual([1.5, 7, 4.5])
  })

  it('leaves out a serve with no libero seen, and one not read', () => {
    const list = [serve(1), serve(2)]
    const three = settle(list, rows([list[0]], () => six().map(p => dot(p.x, p.d))))
    expect(three.size).toBe(0)
  })

  it('names everyone who was in a place and measures between neighbours', () => {
    const list = [serve(1), serve(2), serve(3, { outsides: [{ jersey: 9, front: true }, { jersey: 6, front: false }] })]
    const three = settle(list, rows(list))
    const f = formation(list.map(k => ({ k, three: three.get(k.fp)! })))!
    expect(f.numbers).toEqual({ F: '4/9', L: 'L', B: '6' })
    expect(f.order).toEqual(['F', 'B', 'L'])
    expect(f.gaps[0]).toBeCloseTo(Math.hypot(3, 0.5))
    expect(formation([])).toBeNull()
  })
})
