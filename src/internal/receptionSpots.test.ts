import { describe, expect, it } from 'vitest'
import { follow, formation, settle, spotAt, wideRight, type Dot, type Person, type ReceptionRow, type ServeTarget } from './receptionSpots.ts'

const dot = (x: number, d: number, libero?: true): Dot => ({ x, d, box: [0, 0, 0, 0], ...(libero ? { libero } : {}) })
const serve = (n: number, over: Partial<ServeTarget> = {}): ServeTarget => ({
  fp: `s${n}`, playId: n, at: n, near: true, side: '*', rotation: 1,
  outsides: [{ jersey: 4, front: true }, { jersey: 6, front: false }], receiver: null, ball: null, opBack: false, ...over,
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

  it('leaves out the opposite in the zone 1 corner, and on the way there', () => {
    // The right-hand passer at 7, 7.5 and the opposite nearer the corner: with the opposite in the back
    // row the corner is not a passer's place.
    const six = [dot(1.5, 7.5), dot(4.5, 7.8, true), dot(7, 7.5), dot(8, 8.6), dot(3, 1), dot(6, 1)]
    const list = [serve(1, { opBack: true, ball: { x: 8.5, d: 8.5 }, receiver: 'B' }), serve(2, { opBack: true })]
    const three = settle(list, list.map(k => ({ fp: k.fp, at: k.at, near: true, six })))
    expect(three.get('s2')!.B.x).toBe(7)
    // Walking past the passer to the corner: the circle stays, even where the passer is lost for a frame.
    const p = (x: number, d: number): Person => ({ x, d, color: [40, 140, 230] })
    const frames = [0, 1, 2, 3, 4, 5].map(i => [p(1.5, 7.5), p(4.5, 7.8), ...(i === 2 || i === 3 ? [] : [p(7, 7.5)]), p(5.9 + 0.4 * i, 7.9 + 0.2 * i)])
    const track = { fp: 's', at: 10, from: 10, step: 0.1, frames }
    const stood = { F: dot(1.5, 7.5), L: dot(4.5, 7.8, true), B: dot(7, 7.5) }
    expect(follow(track, stood, true).B.every(q => q.x === 7 && q.d === 7.5)).toBe(true)
  })

  it('leaves out an opposite waiting level with the passers, the fourth across', () => {
    const six = [dot(1.8, 7), dot(4, 7.2), dot(6.3, 7.3, true), dot(8.2, 7.2), dot(3, 1), dot(6, 1)]
    const list = [serve(1, { opBack: true, ball: { x: 8.5, d: 7 }, receiver: 'B' }), serve(2, { opBack: true })]
    const three = settle(list, list.map(k => ({ fp: k.fp, at: k.at, near: true, six })))
    expect([three.get('s2')!.F.x, three.get('s2')!.L.x, three.get('s2')!.B.x]).toEqual([1.8, 6.3, 4])
    // With three across, the right one is a passer.
    const three3 = six.filter(p => p.x !== 4)
    expect(settle([serve(3, { opBack: true })], [{ fp: 's3', at: 3, near: true, six: three3 }]).size).toBeLessThanOrEqual(1)
    expect(wideRight(three3)).toBeUndefined()
  })

  it('takes a passer hidden behind the opposite to be at their usual spot', () => {
    const list = [serve(1, { opBack: true }), serve(2, { opBack: true }), serve(3, { opBack: true })]
    const usual = [dot(1.5, 7.5), dot(4.5, 7.8, true), dot(7, 7.3), dot(3, 1), dot(5, 1), dot(6, 1)]
    const covered = [dot(1.5, 7.5), dot(4.5, 7.8, true), dot(7, 8.9), dot(6.8, 4), dot(5, 1), dot(6, 1)]
    const three = settle(list, list.map(k => ({ fp: k.fp, at: k.at, near: true, six: k.fp === 's3' ? covered : usual })))
    expect(three.get('s3')!.B).toMatchObject({ x: 7, d: 7.8, guess: true })
    expect(formation(list.map(k => ({ k, three: three.get(k.fp)! })))!.at.B).toEqual({ x: 7, d: 7.3 })
  })

  it('picks the libero by where one stands when no shirt shows which', () => {
    const list = [serve(1), serve(2), serve(3)]
    const shown = [dot(1.5, 7.5), dot(4.5, 7.8, true), dot(7, 7.3), dot(3, 1), dot(5, 1), dot(6, 1)]
    const plain = shown.map(p => ({ x: p.x, d: p.d, box: p.box }))
    const three = settle(list, list.map(k => ({ fp: k.fp, at: k.at, near: true, six: k.fp === 's3' ? plain : shown })))
    expect([three.get('s3')!.F.x, three.get('s3')!.L.x, three.get('s3')!.B.x]).toEqual([1.5, 4.5, 7])
  })

  it('follows the three through the frames, not swapping onto another shirt, and waits for one unseen', () => {
    const orange = [40, 140, 230], black = [30, 30, 30]
    const p = (x: number, d: number, color = orange): Person => ({ x, d, color })
    // F walks to the net and is unseen in one frame; L stands, an orange team mate passing close by.
    const frames = [0, 1, 2, 3, 4].map(i => [...(i === 2 ? [] : [p(1.5, 7 - 0.4 * i)]), p(7, 7, black), p(4.5 + 0.5 * i, 7.5), p(6.6 + 0.3 * i, 6.8)])
    const three = { F: dot(1.5, 7), L: dot(7, 7, true), B: dot(4.5, 7.5) }
    const track = { fp: 's', at: 10, from: 10, step: 0.1, frames }
    const paths = follow(track, three)
    expect(paths.F.at(-1)!.d).toBeCloseTo(5.4)
    expect(paths.L.map(q => q.x)).toEqual([7, 7, 7, 7, 7])
    expect(paths.B.at(-1)!.x).toBeCloseTo(6.5)
    expect(spotAt(paths.B, track, 10.05).x).toBeCloseTo(4.75)
    expect(spotAt(paths.B, track, 99).x).toBeCloseTo(6.5)
  })
})
