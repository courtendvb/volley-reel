import type { PointsAnnotation } from './annotation'
import { outlineOf } from './annotation'
import { describe, expect, it } from 'vitest'
import { applyStyle, arrowPath, bounds, cubicAt, fadeAlpha, hitTest, pointInPolygon, roundCoords, subCubic, translate, type Annotation } from './annotation'
import { figurePoints, setPose, axisLock, snapTime, snapToNeighbors, cropHandle, fullRect, panCrop, zoomCrop, dragHandle, handlesOf, removeVertex, resizeBox, setClosed, setCurved, simplify, simplifyPoints, toPolygon, trianglePoints } from './annotationEdit'

const rect: Annotation = { id: 'r', kind: 'rect', color: '#FFF', x: 0.2, y: 0.2, w: 0.4, h: 0.2, width: 6 }
const poly: Annotation = { id: 'p', kind: 'polygon', color: '#FFF', width: 4, points: [[0.1, 0.1], [0.5, 0.1], [0.3, 0.5]] }
const line: Annotation = { id: 'l', kind: 'polyline', color: '#FFF', width: 4, points: [[0.1, 0.8], [0.5, 0.8]] }
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

describe('handles', () => {
  it('gives arrows two ends, boxes eight, and point shapes vertices plus midpoints', () => {
    expect(handlesOf({ id: 'a', kind: 'arrow', color: '#FFF', x1: 0, y1: 0, x2: 1, y2: 1, width: 3 }).map(h => h.id)).toEqual(['p1', 'p2'])
    expect(handlesOf(rect)).toHaveLength(8)
    expect(handlesOf(poly, true).map(h => h.id)).toEqual(['bend', 'v0', 'v1', 'v2', 'm0', 'm1', 'm2']) // closed: 3 midpoints
    expect(handlesOf(line, true).map(h => h.id)).toEqual(['v0', 'v1', 'm0'])
    expect(handlesOf(poly).map(h => h.id)).toEqual(['bend', 'nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) // not editing points
  })

  it('resizes a point shape as a box, scaling every point', () => {
    const r = dragHandle(poly, 'e', 0.9, 0.3).a as { points: number[][] }
    expect(r.points.map(p => +p[0].toFixed(6))).toEqual([0.1, 0.9, 0.5])
  })

  it('makes triangles and turns boxes into polygons', () => {
    expect(trianglePoints([0.4, 0.6], [0.2, 0.2])).toEqual([[0.30000000000000004, 0.2], [0.4, 0.6], [0.2, 0.6]])
    const p = toPolygon({ ...rect, fill: '#000' } as Annotation)
    expect(p).toMatchObject({ kind: 'polygon', fill: '#000', width: 6 })
    expect((p as { points: unknown[] }).points).toHaveLength(4)
    expect((toPolygon({ ...rect, kind: 'circle' } as Annotation) as { points: unknown[] }).points).toHaveLength(16)
  })
})

describe('resizing boxes', () => {
  it('moves one edge or corner', () => {
    expect(resizeBox(rect as never, 'e', 0.8, 0.5, false)).toMatchObject({ x: 0.2, w: 0.6000000000000001 })
    const r = resizeBox(rect as never, 'nw', 0.1, 0.1, false)
    expect([r.x, r.y].every((v, i) => near(v, [0.1, 0.1][i]))).toBe(true)
    expect(near(r.w, 0.5) && near(r.h, 0.3)).toBe(true)
  })

  it('flips when dragged past the opposite side and stays positive', () => {
    const r = resizeBox(rect as never, 'e', 0.1, 0, false)
    expect(near(r.x, 0.1) && near(r.w, 0.1)).toBe(true)
  })

  it('keeps the aspect ratio on a corner with Shift', () => {
    const r = resizeBox(rect as never, 'se', 1.0, 0.25, true) // width grows to 0.8 → height follows to 0.4
    expect(near(r.w / r.h, 2)).toBe(true)
  })
})

describe('editing points', () => {
  it('lines a dragged vertex up with a neighbor while Shift is held', () => {
    // poly: (0.1,0.1) (0.5,0.1) (0.3,0.5). Dragging v2 near x 0.5: it takes the neighbor's x (upright edge).
    expect(snapToNeighbors(poly, 'v2', 0.48, 0.6, 1000, 1000)).toEqual([0.5, 0.6])
    // Close to both: both snap.
    expect(snapToNeighbors(poly, 'v2', 0.505, 0.105, 1000, 1000)).toEqual([0.5, 0.1])
    // An arrow end levels with the other end.
    const ar: Annotation = { id: 'a', kind: 'arrow', color: '#FFF', x1: 0.1, y1: 0.5, x2: 0.6, y2: 0.55, width: 3 }
    expect(snapToNeighbors(ar, 'p2', 0.6, 0.55, 1000, 1000)).toEqual([0.6, 0.5])
  })

  it('sticks a dragged show / hide time to the nearest time within reach', () => {
    expect(snapTime(10.08, [10, 10.1, 12], 0.15)).toEqual({ t: 10.1, snapped: 10.1 })
    expect(snapTime(11, [10, 12], 0.15)).toEqual({ t: 11, snapped: null })
  })

  it('drags a vertex', () => {
    const r = dragHandle(poly, 'v2', 0.3, 0.7)
    expect((r.a as { points: number[][] }).points[2]).toEqual([0.3, 0.7])
  })

  it('inserts a vertex by dragging a midpoint and keeps dragging the new one', () => {
    const r = dragHandle(line, 'm0', 0.3, 0.6)
    expect((r.a as { points: number[][] }).points).toEqual([[0.1, 0.8], [0.3, 0.6], [0.5, 0.8]])
    expect(r.id).toBe('v1')
  })

  it('deletes a vertex but keeps the minimum for the shape', () => {
    expect((removeVertex(poly, 0) as { points: unknown[] }).points).toHaveLength(3) // polygon needs 3
    const four = dragHandle(poly, 'm0', 0.3, 0).a
    expect((removeVertex(four, 1) as { points: unknown[] }).points).toHaveLength(3)
    expect(removeVertex(line, 0)).toBe(line)
  })

  it('simplifies a freehand stroke so its points can be edited', () => {
    const pts: [number, number][] = Array.from({ length: 200 }, (_, i) => [i / 199, 0.5 + (i % 2 ? 0.0001 : 0)])
    expect(simplifyPoints(pts, 2, 1280, 720)).toHaveLength(2) // a jittery straight line
    const free: Annotation = { id: 'f', kind: 'freehand', color: '#FFF', width: 3, points: pts }
    expect(handlesOf(free, true)).toHaveLength(0) // too many points to edit
    expect(handlesOf(simplify(free, 2, 1280, 720), true).length).toBeGreaterThan(0)
  })

  it('closes and opens a path', () => {
    expect(setClosed(line, true)).toBe(line) // needs 3 points
    const three = dragHandle(line, 'm0', 0.3, 0.6).a
    expect(setClosed(three, true).kind).toBe('polygon')
    expect(setClosed({ ...poly, fill: '#000' } as Annotation, false)).not.toHaveProperty('fill')
  })
})

describe('cropping pictures', () => {
  const img = { id: 'i', kind: 'image', color: '#FFF', x: 0.2, y: 0.2, w: 0.4, h: 0.4, assetId: 'a.png' } as Extract<Annotation, { kind: 'image' }>
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

  it('narrows the frame by a handle and keeps the picture in place', () => {
    const c = cropHandle(img, fullRect(img), 'e', 0.4, 0.3)
    expect(near(c.w, 0.2) && near(c.crop!.w, 0.5) && near(c.crop!.x, 0)).toBe(true)
    const f0 = fullRect(img), f1 = fullRect(c)
    expect(near(f0.x, f1.x) && near(f0.y, f1.y) && near(f0.w, f1.w) && near(f0.h, f1.h)).toBe(true)
  })

  it('zooms the picture around the frame center and pans it under the frame', () => {
    const z = zoomCrop(img, 2)
    expect(near(z.crop!.w, 0.5) && near(z.crop!.x, 0.25)).toBe(true)
    expect(zoomCrop(img, 0.5)).not.toHaveProperty('crop') // never smaller than the frame
    const p = panCrop(z, fullRect(z), 1, 0) // too far right: stops with the picture's left edge at the frame's
    expect(near(p.crop!.x, 0)).toBe(true)
  })
})

describe('formats and polygons', () => {
  it('applies fill only to fillable shapes, heads only to arrows, box only to text', () => {
    expect(applyStyle(rect, { fill: '#123456', fillOpacity: 0.4, dash: 'dash' })).toMatchObject({ fill: '#123456', fillOpacity: 0.4, dash: 'dash' })
    expect(applyStyle(line, { fill: '#123456' })).not.toHaveProperty('fill')
    expect(applyStyle({ id: 'a', kind: 'arrow', color: '#FFF', x1: 0, y1: 0, x2: 1, y2: 1, width: 3 }, { heads: 'both' })).toMatchObject({ heads: 'both' })
    const text: Annotation = { id: 't', kind: 'text', color: '#FFF', x: 0.1, y: 0.1, text: 'x', size: 36 }
    expect(applyStyle(text, { bold: false, box: { fill: '#000', fillOpacity: 0.5, stroke: null, strokeWidth: 2, padding: 8 } })).toMatchObject({ bold: false, box: { fillOpacity: 0.5 } })
  })

  it('centers a text on its x when asked', () => {
    const ctx = { font: '', measureText: () => ({ width: 128 }) } as unknown as CanvasRenderingContext2D
    const text: Annotation = { id: 't', kind: 'text', color: '#FFF', x: 0.5, y: 0.1, text: 'x', size: 36, align: 'center' }
    expect(bounds(ctx, text, 1280, 720).x).toBeCloseTo(0.45)
  })

  it('fades an object in and out at its own show window', () => {
    const a: Annotation = { ...rect, showFrom: 10, showTo: 20, fadeIn: 2, fadeOut: 1 } as Annotation
    const clip = { in: 5, out: 25 }
    expect(fadeAlpha(a, 11, clip)).toBeCloseTo(0.5)
    expect(fadeAlpha(a, 15, clip)).toBe(1)
    expect(fadeAlpha(a, 19.5, clip)).toBeCloseTo(0.5)
    expect(fadeAlpha({ ...rect, fadeIn: 1 } as Annotation, 5.5, clip)).toBeCloseTo(0.5) // no show time: the clip's IN
  })

  it('measures text of several lines', () => {
    const ctx = { font: '', measureText: (t: string) => ({ width: t.length * 10 }) } as unknown as CanvasRenderingContext2D
    const text: Annotation = { id: 't', kind: 'text', color: '#FFF', x: 0.1, y: 0.1, text: 'ab\nabcd', size: 36 }
    const b = bounds(ctx, text, 1280, 720)
    expect(b.w).toBeCloseTo(40 / 1280)
    expect(b.h).toBeCloseTo((36 * 1.2 * 2) / 720)
  })

  it('moves and rounds point shapes', () => {
    expect((translate(poly, 0.1, 0) as { points: number[][] }).points[0]).toEqual([0.2, 0.1])
    expect((roundCoords({ ...line, points: [[0.123456789, 0.5]] } as Annotation) as { points: number[][] }).points[0]).toEqual([0.1235, 0.5])
  })

  it('hits a filled polygon inside, an unfilled one only on its edges', () => {
    const ctx = { font: '', measureText: () => ({ width: 10 }) } as unknown as CanvasRenderingContext2D
    expect(pointInPolygon(0.3, 0.2, poly.kind === 'polygon' ? poly.points : [])).toBe(true)
    expect(hitTest(ctx, [poly], 0.3, 0.2, 1280, 720)).toBeNull()
    expect(hitTest(ctx, [{ ...poly, fill: '#000' } as Annotation], 0.3, 0.2, 1280, 720)?.id).toBe('p')
    expect(hitTest(ctx, [poly], 0.3, 0.1, 1280, 720)?.id).toBe('p') // on the top edge
  })
})

describe('curved arrows', () => {
  const straight: Annotation = { id: 'a', kind: 'arrow', color: '#FFF', x1: 0.1, y1: 0.5, x2: 0.7, y2: 0.5, width: 4 }
  const curve = setCurved(straight, true) as Extract<Annotation, { kind: 'arrow' }>

  it('bends a straight arrow into an arc and back', () => {
    expect(curve.c1![1]).toBeLessThan(0.5) // bulges up, to the left of the way it goes
    expect(curve.c2![1]).toBeCloseTo(curve.c1![1])
    expect(setCurved(curve, false)).toEqual(straight)
    expect(handlesOf(curve).map(h => h.id)).toEqual(['p1', 'p2', 'c1', 'c2'])
  })

  it('follows the curve, not the straight line, for its bounds and clicks', () => {
    const path = arrowPath(curve)
    expect(path[0]).toEqual([0.1, 0.5])
    expect(path[path.length - 1]).toEqual([0.7, 0.5])
    const ctx = { measureText: () => ({ width: 0 }) } as unknown as Parameters<typeof bounds>[0]
    const b = bounds(ctx, curve, 1280, 720)
    expect(b.y).toBeLessThan(0.45)
    expect(b.y + b.h).toBeCloseTo(0.5)
    const top = path[16] // the middle of the curve
    expect(hitTest(ctx, [curve], top[0], top[1], 1280, 720)?.id).toBe('a')
    expect(hitTest(ctx, [curve], 0.4, 0.5, 1280, 720)).toBeNull() // the straight line it no longer is
  })

  it('moves a control point alone, and an end with its control point', () => {
    const c = dragHandle(curve, 'c2', 0.6, 0.9).a as typeof curve
    expect(c.c2).toEqual([0.6, 0.9])
    expect(c.c1).toEqual(curve.c1)
    const e = dragHandle(curve, 'p2', 0.8, 0.6).a as typeof curve
    expect(e.c2![0]).toBeCloseTo(curve.c2![0] + 0.1)
    expect(e.c2![1]).toBeCloseTo(curve.c2![1] + 0.1)
    const m = translate(curve, 0.1, 0) as typeof curve
    expect(m.c1![0]).toBeCloseTo(curve.c1![0] + 0.1)
  })

  it('cuts a piece out of a cubic that lies on it', () => {
    const q: [[number, number], [number, number], [number, number], [number, number]] = [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]
    const part = subCubic(q, 0.25, 0.75)
    for (const s of [0, 0.3, 0.6, 1]) {
      const a = cubicAt(part, s), b = cubicAt(q, 0.25 + s * 0.5)
      expect(a[0]).toBeCloseTo(b[0]); expect(a[1]).toBeCloseTo(b[1])
    }
    expect(roundCoords(curve)).toMatchObject({ c1: curve.c1!.map(v => Math.round(v * 10000) / 10000) })
  })
})

describe('axisLock', () => {
  it('sends the end straight up/down or across from the start, by the nearer axis in pixels', () => {
    expect(axisLock([0.5, 0.5], 0.52, 0.2, 1000, 1000)).toEqual([0.5, 0.2])
    expect(axisLock([0.5, 0.5], 0.8, 0.47, 1000, 1000)).toEqual([0.8, 0.5])
    // On a wide picture 0.1 across is more pixels than 0.15 down.
    expect(axisLock([0.5, 0.5], 0.6, 0.65, 1920, 1080)).toEqual([0.6, 0.5])
  })
})

describe('bent triangles and silhouettes', () => {
  const triangle: Annotation = { id: 'a', kind: 'polygon', color: '#FF0000', width: 2, points: [[0.5, 0.2], [0.7, 0.8], [0.3, 0.8]] }

  it('curves the long sides when the middle handle is dragged aside, and straightens back', () => {
    const handle = handlesOf(triangle).find(h => h.id === 'bend')!
    expect([handle.x, handle.y]).toEqual([0.5, 0.5])
    const bent = dragHandle(triangle, 'bend', 0.4, 0.5).a
    expect(bent).toMatchObject({ bend: [expect.closeTo(-0.2), 0] })
    const line = outlineOf(bent as PointsAnnotation)
    expect(line.length).toBeGreaterThan(3)
    expect(Math.min(...line.map(p => p[0]))).toBeLessThanOrEqual(0.3)
    expect(Math.max(...line.map(p => p[0]))).toBeCloseTo(0.7)
    expect(dragHandle(bent, 'bend', 0.501, 0.5).a).not.toHaveProperty('bend')
  })

  it('puts a silhouette of the dragged height, or the usual one for a click', () => {
    const tall = (pts: [number, number][]) => Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))
    expect(tall(figurePoints([0.5, 0.2], [0.6, 0.6], 9 / 16))).toBeCloseTo(0.4)
    expect(tall(figurePoints([0.5, 0.5], [0.5, 0.5], 9 / 16))).toBeCloseTo(0.25)
  })

  it('puts a silhouette in another pose, as tall and on the same spot', () => {
    const box = (pts: [number, number][]) => {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
      return { mid: (Math.min(...xs) + Math.max(...xs)) / 2, top: Math.min(...ys), foot: Math.max(...ys), w: Math.max(...xs) - Math.min(...xs) }
    }
    const fig = { id: 'f', kind: 'polygon' as const, figure: 'receive' as const, color: '#fff', width: 3, points: figurePoints([0.4, 0.3], [0.4, 0.7], 9 / 16, 'receive') }
    const block = setPose(fig, 'block')
    if (block.kind !== 'polygon') throw new Error('not a polygon')
    expect(block.figure).toBe('block')
    const was = box(fig.points), now = box(block.points)
    expect(now.mid).toBeCloseTo(was.mid); expect(now.top).toBeCloseTo(was.top); expect(now.foot).toBeCloseTo(was.foot)
    expect(now.w).toBeLessThan(was.w * 0.7) // a blocker is narrower
    expect(box((setPose(block, 'receive') as typeof fig).points).w).toBeCloseTo(was.w)
  })
})
