import { describe, expect, it } from 'vitest'
import { attackBook, attackEff, attackLine, attackPages, attackRows, attackScout, playerSlots, RESULT_COLOR, slotPlays, type Attacker } from './attackScout'
import { attackScoutHtml } from './attackScoutHtml'
import { attackScoutXlsx } from './attackScoutXlsx'
import { strFromU8, unzipSync } from 'fflate'
import { court, COURT_LOOK, type CourtLook } from './serveScoutHtml'
import type { ParsedDVW, Play } from './types'

// The away team (IRI) attacks: jersey, tempo (H a high ball), effect, combination, start zone, end zone.
const att = (jersey: number, tempo: string, effect: string, combo: string, start: number, end: number | null): Partial<Play> =>
  ({ side: 'a', skill: 'A', jersey, playerKey: `IRI${jersey}`, effect, startZone: start, endZone: end, endSub: null, code: `a${String(jersey).padStart(2, '0')}A${tempo}${effect}${combo}~${start}${end ?? '~'}` })
const match = (plays: Partial<Play>[]) => ({
  date: '2026-10-02', teams: [{ code: 'jpn', name: 'Japan' }, { code: 'iri', name: 'Iran' }], codeNames: { X1: 'X1 (A Quick)' },
  players: {
    a5: { key: 'IRI5', side: 'a', jersey: 5, firstName: 'Mobin', lastName: 'Nasri', role: 'OH' },
    a10: { key: 'IRI10', side: 'a', jersey: 10, firstName: 'Amin', lastName: 'Esmaeilnezhad', role: 'OP' },
    a20: { key: 'IRI20', side: 'a', jersey: 20, firstName: 'Yousef', lastName: 'Kazemi', role: 'MB' },
    a11: { key: 'IRI11', side: 'a', jersey: 11, firstName: 'S', lastName: 'Setter', role: 'S' },
    '*1': { key: 'JPN1', side: '*', jersey: 1, firstName: 'J', lastName: 'Setter', role: 'S' },
    '*2': { key: 'JPN2', side: '*', jersey: 2, firstName: 'J', lastName: 'Opposite', role: 'OP' },
    '*3': { key: 'JPN3', side: '*', jersey: 3, firstName: 'J', lastName: 'Middle', role: 'MB' },
  },
  plays: plays.map((p, i) => ({ id: i, rallyId: i, setNum: 1, ...p })),
}) as unknown as ParsedDVW

describe('attack scouting sheet', () => {
  const d = match([
    att(5, 'M', '#', 'V5', 4, 6), att(5, 'H', '=', 'V5', 4, null), att(5, 'H', '-', 'V5', 4, 1), att(5, 'U', '#', 'P8', 8, 5), att(5, 'Q', '+', 'X5', 7, 6),
    att(10, 'M', '#', 'V2', 2, 5), att(10, 'H', '/', 'V2', 2, 1), att(10, 'U', '#', 'P9', 9, 6), att(10, 'H', '-', 'V9', 9, 5),
    att(20, 'Q', '#', 'X1', 3, 6), att(20, 'Q', '#', 'X1', 3, 5), att(20, 'Q', '-', 'X7', 3, 1), att(20, 'T', '#', 'XS', 2, 1),
    att(11, 'O', '#', 'PS', 3, 4), // the setter's dump: no chart
  ])
  const r = attackScout([d], 'IRI')!
  const by = (j: number) => r.attackers.find(a => a.jersey === j)!
  it("offers a court drawing one attacker's every kind of attack with any in it, as the attack part does", () => {
    const book = attackBook([d], 'IRI'), kinds = playerSlots(book, 'IRI5')
    expect(kinds[0]).toMatchObject({ slot: 'every', n: 5 })
    expect(kinds.find(k => k.slot === 'z4h')).toMatchObject({ label: 'Zone4 High ball', n: 2 })
    expect(kinds.find(k => k.slot === 'code:V5')).toMatchObject({ n: 3 })
    expect(kinds.every(k => k.n > 0)).toBe(true)
    expect(slotPlays(book, 'IRI5', 'pipe')!.plays.map(p => p.startZone)).toEqual([8])
  })
  it('sorts an outside hitter\'s attacks: Zone4 not high, Zone4 high, the pipe', () => {
    expect(by(5).charts.map(c => [c.label, c.counts.n])).toEqual([['Zone4 vs OP block', 0], ['Zone4 vs S block', 0], ['Zone4 High ball', 2], ['Pipe', 1]]) // no lineups: the blocker isn't known
    expect(by(5).counts).toEqual({ n: 5, kill: 2, err: 1, blocked: 0 })
  })
  it('splits by the pass on request: reception after # or +, after !, transition (none of them high balls), then all high balls; opposites on two rows', () => {
    const r = (x: Partial<Play>, phase: 'r' | 't', recEffect?: string) => ({ ...x, phase, recEffect })
    const d2 = match([r(att(5, 'M', '#', 'V5', 4, 6), 'r', '#'), r(att(5, 'M', '#', 'V5', 4, 6), 'r', '+'), r(att(5, 'H', '-', 'V5', 4, 5), 'r', '!'), r(att(5, 'Q', '#', 'X5', 4, 1), 't'), r(att(5, 'H', '=', 'V5', 4, null), 't'), r(att(5, 'M', '#', 'V5', 4, 6), 'r', '-'),
      r(att(10, 'M', '#', 'V2', 2, 5), 'r', '#'), r(att(10, 'H', '#', 'V9', 9, 5), 't')])
    const p = attackScout([d2], 'IRI', {}, 'pass')!
    const oh = p.attackers.find(a => a.jersey === 5)!, op = p.attackers.find(a => a.jersey === 10)!
    expect(oh.charts.map(c => [c.label, c.counts.n])).toEqual([['Zone4 Rec #+', 2], ['Zone4 Rec !', 0], ['Zone4 Transition', 1], ['Zone4 High ball', 2]]) // the high ball after a ! pass is with the high balls
    expect(op.charts.map(c => c.counts.n)).toEqual([1, 0, 0, 0, 0, 0, 0, 1])
    expect(attackRows(p.attackers).map(row => row.map(a => `${a.jersey}:${a.charts[0].label}`))).toEqual([['5:Zone4 Rec #+'], ['10:Zone2 Rec #+'], ['10:Zone1 Rec #+']])
  })
  it('splits Zone4 attacks by who blocks on the other team\'s right: their setter when in the front row, else their opposite', () => {
    const sFront = { front: ['JPN1', 'JPN3', 'X'] }, opFront = { front: ['JPN2', 'JPN3', 'X'] }
    const r2 = attackScout([match([{ ...att(5, 'M', '#', 'V5', 4, 6), ...sFront }, { ...att(5, 'M', '-', 'V5', 4, 5), ...opFront }, { ...att(5, 'M', '-', 'V5', 4, 1), ...opFront }])], 'IRI')!
    expect(r2.attackers[0].charts.map(c => c.counts.n)).toEqual([2, 1, 0, 0])
    // The project's positions count: the other team's middle set as their setter.
    const r3 = attackScout([match([{ ...att(5, 'M', '#', 'V5', 4, 6), front: ['JPN3'] }])], 'IRI', { JPN3: 'S' })!
    expect(r3.attackers[0].charts.map(c => c.counts.n)).toEqual([0, 1, 0, 0])
  })
  it('sorts an opposite\'s: Zone2 and Zone1 (start zone 9), each not high and high', () => {
    expect(by(10).charts.map(c => [c.label, c.counts.n])).toEqual([['Zone2', 1], ['Zone2 High ball', 1], ['Zone1', 1], ['Zone1 High ball', 1]])
  })
  it('gives a middle their two attacks hit most, named from the file', () => {
    expect(by(20).charts.map(c => [c.label, c.counts.n])).toEqual([['X1 (A Quick)', 2], ['X7', 1]])
  })
  it('colours each attack by how it came off, and leaves out one whose landing is unknown', () => {
    const line = (p: Partial<Play>) => attackLine({ ...p, id: 1 } as Play)
    expect(line(att(5, 'H', '#', 'V5', 4, 6))!.color).toBe(RESULT_COLOR.kill)
    expect(line(att(5, 'H', '/', 'V5', 4, 6))!.color).toBe(RESULT_COLOR.out)
    expect(line(att(5, 'H', '-', 'V5', 4, 6))!.color).toBe(RESULT_COLOR.play)
    expect(line(att(5, 'H', '=', 'V5', 4, null))).toBeNull()
    expect(attackEff({ n: 4, kill: 2, err: 1, blocked: 0 })).toBeCloseTo(0.25)
  })
  it('names a middle\'s attacks by the code table, codes of one name as one', () => {
    const named = attackScout([d], 'IRI', {}, 'block', { X1: 'Quick', X7: 'Quick' })!
    expect(named.attackers.find(a => a.jersey === 20)!.charts.map(c => [c.label, c.counts.n])).toEqual([['Quick', 3], ['XS', 1]])
  })
  it('splits by attack code on request: the four hit most, then as chosen by hand', () => {
    const hits = (combo: string, n: number) => Array.from({ length: n }, () => att(5, 'M', '#', combo, 4, 6))
    const d2 = match([...hits('V5', 6), ...hits('X5', 5), ...hits('P8', 4), ...hits('V6', 3), ...hits('CF', 2), att(20, 'Q', '#', 'X1', 3, 6)])
    const oh = (chosen?: string[][], names?: Record<string, string>) => attackScout([d2], 'IRI', {}, 'code', names, chosen ? { IRI5: chosen } : {})!.attackers.find(a => a.jersey === 5)!
    const got = (a: Attacker) => a.charts.map(c => [c.label, c.counts.n])
    expect(got(oh())).toEqual([['V5', 6], ['X5', 5], ['P8', 4], ['V6', 3]])
    expect(oh().codePick!.rest).toEqual([{ codes: ['CF'], label: 'CF', n: 2 }])
    expect(got(oh([['P8'], ['V5', 'CF']]))).toEqual([['P8', 4], ['V5 + CF', 8]])
    expect(oh([['P8'], ['V5', 'CF']]).codePick!.rest.map(x => x.label)).toEqual(['X5', 'V6'])
    expect(got(oh([['ZZ'], ['V5']]))).toEqual([['ZZ', 0], ['V5', 6]]) // none in these matches: its place is kept
    expect(got(oh([]))).toEqual([])
    // Codes the season names the same are one, once.
    expect(got(oh([['V5'], ['V6'], ['P8']], { V5: 'High', V6: 'High' }))).toEqual([['High', 9], ['P8', 4]])
    // The Excel file has the same charts.
    const files = unzipSync(attackScoutXlsx(attackScout([d2], 'IRI', {}, 'code', {}, { IRI5: [['V5', 'CF']] })!, {}))
    const text = Object.keys(files).filter(k => k.endsWith('.xml')).map(k => strFromU8(files[k])).join('')
    expect(text).toContain('V5 + CF')
    expect(text).not.toContain('X5')
    // More than a row of charts goes on to the next; the middles stay as they were.
    const r5 = attackScout([d2], 'IRI', {}, 'code', {}, { IRI5: [['V5'], ['X5'], ['P8'], ['V6'], ['CF']] })!
    expect(attackRows(r5.attackers).map(row => row.map(a => a.charts.length))).toEqual([[4], [1], [1]])
    expect(r5.attackers.find(a => a.jersey === 20)!.codePick).toBeUndefined()
  })
  it('lays out the rows: outside hitters, opposites, then middles two to a row, four rows to a page', () => {
    const mk = (role: Attacker['role'], n: number, k: number): Attacker => ({ key: `k${k}`, jersey: k, name: '', role, player: null, counts: { n, kill: 0, err: 0, blocked: 0 }, charts: [] })
    const list = [mk('OH', 10, 1), mk('OH', 50, 2), mk('OP', 30, 3), mk('MB', 20, 4), mk('MB', 40, 5), mk('MB', 5, 6), mk('S', 9, 7)]
    expect(attackRows(list).map(row => row.map(a => a.jersey))).toEqual([[2], [1], [3], [5, 4], [6]])
    expect(attackPages(list).map(p => p.length)).toEqual([4, 1])
  })
  it('draws a page with a row per attacker', () => {
    const html = attackScoutHtml(r)
    expect(html).toContain('Attack scouting')
    expect(html.match(/class="arow"/g)).toHaveLength(3) // OH, OP, the middle
    expect(html).not.toContain('Setter')
  })
})

describe('the cone shares view', () => {
  const lines = [0.1, 0.1, 0.9].map(x => ({ from: 5 / 6, fromDepth: 0.15, x, depth: 0.7, type: 'jump' as const, ace: false, short: false }))
  const look = { ...COURT_LOOK, fan: true, lines: false, dots: false, cone: 'none' as const }
  it('writes the share on each course that had attacks, and no 0%', () => {
    const svg = court(lines, 'x', look)
    const shares = [...svg.matchAll(/>(\d+)%<\/text>/g)].map(m => Number(m[1]))
    expect(shares).toEqual([expect.any(Number), expect.any(Number)])
    expect(shares).not.toContain(0)
    expect(shares.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(99)
    expect(shares).toContain(67)
  })
  it('lays the shares over a heat map, their fills as see-through as asked and in full without one', () => {
    const fills = (part: Partial<CourtLook>) => [...court(lines, 'x', { ...look, ...part }).matchAll(/fill="#[0-9A-F]+" fill-opacity="([\d.]+)"/gi)].map(m => Number(m[1]))
    const heat = (part: Partial<CourtLook>) => court(lines, 'x', { ...look, ...part }).includes('fill="rgb(')
    const top = (part: Partial<CourtLook>) => Math.max(...fills(part))
    expect([heat({}), heat({ heat: true })]).toEqual([false, true])
    expect(top({ fanClear: 0.5 })).toBe(top({}))
    expect(top({ heat: true, fanClear: 0 })).toBe(top({}))
    expect(top({ heat: true })).toBeLessThan(top({}))
    expect(top({ heat: true, fanClear: 1 })).toBe(0)
    expect(court(lines, 'x', { ...look, heat: true, fanClear: 1 })).toContain('67%')
  })
  it('writes the shares clear of the most heat and of each other over a heat map', () => {
    const many = [[0.25, 0.7], [0.3, 0.72], [0.28, 0.66], [0.8, 0.7], [0.82, 0.74], [0.5, 0.7]].map(([x, depth]) => ({ ...lines[0], x, depth }))
    const shown = (heat: boolean) => {
      const svg = court(many, 'x', { ...look, heat })
      const cells = [...svg.matchAll(/<polygon points="([^"]+)" fill="rgb\([^)]*\)" fill-opacity="([\d.]+)"/g)].map(m => {
        const ps = m[1].split(' ').map(q => q.split(',').map(Number))
        return { x: ps.reduce((n, q) => n + q[0], 0) / 4, y: ps.reduce((n, q) => n + q[1], 0) / 4, v: Number(m[2]) }
      })
      return { cells, at: [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"/g)].map(m => [Number(m[1]), Number(m[2])]) }
    }
    const { cells, at } = shown(true), usual = shown(false).at
    const under = (ps: number[][]) => Math.max(...ps.map(([x, y]) => Math.max(0, ...cells.filter(c => Math.abs(c.x - x) < 5 && Math.abs(c.y - y) < 2.7).map(c => c.v))))
    expect(at).toHaveLength(usual.length)
    expect(under(at)).toBeLessThan(under(usual))
    at.forEach((p, i) => at.slice(i + 1).forEach(q => expect(Math.abs(p[0] - q[0]) > 8 || Math.abs(p[1] - q[1]) >= 5.3).toBe(true)))
  })
  it('draws nothing without attacks, or when not asked', () => {
    expect(court([], 'x', look)).not.toContain('<text')
    expect(court(lines, 'x')).not.toContain('<text')
  })
})
