import { describe, expect, it } from 'vitest'
import { TACTICS, tacticTable } from './reportTactics'
import { newBlock, readTemplates } from './customReport'
import type { ReportMatch } from './report'
import type { ParsedDVW, Play } from './types'

const hit = (jersey: number, effect = '#', endZone = 1, setter = 3): Partial<Play>[] => [
  { skill: 'E', jersey: setter, endZone: 4 },
  { skill: 'A', jersey, effect, startZone: 4, endZone },
]
function match(...rows: [number, number, number, Partial<Play>[]][]): ReportMatch {
  const rallies = rows.map(([setNum], id) => ({ setNum, id, wonBy: id % 2 ? 'a' : '*' }))
  const plays = rows.flatMap(([setNum, home, away, ps], rallyId) => ps.map(p => ({
    side: '*', code: '', playerKey: 'p' + p.jersey, setNum, rallyId, score: { home, away }, ...p,
  })))
  return { side: '*', label: 'A&B', d: { teams: [{ code: 'X' }, { code: 'Y' }], players: {}, rallies, plays } as unknown as ParsedDVW }
}
const cells = (...values: (string | number)[]) => values.map(x => '<td>' + x + '</td>').join('')

describe('tactical report parts', () => {
  it('keeps the six parts and their scoped row limits through save and reload', () => {
    const parts = TACTICS.map(t => ({ ...newBlock(t), top: 8, scope: { recent: 3 } }))
    const saved = readTemplates([{ id: 't', pages: [parts] }])[0]
    expect(saved.pages[0]).toMatchObject(parts)
    for (const type of TACTICS) expect(tacticTable(type, [], 10)).toContain('No plays')
  })
  it('counts won rallies only against known opposing receivers', () => {
    const serve: Partial<Play> = { skill: 'S', jersey: 1 }
    const rec: Partial<Play> = { skill: 'R', jersey: 5, side: 'a' }
    const d = match([1, 0, 0, [serve, rec]], [1, 1, 0, [serve, rec]], [1, 1, 1, [serve]])
    expect(tacticTable('serveTargets', [d], 10)).toContain(cells('Y', '#5', 2, 1, '50%'))
  })
  it('counts retries and next choices after errors and blocks without crossing sets', () => {
    const d = match([1, 0, 0, hit(5, '=')], [1, 0, 1, hit(5, '/')], [1, 0, 2, hit(6, '=')], [2, 0, 0, hit(6)])
    const html = tacticTable('afterFailure', [d], 10)
    expect(html).toContain(cells('#3', '#5', 1, '50%', 1, '0%'))
    expect(html).toContain(cells('#3', '#6', 1, '50%', 0, '0%'))
  })
  it('counts a three-set run once and resets at setter, set and match changes', () => {
    const d = match([1, 0, 0, hit(5)], [1, 1, 0, hit(5)], [1, 2, 0, hit(5)], [1, 3, 0, hit(5, '#', 1, 8)], [2, 0, 0, hit(5)])
    expect(tacticTable('setRuns', [d, d], 10)).toContain(cells('#3', '#5', 8, 4, 2, 2, 3))
  })
  it('requires a pass and known set location for the reception breakdown', () => {
    const d = match([1, 0, 0, [{ skill: 'R', endZone: 6 }, ...hit(5)]], [1, 1, 0, hit(6)])
    expect(tacticTable('passDirection', [d], 10)).toContain(cells('Z6', 'Far left · Z4', 1, '100%'))
  })
  it('uses pre-rally scores, with separate fifth-set and deuce thresholds', () => {
    const d = match([1, 19, 19, hit(5)], [1, 19, 20, hit(5)], [1, 24, 24, hit(5, '/')], [5, 10, 8, hit(5)], [5, 14, 14, hit(5)])
    expect(tacticTable('clutchChoices', [d], 10)).toContain(cells('#5', 4, '100%', '75%', 2, '100%', '50%'))
  })
  it('keeps sets on the same line, escapes labels and separates matches', () => {
    const d = match([1, 0, 0, hit(5)], [2, 0, 0, hit(5, '#', 6)])
    const html = tacticTable('courseChanges', [d, d], 10)
    expect(html.split(cells('A&amp;B', '#5', 2, '4→1 (1/1)', '4→6 (1/1)'))).toHaveLength(3)
  })
})
