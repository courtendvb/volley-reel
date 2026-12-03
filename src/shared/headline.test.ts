import { describe, expect, it } from 'vitest'
import { cleanHeadline, type Annotation, type TextAnnotation } from './annotation'
import { clearHeadline, headlineSpot, restoreHeadline } from './headline'

// Measures text only (0.5 × font px per character).
const ctx = (() => {
  const state: Record<string, unknown> = { font: '10px x' }
  return new Proxy(state, {
    get: (o, k) => (k === 'measureText' ? (t: string) => ({ width: t.length * 0.5 * parseFloat(/([\d.]+)px/.exec(String(o.font))![1]) }) : k in o ? o[k as string] : () => {}),
    set: (o, k, v) => { o[k as string] = v; return true },
  }) as unknown as CanvasRenderingContext2D
})()
const head: TextAnnotation = { id: 'h', kind: 'text', color: '#FFF', x: 0.5, y: 0.05, text: 'A HEADLINE', size: 48, align: 'center', quick: true }
const plate = { x: 540, y: 18, w: 200, h: 50 } // at the top middle of 1280 × 720
const y = (a: Annotation) => (a as TextAnnotation).y

describe('clearHeadline', () => {
  it('moves a headline below the part it would cover, and past the next one', () => {
    const [one] = clearHeadline(ctx, [head], [plate], 1280, 720)
    expect(y(one) * 720).toBeGreaterThan(plate.y + plate.h)
    const [two] = clearHeadline(ctx, [head], [plate, { ...plate, y: 80 }], 1280, 720)
    expect(y(two) * 720).toBeGreaterThan(130)
  })
  it('leaves it when nothing is in the way, or it was moved by hand', () => {
    expect(clearHeadline(ctx, [head], [{ x: 10, y: 18, w: 100, h: 50 }], 1280, 720)).toEqual([head])
    const moved = { ...head, y: 0.06 }
    expect(clearHeadline(ctx, [moved], [plate], 1280, 720)).toEqual([moved])
  })
  it('moves a bottom headline up', () => {
    const low = { ...head, ...headlineSpot('bottom', 48) }
    const [out] = clearHeadline(ctx, [low], [{ x: 540, y: 650, w: 200, h: 52 }], 1280, 720)
    expect(y(out)).toBeLessThan(low.y)
  })
})

describe('restoreHeadline', () => {
  const shown = clearHeadline(ctx, [head], [plate], 1280, 720)
  it('keeps the saved place through an edit that did not move it', () => {
    expect(y(restoreHeadline([{ ...(shown[0] as TextAnnotation), text: 'NEW' }], [head], shown)[0])).toBe(0.05)
  })
  it('takes the new place when it was dragged', () => {
    expect(y(restoreHeadline([{ ...(shown[0] as TextAnnotation), y: 0.5 }], [head], shown)[0])).toBe(0.5)
  })
})

describe('headline position', () => {
  it('is kept with the project\'s headline look', () => {
    expect(cleanHeadline({ position: 'bottom' })).toEqual({ position: 'bottom' })
    expect(cleanHeadline({ position: 'left' })).toBeUndefined()
  })
})
