import { describe, expect, it } from 'vitest'
import { mergedCombo } from './comboMerge'
import { attackDetailReport } from '../shared/analysis'
import type { ParsedDVW, Play } from '../shared/types'

const att = (id: number, combo: string, effect: string): Play =>
  ({ id, side: 'a', skill: 'A', jersey: 9, playerKey: 'OPP9', effect, phase: 't', code: `a09AH${effect}${combo}~46B` } as Play)

describe('mergedCombo', () => {
  it('puts P1 with P2 and P4 with P5, and leaves the others', () => {
    expect(['P1', 'P2', 'P4', 'P5', 'P3', 'X5'].map(mergedCombo)).toEqual(['P1+P2', 'P1+P2', 'P4+P5', 'P4+P5', 'P3', 'X5'])
  })
  it('counts the merged codes as one row of アタック詳細, named after both', () => {
    const d = { plays: [att(1, 'P1', '#'), att(2, 'P2', '='), att(3, 'P3', '#')], players: {}, codeNames: { P1: 'ZONE4 HIGH', P2: 'ZONE4 HIGH SHORT' } } as unknown as ParsedDVW
    const [p] = attackDetailReport([{ id: 'm', d, side: 'a', label: 'm' }], undefined, mergedCombo)
    expect(p.combos.map(c => [c.code, c.name, c.refs.length])).toEqual([['P1+P2', 'ZONE4 HIGH / ZONE4 HIGH SHORT', 2], ['P3', '', 1]])
    expect(attackDetailReport([{ id: 'm', d, side: 'a', label: 'm' }])[0].combos.map(c => c.code)).toEqual(['P1', 'P2', 'P3'])
  })
})
