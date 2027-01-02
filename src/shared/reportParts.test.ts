import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { comboLines, comboTable, isLate, lateCounts, pickedMatch, pickedReportMatch, pointCounts, qrPart, scoreFlow, setFlows, versusCounts, videoPart, webLink } from './reportParts'
import { rallyFacts } from './analysis'
import type { ReportMatch } from './report'
import { attackBook } from './attackScout'
import { attackTable } from './attackTable'
import { BLOCK_TYPES, newBlock, readTemplates, widthsOf } from './customReport'
import { customReportHtml } from './customReportHtml'
import { sheetPlayers } from './playerSheet'
import { receptionTable } from './receptionTable'
import { serveTable } from './serveTable'
import { teamSummary } from './teamSummary'
import { REPORT_PRESETS, createReportPreset } from './reportPresets'
import { serveScout } from './serveScout'
import { setCounts } from './setScout'
import { lineupCourt } from './lineupCourt'
import { resolvePartScope, partMatchKey, readPartScope } from './reportPartScope'
import { reportScopedData, scopeInput } from './reportScopedData'

// Five rallies: a home serve received and killed by the away team; an away serve error; a home ace;
// a reception error (=) by the away team; an away attack error; an away attack blocked by the home team.
const DVW = `[3MATCH]
01/11/2026;11.00.43;;2026/27;;;;;1250;1;Z;;;;;
[3TEAMS]
HTH;HOME;1;;;;;;;
OPP;AWAY;0;;;;;;;
[3PLAYERS-H]
0;1;1;5;;;;;H-ONE;ONE;Home;;;2;False;
0;2;2;*;;;;;H-TWO;TWO;Home;;L;1;False;
[3PLAYERS-V]
1;9;3;1;;;;;A-NINE;NINE;Away;;;4;False;
[3SCOUT]
*01SQ-~~~16A;;;;;;;;1;1;1;1;100;;
a09RQ+~~~16AR;;;;;;;;1;1;1;1;102;;
a09AQ#PA~36BH1;;;;;;;;1;1;1;1;104;;
ap00:01;;;;;;;;1;1;1;1;114;;
a09SQ=~~~15B;;;;;;;;1;1;2;1;130;;
*p01:01;;;;;;;;1;1;2;1;140;;
*02SM#~~~16D;;;;;;;;1;1;2;1;150;;
*p02:01;;;;;;;;1;1;2;1;160;;
*02SQ+~~~16D;;;;;;;;1;1;2;1;170;;
a09RQ=~~~16D;;;;;;;;1;1;2;1;172;;
*p03:01;;;;;;;;1;1;2;1;174;;
*02SQ+~~~16D;;;;;;;;1;1;2;1;180;;
a09RQ#~~~16D;;;;;;;;1;1;2;1;182;;
a09AQ=PA~36BH1;;;;;;;;1;1;2;1;184;;
*p04:01;;;;;;;;1;1;2;1;186;;
*02SQ+~~~16D;;;;;;;;1;1;2;1;190;;
a09RQ#~~~16D;;;;;;;;1;1;2;1;192;;
a09AQ/PA~36BH1;;;;;;;;1;1;2;1;194;;
*01BQ#~~~16D;;;;;;;;1;1;2;1;195;;
*p05:01;;;;;;;;1;1;2;1;196;;
`

const d = parseDVW(DVW)
const home: ReportMatch[] = [{ d, side: '*', label: 'vs AWAY', id: 'm1' }]
const away: ReportMatch[] = [{ d, side: 'a', label: 'vs HOME', id: 'm1' }]

describe('more report parts', () => {
  it('narrows individual parts to dated recent matches or exact project IDs without widening', () => {
    const matches = [...away, { ...away[0], id: 'm2', d: { ...d, date: '2026-12-01' } }, { ...away[0], id: 'm3', d: { ...d, date: null } }]
    const b = { ...newBlock('attackTable'), scope: { recent: 1 } }
    const key = partMatchKey(b.id)
    expect(resolvePartScope(b, {}, matches)?.ids).toEqual(['m2'])
    expect(resolvePartScope(b, { [key]: '["m1"]' }, matches)?.ids).toEqual(['m1'])
    for (const value of ['[]', 'bad json', '["missing"]', '["m1","missing"]']) expect(resolvePartScope(b, { [key]: value }, matches)?.invalid).toBe(true)
    expect(resolvePartScope(b, {}, [matches[2]])?.invalid).toBe(true)
    expect(readPartScope({ recent: 3, rotation: 2, reception: '#' }, 'serveTable')).toEqual({ recent: 3 })
    expect(readPartScope({ recent: 3 }, 'text')).toBeUndefined()
    expect(readTemplates([{ id: 'test', name: 'scope', pages: [[b]] }])[0].pages[0][0].scope).toEqual({ recent: 1 })
  })
  it('says on the sheet, briefly and in its own language, which plays a part counts', () => {
    const b = { ...newBlock('attackTable'), id: 'b' }, on = (ids: string[]) => ({ 'b:matches': JSON.stringify(ids) })
    const many = ['2026-10-01', '2026-10-09', '2026-10-20'].map((date, i) => ({ ...away[0], id: `m${i}`, label: `${date} vs X`, d: { ...away[0].d, date } }))
    expect(resolvePartScope({ ...b, scope: { recent: 3 } }, {}, many)!.caption).toBe('Last 3 matches')
    expect(resolvePartScope({ ...b, scope: { recent: 1 } }, {}, many)!.caption).toBe('Last match')
    expect(resolvePartScope(b, on(['m1']), many)!.caption).toBe('2026-10-09 vs X')
    expect(resolvePartScope(b, on(['m0', 'm2']), many)!.caption).toBe('2 matches (01/10/2026 – 20/10/2026)') // not every name, over every chart
    expect(resolvePartScope({ ...b, scope: { reception: ['#'] } }, {}, away)!.caption).toMatch(/^# pass · \d+ rall/)
  })
  it('counts the matches again only when what a part counts changes', () => {
    const b = { ...newBlock('attackTable'), id: 'b', scope: { recent: 1 } }, words = { ...newBlock('text'), id: 'w' }
    const template = { id: 't', name: 't', pages: [[b, words]] }, key = (x: typeof template, c: Record<string, string>) => JSON.stringify(scopeInput(x, c))
    const was = key(template, {})
    expect(key({ ...template, name: 'renamed', pages: [[{ ...b, top: 9 }, { ...words, title: 'New' }]] }, { w: 'A comment', 'b:ink': 'x' })).toBe(was)
    expect(key(template, { 'b:matches': '["m1"]' })).not.toBe(was)
    expect(key({ ...template, pages: [[{ ...b, scope: { recent: 3 } }, words]] }, {})).not.toBe(was)
  })
  it('says so when a table has rallies but none of what it counts', () => {
    const b = { ...newBlock('attackTable'), id: 'b' }, data = reportScopedData([{ ...b, scope: { reception: ['#'] } }], {}, away, 'OPP', {}, {})
    const bare = { b: { ...data.b, stats: { ...data.b.stats!, attackers: [] } } }
    const html = customReportHtml({ ...data.b.stats!, team: data.b.stats!.book, template: { id: 't', name: 't', pages: [[b]] }, calls: ['', '', ''], partData: bare })
    expect(html).toMatch(/<b>Attack<\/b><\/div><div class="nothing">No plays match these conditions/) // still says which part it is
  })
  it('uses whole completed rallies for the selected team, and shares scoped data across parts', () => {
    const b = { ...newBlock('attackTable'), scope: { reception: ['#' as const] } }
    const c = { ...newBlock('attackPie'), scope: b.scope }
    const template = { id: 'test', name: 'scope', pages: [[b, c]] }
    const original = d.plays.length
    const scoped = reportScopedData(template.pages.flat(), {}, away, 'OPP', {}, {})
    expect(scoped[b.id].matches[0].d.rallies).toHaveLength(2)
    expect(scoped[b.id].matches[0].d.plays.some(p => p.side === '*')).toBe(true)
    expect(scoped[b.id].stats?.attackers[0].all.n).toBe(2)
    expect(scoped[b.id].stats).toBe(scoped[c.id].stats)
    expect(d.plays).toHaveLength(original)
    const rotation = rallyFacts(d).find(f => f.rec.a?.effect === '#')!.rot.a!
    const combined = resolvePartScope({ ...b, scope: { reception: ['#'], rotation } }, {}, away)!
    expect(combined.matches[0].d.rallies).toHaveLength(rallyFacts(d).filter(f => f.rec.a?.effect === '#' && f.rot.a === rotation).length)
    const none = resolvePartScope({ ...b, scope: { reception: ['!'] } }, {}, away)
    expect(none?.emptyRallies).toBe(true)
    expect(none?.invalid).toBe(false)
    const data = scoped[b.id].stats!
    const html = customReportHtml({ ...data, team: data.book, template, calls: ['', '', ''], partData: scoped })
    expect(html).toContain('# pass · 2 rallies')
    expect(html).toContain('class="part-scope"')
    const content = { [partMatchKey(b.id)]: '["unavailable"]' }
    const invalid = reportScopedData(template.pages.flat(), content, away, 'OPP', {}, {})
    expect(invalid[b.id].stats).toBeUndefined()
    expect(customReportHtml({ ...data, team: data.book, template, calls: ['', '', ''], partData: invalid })).toContain('部品の対象試合を確認してください')
  })
  it('takes several reception evaluations together, and reads a single one saved before', () => {
    const b = newBlock('attackPie'), rallies = (reception: unknown) => resolvePartScope({ ...b, scope: readPartScope({ reception }, 'attackPie') }, {}, away)!.matches[0].d.rallies.length
    const both = rallyFacts(d).filter(f => f.rec.a && f.rec.a.effect !== '!')
    const grades = [...new Set(both.map(f => f.rec.a!.effect))]
    expect(grades.length).toBeGreaterThan(1)
    expect(rallies(grades)).toBe(both.length)
    expect(readPartScope({ reception: '#' }, 'attackPie')).toEqual({ reception: ['#'] })
    expect(readPartScope({ reception: ['+', 'x', '#', '+'] }, 'clutchChoices')).toEqual({ reception: ['#', '+'] })
    expect(readPartScope({ reception: [] }, 'attackPie')).toBeUndefined()
    expect(readPartScope({ reception: ['#'], rotation: 2 }, 'clutchChoices')).toEqual({ reception: ['#'] })
    expect(readPartScope({ reception: ['#'] }, 'afterFailure')).toBeUndefined()
  })
  it('resolves legacy score labels uniquely and never replaces a missing explicit match with the latest', () => {
    expect(pickedReportMatch(away, 'm1')).toBe(away[0])
    expect(pickedReportMatch(away, away[0].label)).toBe(away[0])
    expect(pickedReportMatch(away, 'missing')).toBeNull()
    expect(pickedReportMatch([...away, { ...away[0], id: 'm2' }], away[0].label)).toBeNull()
  })
  it('renders every ready-made form with parsed scout data using the editor HTML generator', () => {
    const team = 'OPP', book = attackBook([d], team), scout = serveScout([d], team), sets = setCounts([d], team)
    const players = sheetPlayers(scout, [...book.hitters.values()].map(h => h.a), sets)
    for (const preset of REPORT_PRESETS) {
      const template = { id: 'test', ...createReportPreset(preset, s => s) }
      const content = Object.fromEntries(template.pages.flat().filter(b => b.type === 'playerCard').map(b => [b.id, players[0].key]))
      const html = customReportHtml({ team: book, template, content, players, book, receivers: receptionTable([d], team), attackers: attackTable([d], team), servers: serveTable([d], team), sets, lineup: lineupCourt([d], team), summary: teamSummary([d], team), calls: ['', '', ''], matches: away })
      expect(html, preset.id).toContain('<!doctype html>')
      expect(html.match(/<div class="page">/g), preset.id).toHaveLength(template.pages.length)
      expect(html, preset.id).not.toMatch(/(?:width|height|style)="[^"]*NaN/)
    }
  })
  it('sorts each point by how it was won', () => {
    expect(pointCounts(home)).toEqual({ won: { attack: 0, block: 1, serve: 1, error: 3, total: 5 }, lost: { attack: 1, block: 0, serve: 0, error: 0, total: 1 } })
    expect(pointCounts(away).won).toEqual(pointCounts(home).lost)
  })
  it('follows the score through each set, from the team\'s side', () => {
    expect(setFlows(home[0])).toEqual([{ set: 1, diffs: [0, -1, 0, 1, 2, 3, 4], ours: [0, 0, 1, 2, 3, 4, 5], theirs: [0, 1, 1, 1, 1, 1, 1], us: 5, them: 1 }])
    expect(scoreFlow(home[0], 'b')).toContain('5-1')
    expect(pickedMatch(home, 'nope')).toBe(home[0])
    expect(pickedMatch([], undefined)).toBeNull()
  })
  it('counts the late game apart: from 20 points (10 in the fifth set)', () => {
    const facts = rallyFacts(d)
    expect(facts.every(f => !isLate(f))).toBe(true)
    const late = { ...facts[0], plays: [{ ...facts[0].plays[0], score: { home: 20, away: 3 } }] }
    expect(isLate(late)).toBe(true)
    expect(isLate({ ...late, set: 5, plays: [{ ...late.plays[0], score: { home: 9, away: 9 } }] })).toBe(false)
    const { early, late: l } = lateCounts(home)
    expect([early.won, early.lost, l.won + l.lost]).toEqual([5, 1, 0])
    expect([early.bp, early.bpWon, early.so, early.soWon]).toEqual([5, 4, 1, 1])
  })
  it('counts both teams over the same matches', () => {
    const { team, opp } = versusCounts(home)
    expect(team).not.toEqual(opp)
    expect(versusCounts(away).team).toEqual(opp)
  })
  it('groups the attacks by combination, most used first', () => {
    const lines = comboLines(away)
    expect(lines.reduce((s, l) => s + l.att, 0)).toBe(3)
    expect(lines[0]).toMatchObject({ att: 3, kill: 1, err: 1, blo: 1 })
    expect(lines[0].hitters[0].n).toBe(3)
    expect(comboTable(away, 8)).toContain('<th>Kill%</th>')
  })
  it('keeps a link only when it is a web address, and draws it as a button and a QR code', () => {
    expect(webLink(' https://youtu.be/abc ')).toBe('https://youtu.be/abc')
    expect(webLink('javascript:alert(1)')).toBeNull()
    expect(webLink('https://x.com/a"onclick')).toBeNull()
    const v = videoPart('https://www.youtube.com/watch?v=abc', 'Watch', true)
    expect(v).toContain('href="https://www.youtube.com/watch?v=abc"'); expect(v).toContain('YouTube'); expect(v).toContain('class="qr"')
    expect(videoPart('https://youtu.be/abc', 'Watch', false)).not.toContain('class="qr"')
    expect(videoPart(null, 'Watch', true)).not.toContain('href')
    expect(qrPart('https://youtu.be/abc')).toContain('<svg class="qr"')
    expect(qrPart(null)).toContain('none')
  })

  it('draws each new part on a sheet, with what is written for it', () => {
    const types = ['attackCombos', 'insights', 'setPlaces', 'versus', 'pointShare', 'scoreFlow', 'lateGame', 'playerCard', 'playerSummary', 'qr', 'video'] as const
    types.forEach(t => expect(BLOCK_TYPES).toContain(t))
    const parts = types.map(type => ({ ...newBlock(type), id: type }))
    const book = attackBook([d], 'OPP'), attackers = attackTable([d], 'OPP')
    const players = sheetPlayers(null, [...book.hitters.values()].map(h => h.a), [])
    const html = customReportHtml({ team: book, template: { id: 't', name: 'x', pages: [parts] }, players, book, receivers: receptionTable([d], 'OPP'), attackers, servers: serveTable([d], 'OPP'), sets: [], lineup: [], summary: teamSummary([d], 'OPP'), calls: ['', '', ''], matches: away,
      content: { playerCard: players[0]?.key ?? '', qr: 'https://youtu.be/abc', video: 'https://youtu.be/abc', scoreFlow: 'm1' } })
    for (const s of ['Attack by combination', 'Insights', 'Set places by rotation', 'Team vs opponents', 'Points won and lost', 'Score by set', 'From 20 points', 'class="pcard"', 'Player summary', 'NINE', '<svg class="qr"', 'class="video-btn"', '1-5']) expect(html).toContain(s)
  })
  it('reads the lineup colours and the point size, and drops what is not a colour', () => {
    const [t] = readTemplates([{ id: 't', name: 'x', lineup: { player: '#112233', libero: 'red', setter: '#aabbcc' }, pages: [[{ id: 'a', type: 'attack', width: 4, look: { dotSize: 0.6 } }, { id: 'b', type: 'serve', width: 1, look: { dotSize: 9 } }]] }])
    expect(t.lineup).toEqual({ player: '#112233', setter: '#AABBCC' })
    expect(t.pages[0][0].look?.dotSize).toBe(0.6); expect(t.pages[0][1].look?.dotSize).toBeUndefined()
  })
  it('keeps each new part at a width it can take', () => {
    const [t] = readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'a', type: 'qr', width: 4 }, { id: 'b', type: 'versus', width: 1 }, { id: 'c', type: 'attackCombos', width: 2, top: 3 }, { id: 'd', type: 'video', width: 2, plain: true }]] }])
    expect(t.pages[0].map(b => b.width)).toEqual([widthsOf('qr')[0], widthsOf('versus')[0], 4, 2])
    expect(t.pages[0][2].top).toBe(3); expect(t.pages[0][3].plain).toBe(true)
  })
})
