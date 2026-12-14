import { describe, expect, it } from 'vitest'
import type { ParsedDVW } from '../shared/types'
import { guessRoles } from './guessRoles.ts'

describe('guessRoles', () => {
  it('reads positions off where players attacked from, their sets and receptions', () => {
    const plays: { side: string; jersey: number; skill: string; startZone: number | null }[] = []
    const did = (jersey: number, skill: string, zones: (number | null)[]) => plays.push(...zones.map(startZone => ({ side: '*', jersey, skill, startZone })))
    const times = (n: number) => Array<null>(n).fill(null)
    did(1, 'E', times(20)); did(1, 'A', [2])
    did(2, 'A', [4, 4, 4, 8]); did(2, 'R', times(5))
    did(3, 'A', [2, 2, 9, 4])
    did(4, 'A', [3, 3, 3, 4])
    did(5, 'A', [4, 4, 4]) // left side but takes no serves: not told
    did(6, 'A', [4, 4]) // too few attacks
    const players = Object.fromEntries([1, 2, 3, 4, 5, 6].map(jersey => [`p${jersey}`, { key: `p${jersey}`, side: '*', jersey }]))
    expect(guessRoles({ players, plays } as unknown as ParsedDVW)).toEqual({ p1: 'S', p2: 'OH', p3: 'OP', p4: 'MB' })
  })
})
