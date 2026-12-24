import { describe, expect, it } from 'vitest'
import { discHandles, discOutline, discShapes, dragDisc, reshapeDisc, syncDiscSides } from './disc'
import { asOneObject, discPair, pickedAs, restack, ungroup, type Annotation } from './annotation'
import { mix } from './overlayDraw'
import type { CourtFit } from './court'

// The fitted court of a real video (0..1 of the picture).
const corners: CourtFit['corners'] = [{ x: 0.2377, y: 0.4845 }, { x: 0.7731, y: 0.4925 }, { x: 0.1017, y: 0.9179 }, { x: 0.904, y: 0.9179 }]
const box = (ps: [number, number][]) => ({ top: Math.min(...ps.map(p => p[1])), bottom: Math.max(...ps.map(p => p[1])), left: Math.min(...ps.map(p => p[0])), right: Math.max(...ps.map(p => p[0])) })

describe('a disc on the court', () => {
  it('lies flat as an ellipse in perspective without thickness', () => {
    const o = discOutline(corners, { u: 0.5, v: 0.75, r: 1, z: 0 })
    expect(o.top).toEqual(o.side)
    const b = box(o.top)
    expect(b.right - b.left).toBeGreaterThan(b.bottom - b.top) // wider than deep, seen from the stands
  })
  it('stands up with a thickness: the top higher in the picture, the side reaching down to the floor', () => {
    const flat = box(discOutline(corners, { u: 0.5, v: 0.75, r: 1, z: 0 }).top)
    const o = discOutline(corners, { u: 0.5, v: 0.75, r: 1, z: 1 })
    const top = box(o.top), side = box(o.side)
    expect(top.top).toBeLessThan(flat.top - 0.02)
    expect(side.bottom).toBeCloseTo(flat.bottom, 3)
    expect(side.top).toBeCloseTo(top.top, 3)
  })
  it('makes a side and a top in one group, and changes its thickness later', () => {
    const shapes = discShapes(corners, { u: 0.5, v: 0.75, r: 1, z: 0.3 }, { color: '#FFFFFF', fill: '#EF4444', fillOpacity: 0.8, width: 2 }, { side: 's', top: 't', group: 'g' })
    expect(shapes.map(a => a.kind === 'polygon' && a.disc?.part)).toEqual(['side', 'top'])
    expect(shapes.every(a => a.groupId === 'g')).toBe(true)
    const thick = reshapeDisc(shapes, 't', corners, { z: 1.5 })
    const topOf = (a: (typeof thick)[number]) => (a.kind === 'polygon' ? box(a.points).top : 0)
    expect(topOf(thick[1])).toBeLessThan(topOf(shapes[1]))
    expect(thick[1].kind === 'polygon' && thick[1].disc).toMatchObject({ z: 1.5, part: 'top' })
  })
})

describe('a disc\'s side', () => {
  it('follows its top\'s colour in a darker shade', () => {
    const [side, top] = discShapes(corners, { u: 0.5, v: 0.75, r: 1, z: 0.3 }, { color: '#FFFFFF', fill: '#EF4444', fillOpacity: 0.8, width: 2 }, { side: 's', top: 't', group: 'g' })
    const recoloured = top.kind === 'polygon' ? { ...top, fill: '#3B82F6', fillOpacity: 0.5 } : top
    const [s2] = syncDiscSides([side, recoloured])
    expect(s2).toMatchObject({ fill: mix('#3B82F6', '#000000', 0.35), fillOpacity: 0.5, color: '#FFFFFF', width: 2 })
  })
  it('takes the outline round the whole solid', () => {
    const [side, top] = discShapes(corners, { u: 0.5, v: 0.75, r: 1, z: 0.2 }, { color: '#111111', fill: '#EF4444', fillOpacity: 1, width: 3 }, { side: 's', top: 't', group: 'g' })
    expect(side).toMatchObject({ color: '#111111', width: 3 })
    const none = syncDiscSides([side, top.kind === 'polygon' ? { ...top, width: 0 } : top])[0]
    expect(none).toMatchObject({ width: 0 })
  })
})

describe('a moved disc', () => {
  it('keeps its new place when its thickness changes', () => {
    const shapes = discShapes(corners, { u: 0.5, v: 0.75, r: 1, z: 0.3 }, { color: '#FFFFFF', fill: '#EF4444', fillOpacity: 1, width: 2 }, { side: 's', top: 't', group: 'g' })
    const moved = shapes.map(a => (a.kind === 'polygon' ? { ...a, points: a.points.map(([x, y]) => [x + 0.1, y] as [number, number]) } : a))
    const out = reshapeDisc(moved, 's', corners, { z: 0.6 })
    const d = out[1].kind === 'polygon' ? out[1].disc! : null
    expect(d!.u).toBeGreaterThan(0.6) // moved right across the court
    expect(d!.v).toBeCloseTo(0.75, 1)
    const cx = (a: (typeof out)[number]) => (a.kind === 'polygon' ? a.points.reduce((s, p) => s + p[0], 0) / a.points.length : 0)
    expect(Math.abs(cx(out[1]) - cx(moved[1]))).toBeLessThan(0.02) // still where it was dragged
    // left alone, it stays put
    const same = reshapeDisc(shapes, 't', corners, { z: 0.6 })
    expect(same[1].kind === 'polygon' && same[1].disc).toMatchObject({ u: 0.5, v: 0.75 })
  })
})

describe('a cylinder as one object', () => {
  const look = { color: '#FFFFFF', fill: '#EF4444', fillOpacity: 1, width: 2 }
  const make = (n: string, u: number, group = `g${n}`) => discShapes(corners, { u, v: 0.75, r: 1, z: 0.5 }, look, { side: `s${n}`, top: `t${n}`, group })
  const disc = (list: Annotation[], id: string) => { const a = list.find(x => x.id === id); return a?.kind === 'polygon' ? a.disc! : null }
  const ids = (list: Annotation[]) => list.map(a => a.id)

  it('is picked, and changed, whole from either part', () => {
    const list = make('1', 0.5)
    expect(pickedAs(list, 's1')).toBe('t1')
    expect(asOneObject(list, 't1')).toEqual(['s1', 't1'])
    expect(pickedAs([list[0]], 's1')).toBe('s1') // its top is gone: just a shape
  })
  it('has radius handles and one for its thickness, on the rim of its top', () => {
    const h = discHandles(make('1', 0.5), 's1', corners)!
    expect(h.filter(x => x.id[0] === 'r')).toHaveLength(3)
    const z = h.filter(x => x.id[0] === 'z')
    expect(z).toHaveLength(1)
    expect(z[0].y).toBe(Math.min(...h.map(x => x.y)))
  })
  it('keeps its size when a handle is only picked up', () => {
    const list = make('1', 0.5)
    for (const h of discHandles(list, 't1', corners)!) expect(disc(dragDisc(list, 't1', h.id, h.x, h.y, corners), 't1')).toMatchObject({ u: 0.5, v: 0.75, r: 1, z: 0.5 })
  })
  it('grows from its centre, both parts together', () => {
    const list = make('1', 0.5), bigger = discOutline(corners, { u: 0.5, v: 0.75, r: 2, z: 0.5 })
    const out = dragDisc(list, 't1', 'r0', bigger.top[0][0], bigger.top[0][1], corners)
    for (const id of ['s1', 't1']) expect(disc(out, id)).toMatchObject({ u: 0.5, v: 0.75, r: 2, z: 0.5 })
    expect(out.map(a => a.kind === 'polygon' && a.points)).toEqual([bigger.side, bigger.top])
  })
  it('gets thicker as its blue handle is pulled up', () => {
    const list = make('1', 0.5), z = discHandles(list, 't1', corners)!.find(h => h.id[0] === 'z')!
    const i = Number(z.id.slice(1)), taller = discOutline(corners, { u: 0.5, v: 0.75, r: 1, z: 2 }).top[i]
    expect(disc(dragDisc(list, 't1', z.id, taller[0], taller[1], corners), 's1')).toMatchObject({ r: 1, z: 2 })
    expect(disc(dragDisc(list, 't1', z.id, z.x, 1, corners), 's1')).toMatchObject({ r: 1, z: 0 })
  })
  it('is stretched whole where there is no court', () => {
    const list = make('1', 0.5), se = discHandles(list, 't1', null)!.find(h => h.id === 'se')!
    const out = dragDisc(list, 't1', 'se', se.x + 0.1, se.y + 0.1, null)
    const right = (a: Annotation) => (a.kind === 'polygon' ? box(a.points).right : 0)
    expect(right(out[0])).toBeCloseTo(se.x + 0.1, 5)
    expect(right(out[1])).toBeGreaterThan(right(list[1]) + 0.05)
  })
  it('is as large as it is seen where it is moved to', () => {
    const list = make('1', 0.5), wide = (a: Annotation) => (a.kind === 'polygon' ? box(a.points).right - box(a.points).left : 0)
    const moved = list.map(a => (a.kind === 'polygon' ? { ...a, points: a.points.map(([x, y]) => [x, y - 0.2] as [number, number]) } : a))
    const out = reshapeDisc(moved, 't1', corners, {})
    expect(wide(out[1])).toBeLessThan(wide(list[1]) * 0.95) // further from the camera
    // Dragged above the horizon there is no floor to stand on: it stays where it was put.
    const off = list.map(a => (a.kind === 'polygon' ? { ...a, points: a.points.map(([x, y]) => [x, y - 5] as [number, number]) } : a))
    expect(reshapeDisc(off, 't1', corners, {})).toEqual(off)
  })
  it('keeps to itself in a group with another one', () => {
    const list = [...make('1', 0.3, 'g'), ...make('2', 0.7, 'g')]
    const out = reshapeDisc(list, 't2', corners, { r: 2 })
    expect(out.slice(0, 2)).toEqual(list.slice(0, 2))
    expect(disc(out, 's2')).toMatchObject({ u: 0.7, r: 2 })
    const apart = ungroup(list, 'g')
    expect(discPair(apart, 's1')?.top.id).toBe('t1')
    expect(discPair(apart, 's2')?.top.id).toBe('t2')
    expect(apart[0].groupId).not.toBe(apart[2].groupId)
  })
  it('steps past another one whole', () => {
    const list = [...make('1', 0.3), ...make('2', 0.7)]
    expect(ids(restack(list, ['s1', 't1'], 'forward'))).toEqual(['s2', 't2', 's1', 't1'])
    expect(ids(restack(list, ['s2', 't2'], 'backward'))).toEqual(['s2', 't2', 's1', 't1'])
  })
})
