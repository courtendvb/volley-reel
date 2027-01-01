import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { attackBook } from './attackScout'
import { attackTable } from './attackTable'
import { newBlock, type BlockType, type ReportContent } from './customReport'
import { customReportHtml } from './customReportHtml'
import { sheetPlayers } from './playerSheet'
import type { ReportMatch } from './report'
import { reportScopedData, scopeInput } from './reportScopedData'
import { setCounts } from './setScout'
import { teamSummary } from './teamSummary'

// The home team receives four times: number 1 sets three of them, number 3 one.
const rally = (setter: string, n: number) => `a09SQ-~~~16A;;;;;;;;1;1;1;1;${n}00;;
*02RQ#~~~16AR;;;;;;;;1;1;1;1;${n}02;;
*${setter}EH#~~~36B;;;;;;;;1;1;1;1;${n}03;;
*02AH#V5~46BH1;;;;;;;;1;1;1;1;${n}04;;
*p0${n}:00;;;;;;;;1;1;1;1;${n}14;;
`
const match = (setters: string[]) => parseDVW(`[3MATCH]
01/11/2026;11.00.43;;2026/27;;;;;1250;1;Z;;;;;
[3TEAMS]
HTH;HOME;1;;;;;;;
OPP;AWAY;0;;;;;;;
[3PLAYERS-H]
0;1;1;5;;;;;H-ONE;ONE;Home;;;5;False;
0;2;2;*;;;;;H-TWO;TWO;Home;;;2;False;
0;3;3;*;;;;;H-THREE;THREE;Home;;;5;False;
[3PLAYERS-V]
1;9;4;1;;;;;A-NINE;NINE;Away;;;4;False;
[3SCOUT]
${setters.map((s, i) => rally(s, i + 1)).join('')}`)

const both = match(['01', '01', '01', '03']), first = match(['01', '01'])
const list: ReportMatch[] = [{ d: both, side: '*', label: 'vs AWAY', id: 'm1' }, { d: first, side: '*', label: 'vs AWAY 2', id: 'm2' }]
const dvws = list.map(m => m.d), sets = setCounts(dvws, 'HTH')
const key = (jersey: number) => sets.find(s => s.jersey === jersey)!.key
function draw(type: BlockType, content: ReportContent = {}): string {
  const book = attackBook(dvws, 'HTH'), template = { id: 't', name: 'x', pages: [[{ ...newBlock(type), id: 'b' }]] }
  const input = scopeInput(template, content)
  return customReportHtml({ team: book, template, book, sets, content, matches: list, players: sheetPlayers(null, [...book.hitters.values()].map(h => h.a), sets),
    receivers: [], attackers: attackTable(dvws, 'HTH'), servers: [], lineup: [], summary: teamSummary(dvws, 'HTH'), calls: ['', '', ''],
    partData: reportScopedData(input.blocks, input.content, list, 'HTH', {}, {}) }).split('<body')[1]
}

describe('the setter of a set part', () => {
  it('is whoever set most, or the whole team by rotation, until one is chosen', () => {
    expect(sets.map(s => [s.jersey, s.total.n])).toEqual([[1, 5], [3, 1]])
    expect(draw('sets')).toContain('#1 ONE · 5 sets')
    expect(draw('setPlaces')).toContain('#1 ONE')
    expect(draw('rotationSets')).toContain('</b> · all passes · 6 sets')
  })
  it('is the one chosen for this opponent', () => {
    const content = { b: key(3) }
    expect(draw('sets', content)).toContain('#3 THREE · 1 sets')
    const places = draw('setPlaces', content)
    expect(places).toContain('#3 THREE'); expect(places).toContain('<span>1 sets</span>'); expect(places).not.toContain('#1 ONE')
    expect(draw('rotationSets', content)).toContain('#3 THREE · all passes · 1 sets')
  })
  it('is never swapped for another where the chosen one gave no sets', () => {
    for (const type of ['sets', 'setPlaces', 'rotationSets'] as const) {
      const html = draw(type, { b: key(3), 'b:matches': '["m2"]' })
      expect(html).toContain('No plays match these conditions'); expect(html).not.toContain('ONE')
    }
  })
  it('is drawn from the matches chosen for the part', () => {
    for (const type of ['sets', 'setPlaces', 'rotationSets'] as const) expect(draw(type, { b: key(3), 'b:matches': '["m1"]' })).toContain('#3 THREE')
  })
})
