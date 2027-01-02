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
    expect(html).toContain(cells('#3', '#5', 1, '50%', '50%', 1, '0%'))
    expect(html).toContain(cells('#3', '#6', 1, '50%', '50%', 0, '0%'))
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
    expect(tacticTable('clutchChoices', [d], 10)).toContain(cells('#5', 4, '100%', '100%', '75%', '80%', 2, '100%', '50%'))
  })
  it('sets what follows a failure beside the usual, marks what is far from it and lists who is left out', () => {
    // #5 is given half of the setter's sets, and fails ten times; the next ball always goes to #6.
    const d = match(...Array.from({ length: 20 }, (_, i): [number, number, number, Partial<Play>[]] => [1, 0, 0, hit(i % 2 ? 6 : 5, i % 2 ? '#' : '=')]))
    const html = tacticTable('afterFailure', [d], 10)
    expect(html).toContain(cells('#3', '#6', 10, '100% ▲', '50%', 0, '100%'))
    expect(html).toContain(cells('#3', '#5', 0, '0% ▼', '50%', 0, '–'))
  })
  it('gives no mark to a difference over a few plays, and lists no one while nothing has happened', () => {
    const few = match([1, 0, 0, hit(5, '=')], [1, 0, 1, hit(6)], [1, 0, 2, hit(5)])
    expect(tacticTable('afterFailure', [few], 10).split('</div>')[1]).not.toMatch(/[▲▼]/)
    expect(tacticTable('afterFailure', [match([1, 0, 0, hit(5)], [1, 1, 0, hit(5)])], 10)).toContain('No plays')
    expect(tacticTable('clutchChoices', [match([1, 3, 0, hit(5)])], 10)).toContain('No plays')
  })
  it('adds up every player in the last row, shown or not', () => {
    const late = match([1, 20, 19, hit(5)], [1, 21, 19, hit(5)], [1, 22, 19, hit(6, '=')], [1, 3, 3, hit(7, '=')])
    const html = tacticTable('clutchChoices', [late], 1)
    expect(html).toContain('<tr class="total">' + cells('Team', 3, '100%', '100%', '67%', '50%', 0, '–', '–'))
    expect(html).not.toContain('<td>#6</td>')
    const serve: Partial<Play> = { skill: 'S', jersey: 1 }, rec = (jersey: number): Partial<Play> => ({ skill: 'R', jersey, side: 'a' })
    expect(tacticTable('serveTargets', [match([1, 0, 0, [serve, rec(5)]], [1, 1, 0, [serve, rec(6)]])], 1)).toContain(cells('All', '', 2, 1, '50%'))
  })
  it('keeps sets on the same line, escapes labels and separates matches', () => {
    const d = match([1, 0, 0, hit(5)], [2, 0, 0, hit(5, '#', 6)])
    const html = tacticTable('courseChanges', [d, d], 10)
    expect(html.split(cells('A&amp;B', '#5', 2, '4→1 (1/1)', '4→6 (1/1)'))).toHaveLength(3)
  })
})
