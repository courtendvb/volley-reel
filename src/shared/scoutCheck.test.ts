import { describe, expect, it } from 'vitest'
import { scoutSuspects } from './scoutCheck'
import type { ParsedDVW, Play, Player, Rally, Side } from './types'

// One rally per list of codes: '*08SM-' or with a time, a start click and who is in the back row.
type Touch = string | { code: string; time?: number; v?: number; zone?: number; back?: string[] }
function match(rallies: { wonBy: Side; touches: Touch[]; p1?: number }[], extra: Partial<ParsedDVW> = {}): ParsedDVW {
  const plays: Play[] = [], rs: Rally[] = [], players: Record<string, Player> = {}
  rallies.forEach((r, ri) => {
    r.touches.forEach((x, i) => {
      const c = typeof x === 'string' ? { code: x } : x
      const side = c.code[0] as Side, jersey = Number(c.code.slice(1, 3)), id = plays.length
      players[`${side}${jersey}`] ??= { key: `${side}${jersey}`, side, jersey, lastName: `P${jersey}`, firstName: '' }
      plays.push({
        id, fingerprint: `${ri}|${c.code}|${i}`, code: c.code, time: ('time' in c ? c.time : undefined) ?? ri * 60 + i, side, jersey, playerKey: `${side}${jersey}`,
        skill: c.code[3], effect: c.code[5], setNum: 1, setsBefore: { home: 0, away: 0 }, score: { home: 0, away: 0 }, homeRot: 1, awayRot: 1,
        startZone: ('zone' in c ? c.zone : undefined) ?? null, endZone: null, startSub: null, endSub: null, rallyId: ri, before: [], after: [], phase: null,
        ...('v' in c && c.v !== undefined ? { startClick: { u: 0.5, v: c.v } } : {}), ...('back' in c && c.back ? { back: c.back } : {}),
      })
    })
    const p1 = r.p1 ?? 1
    rs.push({ id: ri, setNum: 1, serveTime: ri * 60, lastActionTime: ri * 60 + r.touches.length, pointTime: null, wonBy: r.wonBy, court: { home: [p1, 2, 3, 4, 5, 6], away: [p1, 2, 3, 4, 5, 6] } })
  })
  return { date: null, teams: [] as unknown as ParsedDVW['teams'], players, plays, rallies: rs, allHome: false, codeNames: {}, ...extra }
}
const kinds = (d: ParsedDVW) => scoutSuspects(d).map(s => `${s.kind} ${s.play.code}`)

describe('scoutSuspects', () => {
  it('finds nothing in a rally that is right', () => {
    expect(kinds(match([{ wonBy: 'a', touches: ['*01SM-', 'a05RM+', 'a09EQ#', 'a11AQ#'] }]))).toEqual([])
    expect(kinds(match([{ wonBy: 'a', touches: ['*01SM='] }]))).toEqual([])
    expect(kinds(match([{ wonBy: '*', touches: ['*01SM-', 'a05RM+', 'a09EQ#', 'a11AQ/', '*04BQ#'] }]))).toEqual([])
  })
  it('a serve by another player than P1', () => {
    expect(scoutSuspects(match([{ wonBy: 'a', touches: ['*08SM='], p1: 1 }]))).toMatchObject([{ kind: 'server', p1: 1 }])
  })
  it('a fourth touch, but not the cover after a block or an attack that comes back', () => {
    expect(kinds(match([{ wonBy: '*', touches: ['*01SM+', 'a08RM-', 'a12EO/', 'a06EM+', 'a11AM='] }]))).toEqual(['touches a11AM='])
    expect(kinds(match([{ wonBy: 'a', touches: ['*01SM+', 'a08RM-', 'a12EO+', 'a06AO+', 'a04DO+', 'a12ET#', 'a06AT#'] }]))).toEqual([])
    expect(kinds(match([{ wonBy: 'a', touches: ['*01SM+', 'a08RM-', 'a12EO+', 'a06AO!', '*03BO!', 'a04DO+', 'a12ET#', 'a06AT#'] }]))).toEqual([])
  })
  it('one player twice in a row, but not a setter dump or a touch either side of a block', () => {
    const s = scoutSuspects(match([{ wonBy: 'a', touches: ['*01SM-', 'a10RM+', 'a10EH+', 'a11AH#'] }]))
    expect(s).toMatchObject([{ kind: 'twice', play: { code: 'a10EH+' }, before: { code: 'a10RM+' } }])
    expect(kinds(match([{ wonBy: 'a', touches: ['*01SM-', 'a05RM+', 'a09EO#', 'a09AO#'] }]))).toEqual([])
    expect(kinds(match([{ wonBy: 'a', touches: ['*01SM-', 'a05RM+', 'a09EH#', 'a11AH!', '*03BH!', 'a11DH+', 'a09EH#', 'a07AH#'] }]))).toEqual([])
  })
  it('a back-row player at the net, but not a back attack clicked near the 3 m line', () => {
    const rally = (v: number, zone = 3) => match([{ wonBy: 'a', touches: ['*01SM-', 'a05RM+', 'a09EU#', { code: 'a11AU#', v, zone, back: ['a11'] }] }])
    expect(kinds(rally(0.46))).toEqual(['backRow a11AU#'])
    expect(kinds(rally(0.39))).toEqual([])
    expect(kinds(rally(0.46, 8))).toEqual([]) // coded from the back row, only clicked too far forward
    expect(kinds(match([{ wonBy: 'a', touches: ['*01SM-', 'a05RM+', 'a09EU#', 'a11AU+', { code: '*01BU=', back: ['*1'] }] }]))).toEqual(['backRow *01BU='])
  })
  it('a point against the last touch, and a last touch that ends nothing', () => {
    expect(kinds(match([{ wonBy: '*', touches: ['*01SM-', 'a05RM+', 'a09EQ#', 'a11AQ#'] }]))).toEqual(['winner a11AQ#'])
    expect(kinds(match([{ wonBy: '*', touches: ['*01SM-', 'a05RM+'] }]))).toEqual(['noEnd a05RM+'])
  })
  it('a time that runs back by more than a second, by the corrected time when there is one', () => {
    const d = match([{ wonBy: 'a', touches: [{ code: '*01SM-', time: 10 }, { code: 'a05RM+', time: 9 }, { code: 'a09EQ#', time: 14 }, { code: 'a11AQ#', time: 12 }] }])
    expect(scoutSuspects(d)).toMatchObject([{ kind: 'time', play: { code: 'a11AQ#' }, before: { code: 'a09EQ#' } }])
    expect(scoutSuspects(d, p => (p.code === 'a11AQ#' ? 14.5 : p.time))).toEqual([])
  })
  it('a match coded all on the home side is only checked for its times', () => {
    const d = match([{ wonBy: '*', touches: ['*08SM-', '*05RM+', '*05EQ#', { code: '*11AQ#', time: 0 }] }], { allHome: true })
    expect(kinds(d)).toEqual(['time *11AQ#'])
  })
  it('lists the surest kinds first, then in the order of the match', () => {
    const d = match([{ wonBy: '*', touches: ['*01SM-', 'a05RM+'] }, { wonBy: 'a', touches: ['*08SM='] }, { wonBy: 'a', touches: ['*09SM='] }])
    expect(kinds(d)).toEqual(['server *08SM=', 'server *09SM=', 'noEnd a05RM+'])
  })
})
