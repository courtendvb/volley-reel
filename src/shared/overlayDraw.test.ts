import { describe, expect, it } from 'vitest'
import { DEFAULT_OVERLAY, lookTheme, overlaySettings, type BoardRotation, type TelopLook } from './overlay'
import { drawParts, figuresPart, drawTitleCard, maxTitleScale, type Box, type ScreenParts } from './overlayDraw'

// A 2D context that does nothing but measure text (0.5 × font px per character) and note where
// pictures go.
function fakeCtx() {
  const images: number[][] = []
  const state: Record<string, unknown> = { font: '10px x' }
  const ctx = new Proxy(state, {
    get: (o, k) => {
      if (k === 'measureText') return (t: string) => ({ width: t.length * 0.5 * parseFloat(/(\d+(\.\d+)?)px/.exec(String(o.font))![1]) })
      if (k === 'drawImage') return (_i: unknown, x: number, y: number, w: number, h: number) => images.push([x, y, w, h])
      if (k in o) return o[k as string]
      return () => {}
    },
    set: (o, k, v) => { o[k as string] = v; return true },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, images }
}
const card = { marker: 1, name: 'SERVE', match: null }

describe('a title card without a logo of its own', () => {
  it('draws no picture: a logo goes on as an object', () => {
    for (const d of [card, { ...card, marker: null }, { ...card, marker: null, video: true }]) {
      const { ctx, images } = fakeCtx()
      drawTitleCard(ctx, 1280, 720, d, DEFAULT_OVERLAY.titleCard, DEFAULT_OVERLAY.theme)
      expect(images).toHaveLength(0)
    }
  })
})

describe('scene title place', () => {
  const draw = (name: string, layout?: { x: number; y: number; scale: number; origin?: 'tl' }) =>
    drawTitleCard(fakeCtx().ctx, 1280, 720, { marker: null, name, match: 'VS OKB', ...(layout ? { layout } : {}) }, DEFAULT_OVERLAY.titleCard, DEFAULT_OVERLAY.theme)
  it('keeps its top-left whatever the title, a long one growing right and shrunk inside the frame', () => {
    const short = draw('Serve'), long = draw('A very long scene name that would not fit across the frame at all')
    expect([short.x, short.y]).toEqual([128, 288])
    expect([long.x, long.y]).toEqual([128, 288])
    expect(long.w).toBeGreaterThan(short.w)
    expect(long.x + long.w).toBeLessThanOrEqual(1280 * 0.98 + 0.5)
  })
  it('reads a layout saved as a centre as a top-left, the same for every title', () => {
    const a = draw('Serve', { x: 0.5, y: 0.5, scale: 1 }), b = draw('Block of the middle', { x: 0.5, y: 0.5, scale: 1 })
    expect([a.x, a.y]).toEqual([b.x, b.y])
    expect(a.x).toBeCloseTo((0.5 - 0.105) * 1280)
    expect(draw('Serve', { x: 0.3, y: 0.2, scale: 1, origin: 'tl' }).x).toBeCloseTo(0.3 * 1280)
  })
})

// The title cards follow the design chosen for the telops (look): what is filled, in which colour, and
// the colour of the text. A context that records polygons (fill after lineTo) and text.
function paintCtx() {
  const fills: { color: unknown; pts: number[][] }[] = [], texts: { s: string; color: unknown; shadow: unknown }[] = []
  let path: number[][] = []
  const state: Record<string, unknown> = { font: '10px x', shadowColor: 'transparent' }
  const ctx = new Proxy(state, {
    get: (o, k) => {
      if (k === 'measureText') return (t: string) => ({ width: t.length * 0.5 * parseFloat(/(\d+(\.\d+)?)px/.exec(String(o.font))![1]) })
      if (k === 'beginPath') return () => { path = [] }
      if (k === 'moveTo' || k === 'lineTo') return (x: number, y: number) => path.push([x, y])
      if (k === 'fill') return () => fills.push({ color: o.fillStyle, pts: path })
      if (k === 'fillRect') return () => {}
      if (k === 'createLinearGradient') return () => ({ addColorStop: () => {} })
      if (k === 'fillText') return (t: string) => texts.push({ s: t, color: o.fillStyle, shadow: o.shadowColor })
      if (k in o) return o[k as string]
      return () => {}
    },
    set: (o, k, v) => { o[k as string] = v; return true },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills, texts }
}
const lookCard = (look: TelopLook, c: Parameters<typeof drawTitleCard>[3] = card) => {
  const r = paintCtx()
  drawTitleCard(r.ctx, 1280, 720, c, DEFAULT_OVERLAY.titleCard, lookTheme(overlaySettings({ look })))
  return r
}

describe('the title card takes the design of the telops', () => {
  it('keeps the slanted plates as they were by default', () => {
    const { fills } = lookCard('slant')
    // plate (the base lightened a little) then the accent block, both slanted; q = 3 × 720 / 720.
    expect(fills.map(f => f.color)).toEqual(['#1f1f1f', '#C8102E'])
    const x = 128, y = 216, q = 3, numW = measureNum(), plateW = plateWidth()
    expect(fills[0].pts).toEqual([[x + numW - 6 * q + 10 * q, y], [x + numW - 6 * q + plateW, y], [x + numW - 6 * q + plateW - 14 * q, y + 46 * q], [x + numW - 6 * q, y + 46 * q]])
    expect(fills[1].pts).toEqual([[x, y], [x + numW, y], [x + numW - 10 * q, y + 46 * q], [x, y + 46 * q]])
  })
  it('draws square plates on dark text-free ground in box, white plates with dark text in light', () => {
    const box = lookCard('box'), light = lookCard('light')
    expect(String(box.fills[0].color)).toMatch(/^rgba\(/) // see-through
    expect(box.fills[0].pts[0][0]).toBeLessThan(box.fills[0].pts[1][0])
    expect(light.fills[0].color).toBe('#ECECEC')
    expect(light.texts.find(x => x.s === 'S')!.color).toBe('#111111')
    expect(lookCard('slant').texts.find(x => x.s === 'S')!.color).toBe('#FFFFFF')
  })
  it('has no plate in float, only the accent block and shadowed text', () => {
    const { fills, texts } = lookCard('float')
    expect(fills.map(f => f.color)).toEqual(['#C8102E'])
    expect(texts.find(x => x.s === 'S')!.shadow).toBe('rgba(0,0,0,0.85)')
  })
  it('does the same on scene cards', () => {
    const scene = { marker: null, name: 'Scene', match: null }
    expect(lookCard('slant', scene).fills.map(f => f.color)).toEqual(['#1f1f1f', '#C8102E'])
    expect(lookCard('light', scene).texts.find(x => x.s === 'S')!.color).toBe('#111111')
    expect(lookCard('float', scene).fills.map(f => f.color)).toEqual(['#C8102E'])
  })
})

// The marker card's number block and name plate widths at 720p × 3 with the fake 0.5-em text.
function measureNum() { return 0.5 * 24 * 3 + 32 * 3 }
function plateWidth() { return 0.5 * 28 * 3 * 5 + 0.08 * 28 * 3 * 4 + 46 * 3 }

describe('maxTitleScale', () => {
  const card = (name: string, marker: number | null) => ({ marker, name, match: null })
  const tc = DEFAULT_OVERLAY.titleCard, theme = lookTheme(DEFAULT_OVERLAY)
  it('is the size a long title is drawn at, however much more is asked', () => {
    for (const marker of [null, 1]) {
      const layout = { x: 0.1, y: 0.3, scale: 1, origin: 'tl' as const }
      const long = card('a very long title for one card', marker)
      const fit = maxTitleScale(fakeCtx().ctx, long, layout, tc, theme)
      expect(fit).toBeLessThan(3)
      const at = (scale: number) => drawTitleCard(fakeCtx().ctx, 1280, 720, { ...long, layout: { ...layout, scale } }, tc, theme)
      expect(at(3).w).toBeCloseTo(at(fit).w)
      expect(at(fit * 0.8).w).toBeLessThan(at(fit).w)
      expect(at(fit * 0.8).scale).toBeCloseTo(fit * 0.8)
    }
  })
  it('leaves a short title the whole range', () => {
    expect(maxTitleScale(fakeCtx().ctx, card('ab', null), { x: 0.1, y: 0.3, scale: 1, origin: 'tl' }, tc, theme)).toBeCloseTo(3)
  })
})

describe('drawParts', () => {
  const o = overlaySettings(undefined), theme = lookTheme(o)
  // The text drawn, with where.
  const run = (parts: ScreenParts, over: Partial<typeof o> = {}, only?: 'speed' | 'rest') => {
    const at: Record<string, [number, number]> = {}
    const { ctx } = fakeCtx()
    const spy = new Proxy(ctx, {
      get: (c, k) => (k === 'fillText' ? (t: string, x: number, y: number) => { at[t] = [x, y] } : Reflect.get(c, k)),
      set: (c, k, v) => Reflect.set(c, k, v),
    })
    drawParts(spy, 1280, 720, parts, { ...o, ...over }, theme, only)
    return at
  }
  const count = { n: 2, total: 5, marker: 1 as const, name: 'KILLS' }
  const caption = { number: 7, name: 'ARAI', line: 'SERVE' }
  const scoreboard = { left: 'HTH', right: 'VOR', ptsL: 15, ptsR: 13, setsL: 0, setsR: 0, winner: 'L' as const }
  const lineup = { left: { code: 'AAA', jerseys: [1, 2, 3, 4, 5, 6] }, right: { code: 'BBB', jerseys: [1, 2, 3, 4, 5, 6] } }
  const tl = { clipCount: { ...o.clipCount, anchor: 'tl' as const }, markerName: { ...o.markerName, anchor: 'tl' as const }, lineup: { ...o.lineup, anchor: 'tl' as const } }

  it('lines up parts at one place, from the frame\'s edge inwards', () => {
    const at = run({ scoreboard, marker: count }, tl)
    expect(at.K[1]).toBeGreaterThan(at.H[1] + 40) // letter by letter (spaced): the first of KILLS under HTH's
  })
  it('hangs the lineup from the scoreboard', () => {
    expect(run({ scoreboard, lineup }, tl).A[1]).toBeGreaterThan(run({ scoreboard }, tl).H[1])
  })
  it('puts the marker\'s name and the clip count on one plate when they share a place', () => {
    const at = run({ count, marker: count }, tl)
    expect(at['2'][1]).toBeCloseTo(at[' / 5'][1], -1)
    expect(Object.keys(at).filter(k => k === '1')).toHaveLength(1)
    expect(at['2'][0]).toBeGreaterThan(at.K[0])
  })
  it('keeps them apart when their places differ', () => {
    const at = run({ count, marker: count }, { ...tl, clipCount: { ...o.clipCount, anchor: 'br' } })
    expect(at['2'][1]).toBeGreaterThan(600)
    expect(at.K[1]).toBeLessThan(100)
  })
  it('joins the serve speed to the caption\'s side without moving the caption, alone on its own layer too', () => {
    const speed = { kmh: 98 }, over = { serveSpeed: { ...o.serveSpeed, anchor: o.playerCaption.anchor } }
    const with_ = run({ caption, speed }, over), without = run({ caption }, over)
    expect(with_.A).toEqual(without.A)
    expect(with_['98'][0]).toBeGreaterThan(with_.A[0])
    expect(Math.abs(with_['98'][1] - with_.A[1])).toBeLessThan(20)
    expect(run({ caption, speed }, over, 'speed')).toMatchObject({ '98': with_['98'] })
    expect(run({ caption, speed }, over, 'speed').A).toBeUndefined()
  })
  it('puts the standalone figures halfway up a side in a column, along the top in a row', () => {
    const figures = { split: 0, list: [{ label: 'HH', value: '70%', count: '7/10', on: true }, { label: 'PP', value: '30%', count: '3/10', on: false }] }
    const at = (anchor: 'ml' | 'mr' | 'tl') => run({ figures }, { figures: { enabled: true, anchor, scale: 1, stats: true, types: true } })
    const ml = at('ml'), mr = at('mr'), tl = at('tl')
    expect(ml['70%'][0]).toBeLessThan(100)
    expect(mr['70%'][0]).toBeGreaterThan(1100)
    expect((ml['70%'][1] + ml['30%'][1]) / 2).toBeGreaterThan(330)
    expect((ml['70%'][1] + ml['30%'][1]) / 2).toBeLessThan(420)
    expect(ml['30%'][1]).toBeGreaterThan(ml['70%'][1] + 30)
    expect(tl['30%'][1]).toBe(tl['70%'][1])
  })
  it('shows each figure in the caption, on its own, or both', () => {
    const data = { number: 7, name: 'ARAI', line: 'ATTACK', stats: [{ label: 'KILL', value: '52%', count: '' }], types: [{ label: 'HH', value: '70%', count: '7/10', on: true }] }
    const on = (inside: boolean) => overlaySettings({ playerCaption: { showStats: inside, showTypes: inside }, figures: { enabled: !inside } })
    const inCaption = on(true), apart = on(false)
    expect(figuresPart(inCaption, data)).toBeNull()
    expect(run({ caption: data }, inCaption)['70%'][1]).toBeGreaterThan(600)
    expect(run({ caption: data }, apart)['70%']).toBeUndefined()
    expect(figuresPart(apart, data)).toMatchObject({ split: 1, list: [{ label: 'KILL' }, { label: 'HH' }] })
    expect(figuresPart(overlaySettings({ figures: { enabled: true, types: false } }), data)!.list).toHaveLength(1)
    expect(figuresPart(apart, data, { playerCaption: { hidden: true } })).toBeNull()
  })
})

describe('a bright base color', () => {
  // The color each text is drawn in.
  const colors = (base: string, look?: TelopLook) => {
    const out: Record<string, string> = {}
    const { ctx } = fakeCtx()
    const spy = new Proxy(ctx, {
      get: (c, k) => (k === 'fillText' ? (t: string) => { out[t] = String(Reflect.get(c, 'fillStyle')) } : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : Reflect.get(c, k)),
      set: (c, k, v) => Reflect.set(c, k, v),
    })
    drawParts(spy, 1280, 720, { caption: { number: 7, name: 'X', line: 'Y' } }, overlaySettings(undefined), { base, accent: '#C8102E', look })
    return out
  }
  it('takes dark text, a dark base white text', () => {
    for (const look of ['slant', 'box'] as const) {
      expect(Object.values(colors('#F5F5F5', look))).toContain('#111111')
      expect(Object.values(colors('#111111', look))).not.toContain('#111111')
    }
  })
  it('leaves the float look, which has no plates, as it is', () => {
    expect(colors('#F5F5F5', 'float')).toEqual(colors('#111111', 'float'))
  })
})

describe('a player caption with only the photo on', () => {
  const s = { ...DEFAULT_OVERLAY.playerCaption, photo: true, showNumber: false, showName: false, showSkill: false, showEvaluation: false }
  const caption = { number: null, name: null, line: null }
  const photo = { width: 100, height: 200 } as ScreenParts['photo']
  const o = { ...DEFAULT_OVERLAY, playerCaption: s }

  it('shows the photo alone at the caption\'s place', () => {
    const { ctx, images } = fakeCtx()
    drawParts(ctx, 1280, 720, { caption, photo }, o, lookTheme(o))
    expect(images).toHaveLength(1)
    const [x, y, w, h] = images[0]
    expect([w, h]).toEqual([66, 132])
    expect(x).toBeGreaterThanOrEqual(0)
    expect(y + h).toBeLessThanOrEqual(720)
  })
  it('draws nothing without a photo', () => {
    const { ctx, images } = fakeCtx()
    drawParts(ctx, 1280, 720, { caption }, o, lookTheme(o))
    expect(images).toHaveLength(0)
  })
})

describe('the win probability monitor', () => {
  // The x range of the 50% line, drawn dashed from the line's start to its end.
  const span = (caption: ScreenParts['caption'], anchor: 'bl' | 'tl' = 'bl') => {
    const { ctx } = fakeCtx()
    const xs: number[] = []
    let dashed = false
    const spy = new Proxy(ctx, {
      get: (o, k) => k === 'setLineDash' ? (d: number[]) => { dashed = d.length > 0 }
        : k === 'moveTo' || k === 'lineTo' ? (x: number) => { if (dashed) xs.push(x) }
          : k === 'createLinearGradient' ? () => ({ addColorStop: () => {} }) : Reflect.get(o, k),
    })
    const o = overlaySettings({ winProb: { enabled: true, monitor: true }, playerCaption: { anchor } } as Parameters<typeof overlaySettings>[0])
    drawParts(spy, 1280, 720, { caption, monitor: { team: 'HTH', set: 1, values: [0.5, 0.6, 0.4, 1], pos: 1.5, p: 0.6, delta: null } }, o, lookTheme(o), 'win')
    return xs
  }
  const named = (name: string) => ({ jersey: 5, name, skill: 'ATTACK', result: 'KILL' }) as unknown as ScreenParts['caption']
  it('keeps clear of a caption in the corner, at the same place whether or not one is on', () => {
    expect(span(null)[0]).toBeCloseTo(1280 * 0.22)
    expect(span(named('ITO'))).toEqual(span(null))
    expect(span(null)[1]).toBeGreaterThan(900)
  })
  it('takes the whole width when the caption is elsewhere', () => {
    expect(span(null, 'tl')[0]).toBeLessThan(40)
  })
})

describe('the score progress', () => {
  const board = { left: 'HTH', right: 'OPP', ptsL: 2, ptsR: 1, setsL: 0, setsR: 0, winner: null, points: [{ side: 'L' as const, n: 1 }, { side: 'R' as const, n: 1 }, { side: 'L' as const, n: 2 }] }
  const draw = (patch: Parameters<typeof overlaySettings>[0], parts: ScreenParts = {}) => {
    const { ctx, texts } = paintCtx(), boxes: { x: number; y: number; w: number; h: number }[] = []
    const o = overlaySettings(patch)
    drawParts(ctx, 1280, 720, { progress: board, ...parts }, o, lookTheme(o), undefined, boxes)
    return { texts: texts.map(t => t.s), box: boxes[boxes.length - 1] }
  }
  it('is a row at the top or bottom and a column halfway up a side', () => {
    const row = draw({ progress: { anchor: 'bc' } }), column = draw({ progress: { anchor: 'mr' } })
    expect(row.texts).toEqual(['HTH', 'OPP', '1', '1', '2'])
    expect(row.box.w).toBeGreaterThan(row.box.h)
    expect(column.box.h).toBeGreaterThan(column.box.w)
    expect(column.box.x + column.box.w).toBeLessThanOrEqual(1280)
  })
  it('keeps its size before the first point, and draws nothing outside a rally', () => {
    expect(draw({}, { progress: { ...board, points: [] } }).box).toEqual(draw({}).box)
    expect(draw({}, { progress: { ...board, points: undefined } }).box).toBeUndefined()
  })
  it('as a column keeps clear of the lineup, the caption and the figures on its side', () => {
    const six = { code: 'HTH', jerseys: [1, 2, 3, 4, 5, 6] }
    const hits = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
    const parts: ScreenParts = { scoreboard: board, lineup: { left: six, right: six }, caption: { number: 1, name: 'PLAYER', line: 'SERVE' }, figures: { list: [{ label: 'KILL', value: '52%', count: '13/25' }, { label: 'EFF', value: '36%', count: '' }], split: 2 } }
    for (const scale of [1, 1.3]) for (const side of ['l', 'r'] as const) for (const monitor of [false, true]) {
      const { ctx } = paintCtx(), boxes: { x: number; y: number; w: number; h: number }[] = []
      const o = overlaySettings({ scoreboard: { anchor: `t${side}` }, lineup: { enabled: true, anchor: `t${side}` }, playerCaption: { anchor: `b${side}` }, figures: { enabled: true, anchor: `m${side}` }, progress: { enabled: true, anchor: `m${side}`, scale }, winProb: { enabled: monitor, monitor } })
      drawParts(ctx, 1280, 720, { ...parts, progress: board }, o, lookTheme(o), undefined, boxes)
      const column = boxes[boxes.length - 1]
      expect(boxes).toHaveLength(5)
      for (const b of boxes.slice(0, -1)) expect(hits(column, b)).toBe(false)
      expect(column.x).toBeGreaterThanOrEqual(0)
      expect(column.x + column.w).toBeLessThanOrEqual(1280)
    }
    const alone = draw({ progress: { anchor: 'ml' } }).box // nothing beside it: in the middle, at its own size
    expect(alone.y + alone.h / 2).toBeCloseTo(360)
  })
  const long = (n: number) => ({ ...board, points: Array.from({ length: n }, (_, i) => ({ side: i % 2 ? 'R' as const : 'L' as const, n: (i >> 1) + 1 })) })
  it('shows the last ten points, or the whole set when chosen', () => {
    const numbers = (whole: boolean, anchor: 'bc' | 'mr') => draw({ progress: { anchor, whole } }, { progress: long(30) }).texts.filter(s => /^\d+$/.test(s))
    for (const anchor of ['bc', 'mr'] as const) {
      expect(numbers(false, anchor)).toEqual(['11', '11', '12', '12', '13', '13', '14', '14', '15', '15'])
      expect(numbers(true, anchor)).toHaveLength(30)
    }
  })
  it('is known by its own box in every shape, so that a click on it opens its settings', () => {
    for (const anchor of ['bc', 'tl', 'mr'] as const) for (const whole of [false, true]) for (const monitor of [false, true]) {
      const { ctx } = paintCtx(), boxes: Box[] = []
      const o = overlaySettings({ progress: { anchor, whole }, ...(monitor ? { winProb: { enabled: true, monitor: true } } : {}) })
      drawParts(ctx, 1280, 720, { scoreboard: board, marker: { n: 1, total: 2, marker: 1, name: 'KILLS' }, progress: long(30) }, o, lookTheme(o), undefined, boxes)
      expect(boxes.map(b => b.part).sort()).toEqual(['markerName', 'progress', 'scoreboard'])
    }
  })
  it('gives the whole set the same room from the first point, and stays in the picture in a long one', () => {
    for (const anchor of ['bc', 'tl', 'mr'] as const) for (const scale of [1, 1.6]) {
      const box = (n: number) => draw({ progress: { anchor, whole: true, scale } }, { progress: long(n) }).box
      expect(box(0)).toEqual(box(48))
      for (const n of [48, 70]) {
        const b = box(n)
        expect(b.x).toBeGreaterThanOrEqual(0)
        expect(b.y).toBeGreaterThanOrEqual(0)
        expect(b.x + b.w).toBeLessThanOrEqual(1280)
        expect(b.y + b.h).toBeLessThanOrEqual(720)
      }
    }
  })
  it('as a column leaves the serve speed its room under the lineup', () => {
    const six = { code: 'HTH', jerseys: [1, 2, 3, 4, 5, 6] }
    for (const whole of [false, true]) {
      const { ctx } = paintCtx(), boxes: { x: number; y: number; w: number; h: number }[] = []
      const o = overlaySettings({ scoreboard: { anchor: 'tr' }, lineup: { enabled: true, anchor: 'tr' }, serveSpeed: { anchor: 'tr' }, progress: { enabled: true, anchor: 'mr', whole } })
      drawParts(ctx, 1280, 720, { scoreboard: board, lineup: { left: six, right: six }, speed: { kmh: 98 }, progress: long(48) }, o, lookTheme(o), undefined, boxes)
      const [column, speed] = boxes.slice(-2)
      expect(speed.y + speed.h).toBeLessThanOrEqual(column.y)
    }
  })
  it('as the whole set\'s row covers no other part on its edge', () => {
    const six = { code: 'HTH', jerseys: [1, 2, 3, 4, 5, 6] }
    const parts: ScreenParts = { scoreboard: board, lineup: { left: six, right: six }, caption: { number: 1, name: 'PLAYER', line: 'SERVE' }, count: { n: 1, total: 3, marker: 1 }, speed: { kmh: 98 } }
    for (const v of ['t', 'b'] as const) for (const monitor of [false, true]) for (const c of ['l', 'c', 'r'] as const) {
      const { ctx } = paintCtx(), boxes: { x: number; y: number; w: number; h: number }[] = []
      const o = overlaySettings({ scoreboard: { anchor: `${v}l` }, lineup: { enabled: true, anchor: `${v}l` }, playerCaption: { anchor: `${v}r` }, clipCount: { enabled: true, anchor: `${v}c` }, serveSpeed: { anchor: `${v}l` }, progress: { enabled: true, anchor: `${v}${c}`, whole: true }, winProb: { enabled: monitor, monitor } })
      drawParts(ctx, 1280, 720, { ...parts, progress: long(48) }, o, lookTheme(o), undefined, boxes)
      expect(boxes).toHaveLength(6)
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => expect(a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01).toBe(false)))
    }
  })
  it('stands above the win probability monitor', () => {
    const box = draw({ winProb: { enabled: true, monitor: true } }).box
    expect(box.y + box.h).toBeLessThanOrEqual(720 * 0.75)
  })
})

describe('the rotations on the scoreboard', () => {
  const board = { left: 'HTH', right: 'OPP', ptsL: 12, ptsR: 10, setsL: 1, setsR: 0, winner: null, rot: { left: 4, right: 1, serving: 'L' as const } }
  const draw = (rotation: BoardRotation | undefined, scoreboard: ScreenParts['scoreboard'] = board) => {
    const { ctx, texts } = paintCtx(), boxes: { x: number; y: number; w: number; h: number }[] = []
    const o = overlaySettings({ scoreboard: { ...DEFAULT_OVERLAY.scoreboard, rotation } })
    drawParts(ctx, 1280, 720, { scoreboard }, o, lookTheme(o), undefined, boxes)
    return { texts: texts.map(t => t.s).join(''), box: boxes[0] }
  }
  const plain = draw(undefined)
  it('is off until chosen, and adds nothing for a file without rotations', () => {
    expect(plain.texts).not.toContain('S4')
    for (const r of ['chip', 'ends', 'tabs'] as const) expect(draw(r, { ...board, rot: undefined })).toEqual(plain)
  })
  it('shows S and R with the numbers, its place counted in the board', () => {
    for (const r of ['chip', 'ends', 'tabs'] as const) {
      expect(draw(r).texts).toContain('S4')
      expect(draw(r).texts).toContain('R1')
      expect(draw(r, { ...board, rot: { ...board.rot, serving: 'R' } }).texts).toContain('R4')
    }
    expect(draw('chip').box.w).toBeGreaterThan(plain.box.w)
    expect(draw('ends').box.w).toBeGreaterThan(draw('chip').box.w)
    expect(draw('tabs').box.w).toBe(plain.box.w)
    expect(draw('tabs').box.h).toBeGreaterThan(plain.box.h)
  })
})
