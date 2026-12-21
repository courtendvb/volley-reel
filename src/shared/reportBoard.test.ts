import { describe, expect, it } from 'vitest'
import { boardObjects, boardValue, changedInks, COURT_ANGLES, COURT_PAINTS, COURT_RANGES, COURT_TURNS, courtCamera, courtCorners, courtLines, courtViewOf, courtViewPart, figureMark, frameOf, inkValue, keepInks, readInk } from './reportBoard'
import { reframe, type Annotation } from './annotation'
import { onCourt } from './courtDoll'
import { readTemplates } from './customReport'

describe('writing over a figure', () => {
  it('keeps the objects with the size of the cell, and nothing when there are none', () => {
    const mark = { id: 'a', kind: 'circle' as const, color: '#f00', x: 0.1, y: 0.1, w: 0.2, h: 0.2, width: 4 }
    expect(readInk(inkValue(300, 200, [mark]))).toEqual({ w: 300, h: 200, list: [mark] })
    expect(inkValue(300, 200, [])).toBe('')
    // The figures it was drawn over: told apart when they change, and older writing (without them) never is.
    const was = figureMark('1 Ota 40%\n 2 Ito 35%'), is = figureMark('2 Ito 50% 1 Ota 40%')
    expect(figureMark('1 Ota  40% 2 Ito 35%')).toBe(was)
    const content = { 'a:ink': inkValue(300, 200, [mark], was), 'b:ink': inkValue(300, 200, [mark]) }
    expect(changedInks(content, { a: was, b: is })).toEqual([])
    expect(changedInks(content, { a: is, b: is })).toEqual(['a'])
    const kept = keepInks(content, ['a'], { a: is, b: is })
    expect(changedInks(kept, { a: is, b: is })).toEqual([])
    expect(readInk(kept['a:ink'])).toEqual({ w: 300, h: 200, list: [mark], on: is })
    expect(readInk('{"w":0,"h":1,"list":[]}')).toBeNull()
  })
})

describe('a report’s court drawing', () => {
  it('keeps what was drawn and not the court under it', () => {
    const drawn = { id: 'a', kind: 'arrow' as const, color: '#f00', x1: 0, y1: 0, x2: 1, y2: 1, width: 4 }
    const value = boardValue([...courtLines(), drawn])
    expect(boardObjects(value)).toEqual([drawn])
    expect(boardValue(courtLines())).toBe('')
    expect(boardObjects('{broken')).toEqual([])
    expect(boardObjects('[null,{"id":"x","kind":"video"}]')).toEqual([])
  })
})

describe('the court seen from each angle, as much of it as asked for', () => {
  const ids = (l: ReturnType<typeof courtLines>) => l.map(a => a.id)
  it('stays inside the picture, with the net standing on the centre line', () => {
    for (const angle of COURT_ANGLES) for (const range of COURT_RANGES) for (const turn of COURT_TURNS) {
      const lines = courtLines({ angle, range, turn })
      for (const a of lines) for (const [x, y] of 'points' in a ? a.points : []) {
        expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1)
        expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1)
      }
      expect(ids(lines)).toContain('court-net-top')
    }
  })
  it('draws only the end lines of the part shown', () => {
    expect(ids(courtLines({ angle: 'tilt', range: 'near' }))).not.toContain('court-end-far')
    expect(ids(courtLines({ angle: 'tilt', range: 'far' }))).not.toContain('court-end-near')
    expect(ids(courtLines({ angle: 'tilt', range: 'near3' }))).toEqual(expect.arrayContaining(['court-end-near', 'court-attack-far']))
    expect(ids(courtLines({ angle: 'tilt', range: 'near3' }))).not.toContain('court-end-far')
  })
  it('draws the court larger with a zoom, about the middle', () => {
    const width = (zoom?: number) => { const l = courtLines({ angle: 'tilt', range: 'near', zoom }).find(a => a.id === 'court-end-near')!; const [[x0], [x1]] = 'points' in l ? l.points : []; return x1 - x0 }
    expect(width(1.5) / width()).toBeCloseTo(1.5, 5)
  })
  it('gives the court\'s corners where its lines meet', () => {
    const v = { angle: 'low' as const, range: 'full' as const }, [fl, fr, nl, nr] = courtCorners(v)
    const end = (id: string) => { const l = courtLines(v).find(a => a.id === id)!; return 'points' in l ? l.points : [] }
    expect([fl.x, fl.y]).toEqual(end('court-end-far')[0]); expect([fr.x, fr.y]).toEqual(end('court-end-far')[1])
    expect([nl.x, nl.y]).toEqual(end('court-end-near')[0]); expect([nr.x, nr.y]).toEqual(end('court-end-near')[1])
  })
  it('turned from behind a corner, puts that corner nearer the camera', () => {
    const [, , nl, nr] = courtCorners({ angle: 'tilt', range: 'full', turn: 'left' })
    expect(nl.y).toBeGreaterThan(nr.y) // the near left corner is lower in the picture: nearer
    const [, , l2, r2] = courtCorners({ angle: 'tilt', range: 'full', turn: 'right' })
    expect(r2.y).toBeGreaterThan(l2.y)
  })
  it('stands the net taller the lower the camera', () => {
    const height = (angle: 'top' | 'tilt' | 'low') => {
      const l = courtLines({ angle, range: 'full' }), post = l.find(a => a.id === 'court-post-l')!
      const [[, y0], [, y1]] = 'points' in post ? post.points : []
      return y0 - y1
    }
    expect(height('top')).toBeLessThan(height('tilt'))
    expect(height('tilt')).toBeLessThan(height('low'))
  })
})

describe('the painted floor', () => {
  const wood = (l: Annotation[]) => l.filter(a => a.id.startsWith('court-paint') && a.kind === 'polygon')
  const bright = (a: Annotation) => { const n = parseInt((a as { fill: string }).fill.slice(1), 16); return (n >> 16) + ((n >> 8) & 255) + (n & 255) }
  it.each(COURT_PAINTS)('%s: is painted only when asked for, within the court shown, the front zones darker than the back ones', paint => {
    expect(wood(courtLines())).toEqual([])
    const view = { angle: 'tilt', range: 'near', paint } as const, { floor } = courtCamera(view), boards = wood(courtLines(view))
    const along = (a: Annotation) => ('points' in a ? a.points : []).map(p => floor(p)!)
    for (const a of boards) for (const [x, z] of along(a)) { expect(x).toBeGreaterThan(-1e-6); expect(x).toBeLessThan(9 + 1e-6); expect(z).toBeGreaterThan(-1e-6); expect(z).toBeLessThan(9 + 1e-6) }
    const isFront = (a: Annotation) => along(a).every(([, z]) => z > 6 - 1e-6)
    expect(Math.max(...boards.filter(isFront).map(bright))).toBeLessThan(Math.min(...boards.filter(a => !isFront(a)).map(bright)))
    expect(courtLines(view)).toEqual(courtLines(view)) // the same boards every time
  })
  it('lies under the landings, the lines and everything drawn', () => {
    const view = { angle: 'tilt', range: 'full', paint: 'wood' } as const
    const spots = { id: 'spots', kind: 'polygon', color: '#000', width: 1, points: [[0, 0], [1, 0], [1, 1]], spots: {} } as unknown as Annotation
    const order = onCourt(courtLines(view), [spots]).map(a => a.id)
    expect(order.findLastIndex(id => id.startsWith('court-paint'))).toBeLessThan(order.indexOf('spots'))
    expect(order.indexOf('spots')).toBeLessThan(order.indexOf('court-left-far'))
    expect(new Set(order).size).toBe(order.length)
  })
  it('is kept in a part, and only when it is on', () => {
    expect(courtViewOf(courtViewPart({ angle: 'tilt', range: 'full', paint: 'blue' })).paint).toBe('blue')
    expect('paint' in courtViewOf(courtViewPart({ angle: 'tilt', range: 'full' }))).toBe(false)
    const board = readTemplates([{ id: 't', name: 'T', pages: [[{ id: 'a', type: 'board', width: 4, paint: 'wood' }, { id: 'b', type: 'text', width: 4, paint: 'wood' }, { id: 'c', type: 'board', width: 4, paint: 'lava' }]] }])[0].pages[0]
    expect(board.map(b => b.paint)).toEqual(['wood', undefined, undefined])
  })
})

describe('the zoom', () => {
  it('grows the court about the middle of the picture, as a drawing grown with it', () => {
    const at1 = courtCorners({ angle: 'low', range: 'near3', turn: 'right' }), at2 = courtCorners({ angle: 'low', range: 'near3', turn: 'right', zoom: 1.6 })
    for (const [i, c] of at1.entries()) { expect(0.5 + (c.x - 0.5) * 1.6).toBeCloseTo(at2[i].x, 9); expect(0.5 + (c.y - 0.5) * 1.6).toBeCloseTo(at2[i].y, 9) }
  })
})

describe('the court moved on the picture', () => {
  it('moves every point by the pan, and a click finds the same floor spot', () => {
    const v = { angle: 'tilt', range: 'full', zoom: 1.5 } as const, moved = { ...v, pan: [0.1, -0.2] as [number, number] }
    const a = courtCorners(v), b = courtCorners(moved)
    for (const [i, c] of a.entries()) { expect(b[i].x).toBeCloseTo(c.x + 0.1, 9); expect(b[i].y).toBeCloseTo(c.y - 0.2, 9) }
    const cam = courtCamera(moved), f = cam.floor(cam.at([3, 0, 5]))!
    expect(f[0]).toBeCloseTo(3, 6); expect(f[1]).toBeCloseTo(5, 6)
  })
  it('keeps the pan in a part, within reach', () => {
    expect(courtViewOf(courtViewPart({ angle: 'tilt', range: 'full', pan: [0.1234, 2] }))).toMatchObject({ pan: [0.123, 0.6] })
    expect(courtViewPart({ angle: 'tilt', range: 'full', pan: [0, 0] }).pan).toBeUndefined()
  })
})

describe('a court part taller or shorter than 4:3', () => {
  it('keeps the court as big on the page, showing more or less above and below it', () => {
    const base = courtCamera({ angle: 'tilt', range: 'full' })
    for (const tall of [0.5, 1, 1.4]) {
      const cam = courtCamera({ angle: 'tilt', range: 'full', tall }), { w, h } = frameOf(tall)
      expect(h / w).toBeCloseTo(tall, 9)
      // On the page the picture is as wide as the part: a point's place across, and its height from the middle, as a share of the width.
      for (const p of [[0, 0, 0], [9, 0, 18], [4.5, 2.43, 9]] as const) {
        const [u0, v0] = base.at([...p]), [u, v] = cam.at([...p])
        expect(u).toBeCloseTo(u0, 9)
        expect(((v - 0.5) * h) / w).toBeCloseTo(((v0 - 0.5) * 720) / 960, 9)
      }
    }
  })
  it('puts a drawing back where it was when reframed and back', () => {
    const a: Annotation = { id: 'c', kind: 'circle', x: 0.2, y: 0.3, w: 0.1, h: 0.2, color: '#000', width: 4 }
    const there = reframe(a, 0.6)
    expect(there.kind === 'circle' && [there.x, there.y, there.h, there.width]).toEqual([expect.closeTo(0.2, 9), expect.closeTo(0.5 + (0.3 - 0.5) * 0.6, 9), expect.closeTo(0.12, 9), expect.closeTo(2.4, 9)])
    expect(reframe(there, 1 / 0.6)).toMatchObject({ x: expect.closeTo(0.2, 9), y: expect.closeTo(0.3, 9), w: expect.closeTo(0.1, 9), h: expect.closeTo(0.2, 9), width: expect.closeTo(4, 9) })
  })
})
