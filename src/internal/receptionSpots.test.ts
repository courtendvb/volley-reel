import { describe, expect, it } from 'vitest'
import type { ParsedDVW, Play, Player } from '../shared/types'
import { follow, formation, liberoOn, markLibero, settle, swapping, spotAt, wideRight, possible, gather, type Dot, type Person, type Three, type ReceptionRow, type ServeTarget } from './receptionSpots.ts'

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
  it('takes the libero from those at receiving depth, not an opponent\'s odd shirt seen at the net', () => {
    const white = [200, 205, 200], worn = (p: Dot, color: number[]): Dot => ({ ...p, color })
    const people = [worn(dot(1.3, 6), white), worn(dot(2.9, 7), white), worn(dot(2.3, 3.5), white), worn(dot(6.3, 6.5), [89, 225, 205]), worn(dot(5.5, 2), white), worn(dot(4.2, -0.2), [166, 136, 84])]
    expect(markLibero(people).filter(p => p.libero).map(p => p.x)).toEqual([6.3])
  })

  it('takes the libero and the two who stand as deep, not a middle in front, whatever the balls say', () => {
    // The front outside took short balls, near where the middle stands.
    const list = [serve(1, { receiver: 'F', ball: { x: 1.8, d: 3 } }), serve(2, { receiver: 'F', ball: { x: 1.9, d: 3.2 } }), serve(3, { receiver: 'B', ball: { x: 4.4, d: 8 } })]
    const three = settle(list, rows(list))
    for (const k of list) expect([three.get(k.fp)!.F.x, three.get(k.fp)!.L.x, three.get(k.fp)!.B.x]).toEqual([1.5, 7, 4.5])
  })

  it('reads a rotation the way its serves were put right by hand', () => {
    // Two ways of standing: the libero at the right end, or in the middle with the front outside at the right.
    const end = () => [dot(1.9, 7), dot(3.6, 7), dot(6.2, 7, true), dot(5, 2)]
    const middle = () => [dot(2.1, 7), dot(4.8, 6), dot(7.3, 7), dot(5, 2)] // no libero told by the shirt
    const list = [serve(1), serve(2), serve(3), serve(4), serve(5)]
    const read = rows(list, end).map((r, i) => (i < 3 ? r : { ...r, six: middle() }))
    const fixes = { s4: { F: dot(7.3, 7), L: dot(4.8, 6), B: dot(2.1, 7) } }
    const three = settle(list, read, fixes)
    const across = (fp: string) => [three.get(fp)!.F.x, three.get(fp)!.L.x, three.get(fp)!.B.x]
    expect(across('s1')).toEqual([1.9, 6.2, 3.6])
    expect(across('s4')).toEqual([7.3, 4.8, 2.1])
    expect(across('s5')).toEqual([7.3, 4.8, 2.1])
  })

  it('keeps a serve put right by hand even where its rotation cannot be settled', () => {
    const list = [serve(1, { outsides: [] })]
    const fixes = { s1: { F: dot(1.9, 7), L: dot(6.2, 7), B: dot(3.6, 7) } }
    expect(settle(list, [], fixes).get('s1')).toEqual(fixes.s1)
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

  it('gathers the people of the frames up to the serve, one hidden at it too, and mends a cut box', () => {
    const see = (x: number, d: number, height: number) => ({ x, d, box: [0, 0.5 - height, 0.1, 0.5] as Dot['box'], score: 1, color: [40, 140, 230] })
    // One stands in view; another is hidden at the serve; a third's feet are behind someone at it.
    const frames = [0, 1, 2, 3].map(i => [see(1.5, 7, 0.2), ...(i < 3 ? [see(4.5, 7, 0.2)] : []), i < 3 ? see(7, 7, 0.2) : see(7.1, 7.3, 0.1)])
    const out = gather(frames).sort((p, q) => p.x - q.x)
    expect(out.map(p => [p.x, p.d, p.now])).toEqual([[1.5, 7, true], [4.5, 7, false], [7, 7, true]])
  })

  it('leaves out who wears the other team\'s colour, but not a libero in a shirt like it', () => {
    const blue = [200, 80, 40], white = [220, 220, 220], pale = [215, 200, 190] // the '*' libero: pale, near white
    const worn = (p: Dot, color: number[]): Dot => ({ ...p, color })
    const own = [worn(dot(1.5, 7), blue), worn(dot(4.5, 7.5, true), pale), worn(dot(7, 7), blue)]
    const theirs = [worn(dot(1.5, 7), white), worn(dot(4.5, 7), white), worn(dot(7, 7), white)]
    const list = [...Array.from({ length: 10 }, (_, i) => serve(i + 1)), ...Array.from({ length: 5 }, (_, i) => serve(i + 11, { side: 'a' }))]
    // At the first serve a white shirt is placed where the right-hand passer is looked for.
    const rows = list.map(k => ({ fp: k.fp, at: k.at, near: true, six: k.side === 'a' ? theirs : k.fp === 's1' ? [...own.slice(0, 2), worn(dot(7, 7.4), white), worn(dot(7.6, 7), blue)] : own }))
    const three = settle(list, rows)
    expect([three.get('s1')!.L.x, three.get('s1')!.B.x]).toEqual([4.5, 7.6])
  })

  it('keeps a three that is the rotation\'s usual one with the libero and the back outside exchanged, however wide', () => {
    const usual = [dot(1.5, 7), dot(4, 7.5), dot(7.2, 7.2, true)]
    const swapped = [dot(0.4, 7), dot(7.6, 7.5), dot(4.2, 7.2, true)] // the outside at 7.6 and the libero at 4.2: 3.8 m from the front outside
    const list = [1, 2, 3, 4, 5, 6].map(i => serve(i))
    const rows = list.map(k => ({ fp: k.fp, at: k.at, near: true, six: k.fp === 's6' ? swapped : usual }))
    const three = settle(list, rows).get('s6')!
    expect([three.F.x, three.L.x, three.B.x]).toEqual([0.4, 4.2, 7.6])
    expect([three.F.guess, three.L.guess, three.B.guess]).toEqual([undefined, undefined, undefined])
  })

  it('takes a passer far from where the rotation keeps standing for a misreading, and guesses the spot', () => {
    const usual = [dot(1.5, 7), dot(4.5, 7, true), dot(7, 7)]
    const list = [1, 2, 3, 4, 5].map(i => serve(i))
    const rows = list.map(k => ({ fp: k.fp, at: k.at, near: true, six: k.fp === 's5' ? [usual[0], usual[1], dot(7, 4.8)] : usual }))
    // The other two are still seen about their spots; the one that strayed is put where it usually stands.
    const three = settle(list, rows).get('s5')!
    expect([three.F.guess, three.L.guess, three.B.guess]).toEqual([undefined, undefined, true])
    expect([three.B.x, three.B.d]).toEqual([7, 7])
  })

  it('keeps a passer who steps well forward for a float serve', () => {
    const usual = [dot(1.5, 7), dot(4.5, 7, true), dot(7, 7)]
    const list = [1, 2, 3, 4, 5].map(i => serve(i, { float: i === 5 }))
    const rows = list.map(k => ({ fp: k.fp, at: k.at, near: true, six: k.float ? [usual[0], usual[1], dot(7, 4.8)] : usual }))
    const three = settle(list, rows).get('s5')!
    expect([three.B.d, three.B.guess]).toEqual([4.8, undefined])
  })

  it('puts the front outside leftmost when the libero is rightmost', () => {
    // The scout's balls have the two outsides the other way round.
    const list = [1, 2, 3].map(i => serve(i, { receiver: i < 3 ? 'F' : 'B', ball: { x: i < 3 ? 4.5 : 1.5, d: 7 } }))
    const rows = list.map(k => ({ fp: k.fp, at: k.at, near: true, six: [dot(1.5, 7), dot(4.5, 7), dot(7, 7, true)] }))
    const three = settle(list, rows).get('s1')!
    expect([three.F.x, three.B.x, three.L.x]).toEqual([1.5, 4.5, 7])
  })

  it('keeps the circle on a passer someone runs past, and never takes it 5 m off', () => {
    const red = [40, 40, 200]
    const person = (x: number, d: number) => ({ x, d, color: red })
    // The passer at 2 is hidden for three frames as a runner passes behind them, left to right.
    const frames = Array.from({ length: 20 }, (_, i) => [...(i >= 4 && i <= 6 ? [] : [person(2, 7)]), person(0 + 0.4 * i, 7.3), person(4.5, 7), person(7, 7)])
    const three: Three = { F: dot(2, 7), B: dot(4.5, 7), L: dot(7, 7) }
    const paths = follow({ fp: 's1', at: 0, from: 0, step: 0.1, frames }, three)
    expect([paths.F[19].x, paths.F[19].d]).toEqual([2, 7])
    // Alone with someone walking away, a circle goes no further than a passer does.
    const alone = follow({ fp: 's1', at: 0, from: 0, step: 0.1, frames: Array.from({ length: 30 }, (_, i) => [person(2 + 0.3 * i, 7)]) }, three)
    expect(Math.max(...alone.F.map(p => p.x))).toBeLessThan(7)
  })

  it('takes a pick with neighbours over 3.5 m apart, or the libero leftmost, for a misreading', () => {
    const stood = (xs: number[]) => ({ F: dot(xs[0], 7), L: dot(xs[1], 7, true), B: dot(xs[2], 7) })
    expect(possible(stood([1.5, 4.5, 7]))).toBe(true)
    expect(possible(stood([1.5, 7, 4.5]))).toBe(true) // the libero on the right
    expect(possible(stood([4.5, 1.5, 7]))).toBe(false) // on the left
    expect(possible(stood([0.5, 4.5, 7]))).toBe(false) // 4 m apart
    // An odd shirt on the left is not taken for the libero; with no possible three, none.
    const six = [dot(1.5, 7, true), dot(4.5, 7), dot(7, 7)]
    const three = settle([serve(1, { ball: { x: 4.5, d: 7 }, receiver: 'L' }), serve(2, { ball: { x: 4.5, d: 7 }, receiver: 'L' })], [1, 2].map(n => ({ fp: `s${n}`, at: n, near: true, six })))
    expect(three.get('s1')!.L.x).toBe(4.5)
    expect(settle([serve(3)], [{ fp: 's3', at: 3, near: true, six: [dot(0.5, 7), dot(4.5, 7, true), dot(8.5, 7)] }]).size).toBe(0)
  })

  it('takes a passer hidden behind the opposite to be at their usual spot', () => {
    const list = [serve(1, { opBack: true }), serve(2, { opBack: true }), serve(3, { opBack: true })]
    const usual = [dot(1.5, 7.5), dot(4.5, 7.8, true), dot(7, 7.3), dot(3, 1), dot(5, 1), dot(6, 1)]
    const covered = [dot(1.5, 7.5), dot(4.5, 7.8, true), dot(7, 8.9), dot(6.8, 4), dot(5, 1), dot(6, 1)]
    const three = settle(list, list.map(k => ({ fp: k.fp, at: k.at, near: true, six: k.fp === 's3' ? covered : usual })))
    expect(three.get('s3')!.B).toMatchObject({ x: 7, d: 7.8, guess: true })
    expect(formation(list.map(k => ({ k, three: three.get(k.fp)! })))!.at.B).toEqual({ x: 7, d: 7.3 })
  })

  it('takes the libero and the back outside standing very close for a pair that may have swapped', () => {
    const at = (x: number): Three => ({ F: dot(1.5, 7), L: dot(x, 7), B: dot(5, 7) })
    expect(swapping(at(4))).toBe(true)
    expect(swapping(at(7))).toBe(false)
    expect(swapping({ ...at(4), B: { ...dot(4, 7), guess: true } })).toBe(false) // nothing seen to be close to
  })

  it('takes the leftmost passer for the front outside, not someone nearer in who stands as deep', () => {
    // 1.1 and 2.6 both stand at receiving depth; the front outside is the leftmost.
    const crowd = [dot(1.1, 7.2), dot(2.6, 7.2), dot(3.6, 7.8), dot(6.4, 7.1, true), dot(5.8, 1.4), dot(6.2, 0.6)]
    // The scout's balls for the front outside came to 2.6, which pulls the other way.
    const list = [1, 2, 3].map(n => serve(n, { rotation: 4, receiver: 'F', ball: { x: 2.6, d: 7 } }))
    const three = settle(list, list.map(k => ({ fp: k.fp, at: k.at, near: true, six: crowd })))
    expect(three.get('s1')!.F.x).toBe(1.1)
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

  it('tells which of two liberos is on from the balls they played', () => {
    const player = (jersey: number, libero: boolean): Player => ({ key: `a${jersey}`, side: 'a', jersey, ...(libero ? { libero: true } : {}) } as Player)
    let id = 0
    const play = (rallyId: number, side: '*' | 'a', skill: string, jersey: number, over: Partial<Play> = {}): Play => ({ id: ++id, rallyId, side, skill, jersey, setNum: 1, homeRot: 1, awayRot: 1 } as Play)
    const plays = [
      play(1, '*', 'S', 1), play(1, 'a', 'R', 5), // rally 1: libero 5 passes
      play(2, '*', 'S', 1), play(2, 'a', 'R', 7), play(2, 'a', 'D', 9), // rally 2: an outside passes, libero 9 digs
      play(3, '*', 'S', 1), play(3, 'a', 'R', 7), // rally 3: no libero plays a ball
      play(4, 'a', 'S', 7), play(4, '*', 'R', 2), play(4, 'a', 'D', 5), // rally 4: the team serves, libero 5 digs
    ]
    const dvw = { players: { a5: player(5, true), a9: player(9, true), a7: player(7, false) }, plays } as unknown as ParsedDVW
    const on = (s: Play) => liberoOn(dvw, s, 'a', p => !!p.libero)
    expect(on(plays[0])).toBe(5)
    expect(on(plays[2])).toBe(9)
    expect(on(plays[5])).toBe(9) // the nearest rally the team received in, not the one it served in
    const one = { ...dvw, players: { a5: player(5, true), a7: player(7, false) } } as unknown as ParsedDVW
    expect(liberoOn(one, plays[5], 'a', p => !!p.libero)).toBe(5)
    expect(liberoOn({ ...dvw, players: { a7: player(7, false) } } as unknown as ParsedDVW, plays[5], 'a', p => !!p.libero)).toBeUndefined()
  })
})
