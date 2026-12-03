import { describe, expect, it } from 'vitest'
import { isZoneDark, isZonePaint, joinCurtains, zoneCurtain, type Annotation } from './annotation'
import { DEFAULT_CORNERS } from './court'

const cell = { row: 3, col: 2, div: 3 as const }

describe('zoneCurtain', () => {
  it('stands up from the zone, higher the taller it is', () => {
    const low = zoneCurtain(DEFAULT_CORNERS, cell, 1280, 720, 1), high = zoneCurtain(DEFAULT_CORNERS, cell, 1280, 720, 3)
    expect(low.points).toHaveLength(4)
    low.curtain.rise.forEach(([, dy], i) => {
      expect(dy).toBeLessThan(0) // up the picture
      expect(high.curtain.rise[i][1]).toBeLessThan(dy)
    })
  })

  it('is a zone object told apart from the painted ones', () => {
    const a: Annotation = { id: '1', kind: 'polygon', color: '#000000', width: 0, cell, ...zoneCurtain(DEFAULT_CORNERS, cell, 1280, 720, 2.5) }
    expect(isZonePaint(a)).toBe(true)
    expect(isZoneDark(a)).toBe(true)
  })
})

describe('joinCurtains', () => {
  const dark = (row: number, col: number): Annotation => {
    const c = { row, col, div: 3 as const }
    return { id: `${row}${col}`, kind: 'polygon', color: '#000000', width: 0, cell: c, ...zoneCurtain(DEFAULT_CORNERS, c, 1280, 720, 2.5) }
  }
  const inner = (a: Annotation) => (a.kind === 'polygon' ? a.curtain?.inner : undefined)

  it('leaves no wall between zones side by side, and puts it back when one goes', () => {
    const [left, right] = joinCurtains([dark(3, 0), dark(3, 1)])
    expect(inner(left)).toEqual([false, true, false, false])
    expect(inner(right)).toEqual([false, false, false, true])
    expect(inner(joinCurtains([left])[0])).toBeUndefined()
  })

  it('keeps the walls of zones touching only at a corner', () => {
    expect(joinCurtains([dark(3, 0), dark(4, 1)]).map(inner)).toEqual([undefined, undefined])
  })
})
