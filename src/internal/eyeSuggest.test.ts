import { describe, expect, it } from 'vitest'
import type { CourtFit } from '../shared/courtGeometry'
import { matchCam, onPlane, shown, type V3 } from './eyeCam'
import type { Spotted } from './eyeCourt'
import { BLOCK_Y } from './eyeShot'
import { suggestHands, type SuggestIn } from './eyeSuggest'

const corners: CourtFit['corners'] = [{ x: 0.31719, y: 0.34444 }, { x: 0.68958, y: 0.34815 }, { x: 0.21946, y: 0.91630 }, { x: 0.79231, y: 0.92273 }]
const A = 16 / 9, RED = [30, 30, 200], BLUE = [200, 60, 30], HIT = 8

// Somebody at x, y, seen from `low` to `top` metres, in every frame; up: how much of a jump there is at the hit.
interface Who { x: number; y: number; top: number; up?: number; reach?: number; shirt: number[] }
function frames(near: boolean, all: Who[]): Spotted[][] {
  const cam = matchCam(corners, A, near)!
  return Array.from({ length: HIT + 7 }, (_, f) => all.map(({ x, y, top, up = 0, reach = 0, shirt }) => {
    const k = Math.max(0, 1 - ((f - HIT) / 4) ** 2), at = (v: V3) => shown(cam, v, A)!
    const a = at([x - 0.3, y, top + (up + reach) * k]), b = at([x + 0.3, y, up * k])
    return { box: [Math.min(a.x, b.x), a.y, Math.max(a.x, b.x), b.y], color: shirt, worn: shirt }
  }))
}
const rest: Who[] = [[2, 3], [5, 1.5], [7.5, 3.2]].map(([x, y]) => ({ x, y, top: 1.8, shirt: RED }))
const own: Who[] = [[2, 15], [5, 16.5], [7.5, 14.5], [5.5, 12]].map(([x, y]) => ({ x, y, top: 1.8, shirt: BLUE }))
const jumps = (x: number): Who => ({ x, y: 8.45, top: 1.9, up: 0.5, reach: 0.4, shirt: RED })
const hitter: Who = { x: 1.6, y: 10, top: 1.9, up: 0.6, reach: 0.4, shirt: BLUE }

const ask = (near: boolean, people: Who[], more: Partial<SuggestIn> = {}) => {
  const cam = matchCam(corners, A, near)!, found = suggestHands({ corners, aspect: A, near, net: 2.43, around: { frames: frames(near, people), hit: HIT, step: 0.1 }, ball: shown(cam, [1.6, 9.5, 3.2], A), x: 1.6, count: 2, ...more })
  return found.map(p => onPlane(cam, p, A, 1, BLOCK_Y)!)
}

describe.each([['near', true], ['far', false]] as const)('blockers\' hands, the hitter on the %s side', (_, near) => {
  it('puts two over the net for each who jumped, left to right', () => {
    const at = ask(near, [...rest, ...own, hitter, jumps(2.3), jumps(1.3)])
    expect(at).toHaveLength(4)
    expect((at[0][0] + at[1][0]) / 2).toBeCloseTo(1.3, 1)
    expect((at[2][0] + at[3][0]) / 2).toBeCloseTo(2.3, 1)
    for (const p of at) { expect(p[2]).toBeGreaterThan(2.7); expect(p[2]).toBeLessThan(3.2) }
  })

  it('leaves out one at the net who stays on the floor, whatever the scout counted', () => {
    const at = ask(near, [...rest, ...own, hitter, jumps(1.3), { x: 2.4, y: 8.3, top: 1.9, shirt: RED }])
    expect(at).toHaveLength(2)
    expect((at[0][0] + at[1][0]) / 2).toBeCloseTo(1.3, 1)
  })

  it('takes no more than the scout counted, and goes by the scout\'s place without a ball', () => {
    const people = [...rest, ...own, hitter, jumps(1.3), jumps(2.1), jumps(2.9)]
    expect(ask(near, people)).toHaveLength(4)
    expect(ask(near, people, { count: 3, ball: null })).toHaveLength(6)
  })
})

it('gives none when nobody jumps, or nobody was found', () => {
  expect(ask(true, [...rest, ...own])).toEqual([])
  expect(ask(true, [])).toEqual([])
})
