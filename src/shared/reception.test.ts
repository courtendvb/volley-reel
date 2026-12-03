import { describe, expect, it } from 'vitest'
import { asOneObject } from './annotation'
import { DEFAULT_CORNERS } from './court'
import { DEFAULT_RECEPTION, EMPTY_RECEPTION, cleanReception, paintReception, receivingSide, receptionAnnotations, receptionLoops, smoothAreas } from './reception'

const paint = (cells: [number, number][]) => cells.reduce((a, [c, r]) => paintReception(a, r * 18 + c, '+'), EMPTY_RECEPTION)
let n = 0
const id = () => String(n++)

describe('reception areas', () => {
  it('starts from a # wedge on the net, edged with +', () => {
    const [loop] = receptionLoops(DEFAULT_RECEPTION, '#')
    const xs = loop.map(p => p[0]), ys = loop.map(p => p[1])
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([8, 14, 0, 3])
    expect(receptionLoops(DEFAULT_RECEPTION, '+').length).toBeGreaterThan(0)
  })

  it('outlines squares side by side as one, and keeps a hole as its own loop', () => {
    expect(receptionLoops(paint([[0, 0], [1, 0]]), '+')).toHaveLength(1)
    expect(receptionLoops(paint([[0, 0], [1, 0]]), '+')[0]).toHaveLength(4)
    const ring: [number, number][] = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]]
    expect(receptionLoops(paint(ring), '+')).toHaveLength(2)
  })

  it('lays the far half turned round, and goes as one object', () => {
    const near = receptionAnnotations(DEFAULT_RECEPTION, DEFAULT_CORNERS, true, 'g', id)
    const far = receptionAnnotations(DEFAULT_RECEPTION, DEFAULT_CORNERS, false, 'f', id)
    const mean = (a: (typeof near)[number], i: 0 | 1) => (a.kind === 'polygon' ? a.points.reduce((s, p) => s + p[i], 0) / a.points.length : 0)
    expect(mean(near[0], 0)).toBeGreaterThan(0.5)
    expect(mean(far[0], 0)).toBeLessThan(0.5)
    expect(mean(far[0], 1)).toBeLessThan(mean(near[0], 1))
    const two = receptionAnnotations(paintReception(DEFAULT_RECEPTION, 323, '-'), DEFAULT_CORNERS, true, 'g', id)
    expect(asOneObject(two, two[0].id)).toHaveLength(near.length + 1)
  })

  it('falls back to the usual for anything unreadable', () => {
    expect(cleanReception('abc')).toBe(DEFAULT_RECEPTION)
    expect(cleanReception(EMPTY_RECEPTION)).toBe(EMPTY_RECEPTION)
  })
})

describe('smoothAreas', () => {
  it('rounds the corners off and keeps even a single square', () => {
    const one = smoothAreas(paint([[5, 5]]))
    const [loop] = receptionLoops(one, '+')
    expect(loop.length).toBeGreaterThan(4)
    expect(one[40 * 144 + 40]).toBe('.') // the painted square's own corner is gone
    expect(one[44 * 144 + 44]).toBe('+')
  })

  it('keeps the net line straight', () => {
    const fine = smoothAreas(paint([[4, 0], [5, 0], [6, 0]]))
    expect(fine[44]).toBe('+')
  })
})

describe('receivingSide', () => {
  const rally = [{ rallyId: 0, skill: 'S', side: '*' as const }, { rallyId: 0, skill: 'R', side: 'a' as const }, { rallyId: 0, skill: 'A', side: '*' as const }]
  it('is the team the serve went to, whatever play of the rally is open', () => {
    expect(rally.map(p => receivingSide(rally, p))).toEqual(['a', 'a', 'a'])
  })
})
