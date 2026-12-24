import { describe, expect, it } from 'vitest'
import { PRESETS, rotationScout, TABLE_IDS, teamCalls, topCalls, type TableData } from './rotationScout'
import { DEFAULT_CHART, OPP_KINDS, planPoint, planTeamPoint, rotationChart, rotationPlan, rotationScoutHtml, seenTable } from './rotationScoutHtml'
import { FLOORS } from './rotationCourtFloor'
import { rotationScoutXlsx } from './rotationScoutXlsx'
import { DEFAULT_EDITS, defaultRun, formationOf, movePlayer, P1_PRESETS, readRuns, readTeamRuns, runsOf } from './rotationRuns'
import type { ParsedDVW, Play, Rally } from './types'

// The away team (IRI), setter 11 in P1: a rally they receive, its plays, and who won it.
const lineup = [11, 2, 3, 4, 5, 6]
const rallies: Rally[] = []
const plays: Partial<Play>[] = []
function rally(rec: string, attacks: { jersey: number; zone: number; effect: string; call?: string }[], won: boolean, rot = 1, score = 5) {
  const id = rallies.length
  rallies.push({ id, wonBy: won ? 'a' : '*', court: { home: [], away: lineup } } as unknown as Rally)
  const base = { rallyId: id, side: 'a', awayRot: rot, homeRot: 4, score: { home: 0, away: score } } as Partial<Play>
  plays.push({ rallyId: id, side: '*', skill: 'S', code: '*07SQ-', jersey: 7, effect: '-' })
  plays.push({ ...base, skill: 'R', jersey: 5, playerKey: 'IRI5', effect: rec, code: `a05RQ${rec}` })
  attacks.forEach((a, i) => {
    plays.push({ ...base, skill: 'E', jersey: 11, playerKey: 'IRI11', effect: '+', code: `a11EQ+${a.call ?? '~~'}~~3`, phase: i ? 't' : 'r' })
    plays.push({ ...base, skill: 'A', jersey: a.jersey, playerKey: `IRI${a.jersey}`, effect: a.effect, code: `a${String(a.jersey).padStart(2, '0')}AH${a.effect}X5~45`, startZone: a.zone, endZone: 5, phase: i ? 't' : 'r' })
  })
}
rally('#', [{ jersey: 2, zone: 4, effect: '#', call: 'KA' }], true)
rally('#', [{ jersey: 2, zone: 4, effect: '+', call: 'KA' }, { jersey: 3, zone: 3, effect: '#' }], true)
rally('+', [{ jersey: 4, zone: 2, effect: '=' }], false, 1, 21)
rally('!', [{ jersey: 11, zone: 2, effect: '#' }], true) // the setter's own attack
rally('=', [], false)
rally('#', [{ jersey: 6, zone: 8, effect: '#' }], true, 6)

const d = {
  date: '2026-10-02', teams: [{ code: 'jpn', name: 'Japan' }, { code: 'iri', name: 'Iran' }], codeNames: {}, rallies,
  players: Object.fromEntries(lineup.map(j => [`a${j}`, { key: `IRI${j}`, side: 'a', jersey: j, firstName: '', lastName: `P${j}` }])),
  plays: plays.map((p, i) => ({ id: i, setNum: 1, startZone: null, endZone: null, endSub: null, ...p })),
} as unknown as ParsedDVW

const grid = (t: TableData) => (t.kind === 'grid' ? t.cells.map(c => c.value) : [])
const rows = (t: TableData) => (t.kind === 'list' ? t.rows : [])

describe('rotation scouting sheet', () => {
  const r = rotationScout([d], 'IRI', ['rec#', 'call1', 'trans', 'attackers', 'passers', 'points', 'distK', 'late'])!
  const p1 = r.rotations[0]
  it('lists the rotations in the order a team rotates, with side-out and first-ball side-out', () => {
    expect(r.rotations.map(x => x.rot)).toEqual([1, 6, 5, 4, 3, 2])
    expect(p1.rate).toEqual({ n: 5, won: 3, firstBall: 2 })
    expect(r.rotations[1].rate).toEqual({ n: 1, won: 1, firstBall: 1 })
    expect(r.rotations[2].rate.n).toBe(0)
  })
  it('puts the sets on a court table, dumps counted under it', () => {
    const [rec, ka, trans] = p1.tables
    expect(rec.n).toBe(2)
    // The net at the bottom: zones 5, pipe, 1 over 4, 3, 2.
    expect(grid(rec)).toEqual(['', '0%', '', '0%', '0%', '100%'])
    expect(ka.title).toBe('KA')
    expect(ka.n).toBe(2)
    expect(trans.n).toBe(1)
    expect(grid(trans)[4]).toBe('100%')
  })
  it('leaves zone 1 out with the setter in the back row, zone 2 with the setter at the net', () => {
    const hidden = (at: number) => { const t = r.rotations[at].tables[0]; return t.kind === 'grid' ? t.cells.filter(c => c.hidden).map(c => c.zone) : [] }
    expect(hidden(0)).toEqual(['Z1', 'Z5']) // P1
    expect(hidden(3)).toEqual(['Z5', 'Z2']) // P4
  })
  it('counts the chosen setter call', () => {
    expect(rotationScout([d], 'IRI', ['call1'], { calls: ['K1', 'K7', 'KC'] })!.rotations[0].tables[0]).toMatchObject({ title: 'K1', n: 0 })
  })
  it('keeps the courses to the latest five matches', () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ ...d, date: `2026-10-0${i + 1}` }))
    const s = rotationScout(six, 'IRI')!
    expect(s.recent).toBe(5)
    expect(s.rotations[0].recent.length * 6).toBe(s.rotations[0].attacks.length * 5)
  })
  it('counts attackers, passers, how rallies went, dumps and late sets', () => {
    const [, , , attackers, passers, points, , late] = p1.tables
    expect(attackers.n).toBe(5)
    expect(rows(attackers)[0]).toEqual(['2', '2', '50%', '.500'])
    expect(rows(passers)[0]).toEqual(['5', '5', '60%', '60%'])
    expect(rows(points)).toEqual([['Kill', '3', 'Rec err', '1'], ['Block', '0', 'Att err', '1'], ['Other', '0', 'Blocked', '0'], ['Total', '3', 'Other', '0']])
    expect(late.n).toBe(1)
  })
  it('draws every chart and table, as a page and as an Excel file', () => {
    expect(PRESETS.overall).toHaveLength(8)
    for (const ids of [PRESETS.distribution, TABLE_IDS.slice(0, 8), TABLE_IDS.slice(8, 16), TABLE_IDS.slice(10)]) {
      const some = rotationScout([d], 'IRI', ids)!
      for (const opp of OPP_KINDS) {
        const kind = { ...DEFAULT_CHART, share: true, formation: opp !== 'none', opp, tilt: true }
        const html = rotationScoutHtml(some, kind)
        expect(html).toContain('>P1<')
        expect(html).not.toMatch(/NaN|undefined|Infinity/)
        expect(rotationChart(some.rotations[2], kind)).not.toMatch(/NaN|undefined/)
        expect(rotationPlan(some.rotations[2], kind)).not.toMatch(/NaN|undefined/)
        expect(rotationScoutXlsx(some, {}, kind).length).toBeGreaterThan(1000)
      }
    }
  })
  it('tilts the court on the sheet, and keeps it from above for moving players', () => {
    const rot = rotationScout([d], 'IRI')!.rotations[0], tilted = { ...DEFAULT_CHART, tilt: true }
    // The court's corners: the far end line (the team's), then the near one.
    const court = rotationChart(rot, tilted).match(/<polygon points="([^"]+)" fill="#FFFFFF"/)![1].split(' ').map(q => q.split(',').map(Number))
    expect(court[1][0] - court[0][0]).toBeLessThan(court[2][0] - court[3][0])
    expect(court[0][1]).toBeLessThan(court[3][1])
    expect(rotationPlan(rot, tilted)).toContain('<rect x="0" y="0" width="100" height="200"')
    expect(rotationChart(rot)).toBe(rotationPlan(rot))
  })
  it('puts the team at the bottom, and turns the court tables to match', () => {
    const s = rotationScout([d], 'IRI')!, bottom = { ...DEFAULT_CHART, bottom: true }
    const u = 0.2, v = 0.1
    expect(planPoint({ u, v })).toEqual([80, 20])
    expect(planPoint({ u, v }, true)).toEqual([20, 180])
    expect(planTeamPoint(20, 180, true)).toEqual({ u: 0.2, v: expect.closeTo(0.1) })
    const table = s.rotations[0].tables[0]
    expect(table.kind).toBe('grid')
    expect(grid(seenTable(table, bottom))).toEqual([...grid(table)].reverse())
    expect(rotationScoutHtml(s, bottom)).toContain('net at the top')
    for (const tilt of [false, true]) for (const opp of OPP_KINDS) {
      expect(rotationChart(s.rotations[0], { ...bottom, share: true, tilt, opp })).not.toMatch(/NaN|undefined/)
    }
  })
  it('paints the court floor each way, flat and tilted', () => {
    const s = rotationScout([d], 'IRI')!, rot = s.rotations[0]
    for (const floor of FLOORS) for (const tilt of [false, true]) {
      const svg = rotationChart(rot, { ...DEFAULT_CHART, floor, tilt })
      expect(svg).not.toMatch(/NaN|undefined|Infinity/)
      expect(svg).toBe(rotationChart(rot, { ...DEFAULT_CHART, floor, tilt })) // the boards don't move
    }
    expect(rotationChart(rot, { ...DEFAULT_CHART, floor: 'share' })).toContain('fill="#F97316"')
    expect(rotationChart(s.rotations[2], { ...DEFAULT_CHART, floor: 'share' })).not.toContain('fill="#F97316"') // no sets
    expect(rotationScoutHtml(s, { ...DEFAULT_CHART, floor: 'share' })).toContain('shaded by the share of the sets')
    // Flat, the team at the top (100 x 200 for 9 x 18 m): the squares shaded, by their top left corner.
    const squares = (rotation: number) => {
      const svg = rotationChart({ ...rot, rot: rotation, shareN: 4, shares: { left: 0.25, middle: 0.25, right: 0.25, pipe: 0.25 } }, { ...DEFAULT_CHART, floor: 'share' })
      return [...svg.matchAll(/<polygon points="([^"]+)" fill="#F97316"/g)].map(m => {
        const c = m[1].split(' ').map(q => q.split(',').map(Number))
        const xs = c.map(p => p[0]), ys = c.map(p => p[1])
        expect([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].map(Math.round)).toEqual([33, 33]) // 3 m x 3 m
        return `${Math.round(Math.min(...xs))},${Math.round(Math.min(...ys))}`
      })
    }
    expect(squares(1)).toEqual(['67,67', '33,67', '0,67', '33,33']) // zone 4 (their left, on the picture's right), 3, 2 at the net, the pipe behind
    expect(squares(4)).toEqual(['67,67', '33,67', '0,33', '33,33']) // the right side from zone 1
    // Its figure goes with it (17 across, 50 down: the zone 1 square).
    const figures = rotationChart({ ...rot, rot: 4 }, { ...DEFAULT_CHART, floor: 'share', share: true })
    expect(figures).toContain('x="17.0" y="50.0"')
  })
  it('counts a player who changed number between matches as one', () => {
    const renumbered = { ...d, plays: d.plays.map(p => (p.side === 'a' && p.jersey === 2 ? { ...p, jersey: 12 } : p)) }
    const both = rotationScout([d, renumbered], 'IRI', ['attackers'])!
    expect(rows(both.rotations[0].tables[0])[0].slice(0, 2)).toEqual(['12', '4'])
  })
  it("draws the courses in the colour of the attacker's position", () => {
    const s = rotationScout([d], 'IRI', PRESETS.overall, { roles: { IRI2: 'OH', IRI3: 'MB' } })!
    const svg = rotationChart(s.rotations[0], { ...DEFAULT_CHART, opp: 'lines' })
    expect(svg).toContain('stroke="#2563EB"')
    expect(svg).toContain('stroke="#16A34A"')
  })
  it('draws each run-in by its place, and takes the ones redrawn by hand', () => {
    const start = { u: 0.3, v: 0.2 }
    expect(defaultRun({ place: 'left', start }, 1).c2.u).toBeLessThan(0) // opens out past the sideline
    expect(defaultRun({ place: 'left', start }, 1).end.v).toBe(0.46)
    expect(defaultRun({ place: 'right', start }, 1).end.v).toBe(0.46)
    expect(defaultRun({ place: 'right', start }, 4).end.v).toBe(0.36) // from the back row
    const path = { start, c1: start, c2: start, end: { u: 0.7, v: 0.4 } }
    const spikers = [{ jersey: 2, place: 'left' as const, n: 2, hit: start, start, course: null }]
    expect(runsOf({ rot: 1, spikers }, { left: path })[0]).toMatchObject({ end: path.end, edited: true })
    expect(runsOf({ rot: 1, spikers })[0].edited).toBe(false)
    expect(readRuns({ 1: { left: path, middle: { start } }, 2: null })).toEqual({ 1: { left: path } })
  })
  it('moves a player, and their run with them', () => {
    const at = { u: 0.3, v: 0.2 }, formation = [{ jersey: 2, at, receives: true }]
    const spikers = [{ jersey: 2, place: 'left' as const, n: 2, hit: at, start: at, course: null }]
    const r = { rot: 1, formation, spikers }, to = { u: 0.5, v: 0.3 }
    const moved = movePlayer(r, {}, 0, to)
    expect(formationOf(r, moved)[0].at).toEqual(to)
    expect(runsOf(r, moved)[0].start).toEqual(to)
    const path = { start: at, c1: at, c2: at, end: { u: 0.1, v: 0.46 } }
    const redrawn = movePlayer(r, { left: path }, 0, to)
    expect(redrawn.left!.start.u).toBeCloseTo(0.5)
    expect(redrawn.left!.end).toEqual(path.end)
    expect(readRuns({ 1: moved })).toEqual({ 1: moved })
  })
  it('starts from the picture drawn for the rotation, from where the hitter stands', () => {
    const start = { u: 0.5, v: 0.2 }, usual = DEFAULT_EDITS[5].middle!
    const spikers = [{ jersey: 3, place: 'middle' as const, n: 2, hit: start, start, course: null }]
    const [run] = runsOf({ rot: 5, spikers })
    expect(run).toMatchObject({ start, end: usual.end, edited: false })
    expect(run.c1.u).toBeCloseTo(usual.c1.u + start.u - usual.start.u)
    expect(readRuns(DEFAULT_EDITS)).toEqual(DEFAULT_EDITS)
    expect(readTeamRuns({ IRI: DEFAULT_EDITS, JPN: {} })).toEqual({ IRI: DEFAULT_EDITS })
    expect(readTeamRuns(undefined)).toBeUndefined()
  })
  it('starts P1 from the preset chosen', () => {
    const at = { u: 0.5, v: 0.2 }, formation = Array.from({ length: 6 }, (_, jersey) => ({ jersey, at, receives: true }))
    expect(P1_PRESETS.map(p => p.name)).toEqual(['OP→Zone2/Front', 'OP→Zone2/Back', 'OP→Zone4'])
    expect(formationOf({ rot: 1, formation })[3].at).toEqual(DEFAULT_EDITS[1].spots![3])
    expect(formationOf({ rot: 1, formation }, { preset: 1 })[3].at).toEqual({ u: 0.05, v: 0.15 })
    expect(readRuns({ 1: { preset: 1 } })).toEqual({ 1: { preset: 1 } })
  })
  it('has the opposite hit from zone 2 in P1, or from zone 4 in OP→Zone4, whoever the matches show', () => {
    const at = { u: 0.5, v: 0.2 }, formation = Array.from({ length: 6 }, (_, jersey) => ({ jersey: jersey + 10, at, receives: true }))
    // the matches have the outside hitter (11) at zone 4 and the opposite (13) at zone 2
    const spikers = [{ jersey: 11, place: 'left' as const, n: 3, hit: at, start: at, course: null }, { jersey: 13, place: 'right' as const, n: 3, hit: at, start: at, course: null }]
    const hitter = (preset: number) => Object.fromEntries(runsOf({ rot: 1, formation, spikers }, { preset }).map(x => [x.place, x]))
    for (const preset of [0, 1]) expect([hitter(preset).left.jersey, hitter(preset).right.jersey]).toEqual([11, 13])
    const op4 = hitter(2)
    expect([op4.left.jersey, op4.right.jersey]).toEqual([13, 11])
    expect(op4.left.start).toEqual(P1_PRESETS[2].edits.spots![3])
    expect(op4.left.end.u).toBeLessThan(0.2) // zone 4
    expect(op4.right.end.u).toBeGreaterThan(0.8) // zone 2
  })
  it('counts the shares after the receptions chosen', () => {
    const all = rotationScout([d], 'IRI')!.rotations[0], perfect = rotationScout([d], 'IRI', PRESETS.overall, { shareRec: '#' })!.rotations[0]
    expect(perfect.shareN).toBeLessThan(all.shareN)
    expect(perfect.shares.left).toBe(1)
  })
  it('lists the calls used, most first, and puts the efficiency under the shares when asked', () => {
    expect(teamCalls([d], 'IRI')).toEqual([{ call: 'KA', n: 2 }])
    expect(topCalls(teamCalls([d], 'IRI'))).toEqual(['KA', '', ''])
    expect(rotationScout([d], 'IRI', ['call1'])!.rotations.find(r => r.attacks.some(a => a.call))!.tables[0]).toMatchObject({ title: 'KA' })
    const t = rotationScout([d], 'IRI', ['rec#'], { eff: true })!.rotations[0].tables[0]
    expect(t.kind === 'grid' && t.cells.find(c => c.zone === 'Z4')!.sub).toBe('.500')
  })
  it('is null for a team that played none of the matches', () => {
    expect(rotationScout([d], 'XXX')).toBeNull()
  })
})
