import { describe, expect, it } from 'vitest'
import { stepRally } from './rallyStep'

const row = (id: number, rallyId: number, skill: string, matchId = 'a') => ({ matchId, play: { id, rallyId, skill } })
const rows = [row(0, 0, 'S'), row(1, 0, 'R'), row(2, 1, 'S'), row(3, 1, 'A'), row(0, 0, 'S', 'b')]
const at = (playId: number, matchId = 'a') => ({ matchId, playId })

describe('stepRally', () => {
  it('goes to the next rally\'s serve, across matches', () => {
    expect(stepRally(rows, at(1), 1)).toBe(rows[2])
    expect(stepRally(rows, at(2), 1)).toBe(rows[4])
  })
  it('goes to the previous rally\'s serve from anywhere in a rally', () => {
    expect(stepRally(rows, at(3), -1)).toBe(rows[0])
    expect(stepRally(rows, at(0, 'b'), -1)).toBe(rows[2])
  })
  it('stops at the ends and starts at the first serve', () => {
    expect(stepRally(rows, at(0), -1)).toBeUndefined()
    expect(stepRally(rows, at(0, 'b'), 1)).toBeUndefined()
    expect(stepRally(rows, null, 1)).toBe(rows[0])
  })
})
