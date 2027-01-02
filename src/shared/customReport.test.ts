import { describe, expect, it } from 'vitest'
import { attackBook, slotChart } from './attackScout'
import { usualRule, readFavorites, reusePart, searchReports, withoutTemplateContent, BLOCK_TYPES, PART_GROUPS, DEFAULT_TEMPLATE, newBlock, readContents, readSavedReports, readTemplates, type Block, rowStyle, styleValue } from './customReport'
import { recordVersion, versionPaper, copyReportParts } from './reportEdits'
import { TACTICS, tacticTitles } from './reportTactics'
import { colorCell, blockPlayers, customReportHtml, partLook, teamAverage } from './customReportHtml'
import { COURT_LOOK } from './serveScoutHtml'
import { lineupCourt } from './lineupCourt'
import { sheetPlayers } from './playerSheet'
import { teamSummary } from './teamSummary'
import { attackTable, efficiency } from './attackTable'
import { serveTable } from './serveTable'
import { serveScout, zoneLanding } from './serveScout'
import { resizeSplit, splitServer, startSplit, unsplit } from './serveSplit'
import { receptionScore, receptionTable } from './receptionTable'
import type { ParsedDVW, Play } from './types'

// IRI (away) receives: its 5 passes a float (#) and attacks it for a point; its 6 passes a jump serve
// badly (=); its 5 passes a second float (+) and 6 attacks it into the block.
const play = (rallyId: number, side: string, skill: string, jersey: number, effect: string, type = 'M'): Partial<Play> =>
  ({ rallyId, side: side as Play['side'], skill, jersey, playerKey: `${side === 'a' ? 'IRI' : 'JPN'}${jersey}`, effect, startZone: 4, endZone: 6, endSub: null, code: `a${String(jersey).padStart(2, '0')}${skill}${type}${effect}~~~46` })
const d = {
  date: '2026-10-02', teams: [{ code: 'jpn', name: 'Japan' }, { code: 'iri', name: 'Iran' }], codeNames: {}, rallies: [],
  players: {
    a5: { key: 'IRI5', side: 'a', jersey: 5, firstName: 'Mobin', lastName: 'Nasri', role: 'OH' },
    a6: { key: 'IRI6', side: 'a', jersey: 6, firstName: 'Amin', lastName: 'Kazemi', role: 'OH' },
  },
  plays: [
    play(1, 'a', 'R', 5, '#'), play(1, 'a', 'A', 5, '#'),
    play(2, 'a', 'R', 6, '=', 'Q'),
    play(3, 'a', 'R', 5, '+'), play(3, 'a', 'A', 6, '/'),
  ].map((p, i) => ({ id: i, setNum: 1, ...p })),
} as unknown as ParsedDVW

const book = attackBook([d], 'IRI')
const players = sheetPlayers(null, [...book.hitters.values()].map(h => h.a), [])
const receivers = receptionTable([d], 'IRI')
const attackers = attackTable([d], 'IRI')
const servers = serveTable([d], 'IRI')
// Rally 1 is won by the receiving side.
const won = receptionTable([{ ...d, rallies: [{ id: 1, setNum: 1, serveTime: 0, lastActionTime: 1, pointTime: 1, wonBy: 'a' }] }], 'IRI')

describe('attack table', () => {
  it('splits each attacker’s attacks by whether they followed a reception, and by its pass', () => {
    const five = attackers.find(a => a.jersey === 5)!, six = attackers.find(a => a.jersey === 6)!
    expect(five.rec).toEqual({ n: 1, kill: 1, error: 0, blocked: 0 })
    expect(five.good.n).toBe(1)
    expect(six.all.blocked).toBe(1)
    expect(efficiency(six.all)).toBe(-1)
  })
})

describe('where a coded ball is drawn', () => {
  it('moves into the quarter of the zone the sub-zone names', () => {
    const at = (endSub: string | null) => zoneLanding({ id: 1, endZone: 8, endSub })!
    const [x, depth] = [0.5, 0.5]
    expect(Math.sign(at('A')[0] - x)).toBe(1)
    expect(Math.sign(at('A')[1] - depth)).toBe(1)
    expect(Math.sign(at('C')[0] - x)).toBe(-1)
    expect(Math.sign(at('C')[1] - depth)).toBe(-1)
    for (const sub of ['A', 'B', 'C', 'D', null]) for (const v of at(sub)) expect(Math.abs(v - 0.5)).toBeLessThan(1 / 6)
  })
})

describe('a chart part\'s own look', () => {
  it('keeps only known choices, and a fan only on an attack part', () => {
    const [t] = readTemplates([{ id: 'x', name: 'x', pages: [[
      { id: 'a', type: 'attack', width: 4, look: { fan: true, cone: 'none', heat: 'yes', fanClear: 0.4, odd: 1 } },
      { id: 's', type: 'serve', width: 1, look: { fan: true, cone: 'triangle', fanClear: 0.4 } },
      { id: 't', type: 'text', width: 2, look: { cone: 'none' } },
      { id: 'u', type: 'serve', width: 1, look: { cone: 'square' } },
    ]] }])
    expect(t.pages[0].map(b => b.look)).toEqual([{ fan: true, cone: 'none', fanClear: 0.4 }, { cone: 'triangle' }, undefined, undefined])
  })
  it('lays what was changed over the report\'s look', () => {
    const fanLook = { ...COURT_LOOK, fan: true, lines: false, dots: false, heat: false, cone: 'none' as const }
    const attack: Block = { id: 'a', type: 'attack', width: 4, look: { cone: 'none' } }
    const serve: Block = { id: 's', type: 'serve', width: 1 }
    expect(partLook(attack, COURT_LOOK).cone).toBe('none')
    expect(partLook(serve, COURT_LOOK).cone).toBe('polygon')
    expect(partLook({ ...attack, look: { fan: false } }, COURT_LOOK, fanLook)).toMatchObject({ fan: false, lines: true, cone: 'polygon' })
    expect(partLook({ ...attack, look: { fan: true, lines: true } }, COURT_LOOK)).toMatchObject({ fan: true, lines: false, cone: 'none' })
    expect(partLook({ ...attack, look: { fan: true, heat: true, fanClear: 0.4 } }, COURT_LOOK)).toMatchObject({ fan: true, heat: true, fanClear: 0.4, dots: false })
    expect(partLook({ ...attack, look: { heat: false } }, COURT_LOOK, { ...fanLook, heat: true })).toMatchObject({ fan: true, heat: false })
    expect(partLook(serve, COURT_LOOK, fanLook).fan).toBeUndefined()
  })
})

describe('a court drawing part\'s zoom', () => {
  it('is kept for court drawing parts only, within its range', () => {
    const [t] = readTemplates([{ id: 'x', name: 'x', pages: [[
      { id: 'a', type: 'board', width: 2, zoom: 150 }, { id: 'b', type: 'board', width: 2, zoom: 999 }, { id: 'c', type: 'attack', width: 4, zoom: 150 }, { id: 'd', type: 'board', width: 2, zoom: 100 },
    ]] }])
    expect(t.pages[0].map(b => b.zoom)).toEqual([150, undefined, undefined, undefined])
  })
})

describe('saved reports', () => {
  it('reads back what it was saved with, and drops what is not one', () => {
    const one = { id: 'abc', name: 'IRI', savedAt: '2026-12-18', template: { ...DEFAULT_TEMPLATE, id: 'abc', name: 'IRI' }, content: { setter: 'note' }, team: 'IRI', matches: ['m1'], calls: ['K1', '', ''], roles: { IRI5: 'OH' }, view: { look: { grid: false }, attackView: 'fan', photos: false } }
    const [back] = readSavedReports([one, { id: 'x' }, null])!
    expect(back).toMatchObject({ id: 'abc', content: { setter: 'note' }, matches: ['m1'], roles: { IRI5: 'OH' }, view: { attackView: 'fan', photos: false } })
    expect(back.template.pages).toHaveLength(DEFAULT_TEMPLATE.pages.length)
    expect(readSavedReports([])).toBeUndefined()
  })
  it('preserves checked source revisions and the report season while reading old reports', () => {
    const saved = { id: 'abc', name: 'IRI', team: 'IRI', template: DEFAULT_TEMPLATE, matches: ['m1', 'm2'], sourceRevisions: { m1: '0123456789abcdef', m2: 'invalid', another: '0123456789abcdef' }, codeTableId: '' }
    expect(readSavedReports([saved])![0]).toMatchObject({ sourceRevisions: { m1: '0123456789abcdef' }, codeTableId: '' })
    expect(readSavedReports([saved])![0].sourceRevisions).toEqual({ m1: '0123456789abcdef' })
    const { sourceRevisions: _rev, codeTableId: _table, ...old } = saved
    expect(readSavedReports([old])![0].sourceRevisions).toBeUndefined()
    expect(readSavedReports([old])![0].codeTableId).toBeUndefined()
  })
})

describe('serve table', () => {
  it('counts spin serves, the rallies won and the other team’s passes', () => {
    const serving = { ...d, plays: [
      { ...play(1, 'a', 'S', 5, '-'), setNum: 1 }, { ...play(1, '*', 'R', 2, '#'), setNum: 1 },
      { ...play(2, 'a', 'S', 5, '=', 'Q'), setNum: 1 },
    ] as Play[], rallies: [{ id: 1, setNum: 1, serveTime: 0, lastActionTime: 1, pointTime: 1, wonBy: 'a' as const }] }
    const [five] = serveTable([serving], 'IRI')
    expect(five.all).toEqual({ n: 2, ace: 0, half: 0, error: 1, won: 1, received: 1, good: 1 })
    expect(five.spin).toBe(1)
    expect(five.turns).toBe(1) // the rally won keeps the turn going
  })

  it('starts a new turn after a rally lost', () => {
    const rally = (id: number, wonBy: 'a' | '*') => ({ id, setNum: 1, serveTime: 0, lastActionTime: 1, pointTime: 1, wonBy })
    const serving = { ...d, plays: [1, 2, 3].map(id => ({ ...play(id, 'a', 'S', 5, '-'), setNum: 1 })) as Play[], rallies: [rally(1, 'a'), rally(2, '*'), rally(3, 'a')] }
    const [five] = serveTable([serving], 'IRI')
    expect([five.turns, five.all.won]).toEqual([2, 2])
  })
})

describe('reception table', () => {
  it('counts the receptions whose rally the team won', () => {
    expect(won.map(r => r.so)).toEqual([1, 0])
  })

  it('averages the points of each evaluation, the usual or the ones set', () => {
    expect(receivers.map(r => receptionScore(r))).toEqual([3.5, 0])
    expect(receptionScore(receivers[0], { '#': 10 })).toBe(6.5)
  })

  it('splits passes by serve and first attacks by who received', () => {
    const [five, six] = receivers
    expect(five).toMatchObject({ jersey: 5, n: 2, fbso: 1 })
    expect(five.by.float).toEqual({ n: 2, good: 2, bad: 0 })
    expect(five.own).toEqual({ n: 1, kill: 1, lost: 0 })
    expect(six.by.jump).toEqual({ n: 1, good: 0, bad: 1 })
    expect(six.other).toEqual({ n: 1, kill: 0, lost: 1 })
  })
})

describe('the basics', () => {
  const at = (date: string, scores: [number, number][]) => ({ ...d, date, setScores: scores, rallies: [], info: null }) as unknown as ParsedDVW

  it('lists the latest five results, the team’s points first', () => {
    const list = [1, 2, 3, 4, 5, 6].map(n => at(`2026-10-0${n}`, [[18, 25], [20, 25], [23, 25]]))
    const s = teamSummary(list, 'IRI')
    expect(s.recent).toHaveLength(5)
    expect(s.recent[0]).toEqual({ date: '2026-10-06', opponent: 'Japan', won: 3, lost: 0, sets: '25-18 25-20 25-23' })
    expect(s.sets).toBe(18)
  })
})

describe('the court', () => {
  const six = [1, 2, 3, 4, 5, 6]
  const match = {
    date: '2026-10-02', teams: [{ code: 'jpn', name: 'Japan' }, { code: 'iri', name: 'Iran' }], codeNames: {}, info: null,
    // Set 2 starts the same order one rotation on; 7 comes on for one rally of the two.
    players: Object.fromEntries([...six, 7].map(n => [`a${n}`, { key: `IRI${n}`, side: 'a', jersey: n, firstName: '', lastName: `P${n}`, sets: n === 7 ? ['*', null] : [n, n === 6 ? 1 : n + 1] }])),
    plays: [1, 2].map((set, i) => ({ id: i, rallyId: i, setNum: set, side: 'a', skill: 'S', jersey: 1, playerKey: 'IRI1', effect: '+', code: 'a01SM+', homeRot: 1, awayRot: 1 })),
    rallies: [{ id: 0, setNum: 1, wonBy: 'a', court: { home: [], away: six } }, { id: 1, setNum: 2, wonBy: '*', court: { home: [], away: [1, 2, 3, 4, 5, 7] } }],
  } as unknown as ParsedDVW

  it('puts the usual six in their zones, with each player’s share of the rallies', () => {
    const court = lineupCourt([match], 'IRI')
    expect(court.filter(p => p.zone).map(p => p.jersey)).toEqual(six)
    expect(court.find(p => p.jersey === 6)!.rate).toBe(0.5)
    expect(court.find(p => p.jersey === 7)).toMatchObject({ zone: null, rate: 0.5, sets: 1, setsOf: 2 })
  })

  it('turns the six so the setter is in Zone1', () => {
    const zones = lineupCourt([match], 'IRI', { IRI3: 'S' }).filter(p => p.zone).map(p => [p.jersey, p.zone])
    expect(zones).toEqual([[1, 5], [2, 6], [3, 1], [4, 2], [5, 3], [6, 4]])
  })
})

describe('custom report', () => {
  const block = (who: string): Block => ({ id: 'a', type: 'attack', width: 1, who })

  it('chooses a chart block’s players by position, by count, or as picked', () => {
    const at = (who: string, type: 'attack' | 'serve' = 'attack', keys?: string[]) => blockPlayers({ ...block(who), type, keys }, players).map(p => p.jersey).sort()
    expect(at('positions')).toEqual([5, 6])
    expect(at('picked', 'attack', ['IRI6'])).toEqual([6])
    expect(blockPlayers(block('positions'), players.map(p => ({ ...p, role: null })))).toHaveLength(2) // no positions: the most used
  })

  it('keeps attackers with no assigned position when some positions are known', () => {
    const mixed = players.map(p => ({ ...p, role: p.jersey === 5 ? 'OH' as const : null }))
    expect(blockPlayers(block('positions'), mixed).map(p => p.jersey)).toEqual([5, 6])
  })

  it('reads the older choices of players as the two there are now', () => {
    const [t] = readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'a', type: 'attack', who: 'all:OH' }, { id: 'b', type: 'serve', who: 'key:IRI5' }]] }])
    expect(t.pages[0]).toMatchObject([{ who: 'positions' }, { who: 'picked', keys: ['IRI5'] }])
  })

  it('draws an attack row: each picked player once for each attack asked for', () => {
    const template = { id: 't', name: 'x', pages: [[{ id: 'row', type: 'attack' as const, width: 4 as const, who: 'picked', keys: ['IRI5'], slots: ['every', 'pipe'] }]] }
    const html = customReportHtml({ team: book, template, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(html.match(/class="pname"/g)).toHaveLength(1)
    expect(html.match(/class="pname again"/g)).toHaveLength(1) // the same player next to it
    expect(html).toContain('grid-column: 1 / span 1')
  })

  it('reads an attack part saved as one chart a player as a row', () => {
    const [t] = readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'a', type: 'attack', width: 1, who: 'key:IRI5', slot: 'pipe' }]] }])
    expect(t.pages[0][0]).toMatchObject({ width: 4, who: 'picked', keys: ['IRI5'], slots: ['pipe'] })
  })

  it('draws the lineup on its own, the others beside it only at half the page; the basics without it when asked', () => {
    const lineup = [{ key: 'IRI5', jersey: 5, name: 'Mobin Nasri', role: 'OH' as const, zone: 4, rate: 1, sets: 1, setsOf: 1, libero: false }, { key: 'IRI6', jersey: 6, name: 'Amin Kazemi', role: 'OH' as const, zone: null, rate: 0.2, sets: 1, setsOf: 1, libero: false }]
    const draw = (pages: Block[][]) => customReportHtml({ team: book, template: { id: 't', name: 'x', pages }, players, book, receivers, attackers, servers, sets: [], lineup: lineup as never, summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(newBlock('lineup').width).toBe(2)
    const half = draw([[{ id: 'l', type: 'lineup', width: 2 }]]), quarter = draw([[{ id: 'l', type: 'lineup', width: 1 }]])
    expect(half).toContain('class="bench"'); expect(half).toContain('Kazemi')
    expect(quarter).not.toContain('class="bench"'); expect(quarter).toContain('lineup alone'); expect(quarter).toContain('Nasri')
    const basics = draw([[{ id: 'b', type: 'basic', width: 4, plain: true }]])
    expect(basics).toContain('class="facts"'); expect(basics).not.toContain('class="floor"')
    expect(readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'b', type: 'basic', width: 4, plain: true }, { id: 'l', type: 'lineup', width: 4 }]] }])[0].pages[0]).toMatchObject([{ plain: true }, { width: 2 }])
  })

  it('staggers a narrow lineup when a name is too long for its room, else keeps the rows level', () => {
    const six = (name: string) => [1, 2, 3, 4, 5, 6].map(z => ({ key: `k${z}`, jersey: z, name: z === 3 ? name : `A B${z}`, role: null, zone: z, rate: 1, sets: 1, setsOf: 1, libero: false }))
    const draw = (lineup: unknown) => customReportHtml({ team: book, template: { id: 't', name: 'x', pages: [[{ id: 'l', type: 'lineup', width: 1 }]] }, players, book, receivers, attackers, servers, sets: [], lineup: lineup as never, summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    const ys = (html: string) => [...html.matchAll(/<circle cx="[\d.]+" cy="([\d.]+)" r="20" fill="#(?!000000)/g)].map(m => Number(m[1]))
    expect(new Set(ys(draw(six('Ito')))).size).toBe(2) // two rows
    expect(new Set(ys(draw(six('Kazemizadehfar')))).size).toBe(4) // the middle and the edges apart
    expect(draw(six('Kazemizadehfar'))).not.toContain('textLength') // room enough once staggered
  })

  it("shows the picked player's photo, or their number when there is none, at a quarter of the page only", () => {
    const one = players[0]
    const draw = (content: Record<string, string>, faces?: Record<string, string>) => customReportHtml({ team: book, template: { id: 't', name: 'x', pages: [[{ id: 'f', type: 'photo', width: 1 }]] }, content, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''], faces })
    expect(draw({})).toContain('class="face none"')
    expect(draw({ f: one.key }, { [one.key]: 'data:image/png;base64,AA' })).toContain('<img src="data:image/png;base64,AA"')
    expect(draw({ f: one.key })).toContain(`>${one.jersey}</b></div>`)
    expect(newBlock('photo').width).toBe(1)
    expect(readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'f', type: 'photo', width: 4 }]] }])[0].pages[0][0].width).toBe(1)
  })

  it('writes on lines, centred or to the right, when asked', () => {
    const draw = (b: Partial<Block>) => customReportHtml({ team: book, template: { id: 't', name: 'x', pages: [[{ id: 'm', type: 'memo', width: 2, ...b } as Block]] }, content: { m: 'Note' }, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(draw({ height: 60 })).toContain('<div class="memo" style="min-height: 60mm">')
    expect(readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'm', type: 'memo', width: 2, height: 999 }, { id: 'n', type: 'memo', width: 2, height: 25 }, { id: 'o', type: 'memo', width: 2, height: 60 }]] }])[0].pages[0].map(b => b.height)).toEqual([undefined, undefined, 60])
    expect(draw({})).not.toContain(' ruled'); expect(draw({ ruled: true, align: 'center' })).toContain('class="cell  ruled align-center"')
    expect(readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'm', type: 'memo', width: 2, ruled: true, align: 'right' }, { id: 'h', type: 'heading', width: 4, ruled: true, align: 'center' }]] }])[0].pages[0]).toMatchObject([{ ruled: true, align: 'right' }, { id: 'h' }])
  })

  it('lists every kind of part once under a heading', () => {
    const listed = PART_GROUPS.flatMap(g => [...g.types])
    expect([...listed].sort()).toEqual([...BLOCK_TYPES].sort())
  })

  it('draws the analysis parts from the team\'s matches, each at its own width', () => {
    const i = d.teams.findIndex(x => x.code.toUpperCase() === 'IRI'), matches = [{ d, side: (i === 0 ? '*' : 'a') as '*' | 'a', label: 'vs X' }]
    const parts = (['rotationTable', 'recAttack', 'sideOut'] as const).map(type => ({ ...newBlock(type), id: type }))
    expect(parts.map(b => b.width)).toEqual([1, 4, 4])
    const html = customReportHtml({ team: book, template: { id: 't', name: 'x', pages: [parts] }, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''], matches })
    expect([...html.matchAll(/>(P\d)</g)].map(m => m[1])).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6'])
    expect(html).toContain('Attack after reception'); expect(html).toContain('<th colspan="2"># pass</th>'); expect(html).toContain('>Team<')
    expect(html).toContain('>vs X<'); expect(html).toContain('>Opponents<')
    const [t] = readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'a', type: 'sideOut', width: 2 }]] }])
    expect(t.pages[0][0].width).toBe(4) // always the whole page
  })

  it('colours the tables\' headings as the report says, the words in black or white', () => {
    expect(readTemplates([{ id: 't', name: 'x', head: '#1d4ed8', pages: [[]] }])[0].head).toBe('#1D4ED8')
    expect(readTemplates([{ id: 'u', name: 'y', head: 'red', pages: [[]] }])[0].head).toBeUndefined()
    const draw = (head?: string) => customReportHtml({ team: book, template: { id: 't', name: 'x', head, pages: [[]] }, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(draw('#1D4ED8')).toContain('.rec th { background: #1D4ED8; color: #FFFFFF; }')
    expect(draw('#FDE68A')).toContain('.rec th { background: #FDE68A; color: #0F172A; }')
    expect(draw()).not.toContain('color: #FFFFFF; }</style>')
  })

  it('counts the sets of each rotation, of the passes chosen', () => {
    const dist = (n: number) => ({ n, by: { pipe: 0, right: 0, middle: n, left: 0 } })
    const sets = [{ key: 's', jersey: 1, name: 'S', role: 'S' as const, player: null, total: dist(3), passes: {}, calls: {}, rots: { 6: { '#': dist(2), '!': dist(1) } } }]
    const draw = (passes?: ('#' | '+')[]) => customReportHtml({ team: book, template: { id: 't', name: 'x', pages: [[{ id: 'r', type: 'rotationSets' as const, width: 4 as const, passes }]] }, players, book, receivers, attackers, servers, sets, lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect([...draw().matchAll(/>(P\d)</g)].map(m => m[1])).toEqual(['P1', 'P6', 'P5', 'P4', 'P3', 'P2'])
    expect(draw()).toContain('all passes · 3 sets')
    expect(draw(['#'])).toContain('# pass · 2 sets')
    expect(readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'r', type: 'rotationSets', width: 2 }, { id: 's', type: 'sets', width: 2 }]] }])[0].pages[0].map(b => b.width)).toEqual([2, 4])
  })

  it('draws a memo’s lines, a divider, type and picture sizes, and leaves out unticked players', () => {
    const template = { id: 't', name: 'x', font: 'meiryo' as const, pages: [[
      { id: 'm', type: 'memo' as const, width: 3 as const, fontSize: 16 },
      { id: 'line', type: 'divider' as const, width: 4 as const },
      { id: 'i', type: 'image' as const, width: 4 as const, scale: 40 },
      { id: 'row', type: 'attack' as const, width: 4 as const, who: 'positions', slots: ['every'], groups: { OH: { slots: ['every'] } } },
    ]] }
    const html = customReportHtml({ team: book, template, content: { m: 'one\ntwo', i: 'data:image/png;base64,AA', 'row:off': 'IRI5' }, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(html).toContain('<div class="memo"><div class="words">one\ntwo</div></div>')
    expect(html).toContain('grid-column: span 3; font-size: 16px')
    expect(html).toContain('class="cell rule"')
    expect(html).toContain('width: 40%')
    expect(html).toContain('font-family: Meiryo')
    expect(html.match(/class="pname"/g)).toHaveLength(1)
    expect(readTemplates([template])[0]).toEqual(template)
  })

  it('goes position by position, a player on a new line unless they fit beside the one before, with one player’s own charts', () => {
    const block = { id: 'p', type: 'attack' as const, width: 4 as const, who: 'positions', slots: ['every'], groups: { OH: { top: 2, slots: ['every', 'pipe'] } } }
    const template = { id: 't', name: 'x', pages: [[block]] }
    const draw = (content: Record<string, string>) => customReportHtml({ team: book, template, content, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(draw({}).match(/class="pname/g)).toHaveLength(4)
    expect(draw({}).match(/grid-column: 1 \/ span 1/g)).toHaveLength(1) // two charts each: both players on one line
    expect(draw({}).match(/class="pname again"/g)).toHaveLength(2) // each player's name once
    expect(draw({ 'p:slots:IRI5': 'every' }).match(/class="pname/g)).toHaveLength(3)
    // Another position starts a line of its own.
    const apart = customReportHtml({ team: book, template, content: {}, players: players.map(p => (p.key === 'IRI6' ? { ...p, role: 'OP' as const } : p)), book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(apart.match(/grid-column: 1 \/ span 1/g)).toHaveLength(2)
    expect(readTemplates([template])[0]).toEqual(template)
  })

  it('cuts out the attacks a player made after receiving, high balls left out', () => {
    const own = slotChart(book, 'IRI5', 'ownrec')!
    const expected = receivers.find(r => r.key === 'IRI5')!.own
    expect(own.counts.n).toBeGreaterThan(0)
    expect(own.counts.n).toBeLessThanOrEqual(expected.n)
  })

  it('writes a row’s comments in that row’s own look', () => {
    const template = { id: 't', name: 'x', pages: [[{ id: 'p', type: 'attack' as const, width: 4 as const, who: 'positions' }]] }
    const html = customReportHtml({ team: book, template, content: { 'p:IRI5': 'Line', 'p:style:IRI5': 'mincho|16|b|red|center' }, players: players.map(p => ({ ...p, role: null })), book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(html).toContain(`<div class="words" style="font-size: 16px; font-family: 'Yu Mincho', serif; font-weight: 800; color: #DC2626; text-align: center">Line</div>`)
    expect(styleValue(rowStyle('|||blue'))).toBe('|||blue')
    expect(styleValue({})).toBe('')
  })

  it('draws the parts, with what was written kept as text', () => {
    const html = customReportHtml({ team: book, template: DEFAULT_TEMPLATE, content: { keys: 'Serve <5>', 'oh:IRI5:z4r': 'Line' }, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(html.match(/class="page"/g)).toHaveLength(2)
    expect(html).toContain('Serve &lt;5&gt;')
    expect(html).toContain('<div class="words">Line</div>')
    expect(html).toContain('<table class="rec">')
  })

  it('leaves out the columns turned off, with their headings', () => {
    const template = { id: 't', name: 'x', pages: [[{ id: 'r', type: 'reception' as const, width: 4 as const, hide: ['jumpN', 'jumpGood', 'jumpBad', 'other', 'so', 'fbso'] as ('jumpN' | 'jumpGood' | 'jumpBad' | 'other' | 'so' | 'fbso')[] }]] }
    const html = customReportHtml({ team: book, template, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    const table = /<table class="rec">.*?<\/table>/.exec(html)![0]
    expect(table).not.toContain('Spin')
    expect(table).toContain('<th colspan="1">Own attack Eff.</th>')
    expect(table.match(/<\/tr>/g)).toHaveLength(4)
    expect(html).not.toContain('Team ')
  })

  it('lists only as many players as asked, with shares still of the whole team', () => {
    const template = { id: 't', name: 'x', pages: [[{ id: 'r', type: 'reception' as const, width: 4 as const, top: 1 }]] }
    const html = customReportHtml({ team: book, template, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    const table = /<table class="rec">.*?<\/table>/.exec(html)![0]
    expect(table.match(/class="name"/g)).toHaveLength(1)
    expect(table).toContain('<td>67%</td>')
  })

  it('keeps one heading row for a table with no grouped columns', () => {
    const template = { id: 't', name: 'x', pages: [[{ id: 's', type: 'serveTable' as const, width: 4 as const }]] }
    const html = customReportHtml({ team: book, template, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(/<table class="rec">.*?<\/table>/.exec(html)![0]).not.toContain('rowspan')
  })

  it('repeats escaped page furniture on all twenty pages', () => {
    const template = readTemplates([{ id: 't', name: 'x', pages: Array.from({ length: 21 }, () => []), headerText: '<Team>', footerText: 'A&B', numbered: true }])[0]
    expect(template.pages).toHaveLength(20)
    const html = customReportHtml({ team: book, template, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(html.match(/&lt;Team&gt;/g)).toHaveLength(20)
    expect(html.match(/A&amp;B/g)).toHaveLength(20)
    expect(html.match(/data-page-number/g)).toHaveLength(20)
  })

  it('renders each tactical table in the report output', () => {
    const template = { id: 't', name: 'x', pages: [TACTICS.map(type => newBlock(type))] }
    const html = customReportHtml({ team: book, template, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''], matches: [{ d, side: 'a', label: 'Test' }] })
    for (const type of TACTICS) expect(html).toContain(tacticTitles[type])
  })

  it('reads back only known parts, and only text as content', () => {
    const read = readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'b', type: 'attack', width: 3, who: 'nobody', slot: 'x' }, { type: 'text' }]] }, { pages: [] }])
    expect(read).toEqual([{ id: 't', name: 'x', pages: [[{ id: 'b', type: 'attack', width: 4, who: 'positions', slots: ['every'] }]] }])
    expect(readContents({ 't|IRI': { a: 'x', b: 1 }, other: {} })).toEqual({ 't|IRI': { a: 'x' } })
  })
})

describe('a serve part with several charts a player', () => {
  const serve = (type: string, effect: string, startZone: number | null, u?: number): Partial<Play> =>
    ({ ...play(1, 'a', 'S', 5, effect, type), startZone, endZone: effect === '=' ? null : 6, ...(u !== undefined ? { startClick: { u, v: 0 } } : {}) })
  const sd = { ...d, plays: [serve('Q', '#', 1), serve('Q', '=', 9), serve('M', '-', 5), serve('H', '-', 7), serve('M', '-', null, 0.5), serve('T', '-', null)].map((p, i) => ({ id: i, setNum: 1, ...p })) } as unknown as ParsedDVW
  const sp = sheetPlayers(serveScout([sd], 'IRI'), [], []), s = sp[0].serve!
  const html = (b: Partial<Block>) => customReportHtml({
    team: { name: 'Iran', matches: 1, dates: [] }, template: { id: 'x', name: 'x', pages: [[{ id: 's', type: 'serve', width: 2, who: 'most:8', ...b }]] },
    players: sp, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([sd], 'IRI'), calls: ['', '', ''],
  })
  it('counts each chart\'s serves alone, by start zone and by kind', () => {
    const right = splitServer(s, 'zone', ['1', '9'])
    expect([right.counts.n, right.counts.ace, right.counts.err, right.lines.length]).toEqual([2, 1, 1, 1])
    expect(splitServer(s, 'zone', ['5', '7']).counts.n).toBe(2)
    expect(splitServer(s, 'zone', ['6']).counts.n).toBe(1) // not coded: from the click
    expect(splitServer(s, 'kind', ['jumpFloat', 'standFloat']).counts.n).toBe(3)
    expect(unsplit(s, startSplit('zone', 2))).toBe(1)
    expect(s.counts.n).toBe(6)
  })
  it('draws the charts from two columns up, and one chart at a quarter', () => {
    const serveSplit = { by: 'zone' as const, charts: [['1', '9'], ['7', '5']] }
    const two = html({ serveSplit })
    expect(two).toContain('From Zone1, 9')
    expect(two).toContain('From Zone7, 5')
    expect(two.match(/class="court-box"/g)).toHaveLength(2)
    expect(two.match(/class="pname"/g)).toHaveLength(1)
    expect(html({ serveSplit, width: 1 }).match(/class="court-box"/g)).toHaveLength(1)
    expect(html({}).match(/class="court-box"/g)).toHaveLength(1)
  })
  it('keeps charts ticked by hand when their number changes', () => {
    const own = { by: 'zone' as const, charts: [['1'], ['5']] }
    expect(resizeSplit(own, 3)!.charts).toEqual([['1'], ['5'], []])
    expect(resizeSplit(startSplit('zone', 2), 3)).toEqual(startSplit('zone', 3))
    expect(resizeSplit(own, 1)).toBeUndefined()
  })
  it('is read back with known values only', () => {
    const read = (serveSplit: unknown, type = 'serve') => readTemplates([{ id: 'x', name: 'x', pages: [[{ id: 's', type, width: 2, serveSplit }]] }])[0].pages[0][0].serveSplit
    expect(read({ by: 'zone', charts: [['9', '1', '3'], 'x'] })).toEqual({ by: 'zone', charts: [['1', '9'], []] })
    expect(read({ by: 'odd', charts: [[], []] })).toBeUndefined()
    expect(read({ by: 'zone', charts: [['1']] })).toBeUndefined()
    expect(read(startSplit('zone', 2), 'attack')).toBeUndefined()
  })
})

describe('reusable report parts', () => {
  const rule = { column: 'ace' as const, threshold: 10, below: false, red: false }
  it('restores rules on independent copies and ignores invalid columns and thresholds', () => {
    const part = { ...newBlock('serveTable'), colors: [rule, { ...rule, column: 'kill' }, { ...rule, column: 'error', threshold: null }] }
    const favorites = readFavorites(JSON.parse(JSON.stringify([part, null])))
    expect(favorites).toHaveLength(1)
    const copy = reusePart(favorites[0])
    expect(copy.id).not.toBe(part.id)
    expect(copy.colors).toEqual([rule])
    expect(copy.colors).not.toBe(favorites[0].colors)
    const template = { id: 't', name: 'test', pages: [[copy]] }
    expect(readTemplates([template])[0].pages[0][0].colors).toEqual([rule])
  })
  it('colours a column against the team’s own value, which no number has to be typed for', () => {
    const team = usualRule('ace')
    expect(team).toEqual({ column: 'ace', threshold: 'team', below: false, red: false })
    expect(usualRule('error').red).toBe(true)
    expect(colorCell('<td>10%</td>', team, 10)).toContain('#d1fae5')
    expect(colorCell('<td>9%</td>', team, 10)).toBe('<td>9%</td>')
    expect(colorCell('<td>10%</td>', team, null)).toBe('<td>10%</td>')
    const part = { ...newBlock('serveTable'), colors: [team] }
    expect(readTemplates([{ id: 't', name: 'x', pages: [[part]] }])[0].pages[0][0].colors).toEqual([team])
  })
  it('adds the team’s row to new tables alone, over every player whether shown or not', () => {
    const one = (jersey: number, n: number, kill: number) => ({ key: `p${jersey}`, jersey, name: `${jersey}`, all: { n, kill, error: 0, blocked: 0 }, rec: { n: 0, kill: 0, error: 0, blocked: 0 }, trans: { n, kill, error: 0, blocked: 0 }, good: { n: 0, kill: 0, error: 0, blocked: 0 }, poor: { n: 0, kill: 0, error: 0, blocked: 0 } })
    const list = [one(1, 30, 15), one(2, 10, 1)], b = { ...newBlock('attackTable'), id: 'a', top: 1, title: 'アタック' }
    const draw = (b: Block) => customReportHtml({ team: book, template: { id: 't', name: 'x', pages: [[b]] }, players, book, receivers: [], attackers: list, servers: [], sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
    expect(b.total).toBe(true)
    expect(draw(b)).toContain('<tr class="total"><td class="name">Team</td><td>40</td><td>100%</td><td>40%</td>')
    expect(draw(b)).toContain('<b>アタック</b>')
    expect(draw({ ...b, total: undefined })).not.toContain('class="total"')
    const old = { id: 'a', type: 'attackTable', width: 4 } // a form from before the row
    expect(readTemplates([{ id: 't', name: 'x', pages: [[old]] }])[0].pages[0][0]).toEqual(old)
    const over = { attackers: list, servers: [], receivers: [] }
    expect([teamAverage(b, 'kill', over), teamAverage(b, 'n', over), teamAverage(b, 'ace', over)]).toEqual([40, 20, null])
  })
  it('compares displayed values inclusively and leaves missing results alone', () => {
    expect(colorCell('<td>10%</td>', rule)).toContain('#d1fae5')
    expect(colorCell('<td>9%</td>', rule)).toBe('<td>9%</td>')
    expect(colorCell('<td>–</td>', rule)).toBe('<td>–</td>')
    expect(colorCell('<td class="bad">-0.5</td>', { ...rule, below: true, red: true })).toContain('#ffe4e6')
  })
})

describe('report retention and search', () => {
  const keys = Array.from({ length: 45 }, (_, i) => 'player' + i)
  const title = '題'.repeat(121)
  const name = '名'.repeat(81) + ' Final'
  const template = { id: 'a', name, pages: [[{ ...newBlock('serve'), keys, title }, { ...newBlock('attack'), keys, title }]] }
  const saved = readSavedReports([{ id: 's', name, template, team: 'JPN', savedAt: '2026-12-31', content: { x: 'note' } }])!
  it('keeps long titles, names and all selected players after reload', () => {
    expect(saved[0].name).toBe(name)
    for (const form of [readTemplates([template])[0], saved[0].template]) {
      expect(form.name).toBe(name)
      for (const part of form.pages[0]) expect(part).toMatchObject({ keys, title })
    }
  })
  it('removes only entries for the deleted form across teams', () => {
    const content = { 'a|JPN': saved[0].content, 'a|ITA': { x: 'image' }, 'ab|JPN': { x: 'keep' } }
    expect(withoutTemplateContent(content, 'a')).toEqual({ 'ab|JPN': { x: 'keep' } })
    expect(saved[0].content.x).toBe('note')
  })
  it('restores older versions across reloads and keeps the pre-restore paper', () => {
    const before = { ...saved[0], folder: 'League', content: { x: 'one', image: 'large', gone: 'old' } }
    const next = { template: { ...before.template, footerText: 'new' }, content: { x: 'two', image: 'large', added: 'new' } }
    const versions = recordVersion(before, next, 100)
    expect(versions[0].previous).toEqual({ x: 'one', gone: 'old' })
    const second = { ...before, ...next, versions }
    const last = { ...next, content: { ...next.content, x: 'three' } }
    const current = readSavedReports(JSON.parse(JSON.stringify([{ ...second, ...last, versions: recordVersion(second, last, 200) }])))![0]
    expect(searchReports([current], 'league JPN')).toHaveLength(1)
    expect(versionPaper(current, 0)).toEqual(next)
    const restored = versionPaper(current, 1)
    expect(restored).toEqual({ template: before.template, content: before.content })
    expect(versionPaper({ ...current, ...restored, versions: recordVersion(current, restored) }, 0)).toEqual(last)
  })
  it('keeps twenty undo patches and creates independent pastes', () => {
    let current = saved[0]
    for (let i = 0; i < 25; i++) {
      const next = { template: current.template, content: { x: String(i) } }
      current = { ...current, ...next, versions: recordVersion(current, next) }
    }
    expect(current.versions).toHaveLength(20)
    expect(versionPaper(current, 19).content.x).toBe('4')
    const part = newBlock('text')
    const clip = copyReportParts([[part]], { [part.id]: 'note', [part.id + ':ink']: 'drawing' }, [part])
    const paste = copyReportParts(clip.pages, clip.content, [part])
    const id = paste.pages[0][0].id
    expect(id).not.toBe(part.id)
    expect(paste.content).toEqual({ [id]: 'note', [id + ':ink']: 'drawing' })
  })
  it('matches all terms across names, teams and dates', () => {
    expect(searchReports(saved, 'ＦＩＮＡＬ　jpn 12-31')).toEqual(saved)
    expect(searchReports(saved, 'final ITA')).toEqual([])
    expect(searchReports(saved, ' ')).toEqual(saved)
  })
})
