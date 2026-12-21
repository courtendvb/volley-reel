import { describe, expect, it } from 'vitest'
import { pieSlices, pieSvg, trendPoints, trendSvg } from './reportCharts'
import type { ReportMatch } from './report'
import type { ParsedDVW, Play } from './types'

// A match of two rallies: the away team serves, the home team receives (+), its setter sets its Zone4
// attacker who kills; then the home team serves an ace. And a transition attack by the middle, blocked.
const play = (rallyId: number, side: '*' | 'a', skill: string, effect: string, jersey: number, more: Partial<Play> = {}): Play =>
  ({ rallyId, setNum: 1, side, skill, effect, jersey, playerKey: `${side}${jersey}`, phase: skill === 'A' ? 'r' : null, startZone: null, code: '', homeRot: 1, awayRot: 1, ...more }) as unknown as Play
function match(date: string, opp: string): ParsedDVW {
  return {
    date, teams: [{ code: 'HOM', name: 'Home' }, { code: opp, name: opp }],
    players: { '*4': { lastName: 'Ito' }, '*1': { lastName: 'Sato' }, '*7': { lastName: 'Mori' } },
    rallies: [{ id: 1, setNum: 1, wonBy: '*' }, { id: 2, setNum: 1, wonBy: '*' }, { id: 3, setNum: 1, wonBy: 'a' }],
    plays: [
      play(1, 'a', 'S', '-', 9), play(1, '*', 'R', '+', 7), play(1, '*', 'E', '#', 1, { code: '*01EH#' }), play(1, '*', 'A', '#', 4, { startZone: 4 }),
      play(2, '*', 'S', '#', 4),
      play(3, '*', 'S', '-', 4), play(3, 'a', 'A', '+', 9), play(3, '*', 'D', '#', 7), play(3, '*', 'A', '/', 7, { phase: 't', startZone: 3 }),
    ],
  } as unknown as ParsedDVW
}
const list: ReportMatch[] = [{ d: match('2026-01-02', 'AAA'), side: '*', label: 'a' }, { d: match('2026-01-09', 'BBB'), side: '*', label: 'b' }]

describe('report graphs', () => {
  it('counts the team match by match', () => {
    const [p] = trendPoints(list)
    expect(p).toMatchObject({ date: '2026-01-02', vs: 'AAA' })
    expect(trendPoints([{ ...list[0], d: { ...list[0].d, teams: [list[0].d.teams[0], { code: '3559', name: 'Denmark National Team' }] } }])[0].vs).toBe('Denmark')
    expect(p.values).toMatchObject({ so: 100, bp: 50, fbso: 100, kill: 50, recGood: 100, ace: 50, serveErr: 0 })
  })

  it('draws a line for each number asked for, named at its end; one match as the numbers alone', () => {
    const svg = trendSvg(trendPoints(list), ['so', 'kill'], true)
    expect(svg.match(/<path /g)).toHaveLength(2)
    expect(svg).toContain('SO% 100%'); expect(svg).toContain('Kill% 50%'); expect(svg).toContain('>BBB<')
    expect(trendSvg(trendPoints(list.slice(0, 1)), ['so'], false)).toContain('SO% <b>100%</b>')
  })

  it('keeps a player whose name differs between the scouts as one slice, named as the tables name them', () => {
    const other = { ...list[1], d: { ...list[1].d, players: { ...list[1].d.players, '*4': { lastName: 'Itoh' } } } } as unknown as ReportMatch
    expect(pieSlices([list[0], other], 'player', 'all')).toEqual([{ label: '4 Itoh', n: 2 }, { label: '7 Mori', n: 2 }])
    expect(pieSlices([list[0], other], 'player', 'all', undefined, new Map([['*4', '4 Ito']]))[0]).toEqual({ label: '4 Ito', n: 2 })
  })

  it('shares the attacks out by player, position or set place, of the phase asked for', () => {
    expect(pieSlices(list, 'player', 'all')).toEqual([{ label: '4 Ito', n: 2 }, { label: '7 Mori', n: 2 }])
    expect(pieSlices(list, 'player', 'trans')).toEqual([{ label: '7 Mori', n: 2 }])
    const roles = (k: string) => (k === '*4' ? 'OH' as const : k === '*7' ? 'MB' as const : null)
    expect(pieSlices(list, 'position', 'all', roles)).toEqual([{ label: 'Outside', n: 2 }, { label: 'Middle', n: 2 }])
    expect(pieSlices(list, 'place', 'rec')).toEqual([{ label: 'Zone4', n: 2, color: '#2563EB' }])
    const ring = pieSvg(pieSlices(list, 'player', 'all'), false)
    expect(ring.match(/<path /g)).toHaveLength(2); expect(ring).toContain('>4<'); expect(ring).toContain('50%')
  })
})
