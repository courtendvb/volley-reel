// 配分の変化 (a report of the 分析 window): where the team's sets went (Zone4, Zone3, Zone2/1, Pipe, SD),
// match by match and rotation by rotation, against the whole project's distribution. The math is in
// distShift.ts; this makes its rows from the matches. Pure.
import type { ReportMatch } from './report'
import type { Play } from './types'
import { serveType } from './analysis'
import { attackOfContact, bandOf, setTarget, type ScoreBand } from './setChart'
import { PLACE_NAMES, SET_PLACES, type SetPlace } from './setterBoard'
import { chiP, chiSquare, countRows, distShift, type DistShift, type Row, type ShiftThresholds } from './distShift'

export { PLACE_NAMES, SET_PLACES }
export type { SetPlace }

// One set of the team that led to an attack: where it went, and the situation it was played in.
export interface SetRow extends Row<SetPlace> {
  match: number; set: number // match: its place in the list
  rot: number | null
  oppRot: number | null // the other team's rotation (the setter's place, P1…P6)
  phase: 'r' | 't' // after a reception or in transition
  rec: string // the reception's evaluation (reception phase only)
  setter: string // the setter's player key
  band: ScoreBand // the team's points before the rally: 0–9, 10–19, 20–
  retry: boolean // reception phase: the rally before was a reception the team lost (it did not side out at once)
  serve: 'jump' | 'float' | null // reception phase: the opponent's serve (jump: Q; float: H, and the jump float M)
}
export type ServeGroup = 'jump' | 'float'
const SERVE_GROUP: Record<string, ServeGroup> = { Q: 'jump', H: 'float', M: 'float' }

export function setRows(list: ReportMatch[]): SetRow[] {
  const out: SetRow[] = []
  list.forEach((m, mi) => {
    const { plays } = m.d
    // each rally's server and winner, to know how the rally before ended
    const server = new Map<number, Play['side']>()
    for (const q of plays) if (q.skill === 'S' && q.rallyId !== null && !server.has(q.rallyId)) server.set(q.rallyId, q.side)
    const before = new Map<number, { server: Play['side'] | undefined; wonBy: Play['side'] | null }>()
    m.d.rallies.forEach((r, i) => { const prev = m.d.rallies[i - 1]; if (prev && prev.setNum === r.setNum) before.set(r.id, { server: server.get(prev.id), wonBy: prev.wonBy as Play['side'] | null }) })
    plays.forEach((p, k) => {
      if (p.side !== m.side || (p.skill !== 'E' && p.skill !== 'A')) return
      const attack = attackOfContact(plays, k)
      if (!attack || attack.phase === null) return
      const own = attack === p
      const choice = setTarget(attack, p.playerKey, own ? null : p)
      if (!choice) return
      out.push({ choice, match: mi, set: attack.setNum, rot: m.side === '*' ? attack.homeRot : attack.awayRot, oppRot: m.side === '*' ? attack.awayRot : attack.homeRot, phase: attack.phase, rec: attack.recEffect ?? '', setter: p.playerKey || `${p.side}${p.jersey}`,
        band: bandOf(m.side === '*' ? attack.score.home : attack.score.away),
        retry: attack.phase === 'r' && (() => { const b = attack.rallyId === null ? undefined : before.get(attack.rallyId); return !!b && b.server !== m.side && b.wonBy !== null && b.wonBy !== m.side })(),
        serve: attack.phase === 'r' ? (SERVE_GROUP[serveType(plays.find(q => q.rallyId === attack.rallyId && q.skill === 'S' && q.side !== m.side) ?? { code: '' })] ?? null) : null })
    })
  })
  return out
}

// Which sets are looked at: after the receptions ticked (# + ! -) and, if asked, those in transition (切り返し); of one setter or all.
export interface SetSelect { recs: string[]; trans: boolean; setter?: string | null } // setter: one setter's sets, null or none for all
export const REC_GRADES = ['#', '+', '!', '-']
export const DEFAULT_SELECT: SetSelect = { recs: ['#', '+'], trans: false, setter: null }
export const isSelected = (r: SetRow, sel: SetSelect) => (!sel.setter || r.setter === sel.setter) && (r.phase === 't' ? sel.trans : sel.recs.includes(r.rec))
// The A pass: after a # or + reception.
export const isGood = (r: SetRow) => r.phase === 'r' && (r.rec === '#' || r.rec === '+')
export const isOther = (r: SetRow) => r.phase === 'r' && (r.rec === '!' || r.rec === '-')

export interface ShiftLine { label: string; counts: Record<SetPlace, number>; shift: DistShift<SetPlace> | null }
// The match as the row names it: the date and the opponent's code (the three letters of the DVW's team line).
export const matchName = (m: ReportMatch) => `${m.d.date ?? ''} vs ${m.d.teams[m.side === '*' ? 1 : 0]?.code ?? ''}`.trim()

// What the matches can be split by. match: a baseline of all matches and a line per match. The others make a
// column each (a rotation, a score band …): its baseline is that column's sets in all matches, with a line per
// match under it. A set the split does not apply to (a transition one for 'prev' and 'serve') is left out.
export type SetBy = 'match' | 'rotation' | 'score' | 'prev' | 'serve' | 'oppSetter'
export const SET_BYS: SetBy[] = ['match', 'rotation', 'score', 'prev', 'serve', 'oppSetter']
export const FRONT_ROTATIONS = [2, 3, 4] // the setter of P2, P3 and P4 is in the front row; of P1, P6 and P5 in the back
// The order a team rotates in, as the columns go.
export const ROTATION_ORDER = [1, 6, 5, 4, 3, 2]
export const COLUMNS: Record<Exclude<SetBy, 'match'>, { keys: string[]; of: (r: SetRow) => string | null }> = {
  rotation: { keys: ROTATION_ORDER.map(n => `P${n}`), of: r => (r.rot ? `P${r.rot}` : null) },
  score: { keys: ['early', 'mid', 'late'], of: r => r.band },
  prev: { keys: ['first', 'retry'], of: r => (r.phase === 'r' ? (r.retry ? 'retry' : 'first') : null) }, // first: the first serve of the other team's serve run (the rally before was not a reception lost); retry: the 2nd on (the one before was a reception lost)
  serve: { keys: ['jump', 'float'], of: r => r.serve },
  oppSetter: { keys: ['front', 'back'], of: r => (r.oppRot ? (FRONT_ROTATIONS.includes(r.oppRot) ? 'front' : 'back') : null) },
}

// A baseline and the lines compared with it. overall: for a column, every set looked at (what its
// baseline is compared with).
export interface ShiftGroup { title: string; base: ShiftLine; lines: ShiftLine[]; overall: ShiftLine | null }
export interface SetShiftReport { groups: ShiftGroup[] }

export function setShiftReport(list: ReportMatch[], sel: SetSelect = DEFAULT_SELECT, by: SetBy = 'match', thresholds?: Partial<ShiftThresholds>): SetShiftReport {
  const rows = setRows(list).filter(r => isSelected(r, sel))
  const th = { thresholds }
  const group = (title: string, part: SetRow[], overall: Record<SetPlace, number> | null, vsWhole = false): ShiftGroup => {
    const counts = countRows(SET_PLACES, part)
    const line = (label: string, of: SetRow[]): ShiftLine => { const c = countRows(SET_PLACES, of); return { label, counts: c, shift: distShift(SET_PLACES, c, vsWhole && overall ? overall : counts, th) } }
    return {
      title, base: { label: '', counts, shift: distShift(SET_PLACES, counts, overall, th) }, lines: list.map((m, i) => line(matchName(m), part.filter(r => r.match === i))),
      overall: overall ? { label: '', counts: overall, shift: distShift(SET_PLACES, overall, null, th) } : null,
    }
  }
  if (by === 'match') return { groups: [group('', rows, null)] }
  const { keys, of } = COLUMNS[by]
  const overall = countRows(SET_PLACES, rows)
  const vsWhole = SITUATION_BYS.includes(by as SituationBy) // a situation's matches are compared with the whole; a rotation's with the rotation in all matches
  return { groups: keys.map(k => group(k, rows.filter(r => of(r) === k), overall, vsWhole)) }
}

// A split (score, the reception before, the serve, the other setter) seen rotation by rotation: a column for all
// the rotations together and one for each, a row per condition. base: the column's sets of every condition
// together, which the conditions under it are compared with.
export type SituationBy = Exclude<SetBy, 'match' | 'rotation'>
export const SITUATION_BYS: SituationBy[] = ['score', 'prev', 'serve', 'oppSetter']
export interface RotationGrid { cols: string[]; base: ShiftLine[]; rows: { key: string; cells: ShiftLine[] }[] } // cols: 'all', then P1, P6, …
export function setShiftGrid(list: ReportMatch[], sel: SetSelect, by: SituationBy, thresholds?: Partial<ShiftThresholds>): RotationGrid {
  const { keys, of } = COLUMNS[by]
  const all = setRows(list).filter(r => isSelected(r, sel))
  const rows = all.filter(r => of(r) !== null)
  const cols = ['all', ...COLUMNS.rotation.keys]
  const inCol = (c: string, from = rows) => (c === 'all' ? from : from.filter(r => COLUMNS.rotation.of(r) === c))
  const baseCounts = cols.map(c => countRows(SET_PLACES, inCol(c, all))) // the whole, rotation by rotation
  return {
    cols,
    base: cols.map((c, i) => ({ label: '', counts: baseCounts[i], shift: distShift(SET_PLACES, baseCounts[i], null, { thresholds }) })),
    rows: keys.map(key => ({ key, cells: cols.map((c, i) => { const counts = countRows(SET_PLACES, inCol(c).filter(r => of(r) === key)); return { label: key, counts, shift: distShift(SET_PLACES, counts, baseCounts[i], { thresholds }) } }) })),
  }
}

// ---- the setter as a whole ------------------------------------------------------------------
// How far the setter moves from their own average, seen from each side: the matches, the rotations, the score,
// the reception before, the serve, the other setter. Per side: the shift of each unit (a match, a column …)
// from the whole, averaged by the sets each has; and what chance alone would show for that many sets (a few
// sets always look shifted). The unit that moved most is named.
export interface ProfileLine {
  by: SetBy
  n: number // sets looked at
  mean: number | null // the average shift (null: nothing to compare)
  chance: number // the average shift that chance alone gives for the same sets
  p: number | null // how likely a split this far off is by chance alone (all the units together)
  real: boolean // p below ALPHA
  worst: { key: string; shift: DistShift<SetPlace> } | null // the unit shifted most (one with enough sets first)
  whole: Record<SetPlace, number> // the sets of this view together: what each unit is compared with
  units: ProfileUnit[] // the units shifted by more than chance gives, the biggest shift first (with enough sets)
  blur: Blur[] // how much the matches differ within each condition (for the match view: all of them)
}
// How much the matches differ from each other: each match's distribution against the pooled one of its condition, averaged by sets.
export interface Blur { key: string; n: number; mean: number | null; chance: number; p: number | null; real: boolean }
// A unit (a match, a rotation, a condition) that really differs from the whole: the move of every place, in points.
export interface ProfileUnit { key: string; n: number; tvd: number; counts: Record<SetPlace, number>; deltas: { key: SetPlace; delta: number }[] }
// What chance alone gives for n sets drawn from shares q: the mean absolute deviation of each share, halved and summed.
export const chanceTvd = (q: Record<SetPlace, number>, n: number): number => {
  const sum = SET_PLACES.reduce((a, k) => a + q[k], 0)
  if (!(n > 0) || !(sum > 0)) return 0
  return 0.5 * Math.sqrt(2 / Math.PI) * SET_PLACES.reduce((a, k) => { const p = q[k] / sum; return a + Math.sqrt((p * (1 - p)) / n) }, 0)
}
export const ALPHA = 0.05 // a shift this unlikely by chance (chi-square) is taken as real

function blurOf(key: string, lines: ShiftLine[], pooled: Record<SetPlace, number>, thresholds?: Partial<ShiftThresholds>): Blur {
  const units = lines.map(l => ({ l, n: SET_PLACES.reduce((a, k) => a + l.counts[k], 0) })).filter(u => u.n > 0)
  const shifts = units.map(u => distShift(SET_PLACES, u.l.counts, pooled, { thresholds })!)
  const total = units.reduce((a, u) => a + u.n, 0)
  const mean = total && shifts[0]?.tvd != null ? units.reduce((a, u, i) => a + shifts[i].tvd! * u.n, 0) / total : null
  const chance = total ? units.reduce((a, u) => a + chanceTvd(pooled, u.n) * u.n, 0) / total : 0
  const places = SET_PLACES.filter(k => pooled[k] > 0).length, df = (units.length - 1) * Math.max(0, places - 1)
  const p = units.length > 1 && df > 0 ? chiP(units.reduce((a, u) => a + chiSquare(SET_PLACES, u.l.counts, pooled).x, 0), df) : null
  return { key, n: total, mean, chance, p, real: p !== null && p < ALPHA && shifts.some(x => !x.small) }
}

export function setterProfile(list: ReportMatch[], sel: SetSelect = DEFAULT_SELECT, thresholds?: Partial<ShiftThresholds>): ProfileLine[] {
  return SET_BYS.map(by => {
    const { groups } = setShiftReport(list, sel, by, thresholds)
    // units with the whole they are compared with: matches against the one group's baseline; columns against all columns together
    const units = by === 'match' ? groups[0].lines.map(l => ({ key: l.label, line: l, whole: groups[0].base.counts })) : groups.map(g => ({ key: g.title, line: g.base, whole: g.overall!.counts }))
    const live = units.filter(u => u.line.shift && u.line.shift.tvd !== null)
    const weight = (u: typeof live[number]) => u.line.shift!.n
    const total = live.reduce((a, u) => a + weight(u), 0)
    const mean = total ? live.reduce((a, u) => a + u.line.shift!.tvd! * weight(u), 0) / total : null
    const chance = total ? live.reduce((a, u) => a + chanceTvd(u.whole, weight(u)) * weight(u), 0) / total : 0
    const pool = live.filter(u => !u.line.shift!.small).length ? live.filter(u => !u.line.shift!.small) : live
    const worst = pool.length ? pool.reduce((a, b) => (b.line.shift!.tvd! > a.line.shift!.tvd! ? b : a)) : null
    // chi-square against the whole the unit is itself part of: a unit with a share w of all the sets is less free to differ, so its
    // statistic is scaled up by 1/(1 − w); all the units together make a table's chi-square, (units − 1)(places − 1) degrees of freedom
    const test = (u: typeof live[number]) => { const c = chiSquare(SET_PLACES, u.line.counts, u.whole); return chiP(c.x / Math.max(1e-9, 1 - weight(u) / total), c.df) }
    const stat = live.reduce((a, u) => a + chiSquare(SET_PLACES, u.line.counts, u.whole).x, 0)
    const places = SET_PLACES.filter(k => units[0]?.whole[k] > 0).length
    const pView = live.length > 1 ? chiP(stat, (live.length - 1) * Math.max(0, places - 1)) : null
    const real = live.filter(u => !u.line.shift!.small && test(u) < ALPHA).sort((a, b) => b.line.shift!.tvd! - a.line.shift!.tvd!)
    const unit = (u: typeof live[number]): ProfileUnit => ({ key: u.key, n: weight(u), tvd: u.line.shift!.tvd!, counts: u.line.counts, deltas: distShift(SET_PLACES, u.line.counts, u.whole, { thresholds: { ...thresholds, top: SET_PLACES.length } })!.deltas })
    const blur = by === 'match' ? [blurOf('', groups[0].lines, groups[0].base.counts, thresholds)] : groups.map(g => blurOf(g.title, g.lines, g.base.counts, thresholds))
    return { by, blur, whole: units[0]?.whole ?? countRows(SET_PLACES, []), units: real.map(unit), n: total, mean, chance, p: pView, real: pView !== null && pView < ALPHA && live.some(u => !u.line.shift!.small), worst: worst && { key: worst.key, shift: worst.line.shift! } }
  })
}

// The setters of the matches, the one with the most sets first ('#5 Name').
export function setterList(list: ReportMatch[]): { key: string; name: string }[] {
  const n = new Map<string, { name: string; n: number }>()
  list.forEach(m => m.d.plays.forEach(p => {
    if (p.side !== m.side || p.skill !== 'E') return
    const key = p.playerKey || `${p.side}${p.jersey}`, x = m.d.players[`${p.side}${p.jersey}`]
    const name = `#${p.jersey}${x ? ' ' + [x.lastName, x.firstName].filter(Boolean).join(' ') : ''}`
    const e = n.get(key) ?? { name, n: 0 }; e.n++; n.set(key, e)
  }))
  return [...n.entries()].sort((a, b) => b[1].n - a[1].n).map(([key, e]) => ({ key, name: e.name }))
}
