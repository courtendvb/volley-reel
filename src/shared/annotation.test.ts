import { describe, expect, it } from 'vitest'
import { asOneObject, sameChange, cleanHeadline, applyStyle, styleMany, drawAnnotation, freshIds, hitTest, normalizeBox, pasteCopies, restack, shiftTimes, zoomAbout, translate, visibleAt, type Annotation } from './annotation'

// Enough of a 2D context for hit testing: text width = 0.5 * font px per character.
const fake = { font: '', measureText: (t: string) => ({ width: t.length * 0.5 * parseFloat(/(\d+(\.\d+)?)px/.exec(fake.font)![1]) }) }
const ctx = fake as unknown as CanvasRenderingContext2D

const arrow: Annotation = { id: 'a', kind: 'arrow', color: '#FFF', x1: 0.1, y1: 0.1, x2: 0.5, y2: 0.5, width: 6 }
const rect: Annotation = { id: 'r', kind: 'rect', color: '#FFF', x: 0.6, y: 0.6, w: 0.2, h: 0.2, width: 6 }
const text: Annotation = { id: 't', kind: 'text', color: '#FFF', x: 0.1, y: 0.8, text: 'Watch', size: 36 }

describe('visibility', () => {
  const clip = { in: 100, out: 110 }
  it('defaults to the whole clip', () => {
    expect(visibleAt(arrow, 100, clip)).toBe(true)
    expect(visibleAt(arrow, 110, clip)).toBe(true)
    expect(visibleAt(arrow, 110.5, clip)).toBe(false)
  })
  it('honours absolute show/hide times', () => {
    const a = { ...arrow, showFrom: 103, showTo: 105 }
    expect([102.9, 103, 104, 105, 105.1].map(t => visibleAt(a, t, clip))).toEqual([false, true, true, true, false])
  })
})

describe('editing', () => {
  it('moves every kind by the same offset', () => {
    expect(translate(arrow, 0.1, 0)).toMatchObject({ x1: 0.2, x2: 0.6 })
    expect(translate(rect, 0, -0.1)).toMatchObject({ x: 0.6, y: 0.5 })
    const f: Annotation = { id: 'f', kind: 'freehand', color: '#FFF', width: 3, points: [[0, 0], [0.1, 0.1]] }
    expect((translate(f, 0.5, 0.5) as { points: number[][] }).points).toEqual([[0.5, 0.5], [0.6, 0.6]])
  })

  it('stores boxes drawn up-left with positive size', () => {
    expect(normalizeBox({ x: 0.5, y: 0.5, w: -0.2, h: -0.1 })).toEqual({ x: 0.3, y: 0.4, w: 0.2, h: 0.1 })
  })

  it('applies size to text and width to shapes', () => {
    expect(applyStyle(text, { color: '#EF4444', width: 10, size: 52 })).toMatchObject({ color: '#EF4444', size: 52 })
    expect(applyStyle(rect, { width: 10, size: 52 })).toMatchObject({ width: 10 })
  })
})

describe('hit testing', () => {
  const list = [arrow, rect, text]
  it('finds shapes near the point, topmost first', () => {
    expect(hitTest(ctx, list, 0.3, 0.3, 1280, 720)?.id).toBe('a') // on the arrow line
    expect(hitTest(ctx, list, 0.3, 0.2, 1280, 720)).toBeNull() // off the line
    expect(hitTest(ctx, list, 0.7, 0.7, 1280, 720)?.id).toBe('r')
    expect(hitTest(ctx, list.map(a => (a.id === 'r' ? { ...a, locked: true } : a)), 0.7, 0.7, 1280, 720)?.id).not.toBe('r') // a locked one is clicked through
    expect(hitTest(ctx, list, 0.15, 0.82, 1280, 720)?.id).toBe('t')
  })
})

describe('saving', () => {
  it('rounds coordinates to 4 places', async () => {
    const { roundCoords } = await import('./annotation')
    expect(roundCoords({ ...rect, x: 0.6499999999999998, w: 0.20000000000000007 })).toMatchObject({ x: 0.65, w: 0.2 })
  })
})

describe('copy and paste', () => {
  const g1: Annotation = { ...rect, id: 'g1', groupId: 'G', showFrom: 12, showTo: 14 }
  const g2: Annotation = { ...arrow, id: 'g2', groupId: 'G' }
  it('gives new ids and one new group id per group', () => {
    let n = 0
    const out = freshIds([g1, g2, text], () => `n${++n}`)
    expect(out.map(a => a.id)).toEqual(['n2', 'n3', 'n4'])
    expect(out[0].groupId).toBe('n1')
    expect(out[1].groupId).toBe('n1')
    expect(out[2].groupId).toBeUndefined()
  })
  it('moves times, or drops them for a title card', () => {
    expect(shiftTimes(g1, -10)).toMatchObject({ showFrom: 2, showTo: 4 })
    expect(shiftTimes(g1, null).showFrom).toBeUndefined()
  })
  it('steps off the originals, stays in place elsewhere', () => {
    const copy = freshIds([g1])
    expect(pasteCopies(copy, [])[0]).toMatchObject({ x: 0.6, y: 0.6 })
    const moved = pasteCopies(copy, [g1])[0] as unknown as { x: number }
    expect(moved.x).toBeCloseTo(0.62)
    const twice = pasteCopies(copy, [g1, moved as unknown as Annotation])[0] as unknown as { x: number }
    expect(twice.x).toBeCloseTo(0.64)
  })
})

describe('drawAnnotation', () => {
  // Records ellipse() radii and, like the browser, throws on a negative one.
  const canvas = () => {
    const calls: string[] = [], radii: number[][] = []
    const rec = (name: string) => () => { calls.push(name) }
    const c = {
      globalAlpha: 1, save: rec('save'), restore: rec('restore'), beginPath: rec('beginPath'), fill: rec('fill'), stroke: rec('stroke'), setLineDash: rec('setLineDash'),
      ellipse: (_x: number, _y: number, rx: number, ry: number) => {
        if (rx < 0 || ry < 0) throw new DOMException('negative radius', 'IndexSizeError')
        radii.push([rx, ry])
      },
      rect: () => { throw new Error('broken') },
    }
    return { ctx: c as unknown as CanvasRenderingContext2D, calls, radii }
  }

  it('draws a circle dragged up and to the left (negative size) without throwing', () => {
    const { ctx, radii } = canvas()
    drawAnnotation(ctx, { id: 'c', kind: 'circle', color: '#F00', x: 0.5, y: 0.5, w: -0.2, h: -0.1, width: 4 }, 1000, 500)
    expect(radii).toEqual([[100, 25]])
  })

  it('skips an object it cannot draw and leaves the canvas state balanced', () => {
    const { ctx, calls } = canvas()
    expect(() => drawAnnotation(ctx, rect, 100, 100)).not.toThrow()
    expect(calls.filter(c => c === 'save').length).toBe(calls.filter(c => c === 'restore').length)
  })
})

describe('cleanHeadline', () => {
  it('keeps what is usable and drops the rest', () => {
    expect(cleanHeadline({ font: 'Yu Gothic UI', size: 60, color: '#ff0000', bold: false, outline: true, box: 'red' })).toEqual({ font: 'Yu Gothic UI', size: 60, color: '#ff0000', bold: false, outline: true })
    expect(cleanHeadline({ font: 'x"; color: red', size: 500 })).toBeUndefined()
    expect(cleanHeadline(undefined)).toBeUndefined()
  })
})

describe('style on several objects', () => {
  const list: Annotation[] = [
    { id: 'r', kind: 'rect', color: '#FF0000', width: 4, x: 0, y: 0, w: 0.1, h: 0.1 },
    { id: 'a', kind: 'arrow', color: '#FF0000', width: 4, x1: 0, y1: 0, x2: 0.1, y2: 0.1 },
    { id: 't', kind: 'text', color: '#FFFFFF', x: 0, y: 0, text: 'x', size: 30 },
    { id: 'o', kind: 'circle', color: '#FF0000', width: 4, x: 0, y: 0, w: 0.1, h: 0.1 },
  ]
  it('fills the fillable ones picked, and leaves the rest', () => {
    const out = styleMany(list, ['r', 'a', 't'], { fill: '#00FF00', fillOpacity: 0.5 })
    expect(out[0]).toMatchObject({ fill: '#00FF00', fillOpacity: 0.5 })
    expect(out[1]).not.toHaveProperty('fill')
    expect(out[2]).not.toHaveProperty('fill')
    expect(out[3]).not.toHaveProperty('fill') // not picked
  })
  it('sets the line opacity on lines, and a line colour leaves text alone', () => {
    const out = styleMany(list, ['r', 'a', 't'], { color: '#0000FF', lineOpacity: 0.4 }, a => a.kind !== 'text')
    expect(out[0]).toMatchObject({ color: '#0000FF', lineOpacity: 0.4 })
    expect(out[1]).toMatchObject({ color: '#0000FF', lineOpacity: 0.4 })
    expect(out[2]).toMatchObject({ color: '#FFFFFF' })
    expect(applyStyle(list[2], { lineOpacity: 0.4 })).not.toHaveProperty('lineOpacity')
  })
})

describe('a text font from the format panel', () => {
  it('sets a font on texts, and takes it off again', () => {
    const tx: Annotation = { id: 't', kind: 'text', color: '#000000', x: 0, y: 0, text: '7', size: 16 }
    const set = applyStyle(tx, { font: 'Bahnschrift' })
    expect(set.kind === 'text' && set.font).toBe('Bahnschrift')
    expect('font' in applyStyle(set, { font: null })).toBe(false)
    expect(applyStyle(set, { size: 20 })).toMatchObject({ font: 'Bahnschrift', size: 20 })
  })
})

describe('zone paint as one object', () => {
  const cell = (i: number, g?: string): Annotation => ({ id: `z${i}`, kind: 'polygon', color: '#EF4444', width: 0, points: [[0, 0], [1, 0], [1, 1]], fill: '#EF4444', fillOpacity: 0.5, cell: { row: i, col: 0, div: 9 }, ...(g ? { groupId: g } : {}) })
  const arrow: Annotation = { id: 'a', kind: 'arrow', color: '#FFFFFF', x1: 0, y1: 0, x2: 1, y2: 1, width: 4, groupId: 'g' }
  const list = [cell(0, 'g'), cell(1, 'g'), cell(2, 'g'), arrow, cell(3, 'other')]
  it('takes in every painted cell of its group, and nothing else', () => {
    expect(asOneObject(list, 'z1')).toEqual(['z0', 'z1', 'z2'])
    expect(asOneObject(list, 'a')).toEqual(['a']) // a grouped object that isn't zone paint stays itself
    expect(asOneObject([cell(5)], 'z5')).toEqual(['z5'])
  })
  it('makes the same change on the others, keeping their own shape', () => {
    const before = list[0], after = { ...before, fadeIn: 0.5, showFrom: 3, fill: '#3B82F6', points: [[9, 9], [8, 8], [7, 7]] } as Annotation
    const other = sameChange(before, after, list[1]) as Extract<Annotation, { kind: 'polygon' }>
    expect(other).toMatchObject({ fadeIn: 0.5, showFrom: 3, fill: '#3B82F6', cell: { row: 1 } })
    expect(other.points).toEqual(list[1].kind === 'polygon' ? list[1].points : null)
    const { fadeIn: _f, ...cleared } = { ...list[1], fadeIn: 1 } as Annotation & { fadeIn?: number }
    expect(sameChange({ ...before, fadeIn: 1 } as Annotation, before, { ...list[1], fadeIn: 1 } as Annotation)).toEqual(cleared)
  })
})

describe('restack', () => {
  const box = (id: string, locked = false) => ({ id, kind: 'rect', color: '#000', width: 1, x: 0, y: 0, w: 0.1, h: 0.1, ...(locked ? { locked } : {}) }) as Annotation
  const ids = (l: Annotation[]) => l.map(a => a.id).join('')
  const l = [box('a'), box('b'), box('c'), box('d')]
  it('brings to the front or sends to the back, keeping their own order', () => {
    expect(ids(restack(l, ['a', 'c'], 'front'))).toBe('bdac')
    expect(ids(restack(l, ['b', 'd'], 'back'))).toBe('bdac')
  })
  it('steps one object forward or backward', () => {
    expect(ids(restack(l, ['a'], 'forward'))).toBe('bacd')
    expect(ids(restack(l, ['d'], 'forward'))).toBe('abcd')
    expect(ids(restack(l, ['c', 'd'], 'backward'))).toBe('acdb')
  })
  it('keeps a slide\'s background behind', () => {
    const s = [box('Z', true), ...l]
    expect(ids(restack(s, ['c'], 'back'))).toBe('Zcabd')
    expect(ids(restack(s, ['a'], 'backward'))).toBe('Zabcd')
  })
})

describe('zoomAbout', () => {
  it('grows an object about the middle, its line and text too, and back again', () => {
    const r = { id: 'r', kind: 'rect', color: '#000', width: 4, x: 0.5, y: 0.25, w: 0.1, h: 0.2 } as Annotation
    expect(zoomAbout(r, 2)).toMatchObject({ x: 0.5, y: 0, w: 0.2, h: 0.4, width: 8 })
    const tx = { id: 't', kind: 'text', color: '#000', x: 0.7, y: 0.5, text: 'a', size: 30 } as Annotation
    expect(zoomAbout(tx, 1.5)).toMatchObject({ x: expect.closeTo(0.8, 9), size: 45 })
    const back = zoomAbout(zoomAbout(r, 1.7), 1 / 1.7)
    expect(back.kind === 'rect' && [back.x, back.y, back.w, back.width]).toEqual([expect.closeTo(0.5, 9), expect.closeTo(0.25, 9), expect.closeTo(0.1, 9), expect.closeTo(4, 9)])
  })
})
