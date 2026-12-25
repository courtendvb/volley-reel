import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { EMPTY_FILTER, applyFilter, buildRefs, cleanFilter, cleanSavedFilters, listPeople, ourSide, sameFilter, type PlayFilter } from './filter'
import type { CourtFit } from './court'
import type { ProjectSettings } from './types'

// Two made-up matches: HTH at home in A, away in B (same player, other side, "-a" style ID in B).
const dvw = (home: string, away: string, homeIds: string[], awayIds: string[], scout: string) => `[3TEAMS]
${home};HOME;;;;
${away};AWAY;;;;
[3PLAYERS-H]
0;1;1;;;;;;${homeIds[0]};${homeIds[1]};${homeIds[2]};
[3PLAYERS-V]
1;1;15;;;;;;${awayIds[0]};${awayIds[1]};${awayIds[2]};
[3SCOUT]
${scout}`

const A = parseDVW(dvw('HTH', 'OPP', ['TAN-TAR-02', 'TANAKA', 'Taro'], ['SMI-JOH-95', 'SMITH', 'John'], `
*01SQ-~~~16A;;;;;;;;1;1;3;1;100;;
a01RQ+~~~16AR;;;;;;;;1;1;3;1;102;;
a01AQ#PA~36BH1;;;;;;;;1;1;3;1;104;;
ap00:01;;;;;;;;1;1;3;1;114;;
`))
const B = parseDVW(dvw('XYZ', 'HTH', ['LEE-KIM-90', 'LEE', 'Kim'], ['TAN-TAR-02-a', 'TANAKA', 'Taro'], `
*01SQ#~~~16A;;;;;;;;1;5;2;1;50;;
*p01:00;;;;;;;;1;5;2;1;60;;
a01SQ-~~~16A;;;;;;;;1;5;2;1;70;;
*01RQ#~~~16A;;;;;;;;1;5;2;1;72;;
`))
const settings: ProjectSettings = { ourTeamCodes: ['HTH', 'HTA'] }
const refs = () => [...buildRefs('A', A, settings), ...buildRefs('B', B, settings)]

describe('team roles', () => {
  it('finds our side whether we are home or away', () => {
    expect(ourSide(A.teams, settings.ourTeamCodes)).toBe('*')
    expect(ourSide(B.teams, settings.ourTeamCodes)).toBe('a')
  })

  it('marks plays ours or theirs by side, per match', () => {
    const r = refs()
    expect(r.filter(x => x.teamRole === 'our').map(x => `${x.matchId}${x.play.code.slice(0, 4)}`)).toEqual(['A*01S', 'Ba01S'])
  })
})

describe('the same player across matches', () => {
  it('is one person when home in one match and away in another', () => {
    const r = applyFilter(refs(), { ...EMPTY_FILTER, persons: ['TAN-TAR-02'] })
    expect(r.map(x => x.matchId)).toEqual(['A', 'B'])
  })

  it('lists our people first', () => {
    expect(listPeople(refs()).map(p => `${p.key}:${p.teamRole}:${p.plays}`)).toEqual(['TAN-TAR-02:our:2', 'LEE-KIM-90:opp:2', 'SMI-JOH-95:opp:2'])
  })
})

describe('filters', () => {
  it('combine team, skill and effect', () => {
    const r = applyFilter(refs(), { ...EMPTY_FILTER, team: 'opp', skills: ['R'], effects: ['#', '+'] })
    expect(r.map(x => `${x.matchId}${x.play.code.slice(0, 6)}`)).toEqual(['Aa01RQ+', 'B*01RQ#']) // opponents at home and away
  })

  it('filter by our rotation and the opponent rotation, whoever made the play', () => {
    // A: HTH at home in rotation 1, OPP in 3. B: HTH away in rotation 2, XYZ at home in 5.
    expect(applyFilter(refs(), { ...EMPTY_FILTER, rots: [1] }).map(x => x.matchId)).toEqual(['A', 'A', 'A'])
    expect(applyFilter(refs(), { ...EMPTY_FILTER, rots: [2] }).map(x => x.matchId)).toEqual(['B', 'B', 'B'])
    expect(applyFilter(refs(), { ...EMPTY_FILTER, oppRots: [5] }).map(x => x.matchId)).toEqual(['B', 'B', 'B'])
    expect(applyFilter(refs(), { ...EMPTY_FILTER, rots: [1], oppRots: [5] })).toEqual([])
    expect(applyFilter(refs(), { ...EMPTY_FILTER, team: 'opp', rots: [1], oppRots: [3] }).map(x => x.play.code.slice(0, 4))).toEqual(['a01R', 'a01A'])
  })

  it('keep all-home plays when filtering by team, since their team is unknown', () => {
    const allHome = parseDVW(dvw('HTH', 'HTA', ['TAN-TAR-02', 'TANAKA', 'Taro'], ['TAN-TAR-02-a', 'TANAKA', 'Taro'], `
*01SQ-~~~16A;;;;;;;;1;1;1;1;10;;
`))
    const r = buildRefs('C', allHome, settings)
    expect(r[0].teamRole).toBeNull()
    expect(applyFilter(r, { ...EMPTY_FILTER, team: 'opp' })).toHaveLength(1)
  })

  it('search by tempo, attack combination and hit type', () => {
    const r = refs()
    expect(r.find(x => x.play.code.startsWith('a01AQ#'))).toMatchObject({ tempo: 'Q', combo: 'PA', hit: 'H' })
    expect(applyFilter(r, { ...EMPTY_FILTER, combos: ['PA'] }).map(x => x.play.code.slice(0, 6))).toEqual(['a01AQ#'])
    expect(applyFilter(r, { ...EMPTY_FILTER, tempos: ['Q'], skills: ['S'] })).toHaveLength(3)
    expect(applyFilter(r, { ...EMPTY_FILTER, hits: ['T'] })).toHaveLength(0)
  })

  it('match zones', () => {
    expect(applyFilter(refs(), { ...EMPTY_FILTER, skills: ['A'], startZones: [3], endZones: [6] })).toHaveLength(1)
    expect(applyFilter(refs(), { ...EMPTY_FILTER, skills: ['A'], startZones: [4, 3] })).toHaveLength(1)
    expect(applyFilter(refs(), { ...EMPTY_FILTER, skills: ['A'], startZones: [4] })).toHaveLength(0)
  })
})

// Real scout lines (players renumbered): a reception attack, a dig and a block cover in transition,
// and an overpass played back as a freeball.
const R = parseDVW(dvw('HTH', 'OPP', ['TAN-TAR-02', 'TANAKA', 'Taro'], ['SMI-JOH-95', 'SMITH', 'John'], `
*21SM-~~~68A;;;;0650;-1-1;7348;13.59.15;1;1;2;1;1427;;
a14RM#~~~68AL;;;;;;;13.59.17;1;1;2;1;1430;;
a17EU+KBB~3B;;;;4662;-1-1;3487;13.59.18;1;1;2;1;1430;;
a03AU+P9~95DH2;;r;;3384;-1-1;8683;13.59.18;1;1;2;1;1432;;
*10DU/~~~95D;;;;;;;13.59.21;1;1;2;1;1433;;
a15FH+~~~~3A;;;;;;;13.59.22;1;1;2;1;1436;;
a17EM+~~F~3A;;;;4263;-1-1;4815;13.59.24;1;1;2;1;1436;;
a11AM-PV~42AT4;;s;;4717;-1-1;5913;13.59.25;1;1;2;1;1438;;
*23BM+~~~~2B~4;;;;;;;13.59.27;1;1;2;1;1440;;
*23DO-~~~~6D;;;;;;;13.59.28;1;1;2;1;1441;;
*07EH+~~B~6D;;;;1240;-1-1;4968;13.59.28;1;1;2;1;1441;;
*23AH#P4~21DH3;p;p;;4770;-1-1;8936;13.59.29;1;1;2;1;1442;;
a15BH=~~~~4B~3;p;;;;;;13.59.31;1;1;2;1;1444;;
*p01:00;;;;;;;13.59.41;1;1;2;1;1454;;
*21SM-~~~66C;;;;0650;-1-1;8055;14.00.52;1;1;2;1;1466;;
a18RM+~~~66CL;;;;;;;14.00.54;1;1;2;1;1468;;
a17EU+KAP~3B;;;;4758;-1-1;3544;14.00.55;1;1;2;1;1469;;
a18AU!P8~85BH4;;r;;3344;-1-1;8068;14.00.56;1;1;2;1;1469;;
*15BU+~~~~3~~4;;;;;;;14.00.58;1;1;2;1;1472;;
a14DU+~~~~5D;;;;;;;14.00.59;1;1;2;1;1473;;
a17EH+~~F~3A;;;;4263;-1-1;4815;14.01.00;1;1;2;1;1474;;
a03AH#P4~45AH2;s;s;;4717;-1-1;5913;14.01.01;1;1;2;1;1475;;
ap00:01;;;;;;;14.01.11;1;1;2;1;1485;;
a11SQ/~~~65B;;;;0650;-1-1;7969;14.01.26;1;1;1;1;1500;;
*05RQ/~~~65BR;;;;;;;14.01.29;1;1;1;1;1503;;
a02FH!~~~~8C;;;;;;;14.01.30;1;1;1;1;1505;;
a06EH+~~F~8C;;;;3442;-1-1;4714;14.01.32;1;1;1;1;1506;;
a02AH#P1~45CH2;p;p;;4717;-1-1;8282;14.01.32;1;1;1;1;1506;;
ap00:02;;;;;;;14.01.42;1;1;1;1;1516;;
`))

describe('rally context', () => {
  const rr = () => buildRefs('R', R, settings)
  const codes = (f: Partial<typeof EMPTY_FILTER>) => applyFilter(rr(), { ...EMPTY_FILTER, ...f }).map(x => x.play.code.slice(0, 6))

  it('tells reception attacks from transition attacks the way the scout column does', () => {
    const attacks = R.plays.filter(p => p.skill === 'A')
    expect(attacks.map(p => p.phase)).toEqual(['r', 't', 't', 'r', 't', 't']) // column 3: r s p r s p
    expect(codes({ skills: ['A'], phase: 'reception' })).toEqual(['a03AU+', 'a18AU!'])
    expect(codes({ skills: ['A'], phase: 'transition' })).toEqual(['a11AM-', '*23AH#', 'a03AH#', 'a02AH#'])
  })

  it('puts the reception and its set in the reception phase, and nothing for a serve', () => {
    expect(codes({ phase: 'reception', skills: ['R', 'E'] })).toEqual(['a14RM#', 'a17EU+', 'a18RM+', 'a17EU+', '*05RQ/'])
    expect(codes({ phase: 'reception', skills: ['S'] })).toEqual([])
    expect(codes({ skills: ['A'], phase: 'reception', recEffects: ['#'] })).toEqual(['a03AU+'])
    expect(codes({ skills: ['A'], phase: 'reception', recEffects: ['+'] })).toEqual(['a18AU!'])
    expect(codes({ skills: ['A'], phase: 'reception', recEffects: ['#', '+'] })).toEqual(['a03AU+', 'a18AU!'])
    expect(codes({ skills: ['A'], recEffects: ['!'] })).toEqual([])
    expect(R.plays.filter(p => p.skill === 'S').map(p => p.phase)).toEqual([null, null, null])
  })

  it('matches the play just before, freeballs included', () => {
    expect(codes({ skills: ['D'], prevSkills: ['A'], prevTeam: 'opp' })).toEqual(['*10DU/'])
    expect(codes({ skills: ['E'], prevSkills: ['D'] })).toEqual(['*07EH+', 'a17EH+'])
    expect(codes({ skills: ['E'], prevSkills: ['F'], prevTeam: 'same' })).toEqual(['a17EM+', 'a06EH+'])
    expect(codes({ prevSkills: ['B'], prevTeam: 'opp' })).toEqual(['a14DU+']) // the cover after our attack was blocked
    expect(codes({ skills: ['S'], prevSkills: ['A'] })).toEqual([])
  })

  it('looks past the set to what an attack came from', () => {
    expect(codes({ skills: ['A'], prevSkills: ['R'], prevEffects: ['#'] })).toEqual(['a03AU+'])
    expect(codes({ skills: ['A'], prevSkills: ['F'] })).toEqual(['a11AM-', 'a02AH#'])
    expect(codes({ skills: ['A'], prevSkills: ['D'] })).toEqual(['*23AH#', 'a03AH#'])
  })

  it('keeps the set when the set is what is asked for', () => {
    expect(codes({ skills: ['A'], prevSkills: ['E'] }).length).toBeGreaterThan(0)
    expect(codes({ skills: ['A'], prevSkills: ['E', 'R'] })).toEqual(codes({ skills: ['A'], prevSkills: ['E'] }))
    expect(codes({ skills: ['R'], nextSkills: ['E'] }).length).toBeGreaterThan(0)
  })

  it('matches the play just after, and nothing after a rally ends', () => {
    expect(codes({ skills: ['S'], nextSkills: ['R'], nextEffects: ['#'] })).toEqual(['*21SM-'])
    expect(codes({ skills: ['A'], nextSkills: ['D'], nextTeam: 'opp' })).toEqual(['a03AU+'])
    expect(codes({ skills: ['A'], nextTeam: 'opp' })).toEqual(['a03AU+', 'a11AM-', '*23AH#', 'a18AU!']) // the kills end their rallies
    expect(codes({ nextSkills: ['F'], nextTeam: 'opp' })).toEqual(['*10DU/', '*05RQ/']) // overpasses played back as freeballs
  })

  it('looks past the set to the attack a reception led to', () => {
    expect(codes({ skills: ['R'], nextSkills: ['A'], nextEffects: ['+', '!'] })).toEqual(['a14RM#', 'a18RM+'])
    expect(codes({ skills: ['R'], prevSkills: ['S'], nextSkills: ['A'] })).toEqual(['a14RM#', 'a18RM+'])
  })
})

describe('saved filters', () => {
  it('reads back what was saved, and anything broken as "any"', () => {
    const f = { ...EMPTY_FILTER, team: 'our' as const, skills: ['A'], effects: ['#'], startZones: [4], phase: 'transition' as const, prevSkills: ['D'] }
    expect(cleanFilter(JSON.parse(JSON.stringify(f)))).toEqual(f)
    expect(cleanFilter({ person: 'K' })).toEqual({ ...EMPTY_FILTER, persons: ['K'] }) // saved when one could be picked
    expect(cleanFilter({ startZone: 4, endZone: 6 })).toEqual({ ...EMPTY_FILTER, startZones: [4], endZones: [6] }) // saved when one zone could be picked
    expect(cleanFilter({ team: 'x', skills: 'A', sets: [1, 'two', 2.5], endZone: '3', nextSkipSet: 'yes', phase: 'serve' })).toEqual({ ...EMPTY_FILTER, sets: [1] })
    expect(cleanFilter({ prevSkills: ['R'], prevSkipSet: true })).toEqual({ ...EMPTY_FILTER, prevSkills: ['R'] }) // saved when skipping the set was a choice
    expect(cleanFilter(null)).toEqual(EMPTY_FILTER)
  })

  it('drops entries without an id or a name', () => {
    const list = cleanSavedFilters([{ id: 'a', name: ' レセプション A ', filter: { skills: ['R'] } }, { id: 'b', name: '  ' }, { name: 'x' }, 3])
    expect(list).toEqual([{ id: 'a', name: 'レセプション A', filter: { ...EMPTY_FILTER, skills: ['R'] } }])
    expect(cleanSavedFilters('nope')).toEqual([])
  })

  it('treats the same chips in another order as the same conditions', () => {
    expect(sameFilter({ ...EMPTY_FILTER, rots: [1, 3] }, { ...EMPTY_FILTER, rots: [3, 1] })).toBe(true)
    expect(sameFilter({ ...EMPTY_FILTER, rots: [1] }, { ...EMPTY_FILTER, oppRots: [1] })).toBe(false)
    expect(sameFilter({ ...EMPTY_FILTER, persons: ['TAN-TAR-02'] }, EMPTY_FILTER)).toBe(false)
  })
})

describe('direction', () => {
  it('needs a fitted court; the filter keeps the plays going that way', () => {
    expect(refs().every(r => r.dir === null)).toBe(true) // no court fitted
    const court: CourtFit = { corners: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }], nearSet1: '*' }
    const rs = buildRefs('A', A, settings, court)
    const up = applyFilter(rs, { ...EMPTY_FILTER, dir: 'up' }), down = applyFilter(rs, { ...EMPTY_FILTER, dir: 'down' })
    expect(up.map(r => r.play.skill)).toEqual(['S', 'R']) // home serves from the near side; away receives on the far one
    expect(down.map(r => r.play.skill)).toEqual(['A']) // away attacks from the far side
    expect(up.length + down.length).toBe(rs.filter(r => r.dir).length)
    expect(applyFilter(refs(), { ...EMPTY_FILTER, dir: 'up' })).toEqual([])
  })
})

describe('players on court condition', () => {
  const D = parseDVW(dvw('HTH', 'OPP', ['TAN-TAR-02', 'TANAKA', 'Taro'], ['SMI-JOH-95', 'SMITH', 'John'], `
*01SQ-~~~16A;;;;;;;;1;1;3;1;100;;2;1;3;4;5;6;7;8;9;10;11;12;
a01AQ#PA~36BH1;;;;;;;;1;1;3;1;104;;2;1;3;4;5;6;7;8;9;10;11;12;
ap00:01;;;;;;;;1;1;3;1;114;;
*07SQ-~~~16A;;;;;;;;1;1;3;1;120;;1;2;3;4;5;6;7;8;9;10;11;12;
a01AQ#PA~36BH1;;;;;;;;1;1;3;1;124;;1;2;3;4;5;6;7;8;9;10;11;12;
*08SQ-~~~16A;;;;;;;;1;1;3;1;130;;2;3;4;5;6;8;7;9;10;11;12;13;
a01AQ#PA~36BH1;;;;;;;;1;1;3;1;134;;2;3;4;5;6;8;7;9;10;11;12;13;
`))
  const refs = buildRefs('d', D, { ourTeamCodes: ['HTH'] })
  const times = (f: Partial<typeof EMPTY_FILTER>) => applyFilter(refs, { ...EMPTY_FILTER, ...f }).map(r => r.play.time)

  it("finds the opponent's attacks while our player is in front", () => {
    expect(times({ team: 'opp', skills: ['A'], court: [{ players: ['TAN-TAR-02'], row: 'front' }] })).toEqual([104])
  })
  it('finds them while the player is in the back row, or anywhere on court', () => {
    expect(times({ team: 'opp', skills: ['A'], court: [{ players: ['TAN-TAR-02'], row: 'back' }] })).toEqual([124])
    expect(times({ team: 'opp', skills: ['A'], court: [{ players: ['TAN-TAR-02'], row: 'court' }] })).toEqual([104, 124])
  })
  it('takes any one of the players in a row', () => {
    expect(times({ skills: ['A'], court: [{ players: ['TAN-TAR-02', '*2'], row: 'front' }] })).toEqual([104, 124])
    expect(times({ skills: ['A'], court: [{ players: ['TAN-TAR-02', '*2'], row: 'back' }] })).toEqual([104, 124, 134])
  })
  it('needs every row, each in its own place', () => {
    expect(times({ skills: ['A'], court: [{ players: ['TAN-TAR-02'], row: 'front' }, { players: ['*2'], row: 'back' }] })).toEqual([104])
    expect(times({ skills: ['A'], court: [{ players: ['TAN-TAR-02'], row: 'front' }, { players: ['*2'], row: 'front' }] })).toEqual([])
    expect(times({ skills: ['A'], court: [{ players: ['TAN-TAR-02'], row: 'front' }, { players: [], row: 'back' }] })).toEqual([104]) // a blank row asks nothing
  })
  it('keeps the rows when saved, without blank or broken ones', () => {
    const court = [{ players: ['TAN-TAR-02', '*2'], row: 'back' as const }]
    expect(cleanFilter({ court }).court).toEqual(court)
    expect(cleanFilter({ court: [{ players: ['a', 1], row: 'x' }, { players: [], row: 'front' }, null] }).court).toEqual([{ players: ['a'], row: 'court' }])
    expect(cleanFilter({}).court).toEqual([])
  })
  it('reads filters saved before the rows as they worked: all the players together', () => {
    const old = cleanFilter({ skills: ['A'], courtPlayers: ['TAN-TAR-02', '*3', 1], courtRow: 'front' })
    expect(old.court).toEqual([{ players: ['TAN-TAR-02'], row: 'front' }, { players: ['*3'], row: 'front' }])
    expect(times(old)).toEqual([104])
    expect(cleanFilter({ frontPlayers: ['TAN-TAR-02', 1] }).court).toEqual([{ players: ['TAN-TAR-02'], row: 'front' }])
  })
  it('counts the same rows in another order as the same filter', () => {
    const a = { players: ['a', 'b'], row: 'front' as const }, b = { players: ['c'], row: 'back' as const }
    expect(sameFilter({ ...EMPTY_FILTER, court: [a, b] }, { ...EMPTY_FILTER, court: [b, { ...a, players: ['b', 'a'] }] })).toBe(true)
    expect(sameFilter({ ...EMPTY_FILTER, court: [a, b] }, { ...EMPTY_FILTER, court: [a] })).toBe(false)
    expect(sameFilter({ ...EMPTY_FILTER, court: [{ players: [], row: 'front' }] }, EMPTY_FILTER)).toBe(true)
  })
})

describe('score condition', () => {
  const at = (home: number, away: number) => ({ ...refs()[0], play: { ...refs()[0].play, score: { home, away } } })
  const list = [at(0, 0), at(9, 9), at(10, 3), at(12, 19), at(20, 12), at(12, 20), at(26, 26)]
  const scores = (s: PlayFilter['scores']) => applyFilter(list, { ...EMPTY_FILTER, scores: s }).map(r => `${r.play.score.home}-${r.play.score.away}`)

  it("goes by the leading team's points before the rally, whichever team that is", () => {
    expect(scores(['early'])).toEqual(['0-0', '9-9'])
    expect(scores(['mid'])).toEqual(['10-3', '12-19'])
    expect(scores(['late'])).toEqual(['20-12', '12-20', '26-26'])
    expect(scores(['early', 'late'])).toHaveLength(5)
    expect(scores([])).toHaveLength(7)
  })
  it('reads filters saved before it as any score', () => {
    expect(cleanFilter({ sets: [1] }).scores).toEqual([])
    expect(cleanFilter({ scores: ['late', 3] }).scores).toEqual(['late'])
  })
})
