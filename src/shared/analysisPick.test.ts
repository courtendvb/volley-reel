import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { recAttackReport, rotationReport, runReport, serveReport, sideOutReport } from './analysis'
import { attackerPicks, filterPick, receiverPicks, recGradePicks, rotationPicks, runPicks, servePicks, sideOutPicks, type Pick } from './analysisPick'
import { applyFilter, buildRefs, EMPTY_FILTER } from './filter'
import type { ProjectSettings } from './types'

// The same five rallies as analysis.test.ts: the plays a number of the 分析 window shows are the ones it counted.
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
const list = [{ id: 'm1', d, side: '*' as const, label: 'vs AWAY' }]
const n = (p: Pick) => (p ? Object.values(p.pin ?? {}).reduce((a, x) => a + x.length, 0) : 0)
// How many plays a pick finds, as the play list would: its search, then its named plays.
const found = (p: Pick) => {
  if (!p) return 0
  const refs = buildRefs('m1', d, { ourTeamCodes: ['HTH'] } as ProjectSettings)
  const f = applyFilter(refs, { ...EMPTY_FILTER, ...p.f })
  const pin = p.pin?.m1
  return pin ? f.filter(r => pin.includes(r.play.id)).length : f.length
}

describe('the plays behind the analysis numbers', () => {
  it('finds the receptions and serves of a side-out table', () => {
    const r = sideOutReport(list), picks = sideOutPicks(list, 'team'), opp = sideOutPicks(list, 'opp')
    expect(found(picks[3])).toBe(r.team.total.rec)
    expect(found(picks[8])).toBe(r.team.total.serve)
    expect(found(opp[3])).toBe(r.opponents.total.rec)
    // The rallies the opponents served, and those the team won of them, all their plays.
    expect(picks[0] && n(picks[0])).toBeGreaterThan(0)
    expect(picks[2]).toBeNull() // a percentage
  })
  it('finds the first attacks after each reception evaluation', () => {
    const r = recAttackReport(list), opp = recGradePicks(list, 'opp', '#', false), all = recGradePicks(list, 'opp', null, false)
    expect(found(opp[0])).toBe(r.opponents['#'].n)
    expect(found(opp[3])).toBe(r.opponents['#'].attack.att)
    expect(found(all[0])).toBe(Object.values(r.opponents).reduce((a, x) => a + x.n, 0))
    expect(found(all[5])).toBe(Object.values(r.opponents).reduce((a, x) => a + x.attack.err, 0))
    expect(receiverPicks(list, 'x')).toHaveLength(9)
    expect(attackerPicks(list, 'x', ['#', '+'], false)).toHaveLength(12)
  })
  it('finds the rallies of the rotations and of the runs', () => {
    const rot = rotationReport(list).rows.find(x => x.rot > 0 && (x.won || x.lost))!
    expect(rotationPicks(list, rot.rot)).toHaveLength(19)
    const total = rotationPicks(list, null)
    expect(found(total[16])).toBeGreaterThan(0) // 得点
    const runs = runReport(list)
    const picks = runPicks(list, null)
    expect(picks).toHaveLength(14)
    // 回数 shows the rallies of all the team's runs: as many as the points in them.
    const rallies = new Set(picks[0] ? Object.values(picks[0].pin!).flat() : [])
    expect(rallies.size).toBeGreaterThanOrEqual(runs.total.for.points)
  })
  it('finds the serves, receptions and attacks of each serve row', () => {
    const r = serveReport(list), G = ['#', '+', '!', '-', '/'] as const
    const rows = [['team', r.team.total, null, null], ['opp', r.opponents.total, null, null],
      ...[...r.team.servers, ...r.team.types, ...r.team.both].map(x => ['team', x, x.person, x.type] as const),
      ...r.opponents.types.map(x => ['opp', x, x.person, x.type] as const)] as const
    for (const [who, c, person, type] of rows)
      expect(servePicks(list, who, person, type, [...G], false).map(found)).toEqual([c.n, c.ace, c.err, 0, ...G.map(g => c.grades[g]), c.attack.att, c.attack.kill, 0])
    expect(servePicks(list, 'team', null, null, [...G], true)).toHaveLength(13)
  })
  it('searches a count of one skill', () => {
    const p = filterPick(list, 'team', { skills: ['S'], effects: ['#'] })
    expect(found(p)).toBe(1)
    expect(filterPick([{ d, side: '*', label: 'x' }], 'team', { skills: ['S'] })).toBeNull() // no match id
  })
})
