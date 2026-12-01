import { describe, expect, it } from 'vitest'
import type { ParsedDVW, Play } from '../shared/types'
import { blockReport, effRate } from './blockReport'

const player = (side: '*' | 'a', jersey: number, key: string, extra = {}) => ({ key, side, jersey, lastName: key, firstName: '', ...extra })
const attack = (code: string, effect: string, front: string[], startZone = 4) => ({ skill: 'A', side: 'a', code, effect, front, startZone, playerKey: 'x', id: 0 }) as unknown as Play

describe('the block report', () => {
  const d = {
    players: { '*1': player('*', 1, 'H1', { role: 'OP' }), '*2': player('*', 2, 'H2', { role: 'OH' }), '*3': player('*', 3, 'HL', { libero: true }), a9: player('a', 9, 'A9') },
    codeNames: { X5: 'Nya' },
    plays: [
      attack('a09AQ#X5', '#', ['H1', 'A9']),
      attack('a09AQ/X5', '/', ['H1', 'H2', 'A9']),
      attack('a09AQ=~~', '=', ['H2'], 2),
      { ...attack('*01AQ#X5', '#', ['H1']), side: '*' } as Play, // the team's own attack: not counted
      attack('a09AQ#X5', '#', undefined as unknown as string[]), // no lineups: not counted
    ],
  } as unknown as ParsedDVW
  const r = blockReport([{ d, side: '*', label: 'x' }])
  it('counts the attacks against the front row that blocks them: S and OP at Zone 4, OH at Zone 2', () => {
    expect(r.left.all.attack.att).toBe(2)
    expect(r.left.all.blockers.map(b => b.key)).toEqual(['H1']) // H2 is an OH: not at Zone 4
    expect(r.left.all.blockers[0].attack).toMatchObject({ att: 2, kill: 1, blo: 1 })
    expect(r.right.all.blockers.map(b => b.key)).toEqual(['H2'])
    expect(r.mid.all.attack.att).toBe(0)
  })
  it('splits the outside attacks by combination named from the DVW, and the middle into Q and Pipe', () => {
    const many = { ...d, plays: [...Array(10).fill(0).map(() => attack('a09AQ#X5', '#', ['H1'])), attack('a09AQ#~~', '#', ['H1'], 3), attack('a09AQ#~~', '#', ['H1'], 8), attack('a09AH#X5', '#', ['H1'])] } as unknown as ParsedDVW
    const m = blockReport([{ d: many, side: '*', label: 'x' }])
    expect(m.left.types.map(x => x.name)).toEqual(['Nya'])
    expect(m.left.all.name).toBe('Nya')
    expect(effRate(m.left.types[0].blockers[0].attack)).toBe('1.000')
    expect(m.mid.types.map(x => x.name).sort()).toEqual(['Pipe', 'Q'])
    expect(m.mid.all.blockers).toEqual([]) // H1 is an OP: not a middle blocker
  })
})
