import { describe, expect, it } from 'vitest'
import { chartCamera } from './chartDoll'
import { makeDoll, redoll } from './courtDoll'
import { COURT_SHAPE, COURT_SHAPES } from './serveScoutHtml'

describe('mannequins on a chart', () => {
  const court = { shape: COURT_SHAPE, box: [0.1, 0.2, 0.8, 0.6] as [number, number, number, number] }
  const cam = chartCamera(court, 200, 180)

  it('puts the floor where the chart draws it, and finds the spot under a point again', () => {
    const near = cam.at([0, 0, 0]), far = cam.at([0, 0, 9])
    expect(near[1]).toBeGreaterThan(far[1]) // the receivers' end line at the bottom, the net above it
    expect(cam.at([9, 0, 0])[0] - near[0]).toBeGreaterThan(cam.at([9, 0, 9])[0] - far[0]) // narrower further away
    for (const shape of COURT_SHAPES.map(s => s.shape)) {
      const c = chartCamera({ ...court, shape }, 200, 180)
      for (const p of [[1, 2], [4.5, 9], [8, 15], [3, -1]] as [number, number][]) {
        const spot = c.floor(c.at([p[0], 0, p[1]]))!
        expect(spot[0]).toBeCloseTo(p[0], 5); expect(spot[1]).toBeCloseTo(p[1], 5)
      }
    }
    expect(cam.at([4.5, 0, 0])[1]).toBeLessThan(0.2 + 0.6) // inside the drawing's box
  })

  it('stands a mannequin up from its spot, smaller further away, and moves it', () => {
    const d = makeDoll(cam, cam.at([4.5, 0, 3]), 'stand', 'd')!
    expect(d.kind === 'polygon' && d.doll?.at[1]).toBeCloseTo(3, 5)
    const ys = d.kind === 'polygon' ? d.points.map(p => p[1]) : []
    expect(Math.min(...ys)).toBeLessThan(cam.at([4.5, 0, 3])[1] - 0.05) // its head well above its feet
    const far = makeDoll(cam, cam.at([4.5, 0, 15]), 'stand', 'f')!
    expect(far.kind === 'polygon' && d.kind === 'polygon' && far.doll!.m < d.doll!.m).toBe(true)
    const moved = d.kind === 'polygon' ? redoll({ ...d, points: d.points.map(([x, y]) => [x + 0.1, y]) }, cam) : d
    expect(moved.kind === 'polygon' && moved.doll!.at[0]).toBeGreaterThan(4.5)
  })
})
