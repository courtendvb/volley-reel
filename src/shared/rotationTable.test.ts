import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { TABLE_ROTATIONS, rotationTable, rotationTablePicks } from './rotationTable'
import type { ReportMatch } from './report'

// A DVW made of rallies: each is its contact codes (the serve first), who won it and the home and away rotations.
type R = { codes: string[]; won: '*' | 'a'; rot: [number, number] }
function dvwOf(rallies: R[]): string {
  let h = 0, a = 0, t = 100
  const lines: string[] = []
  for (const r of rallies) {
    const [rh, ra] = r.rot
    for (const c of r.codes) lines.push(`${c};;;;;;;;1;${rh};${ra};1;${t++};;`)
    if (r.won === '*') h++; else a++
    lines.push(`${r.won}p${String(h).padStart(2, '0')}:${String(a).padStart(2, '0')};;;;;;;;1;${rh};${ra};1;${t++};;`)
  }
  return `[3MATCH]
01/11/2026;11.00.43;;;;;;;;;;;;;;
[3TEAMS]
HTH;HOME;1;;;;;;;
OPP;AWAY;0;;;;;;;
[3PLAYERS-H]
0;1;1;5;;;;;H-ONE;ONE;Home;;;2;False;
0;5;5;1;;;;;H-FIVE;FIVE;Home;;;2;False;
[3PLAYERS-V]
1;9;3;1;;;;;A-NINE;NINE;Away;;;4;False;
[3SCOUT]
${lines.join('\n')}
`
}

const d = parseDVW(dvwOf([
  { codes: ['a09SQ+', '*01RQ#', '*05AQ#'], won: '*', rot: [1, 4] }, // home side-out at P1, won
  { codes: ['a09SQ+', '*01RQ-', '*05AQ-', 'a09AQ#'], won: 'a', rot: [1, 4] }, // home side-out at P1, lost
  { codes: ['*05SQ-', 'a09RQ!', 'a09AQ='], won: '*', rot: [1, 4] }, // home break at P1, won
  { codes: ['*05SQ+', 'a09RQ+', 'a09AQ#'], won: 'a', rot: [6, 3] }, // home break at P6, lost
]))
const list: ReportMatch[] = [{ id: 'm1', d, side: '*', label: 'vs AWAY' }]

describe('the rotation table', () => {
  it('reads down P1, P6, P5, P4, P3, P2 with a total', () => {
    expect(rotationTable(list, 'team').map(r => r.rot)).toEqual([...TABLE_ROTATIONS, null])
    expect(TABLE_ROTATIONS).toEqual([1, 6, 5, 4, 3, 2])
  })
  it('counts side-out and break as all, won and lost, by the rotation of the team', () => {
    const rows = rotationTable(list, 'team')
    const at = (rot: number | null) => rows.find(r => r.rot === rot)!
    expect(at(1).sideOut).toEqual({ n: 2, won: 1, lost: 1 })
    expect(at(1).break).toEqual({ n: 1, won: 1, lost: 0 })
    expect(at(6).break).toEqual({ n: 1, won: 0, lost: 1 })
    expect(at(6).sideOut).toEqual({ n: 0, won: 0, lost: 0 })
    expect(at(null).sideOut).toEqual({ n: 2, won: 1, lost: 1 })
    expect(at(null).break).toEqual({ n: 2, won: 1, lost: 1 })
  })
  it('counts the opponents by their own rotation and serve', () => {
    const rows = rotationTable(list, 'opp')
    const at = (rot: number | null) => rows.find(r => r.rot === rot)!
    expect(at(4).break).toEqual({ n: 2, won: 1, lost: 1 }) // the away serves at its P4
    expect(at(4).sideOut).toEqual({ n: 1, won: 0, lost: 1 })
    expect(at(3).sideOut).toEqual({ n: 1, won: 1, lost: 0 })
  })
  it('names the serve of each rally a cell counted', () => {
    const [all, won, lost] = rotationTablePicks(list, 'team', 1, 'sideOut')
    expect(Object.keys(all!.pin!)).toEqual(['m1'])
    expect([all, won, lost].map(x => x!.pin!.m1.length)).toEqual([2, 1, 1])
    expect(rotationTablePicks(list, 'team', 5, 'break')).toEqual([null, null, null])
  })
})
