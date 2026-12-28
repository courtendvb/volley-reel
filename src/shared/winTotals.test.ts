import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import type { ReportMatch } from './report'
import { contactModel, teamOdds, winLine } from './winProb'
import { byPosition, WIN_PARTS, winTotals } from './winTotals'

// Rallies of contact codes and who won them, in one set. Home: 1 (an outside, on in set 1 by the roster),
// 5 (a middle), 7 (on in set 1, never touches the ball), 8 (no position). Away: 9.
function match(id: string, rallies: { codes: string[]; won: '*' | 'a' }[], side: '*' | 'a' = '*'): ReportMatch {
  let h = 0, a = 0, t = 100
  const lines = ['**1set;;;;;;;;;;;;99;;']
  for (const r of rallies) {
    for (const c of r.codes) lines.push(`${c};;;;;;;;1;1;1;1;${t++};;`)
    if (r.won === '*') h++; else a++
    lines.push(`${r.won}p${String(h).padStart(2, '0')}:${String(a).padStart(2, '0')};;;;;;;;1;1;1;1;${t++};;`)
  }
  const d = parseDVW(`[3MATCH]
01/11/2026;11.00.43;;;;;;;;;;;;;;
[3TEAMS]
HTH;HOME;1;;;;;;;
OPP;AWAY;0;;;;;;;
[3PLAYERS-H]
0;1;1;5;;;;;H-ONE;ONE;Home;;;2;False;
0;5;5;1;;;;;H-FIVE;FIVE;Home;;;4;False;
0;7;7;*;;;;;H-SEVEN;SEVEN;Home;;;2;False;
0;8;8;;;;;;H-EIGHT;EIGHT;Home;;;;False;
[3PLAYERS-V]
1;9;3;1;;;;;A-NINE;NINE;Away;;;4;False;
[3SCOUT]
${lines.join('\n')}
`)
  return { id, d, side, label: id }
}
const kill = { codes: ['a09SQ+', '*01RQ#', '*05AQ#'], won: '*' as const }
const lost = { codes: ['a09SQ+', '*01RQ-', '*05AQ-', 'a09DQ+', 'a09AQ#'], won: 'a' as const }
const missed = { codes: ['*05SQ='], won: 'a' as const }
const m1 = match('m1', [kill, lost, kill, missed]), m2 = match('m2', [lost, kill, kill, { codes: ['*08SQ#', 'a09RQ='], won: '*' }])
const list = [m1, m2], model = contactModel(list), of = (l: ReportMatch[], name: string) => winTotals(l, model).find(x => x.name.includes(name))!

describe('what each player\'s touches came to over the matches', () => {
  it('adds up every touch of the team, and only the team\'s', () => {
    const players = winTotals(list, model), odds = teamOdds(list, model.serverWins)
    const touches = list.flatMap(m => winLine(m, model, odds).flatMap(s => s.points)).filter(p => p.play?.side === '*')
    expect(players.reduce((c, x) => c + x.all.n, 0)).toBe(touches.length)
    expect(players.reduce((c, x) => c + x.all.points, 0)).toBeCloseTo(touches.reduce((c, p) => c + p.moved, 0), 10)
    expect(players.some(x => x.name.includes('NINE'))).toBe(false)
    for (const x of players) expect(WIN_PARTS.reduce((c, k) => c + x.parts[k].points, 0)).toBeCloseTo(x.all.points, 10)
  })
  it('starts each rally from the chance before its serve, not from the last rally\'s end', () => {
    // Every rally's touches, both teams', lead from its start to won or lost.
    const odds = teamOdds(list, model.serverWins)
    for (const m of list) {
      const by = new Map<number, number>(), first = new Map<number, string>(), won = new Map<number, number>()
      for (const p of winLine(m, model, odds)[0].points) if (p.play) { const r = p.play.rallyId!; by.set(r, (by.get(r) ?? 0) + p.moved); if (!first.has(r)) first.set(r, p.play.side); if (p.end) won.set(r, p.rally) }
      for (const [r, v] of by) expect(v).toBeCloseTo(won.get(r)! - (first.get(r) === '*' ? odds.team.serve : 1 - odds.opp.serve), 10)
    }
    expect(of([m1], 'FIVE').parts.S.points).toBeCloseTo(-teamOdds([m1], model.serverWins).team.serve, 10) // a missed serve
  })
  it('counts the sets a player was in, by the roster or by a touch', () => {
    expect(of(list, 'ONE').sets).toBe(2)
    expect(of(list, 'EIGHT').sets).toBe(1) // touched the ball in one, though the roster says nothing
    expect(of(list, 'SEVEN')).toBeUndefined() // never touched it
  })
  it('keeps the plays behind each number', () => {
    const five = of(list, 'FIVE'), pinned = (pin: Record<string, number[]>) => Object.values(pin).flat().length
    expect(Object.keys(five.all.pin)).toEqual(['m1', 'm2'])
    expect(pinned(five.all.pin)).toBe(five.all.n)
    expect(five.parts.A.pin.m1.map(id => m1.d.plays.find(p => p.id === id)!.skill)).toEqual(['A', 'A', 'A'])
  })
  it('counts the tosses that moved nothing as touches', () => {
    const set = match('m3', [{ codes: ['a09SQ+', '*01RQ#', '*08EQ#', '*05AQ#'], won: '*' }, { codes: ['*05SQ+', 'a09RQ#', 'a09AQ=' ], won: '*' }])
    const eight = winTotals([set], contactModel([set])).find(x => x.name.includes('EIGHT'))!
    expect([eight.all.n, eight.all.points, eight.sets, eight.parts.EF.pin.m3.length]).toEqual([1, 0, 1, 1])
  })
  it('sees the same from the away side, and leaves out a match with one side\'s codes', () => {
    const away = winTotals([{ ...m1, side: 'a' }], model)
    expect(away.map(x => x.name)).toEqual(['9 NINE Away'])
    expect(away[0].parts.D.points).toBeGreaterThan(0)
    expect(winTotals([{ ...m1, d: { ...m1.d, allHome: true } }], model)).toEqual([])
  })
  it('goes by position, a hand-set one first, those without one last', () => {
    const roles = (r?: Parameters<typeof winTotals>[2]) => byPosition(winTotals(list, model, r)).map(g => [g.role, g.players.map(x => x.name.split(' ')[1])])
    expect(roles()).toEqual([['OH', ['ONE']], ['MB', ['FIVE']], [null, ['EIGHT']]])
    expect(roles({ [of(list, 'FIVE').key]: 'OP' })).toEqual([['OH', ['ONE']], ['OP', ['FIVE']], [null, ['EIGHT']]])
  })
})
