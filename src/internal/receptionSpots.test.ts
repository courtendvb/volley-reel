import { describe, expect, it } from 'vitest'
import { estimateDepth, overlapDepths } from './receptionDetect.ts'
import { DEFAULT_CORNERS } from '../shared/courtGeometry.ts'
import { contactSpot, pendingReceptions, receptionTargets, ROW_VERSION } from './receptionSpots.ts'
import type { ParsedDVW, Play, Player } from '../shared/types'
import { receptionPaths, trackPrefix, trackFrom, trackAfter, serveDelay, follow, formation, liberoOn, markLibero, settle, swapping, spotAt, wideRight, possible, gather, type Dot, type Person, type Three, type ReceptionRow, type ServeTarget } from './receptionSpots.ts'

const dot = (x: number, d: number, libero?: true): Dot => ({ x, d, box: [0, 0, 0, 0], ...(libero ? { libero } : {}) })
const serve = (n: number, over: Partial<ServeTarget> = {}): ServeTarget => ({
  fp: `s${n}`, playId: n, at: n, near: true, side: '*', rotation: 1,
  outsides: [{ jersey: 4, front: true }, { jersey: 6, front: false }], receiver: null, ball: null, opBack: false, ...over,
})
// The front outside at 1.5, the back one at 4.5, the libero at 7; a middle in front of the front outside,
// and the setter and opposite at the net.
const six = (): Dot[] => [dot(1.5, 7), dot(4.5, 7.5), dot(7, 7.2, true), dot(1.8, 3), dot(6, 0.5), dot(8.5, 2)]
const rows = (list: ServeTarget[], make: () => Dot[] = six): ReceptionRow[] => list.map(k => ({ fp: k.fp, at: k.at, near: true, six: make() }))

describe('automatic serve impact', () => {
  const dvw = { players: {}, plays: [{ id: 1, skill: 'S', side: '*', setNum: 1, code: '*01SQ', fingerprint: 's1', time: 10 }] } as ParsedDVW
  const court = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
  const saved = { fp: 's1', near: false, at: 12.25, six: [], v: ROW_VERSION, auto: { hit: 12.25 } }
  const targets = (data: ReceptionRow[], mark?: { hit?: number; touch?: number }) =>
    receptionTargets(dvw, court, 1, undefined, mark && { s1: mark }, data)

  it('uses the video time for tracking until a manual hit overrides it', () => {
    const list = targets([saved])
    expect(list[0]).toMatchObject({ at: 12.25, earlyScout: false })
    expect(pendingReceptions(list, [saved])).toEqual([])
    const manual = targets([saved], { hit: 12.5 })
    expect(manual[0].at).toBe(12.5)
    expect(pendingReceptions(manual, [saved])).toEqual(manual)
    expect(targets([{ ...saved, at: 12.5 }])[0].at).toBe(12.25)
  })

  it('checks old rows and changed touch constraints once, and remembers a miss', () => {
    const old = [{ ...saved, at: 11.5, auto: undefined }]
    expect(pendingReceptions(targets(old), old)).toHaveLength(1)
    const miss = [{ ...old[0], auto: {} }]
    expect(targets(miss)[0]).toMatchObject({ at: 11.5, earlyScout: true })
    expect(pendingReceptions(targets(miss), miss)).toEqual([])
    expect(pendingReceptions(targets([saved], { touch: 13 }), [saved])).toHaveLength(1)
  })
})

describe('レセプション位置', () => {
  it('uses a stable far-side sighting when the box extends beyond the end line', () => {
    const shirt = [60, 60, 70]
    const three = { F: { ...dot(2, 8), color: shirt }, L: dot(5, 6, true), B: dot(7, 6) }
    const paths = { F: [dot(2, 9.3), dot(2, 9.3)], L: [three.L, three.L], B: [three.B, three.B] }
    const player = { x: 2.1, d: 5.5, color: shirt }
    const track = { fp: 's1', from: 10, at: 10, step: 0.1, frames: [[player], [player]] }
    expect(contactSpot(paths, 'F', track, three, 10.1)).toEqual({ x: 2.1, d: 5.85 })
    expect(contactSpot(paths, 'F', { ...track, frames: [[], [player]] }, three, 10.1).d).toBe(9.3)
    const crowded = { ...paths, L: [dot(2.2, 6), dot(2.2, 6)] }
    expect(contactSpot(crowded, 'F', track, three, 10.1).d).toBe(9.3)
  })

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
    expect(paths.F[2].d).toBeCloseTo(6.2)
    expect(paths.F.at(-1)!.d).toBeCloseTo(5.4)
    expect(paths.L.map(q => q.x)).toEqual([7, 7, 7, 7, 7])
    expect(paths.B.at(-1)!.x).toBeCloseTo(6.5)
    expect(spotAt(paths.B, track, 10.05).x).toBeCloseTo(4.75)
    expect(spotAt(paths.B, track, 99).x).toBeCloseTo(6.5)
  })

  it('bridges short gaps before the serve but holds a long or open gap', () => {
    const three = { F: dot(1.5, 7), L: dot(7, 7, true), B: dot(4.5, 7.5) }
    const frames = [5.8, 6.1, null, null, 7, null, null, null, 6, 6, null].map(d =>
      d === null ? [] : [{ x: 1.5, d, color: [40, 140, 230] }])
    const { F } = follow({ fp: 's', at: 0.4, from: 0, step: 0.1, frames }, three)
    expect(F[2].d).toBeCloseTo(6.4)
    expect(F[3].d).toBeCloseTo(6.7)
    expect(F[6].d).toBe(7)
    expect(F[10].d).toBe(6)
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

describe('serve timing calibration', () => {
  it('uses a stable match delay and ignores an isolated outlier', () => {
    expect(serveDelay([1.5, 1.7])).toBe(1.6)
    expect(serveDelay([1.5, 1.7, 1.6, -1])).toBe(1.6)
  })
  it('keeps the original delay without enough consistent observations', () => {
    for (const values of [[], [1.8], [0, 2.5], [100, 101], [0.4, 0.6]]) expect(serveDelay(values)).toBe(.5)
  })
})

describe('reception tracking', () => {
  it('keeps the closest passer and gives a conflicting anchor the only nearby free shirt', () => {
    const three = { F: dot(1, 6), L: dot(4, 6), B: dot(4.9, 6) }
    const frames = Array.from({ length: 5 }, () => [
      { x: 4, d: 6, color: [255, 255, 255] }, { x: 6.1, d: 6, color: [0, 0, 0] },
    ])
    const paths = follow({ fp: 's', at: 0, from: 0, step: .1, frames }, three)
    expect(paths.L[4].x).toBe(4)
    expect(paths.B[4].x).toBeCloseTo(6.1)
  })

  it('shifts only uncalibrated windows and reuses aligned cached frames', () => {
    const old = { fp: 's', at: 10, from: 8, step: .1, frames: Array.from({ length: 41 }, () => []) }
    const target = { fp: 's', at: 10, earlyScout: true }
    expect(trackFrom(10)).toBe(8)
    expect(trackAfter()).toBe(2)
    expect(trackFrom(10, true)).toBe(9.5)
    expect(trackAfter(true)).toBe(3.5)
    expect(trackPrefix(old, target)).toHaveLength(26)
    expect(trackPrefix({ ...old, from: 8.04 }, target)).toEqual([])
    expect(trackPrefix(old, { ...target, at: 11 })).toEqual([])
  })
})

describe('reception foot positions', () => {
  const k = { near: true, opBack: false }
  const three = { F: dot(2, 7), L: dot(5, 7), B: { ...dot(4.5, 7), guess: true as const } }
  const frame = [2, 4.5, 7].map(x => ({ x, d: 7, color: x === 4.5 ? [30, 30, 30] : [200, 200, 200] }))
  const track = { fp: 'x', at: 1, from: 1, step: .1, frames: [frame, frame, frame] }

  it('requires two clear observations and respects manual assignments', () => {
    const paths = receptionPaths(track, three, k)
    expect(paths.B[2].x).toBe(7)
    expect(paths.L[2].x).toBe(4.5)
    expect(receptionPaths({ ...track, frames: [frame] }, three, k).B[0].x).toBe(4.5)
    expect(receptionPaths(track, three, k, true).B[2].x).toBe(4.5)
  })

  it('corrects depth towards the camera-far edge of the box without mutating the track', () => {
    expect(receptionPaths(track, three, k).F[2].d).toBeCloseTo(6.85)
    expect(receptionPaths(track, three, { ...k, near: false }).F[2].d).toBeCloseTo(7.35)
    expect(receptionPaths(track, three, k, true).F[2].d).toBe(7)
    expect(frame[0].d).toBe(7)
  })
})

describe('reception recovery after occlusion', () => {
  const player = (x: number, d: number, shade = 50) => ({ x, d, color: [shade, shade, shade] })
  const three = {
    F: { ...dot(2, 7), color: [50, 50, 50] },
    L: { ...dot(5, 7), color: [160, 160, 160] },
    B: { ...dot(7, 7), color: [50, 50, 50] },
  }
  const track = (frames: Person[][]) => ({ fp: 's', at: 0, from: 0, step: 0.1, frames })
  const k = { near: true, opBack: false }

  it('recovers the libero only with two consistent, unique shirt matches', () => {
    const initial = [player(2, 7), player(5, 7, 160), player(7, 7)]
    const moved = [player(2, 7), player(3.5, 7, 160), player(7, 7)]
    const ambiguous = [...moved, player(5, 7, 160)]
    expect(receptionPaths(track([initial, moved, moved]), three, k).L[2].x).toBe(3.5)
    expect(receptionPaths(track([initial, moved, ambiguous]), three, k).L[2].x).toBe(5)
    expect(receptionPaths(track([initial, moved, moved]), three, k, true).L[1].x).toBe(5)
  })

  it('bridges two displaced depth samples but keeps a sustained step', () => {
    const frame = (d: number) => [player(2, d), player(5, 7, 160), player(7, 7)]
    const paths = receptionPaths(track([7, 7, 7.7, 7.7, 7, 7, 7.7, 7.7, 7.7].map(frame)), three, k)
    expect(paths.F[2].d).toBeCloseTo(6.85)
    expect(paths.F[7].d).toBeCloseTo(7.55)
  })

  it('uses stable outside hitters when all positions are guesses and leaves the libero estimated', () => {
    const guess = (x: number) => ({ ...dot(x, 7), guess: true as const })
    const inferred = { F: guess(2), L: guess(5), B: guess(7) }
    const frame = [player(1.5, 6), player(6.5, 6)]
    const paths = receptionPaths(track([frame, frame, frame, frame]), inferred, k)
    expect(paths.F[2].x).toBe(1.5)
    expect(paths.B[2].x).toBe(6.5)
    expect(paths.L[2].d).toBe(7)
  })
})

describe('far-court occlusion', () => {
  const court = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
  const full = (x: number): Dot => ({ ...dot(x, 6), box: [0.4, 0.2, 0.5, 0.4] })
  const hidden: Dot = { ...dot(4.5, 9.4), box: [0.45, 0.18, 0.55, 0.29] }

  it('estimates depth only for a truncated box with enough visible teammates', () => {
    const frame = [full(2), full(7), hidden]
    const depths = estimateDepth(frame, court)
    expect(depths[0]).toBeUndefined()
    expect(depths[2]).toBeGreaterThan(4)
    expect(depths[2]).toBeLessThan(9)
    expect(estimateDepth([full(2), hidden], court)[1]).toBeUndefined()
    expect(hidden.d).toBe(9.4)
  })

  it('uses the estimate only with a distinct shirt and repeat sightings', () => {
    const guess = (x: number) => ({ ...dot(x, 7), guess: true as const })
    const three = { F: guess(2), L: guess(4.5), B: guess(7) }
    const frame = [
      { x: 2, d: 6, color: [50, 50, 50] },
      { x: 7, d: 6, color: [50, 50, 50] },
      { x: 4.5, d: 9.4, color: [160, 160, 160], estimatedDepth: 6.5 },
    ]
    const track = { fp: 's', at: 0, from: 0, step: .1, frames: [frame, frame, frame, frame] }
    const k = { near: false, opBack: false }
    expect(receptionPaths(track, three, k).L[2].d).toBeCloseTo(6.85)
    expect(receptionPaths(track, three, k, true).L[2].d).toBe(7)
    const old = frame.map(({ x, d, color }) => ({ x, d, color }))
    expect(receptionPaths({ ...track, frames: [old, old, old, old] }, three, k).L[2].d).toBe(7)
  })
})

describe('far-court outside hitters', () => {
  const k = { near: false, opBack: false }
  const player = (x: number, d: number, shade = 50) => ({ x, d, color: [shade, shade, shade] })
  const track = (frames: Person[][]) => ({ fp: 's', at: 0, from: 0, step: .1, frames })

  it('recovers the outside moving past a libero only when the alternative persists', () => {
    const F = player(1.5, 7), B = player(4.5, 7), L = player(6.5, 7, 160)
    const three = { F: { ...dot(F.x, F.d), ...F }, B: { ...dot(B.x, B.d), ...B }, L: { ...dot(L.x, L.d), ...L } }
    const crossing = [F, player(5.1, 7), player(4, 7, 160)]
    const next = [F, player(5.9, 6.5), player(4, 7, 160)]
    const frames = [[F, B, L], crossing, next, next]
    const paths = receptionPaths(track(frames), three, k)
    expect(paths.B[2].x).toBeCloseTo(5.9)
    expect(paths.B[2].d).toBeCloseTo(7.1)
    expect(paths.L[2].x).toBeCloseTo(4)
  })

  it('uses a short box only after a confirmed outside and consecutive sightings', () => {
    const guess = (x: number) => ({ ...dot(x, 7), guess: true as const })
    const three = { F: guess(2), L: guess(4.5), B: guess(7) }
    const clear = [player(1.5, 6), player(7, 6)]
    const hidden = [{ ...player(2, 9.5, 75), estimatedDepth: 7.5 }, player(7, 6)]
    const frames = [clear, clear, clear, clear, hidden, hidden]
    expect(receptionPaths(track(frames), three, k).F[5].x).toBe(2)
    expect(receptionPaths(track(frames.slice(0, 5)), three, k).F[4].x).toBe(1.5)
    expect(receptionPaths(track(frames), three, k, true).F[5].x).toBe(2)
    const ambiguous = [...hidden, { ...player(1.8, 9.3), estimatedDepth: 7 }]
    expect(receptionPaths(track([...frames.slice(0, 5), ambiguous]), three, k).F[5].x).toBe(1.5)
  })
})

describe('far-court OH recovery', () => {
  const player = (x: number, d: number, shade = 50) => ({ x, d, color: [shade, shade, shade] })
  const track = (frames: Person[][]) => ({ fp: 's', at: 0, from: 0, step: .1, frames })
  const k = { near: false, opBack: false }
  const seed = (p: Person) => ({ ...dot(p.x, p.d), ...p })

  it('replaces the wrong shirt only when the other outside identifies a unique stable candidate', () => {
    const front = player(2, 7), back = player(6, 9), libero = player(4, 8, 150)
    const wrong = player(3.5, 9, 230)
    const three = { F: seed(wrong), B: seed(back), L: seed(libero) }
    const frame = [wrong, back, libero, front]
    const ambiguous = [...frame, player(8, 7)]
    expect(receptionPaths(track([frame, frame]), three, k).F[0].x).toBe(2)
    expect(receptionPaths(track([ambiguous, ambiguous]), three, k).F[0].x).toBe(3.5)
    expect(receptionPaths(track([frame, frame]), three, k, true).F[0].x).toBe(3.5)
    expect(receptionPaths(track([]), three, k).F).toEqual([])
  })

  it('bridges a short occlusion only with two consistent detections', () => {
    const F = player(2, 5), B = player(6, 7), L = player(4, 7, 150)
    const three = { F: seed(F), B: seed(B), L: seed(L) }
    const before = [F, B, L]
    const other = [player(3.08, 4.86), B, L]
    const hidden = [...other, { ...player(2.1, 9.5, 200), estimatedDepth: 6 }]
    const frames = [before, before, before, other, hidden, hidden]
    expect(receptionPaths(track(frames), three, k).F[3].x).toBeCloseTo(2.05, 2)
    expect(receptionPaths(track(frames.slice(0, 5)), three, k).F[3].x).toBe(3.08)
  })

  it('identifies a tall merged box only with a visible reference at receiving depth', () => {
    const court = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
    const merged: Dot = { ...dot(2, 2.5), box: [0.45, 0.14, 0.55, 0.42] }
    const normal: Dot = { ...dot(5, 6), box: [0.42, 0.16, 0.52, 0.34] }
    expect(overlapDepths([merged], court)[0]).toBeUndefined()
    expect(overlapDepths([merged, normal], court)[0]).toBeGreaterThan(5)
    expect(overlapDepths([merged, normal], court)[1]).toBeUndefined()
  })
})
