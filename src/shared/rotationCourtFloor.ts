// What the rotation sheet's court is painted with, under its lines. Drawn in metres (x across the 9 m
// from the team's right sideline, y from its end line to the other one), so the same paint serves the
// flat chart and the tilted ones: `on` puts such a point on the picture.
import type { Rotation } from './rotationScout'

export const FLOORS = ['white', 'gym', 'front', 'wood', 'share'] as const
export type FloorKind = typeof FLOORS[number]

export interface Floor {
  around: string // the surround, outside the court
  court: string // on the court, under the lines
  line: string // the court's lines
  attack?: string // the attack lines, where the usual grey would be lost
}

type On = (x: number, y: number) => [number, number]
export type Rect = [x0: number, y0: number, x1: number, y1: number]

const points = (on: On, list: [number, number][]) => list.map(([x, y]) => on(x, y).map(n => n.toFixed(1)).join(',')).join(' ')
const area = (on: On, [x0, y0, x1, y1]: Rect, paint: string) => `<polygon points="${points(on, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]])}" ${paint}/>`

// The same numbers every time, so a sheet drawn again is the same sheet.
function random(seed: number): () => number {
  let s = seed % 2147483647 || 1
  return () => (s = (s * 48271) % 2147483647) / 2147483647
}

// Boards laid along the court: each its own shade, its ends staggered, with a little grain.
function boards(on: On, [x0, y0, x1, y1]: Rect, shades: string[], seam: string, grain: string, seed: number): string {
  const next = random(seed), wide = 0.45
  let out = ''
  for (let x = x0; x < x1 - 0.01; x += wide) {
    const right = Math.min(x1, x + wide)
    for (let y = y0 - next() * 3; y < y1;) {
      const end = y + 2.2 + next() * 2.8, from = Math.max(y0, y), to = Math.min(y1, end)
      y = end
      if (to - from < 0.05) continue
      out += area(on, [x, from, right, to], `fill="${shades[Math.floor(next() * shades.length)]}" stroke="${seam}" stroke-width="0.25"`)
      const at = x + (right - x) * (0.25 + next() * 0.5), sway = (next() - 0.5) * 0.14, long = to - from
      out += `<polyline points="${points(on, [[at, from + long * 0.08], [at + sway, from + long * 0.4], [at - sway / 2, from + long * 0.7], [at + sway / 3, to - long * 0.08]])}" fill="none" stroke="${grain}" stroke-width="0.3" stroke-opacity="${(0.25 + next() * 0.35).toFixed(2)}"/>`
    }
  }
  return out
}

// The light a varnished floor throws back.
const GLOSS = '<linearGradient id="floor-gloss" x1="0" y1="0" x2="1" y2="1">'
  + [[0, 0], [0.32, 0.34], [0.5, 0.04], [0.72, 0.2], [1, 0]].map(([at, light]) => `<stop offset="${at}" stop-color="#FFFFFF" stop-opacity="${light}"/>`).join('')
  + '</linearGradient>'

// The share of the sets on the team's half, on the 3 m x 3 m square each is hit from: the more, the
// darker. Zone 4, 3 and 2 are at the net (x 0 is the team's right), the pipe and zone 1 behind the attack
// line. The right side's sets are zone 2's with the setter in the back row (P1, P6, P5), else zone 1's: as
// on the court tables (rotationScout.ts leftOut).
function shareSquares(on: On, r: Pick<Rotation, 'rot' | 'shares' | 'shareN'>): string {
  const squares: Record<keyof Rotation['shares'] & string, Rect> = {
    left: [6, 6, 9, 9], middle: [3, 6, 6, 9], right: [1, 6, 5].includes(r.rot) ? [0, 6, 3, 9] : [0, 3, 3, 6], pipe: [3, 3, 6, 6],
  }
  const max = Math.max(0.01, ...Object.values(r.shares))
  const shaded = (Object.keys(squares) as (keyof typeof squares)[]).filter(p => r.shareN && r.shares[p])
    .map(p => area(on, squares[p], `fill="#F97316" fill-opacity="${(0.08 + 0.4 * ((r.shares[p] ?? 0) / max)).toFixed(2)}"`)).join('')
  const grid = ([[[3, 0], [3, 9]], [[6, 0], [6, 9]], [[0, 3], [9, 3]]] as [number, number][][])
    .map(line => `<polyline points="${points(on, line)}" fill="none" stroke="#94A3B8" stroke-width="0.6" stroke-dasharray="2.5 2"/>`).join('')
  return shaded + grid
}

export function courtFloor(kind: FloorKind, on: On, around: Rect, r: Pick<Rotation, 'rot' | 'shares' | 'shareN'>): Floor {
  const plain = { around: area(on, around, 'fill="#EEF2F7"'), court: '', line: '#0F172A' }
  const court: Rect = [0, 0, 9, 18]
  if (kind === 'gym') return { ...plain, around: area(on, around, 'fill="#D6E4FA"'), court: area(on, court, 'fill="#FDE6CB"') }
  if (kind === 'front') return { ...plain, court: area(on, court, 'fill="#FEF4E6"') + area(on, [0, 6, 9, 12], 'fill="#FBDDB4"') }
  if (kind === 'wood') {
    const gloss = area(on, around, 'fill="url(#floor-gloss)"')
    return {
      around: boards(on, around, ['#D3AC76', '#CDA36C', '#D9B583', '#C99D66'], '#B8894F', '#8A5A2B', 7),
      court: boards(on, court, ['#F2DCB4', '#EDD3A6', '#F5E3C0', '#EACD9C', '#F0D8AD'], '#D5B07A', '#A9773F', 11) + `<defs>${GLOSS}</defs>${gloss}`,
      line: '#4A2F17',
      attack: '#6B4A2A',
    }
  }
  if (kind === 'share') return { ...plain, court: shareSquares(on, r) }
  return plain
}
