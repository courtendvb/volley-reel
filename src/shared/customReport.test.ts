import { describe, expect, it } from 'vitest'
import { attackBook } from './attackScout'
import { DEFAULT_TEMPLATE, readContents, readTemplates, type Block } from './customReport'
import { blockPlayers, customReportHtml } from './customReportHtml'
import { lineupCourt } from './lineupCourt'
import { sheetPlayers } from './playerSheet'
import { teamSummary } from './teamSummary'
import { attackTable, efficiency } from './attackTable'
import { serveTable } from './serveTable'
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

  it('chooses a chart block’s players by position and count', () => {
    expect(blockPlayers(block('all:OH'), players).map(p => p.jersey).sort()).toEqual([5, 6])
    expect(blockPlayers(block('top:OH'), players)).toHaveLength(1)
    expect(blockPlayers(block('all:MB'), players)).toEqual([])
    expect(blockPlayers(block('key:IRI6'), players).map(p => p.jersey)).toEqual([6])
  })

  it('draws the parts, with what was written kept as text', () => {
    const html = customReportHtml({ team: book, template: DEFAULT_TEMPLATE, content: { keys: 'Serve <5>', 'oh:IRI5': 'Line' }, players, book, receivers, attackers, servers, sets: [], lineup: [], summary: teamSummary([d], 'IRI'), calls: ['', '', ''] })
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

  it('reads back only known parts, and only text as content', () => {
    const read = readTemplates([{ id: 't', name: 'x', pages: [[{ id: 'b', type: 'attack', width: 3, who: 'nobody', slot: 'x' }, { type: 'text' }]] }, { pages: [] }])
    expect(read).toEqual([{ id: 't', name: 'x', pages: [[{ id: 'b', type: 'attack', width: 1, who: 'all', slot: 'every' }]] }])
    expect(readContents({ 't|IRI': { a: 'x', b: 1 }, other: {} })).toEqual({ 't|IRI': { a: 'x' } })
  })
})
