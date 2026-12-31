import { describe, expect, it } from 'vitest'
import { DEFAULT_CORNERS } from '../shared/courtGeometry.ts'
import type { BlockTarget } from './blockSpots.ts'
import type { ParsedDVW } from '../shared/types'
import type { Dot, ReceptionTrack, ServeTarget, Three } from './receptionSpots.ts'
import { blockOn, drawReception, receptionBox, receptionFloor, receptionOn, receptionPlaces } from './trackMarks.ts'
import type { BlockView } from './useBlockSpots.ts'
import type { ReceptionView } from './useReceptionSpots.ts'

const rv: ReceptionView = { marks: true, nearOnly: false, follow: true, shape: 'disc', label: 'number', head: false, headKind: 'triangle', photoSize: 'medium' }
const bv: BlockView = { marks: true, play: true, shape: 'disc', label: 'number', head: false, headKind: 'triangle', photoSize: 'medium' }
const serve = (at: number) => ({ fp: `s${at}`, at, near: true, side: '*', outsides: [] }) as unknown as ServeTarget
const attack = (time: number) => ({ fp: `a${time}`, time, near: true, side: '*' }) as unknown as BlockTarget
const dot = (x: number, d: number): Dot => ({ x, d, box: [0, 0, 0, 0] })

describe('選手を追う印', () => {
  it('is up from two seconds before the serve to two after, and never with the marks off', () => {
    const list = [serve(100), serve(130)]
    expect([97.9, 98.1, 101.9, 102.1, 129].map(t => receptionOn(list, rv, t)?.fp)).toEqual([undefined, 's100', 's100', undefined, 's130'])
    expect(receptionOn(list, { ...rv, marks: false }, 100)).toBeUndefined()
  })
  it('takes the closer of two attacks whose windows overlap', () => {
    const list = [attack(100), attack(104)]
    expect([101.9, 102.1].map(t => blockOn(list, bv, t)?.fp)).toEqual(['a100', 'a104'])
    expect(blockOn(list, { ...bv, marks: false }, 100)).toBeUndefined()
  })
  it('moves the circles with the track, and leaves them standing without one', () => {
    const stood: Three = { F: dot(1, 7), L: dot(4, 7), B: dot(7, 7) }, base = { k: serve(100), court: { corners: DEFAULT_CORNERS, nearSet1: '*' as const }, stood, fixed: false }
    const track = { from: 98, step: 0.1 } as ReceptionTrack
    const paths = { F: [dot(1, 7), dot(2, 7)], L: [dot(4, 7), dot(4, 7)], B: [dot(7, 7), dot(7, 7)] }
    expect(receptionPlaces({ ...base, moving: { paths, track } }, 98.05).F.x).toBeCloseTo(1.5)
    expect(receptionPlaces({ ...base, moving: null }, 101).F.x).toBe(1)
  })
  it('puts the same place on the court at the same share of the picture, whatever its size', () => {
    const court = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
    const small = receptionFloor(court, true, { w: 640, h: 360 })({ x: 3, d: 6 }), large = receptionFloor(court, true, { w: 1920, h: 1080 })({ x: 3, d: 6 })
    expect(large[0]).toBeCloseTo(small[0] * 3)
    expect(large[1]).toBeCloseTo(small[1] * 3)
  })
  it('draws nothing outside the box the export cuts to', () => {
    const court = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }, size = { w: 1280, h: 720 }
    const person = (x: number, d: number): Dot => ({ x, d, box: [0.4, 0.4, 0.45, 0.75] })
    const dvw = { teams: [{ code: 'A' }, { code: 'B' }], players: { '*7': { key: 'k', side: '*', jersey: 7, lastName: 'WWWWWWWWWWWW', firstName: '' } } } as unknown as ParsedDVW
    const k = { ...serve(100), outsides: [{ jersey: 7, front: true }] }
    const stood: Three = { F: person(0.5, 8), L: person(4, 7), B: person(8.5, 8.8) }
    for (const shape of ['disc', 'ring', 'glow', 'link', 'none'] as const) for (const head of [false, true]) for (const headKind of ['triangle', 'photo'] as const) {
      const view = { ...rv, shape, head, headKind, label: 'name' as const, photoSize: 'large' as const }
      const s = { k, court, stood, moving: null, fixed: true }, box = receptionBox(size, s, 100, dvw, view)
      const seen: [number, number][] = [], put = (x: number, y: number, r = 0) => seen.push([x - r, y - r], [x + r, y + r])
      const text = (_t: string, x: number, y: number) => { const px = parseFloat(ctx.font.split(' ')[1]); put(x - (_t.length * px) / 2, y - px); put(x + (_t.length * px) / 2, y) }
      const ctx = new Proxy({ font: '' } as Record<string, unknown>, { get: (o, p) => p === 'moveTo' || p === 'lineTo' || p === 'arc' ? put : p === 'strokeText' ? text : p in o ? o[p as string] : () => ({ addColorStop: () => {} }) }) as unknown as CanvasRenderingContext2D
      drawReception(ctx, size, s, 100, dvw, view, [], () => null)
      expect(seen.filter(([x, y]) => x < box.left || x > box.right || y < box.top || y > box.bottom)).toEqual([])
    }
  })
})
