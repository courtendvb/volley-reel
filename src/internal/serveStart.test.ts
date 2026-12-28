import { describe, expect, it } from 'vitest'
import { DEFAULT_CORNERS, homography, project } from '../shared/courtGeometry'
import { serveStart, startU, startZone, START_H, START_W, START_ZONES, type Body } from './serveStart'

const court = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
const RED = [30, 30, 200], BLACK = [20, 20, 20]
// Someone at u across and v along the court (0 the far end line), feet on the floor, `up` pixels off it.
const body = (u: number, v: number, color = RED, up = 0): Body => {
  const p = project(homography(court.corners), u, v), x = p.x * START_W, y = p.y * START_H - up, h = 90 + v * 120
  return { box: [x - h / 5, y - h, x + h / 5, y], color }
}
const mates = [body(0.2, 0.3), body(0.5, 0.3), body(0.8, 0.3)]
const rally = (server: (k: number) => Body[]) => Array.from({ length: 13 }, (_, k) => [...mates, ...server(k)])
const run = (u: number) => (k: number) => [body(u, k < 6 ? -0.08 : -0.08 + (k - 5) * 0.015, RED, k > 7 ? 40 : 0)]

describe('where a serve was hit from', () => {
  it('names the five places behind the line', () => {
    expect(START_ZONES.map(z => startZone(startU(z)))).toEqual([...START_ZONES])
    expect([startZone(0), startZone(1)]).toEqual(['5', '1'])
  })

  it('is where the one who moves stood before, from their own left', () => {
    const found = serveStart(court, false, rally(run(0.3)))! // the far side: the picture's left is their right
    expect(found.u).toBeCloseTo(0.7, 1)
  })

  it('is not a line judge standing still, nor someone on court', () => {
    const found = serveStart(court, false, rally(k => [...run(0.3)(k), body(0.98, -0.1, BLACK)]))!
    expect(startZone(found.u)).toBe('9')
    expect(serveStart(court, false, rally(() => []))).toBeNull()
  })

  it('takes one cut off by the bottom of the picture to be behind the near line', () => {
    const found = serveStart(court, true, rally(k => {
      const p = body(0.5, 1.02, RED, k > 7 ? 60 : 0)
      return [{ ...p, box: [p.box[0], p.box[1], p.box[2], Math.min(START_H, p.box[3])] }]
    }).map(f => f.filter(p => !mates.includes(p))))!
    expect(startZone(found.u)).toBe('6')
  })
})
