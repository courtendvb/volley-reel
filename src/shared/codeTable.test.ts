import { describe, expect, it } from 'vitest'
import { addCodes, attackNames, cleanCodeTables, codesOf, type CodeRows } from './codeTable'

const dvw = [
  '[3ATTACKCOMBINATION]', 'PA;3;;Q;QUICK TEMPO A;;;;C;;', 'X5;4;R;T;Go;;16711680;4912;F;;',
  '[3SETTERCALL]', 'KA;;QUICK TEMPO A;;;;;;;;', '[3SCOUT]', 'a01AQ;;;',
].join('\r\n')
const vsm = JSON.stringify({
  attackCombinations: [{ code: 'PA', start: { zone: 3, subZone: 'B' }, hitType: 'Q', name: 'AQuick', targetAttacker: 'C' }],
  setterCalls: [{ code: 'K7', name: 'Seven', area: [{ zone: 7, subZone: 'C' }, { zone: 4, subZone: 'D' }] }],
})

describe('code tables', () => {
  it('reads the tables of a .dvw and of a .vsm', () => {
    expect(codesOf(dvw).attacks[0]).toEqual({ code: 'PA', name: 'QUICK TEMPO A', ballType: 'Q', target: 'C', zone: '3', sub: '' })
    expect(codesOf(dvw).calls).toEqual([{ code: 'KA', name: 'QUICK TEMPO A', area: '' }])
    expect(codesOf(vsm).attacks[0]).toMatchObject({ zone: '3', sub: 'B' })
    expect(codesOf(vsm).calls[0].area).toBe('7C,4D')
  })
  it('adds new codes and fills empty fields, keeping what was written', () => {
    const own: CodeRows = { attacks: [{ code: 'pa', name: 'A Quick', ballType: '', target: '', zone: '', sub: '' }], calls: [] }
    const t = addCodes(addCodes(own, codesOf(dvw)), codesOf(vsm))
    expect(t.attacks.map(a => a.code)).toEqual(['pa', 'X5'])
    expect(t.attacks[0]).toEqual({ code: 'pa', name: 'A Quick', ballType: 'Q', target: 'C', zone: '3', sub: 'B' })
    expect(t.calls.map(c => c.code)).toEqual(['KA', 'K7'])
  })
  it('drops what is not a table, and names codes in capitals', () => {
    const [t, ...rest] = cleanCodeTables([{ id: '1', name: '2026', attacks: [{ code: 'pa', name: 'A Quick' }, { code: 'PB' }] }, { name: 'no id' }, 3])
    expect(rest).toEqual([])
    expect(t.calls).toEqual([])
    expect(attackNames(t)).toEqual({ PA: 'A Quick' })
  })
})
