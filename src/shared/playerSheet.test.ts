import { describe, expect, it } from 'vitest'
import { attackBook, attackCodes, slotChart } from './attackScout'
import { playerSheetHtml, sheetPlayers } from './playerSheet'
import { DEFAULT_LAYOUTS, readLayouts } from './sheetSlots'
import type { ParsedDVW, Play } from './types'

const att = (jersey: number, combo: string, start: number): Partial<Play> =>
  ({ side: 'a', skill: 'A', jersey, playerKey: `IRI${jersey}`, effect: '#', startZone: start, endZone: 6, endSub: null, code: `a${String(jersey).padStart(2, '0')}AM#${combo}~${start}6` })
const d = {
  date: '2026-10-02', teams: [{ code: 'jpn', name: 'Japan' }, { code: 'iri', name: 'Iran' }], codeNames: { X1: 'A Quick' },
  players: { a20: { key: 'IRI20', side: 'a', jersey: 20, firstName: 'Yousef', lastName: 'Kazemi', role: 'MB' } },
  plays: [att(20, 'X7', 3), att(20, 'X1', 3), att(20, 'X1', 3)].map((p, i) => ({ id: i, rallyId: i, setNum: 1, ...p })),
} as unknown as ParsedDVW

const sheet = (charts: string[]) => {
  const book = attackBook([d], 'IRI')
  const players = sheetPlayers(null, [...book.hitters.values()].map(h => h.a), [])
  return playerSheetHtml({ team: book, players, book, calls: ['', '', ''], layouts: readLayouts({ MB: { charts } }) })
}
const titles = (html: string) => [...html.matchAll(/<div class="ctitle"><b>([^<]*)<\/b>/g)].map(m => m[1])

describe('player sheet places', () => {
  const book = attackBook([d], 'IRI')

  it('names the combinations, the most hit first', () => {
    expect(attackCodes(book).map(c => [c.code, c.name, c.n])).toEqual([['X1', 'A Quick', 2], ['X7', 'X7', 1]])
  })

  it('fills a place by rank, by code or by kind', () => {
    expect(slotChart(book, 'IRI20', 'top2')?.label).toBe('X7')
    expect(slotChart(book, 'IRI20', 'top3')).toBeNull()
    expect(slotChart(book, 'IRI20', 'code:X1')?.counts.n).toBe(2)
    expect(slotChart(book, 'IRI20', 'pipe')?.counts.n).toBe(0)
    expect(slotChart(book, 'nobody', 'top1')).toBeNull()
  })

  it("takes the season's names, codes of one name as one attack", () => {
    const named = attackBook([d], 'IRI', {}, { X1: 'Quick', X7: 'Quick' })
    expect(attackCodes(named).map(c => [c.code, c.name, c.n])).toEqual([['X7', 'Quick', 3]])
    expect(slotChart(named, 'IRI20', 'top1')).toMatchObject({ label: 'Quick', counts: { n: 3 } })
    expect(slotChart(named, 'IRI20', 'top2')).toBeNull()
    expect(slotChart(named, 'IRI20', 'code:X1')).toMatchObject({ label: 'Quick', counts: { n: 3 } })
    const one = attackBook([d], 'IRI', {}, { X7: 'Shoot' })
    expect(attackCodes(one).map(c => [c.code, c.name, c.n])).toEqual([['X1', 'A Quick', 2], ['X7', 'Shoot', 1]])
    expect(slotChart(one, 'IRI20', 'code:X7')?.label).toBe('Shoot')
  })

  it("lays a page out by the position's layout, leaving out an empty row", () => {
    expect(titles(sheet(DEFAULT_LAYOUTS.MB.charts))).toEqual(['Serve', 'A Quick', 'X7'])
    expect(sheet(DEFAULT_LAYOUTS.MB.charts).match(/class="arow"/g)).toHaveLength(1)
    expect(titles(sheet(['empty', 'empty', 'empty', 'empty', 'code:X7']))).toEqual(['X7'])
  })

  it('reads back only known positions and places', () => {
    expect(readLayouts({ XX: { charts: [] } })).toBeUndefined()
    expect(readLayouts({ S: { charts: ['serve', 'nonsense', 'code:'], tables: ['setCall', 'x'] } })?.S)
      .toEqual({ charts: ['serve', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'], tables: ['setCall', 'none'] })
  })
})
