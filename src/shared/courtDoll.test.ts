import { describe, expect, it } from 'vitest'
import { BALL, DOLL_POSES, jumps, liftOf, makeDoll, onCourt, redoll, redollAll } from './courtDoll'
import { courtCamera, courtLines, type CourtView } from './reportBoard'
import type { Annotation } from './annotation'

const view: CourtView = { angle: 'tilt', range: 'full' }
const near = (cam: ReturnType<typeof courtCamera>, x: number, z: number) => cam.at([x, 0, z])

describe('a mannequin on the court drawing', () => {
  it('stands on the spot clicked from behind a corner too', () => {
    const v: CourtView = { angle: 'low', range: 'full', turn: 'right' }, cam = courtCamera(v), d = makeDoll(v, cam.at([6, 0, 5]), 'stand', 'x')!
    expect(d.kind === 'polygon' && d.doll!.at).toEqual([expect.closeTo(6, 5), expect.closeTo(5, 5)])
  })
  it('stands on the spot clicked, facing the net from either side', () => {
    const cam = courtCamera(view)
    const a = makeDoll(view, near(cam, 2, 4), 'receive', 'a')!, b = makeDoll(view, near(cam, 6, 14), 'block', 'b')!
    expect(a.kind === 'polygon' && a.doll!.at[0]).toBeCloseTo(2, 5)
    expect(a.kind === 'polygon' && a.doll!.at[1]).toBeCloseTo(4, 5)
    expect(a.kind === 'polygon' && a.doll!.face).toBe(0)
    expect(b.kind === 'polygon' && b.doll!.face).toBe(180)
  })
  it('is drawn smaller farther from the camera', () => {
    const cam = courtCamera(view)
    const m = (z: number) => { const d = makeDoll(view, near(cam, 4.5, z), 'stand', 'x')!; return d.kind === 'polygon' ? d.doll!.m : 0 }
    expect(m(2)).toBeGreaterThan(m(16))
  })
  it('moves over the floor to where its foot was dragged, and turns and changes pose in place', () => {
    const cam = courtCamera(view)
    const a = makeDoll(view, near(cam, 2, 4), 'receive', 'a')!
    if (a.kind !== 'polygon') throw new Error()
    const to = near(cam, 7, 6), [gx, gy] = a.points[15]
    const dragged = { ...a, points: a.points.map(([x, y]) => [x + to[0] - gx, y + to[1] - gy] as [number, number]) }
    const moved = redoll(dragged, view)
    expect(moved.kind === 'polygon' && moved.doll!.at[0]).toBeCloseTo(7, 5)
    expect(moved.kind === 'polygon' && moved.doll!.at[1]).toBeCloseTo(6, 5)
    const turned = redoll(a, view, { face: -45, pose: 'spike' })
    expect(turned.kind === 'polygon' && turned.doll).toMatchObject({ face: 315, pose: 'spike', at: a.doll!.at })
  })
  it('stays on its spot of the court when the court is seen another way', () => {
    const cam = courtCamera(view), a = makeDoll(view, near(cam, 3, 8), 'block', 'a')!
    for (const angle of ['top', 'low', 'eye'] as const) for (const range of ['full', 'near', 'far3'] as const) for (const turn of ['front', 'left', 'right'] as const) {
      const [b] = redollAll([a], { angle, range, turn })
      expect(b.kind === 'polygon' && b.doll!.at).toEqual([expect.closeTo(3, 5), expect.closeTo(8, 5)])
      const back = redollAll([b], view)[0]
      expect(back.kind === 'polygon' && back.points[15][1]).toBeCloseTo(a.kind === 'polygon' ? a.points[15][1] : 0, 6)
    }
  })
  it('keeps every pose\'s joints on the picture in every view', () => {
    for (const angle of ['top', 'tilt', 'low'] as const) for (const pose of DOLL_POSES) {
      const v: CourtView = { angle, range: 'full' }, d = makeDoll(v, courtCamera(v).at([4.5, 0, 3]), pose, 'x')!
      if (d.kind !== 'polygon') throw new Error()
      for (const [x, y] of d.points) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(1) }
    }
  })
  it('puts those beyond the net behind it', () => {
    const cam = courtCamera(view), lines = courtLines(view)
    const far = makeDoll(view, near(cam, 4, 10), 'block', 'far')!, here = makeDoll(view, near(cam, 4, 7), 'block', 'here')!
    const ids = onCourt(lines, [here, far]).map(a => a.id)
    expect(ids.indexOf('far')).toBeLessThan(ids.indexOf('court-net-top'))
    expect(ids.indexOf('here')).toBeGreaterThan(ids.indexOf('court-net-top'))
  })
})

describe('the stacking on a court drawing', () => {
  it('keeps what was put in front of a mannequin in front of it', () => {
    const v: CourtView = { angle: 'tilt', range: 'full' }, cam = courtCamera(v)
    const d = makeDoll(v, cam.at([4, 0, 5]), 'stand', 'd')!, box = { id: 'b', kind: 'rect', color: '#000', width: 1, x: 0, y: 0, w: 0.1, h: 0.1 } as Annotation
    const ids = (l: Annotation[]) => l.filter(a => a.id === 'b' || a.id === 'd').map(a => a.id).join('')
    expect(ids(onCourt(courtLines(v), [box, d]))).toBe('bd')
    expect(ids(onCourt(courtLines(v), [d, box]))).toBe('db')
  })
})

describe('a mannequin beyond the net, stacked', () => {
  it('stands over what was put behind it, and behind the net', () => {
    const v: CourtView = { angle: 'tilt', range: 'full' }, cam = courtCamera(v)
    const d = makeDoll(v, cam.at([4, 0, 14]), 'stand', 'd')!, box = { id: 'b', kind: 'rect', color: '#000', width: 1, x: 0, y: 0, w: 0.1, h: 0.1 } as Annotation
    const order = (l: Annotation[]) => onCourt(courtLines(v), l).map(a => a.id).filter(id => id === 'b' || id === 'd' || id === 'court-net')
    expect(order([box, d])).toEqual(['b', 'd', 'court-net'])
    expect(order([d, box])).toEqual(['d', 'court-net', 'b'])
  })
})

describe('a drawing beyond the net', () => {
  it('is drawn behind the net when it lies wholly on the floor beyond it, in front otherwise', () => {
    for (const v of [{ angle: 'tilt', range: 'full' }, { angle: 'low', range: 'full', turn: 'left' }] as CourtView[]) {
      const cam = courtCamera(v), line = (id: string, z1: number, z2: number): Annotation => ({ id, kind: 'polyline', color: '#f00', width: 4, points: [cam.at([2, 0, z1]), cam.at([7, 0, z2])] })
      const order = onCourt(courtLines(v), [line('far', 12, 16), line('near', 2, 5), line('over', 4, 14)], v).map(a => a.id)
      const net = order.indexOf('court-net')
      expect(order.indexOf('far')).toBeLessThan(net)
      expect(order.indexOf('near')).toBeGreaterThan(net)
      expect(order.indexOf('over')).toBeGreaterThan(net)
      expect(onCourt(courtLines(v), [line('far', 12, 16)]).map(a => a.id).indexOf('far')).toBeGreaterThan(net) // no view given: as before
    }
  })
})

describe('a mannequin zoomed, turned and lifted', () => {
  const height = (a: Annotation) => (a.kind === 'polygon' ? a.points[15][1] - a.points[0][1] : 0)
  it('grows and shrinks with the court when it is zoomed', () => {
    const cam = courtCamera(view), a = makeDoll(view, cam.at([4.5, 0, 5]), 'stand', 'a')!
    const [big] = redollAll([a], { ...view, zoom: 2 }), [small] = redollAll([a], { ...view, zoom: 0.6 })
    expect(height(big)).toBeCloseTo(height(a) * 2, 6)
    expect(height(small)).toBeCloseTo(height(a) * 0.6, 6)
    for (const angle of ['tilt', 'top'] as const) { // as tall against the court at any zoom
      const v: CourtView = { angle, range: 'full', zoom: 1.5 }, c = courtCamera(v), d = makeDoll(v, c.at([4.5, 0, 5]), 'stand', 'd')!
      const court = c.at([4.5, 0, 0])[1] - c.at([4.5, 0, 18])[1], plain = courtCamera({ angle, range: 'full' }), e = makeDoll({ angle, range: 'full' }, plain.at([4.5, 0, 5]), 'stand', 'e')!
      expect(height(d) / court).toBeCloseTo(height(e) / (plain.at([4.5, 0, 0])[1] - plain.at([4.5, 0, 18])[1]), 6)
    }
    expect(big.kind === 'polygon' && big.doll!.at).toEqual([expect.closeTo(4.5, 5), expect.closeTo(5, 5)])
  })
  it('casts a shadow that leans with the court seen from behind a corner', () => {
    const v: CourtView = { angle: 'tilt', range: 'full', turn: 'left' }, d = makeDoll(v, courtCamera(v).at([4.5, 0, 5]), 'stand', 'd')!
    const [, uy] = (d.kind === 'polygon' && d.doll!.shade) || [0, 0]
    expect(Math.abs(uy)).toBeGreaterThan(1e-3) // across the court is no longer level on the picture
    const s = makeDoll(view, courtCamera(view).at([4.5, 0, 5]), 'stand', 's')!
    expect(Math.abs(s.kind === 'polygon' ? s.doll!.shade![1] : 1)).toBeLessThan(1e-9)
  })
  it('jumps as high as it is set, for a pose that jumps only', () => {
    const cam = courtCamera(view), a = makeDoll(view, cam.at([4.5, 0, 8]), 'block', 'a')!
    const high = redoll(a, view, { lift: 1 }), low = redoll(a, view, { lift: 0 })
    const head = (x: Annotation) => (x.kind === 'polygon' ? x.points[0][1] : 0)
    expect(head(high)).toBeLessThan(head(a)); expect(head(low)).toBeGreaterThan(head(a))
    expect(high.kind === 'polygon' && high.doll!.lift).toBe(1)
    const stood = redoll(high, view, { pose: 'stand' })
    expect(stood.kind === 'polygon' && stood.doll!.lift).toBeUndefined()
  })
  it('sets from the floor unless it is lifted into a jump set', () => {
    const a = makeDoll(view, courtCamera(view).at([4.5, 0, 8]), 'set', 'a')!
    if (a.kind !== 'polygon') throw new Error()
    expect(jumps('set')).toBe(true)
    expect(liftOf(a.doll!)).toBe(0)
    const up = redoll(a, view, { lift: 0.4 }), flat = redoll(a, view, { lift: 0 })
    if (up.kind !== 'polygon' || flat.kind !== 'polygon') throw new Error()
    expect(flat.points).toEqual(a.points)
    expect(up.points[0][1]).toBeLessThan(a.points[0][1])
    expect(up.points[15]).toEqual(a.points[15])
  })

  it('keeps a mannequin as thick turned as seen straight down the court', () => {
    const thick = (turn: 'front' | 'right', angle: 'tilt' | 'low') => {
      const v = { angle, range: 'full' as const, turn }, cam = courtCamera(v), d = makeDoll(v, cam.at([4.5, 0, 6]), 'stand', 'x')!
      const up = cam.at([4.5, 1.78, 6]), g = cam.at([4.5, 0, 6])
      return d.kind === 'polygon' ? (d.doll!.m * cam.h) / (Math.hypot((up[0] - g[0]) * cam.w, (up[1] - g[1]) * cam.h) / 1.78) : 0
    }
    for (const angle of ['tilt', 'low'] as const) expect(Math.abs(thick('right', angle) / thick('front', angle) - 1)).toBeLessThan(0.06) // was a fifth thinner
  })

  it('puts a ball up in the air in the mannequins\' metres, its height set as a jump\'s', () => {
    const v = { angle: 'low' as const, range: 'full' as const }, cam = courtCamera(v)
    const ball = makeDoll(v, cam.at([3, 0, 5]), 'ball', 'b')!
    if (ball.kind !== 'polygon') throw new Error('not a ball')
    const mid = cam.at([3, BALL.lift + BALL.r, 5])
    expect(ball.points[0][0]).toBeCloseTo(mid[0], 5); expect(ball.points[0][1]).toBeCloseTo(mid[1], 5)
    expect(ball.doll!.order).toEqual([])
    const higher = redoll(ball, v, { lift: 9 })
    expect(higher.kind === 'polygon' && higher.doll!.lift).toBe(BALL.most) // no higher than 4 m
    expect(jumps('ball')).toBe(true)
  })
})
