import { describe, expect, it } from 'vitest'
import type { Annotation } from './annotation'
import { convertScale, reflectTitle, shareOnBoth, type TitleCardSettings } from './cardAlign'
import { DEFAULT_OVERLAY, lookTheme, setCardBackground } from './overlay'
import { cardBackground, drawTitleCard } from './overlayDraw'

const tc: TitleCardSettings = { enabled: true, sceneCards: true, durationSec: 3, showMarkerName: true, showMatch: true }
// Measures text only (0.5 × font px per character).
const ctx = () => {
  const state: Record<string, unknown> = { font: '10px x' }
  return new Proxy(state, {
    get: (o, k) => (k === 'measureText' ? (t: string) => ({ width: t.length * 0.5 * parseFloat(/([\d.]+)px/.exec(String(o.font))![1]) }) : k in o ? o[k as string] : () => {}),
    set: (o, k, v) => { o[k as string] = v; return true },
  }) as unknown as CanvasRenderingContext2D
}

describe('reflectTitle', () => {
  const layout = { x: 0.12, y: 0.4, scale: 1.4, origin: 'tl' as const }
  it('changes only the card\'s own kind with "same"', () => {
    const out = reflectTitle(tc, 'scene', layout, 'same')
    expect(out.sceneLayout).toEqual(layout)
    expect(out.markerLayout).toBeUndefined()
    expect(out.videoLayout).toBeUndefined()
  })
  it('gives marker cards the size that looks like the scene card, and back again', () => {
    const out = reflectTitle(tc, 'scene', layout, 'both')
    expect(out.markerLayout!.scale).toBeCloseTo(0.6)
    expect(out.videoLayout).toBeUndefined()
    expect(convertScale(out.markerLayout!.scale, 'marker', 'scene')).toBeCloseTo(1.4)
    const draw = (marker: number | null) => drawTitleCard(ctx(), 1280, 720, { marker, name: 'ab', match: null }, out, lookTheme(DEFAULT_OVERLAY))
    expect(Math.abs(draw(1).h - draw(null).h)).toBeLessThan(2)
  })
})

describe('shareOnBoth', () => {
  const a: Extract<Annotation, { kind: 'text' }> = { id: 't', kind: 'text', color: '#FFF', x: 0.1, y: 0.8, text: 'HTH', size: 30, groupId: 'g' }
  it('puts the object on both kinds, and again replaces the copy, from either side', () => {
    const once = shareOnBoth(undefined, a, 'scene')!
    expect(once.scene).toEqual([a])
    expect(once.marker).toEqual([{ ...a, id: 't~marker', groupId: 'g~marker' }])
    const twice = shareOnBoth(once, { ...a, x: 0.5 }, 'scene')!
    expect(twice.marker!.map(o => [o.id, (o as typeof a).x])).toEqual([['t~marker', 0.5]])
    const back = shareOnBoth(twice, { ...(twice.marker![0] as typeof a), x: 0.7 }, 'marker')!
    expect(back.scene!.map(o => [o.id, (o as typeof a).x])).toEqual([['t', 0.7]])
  })
})

describe('the video card\'s background', () => {
  const theme = DEFAULT_OVERLAY.theme
  it('is the common one until either is changed, then its own', () => {
    const legacy = { ...tc, background: '#112233' }
    expect(cardBackground(legacy, theme, true)).toBe('#112233')
    const others = setCardBackground(legacy, '#445566', false)
    expect(cardBackground(others, theme, true)).toBe('#112233')
    expect(cardBackground(others, theme)).toBe('#445566')
    const video = setCardBackground(others, '#778899', true)
    expect(cardBackground(video, theme, true)).toBe('#778899')
    expect(cardBackground(video, theme)).toBe('#445566')
  })
  it('can follow the theme on its own', () => {
    const out = setCardBackground({ ...tc, background: '#112233' }, undefined, true)
    expect(cardBackground(out, theme, true)).toBe(cardBackground(tc, theme))
    expect(cardBackground(out, theme)).toBe('#112233')
  })
})
