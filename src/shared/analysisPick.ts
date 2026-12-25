// The plays behind the numbers of the 分析 window: a click on a number shows its plays in the play list.
// Pure. A number that is a count of one kind of play (the serves, the receptions by a player…) is a search
// (f: the conditions on top of an empty filter, as in the match report: reportHtml.ts ReportPick); one counted
// by the rally (the side-outs, the rallies of a run, the first attack after a reception…) names its plays (pin:
// the match's play ids), so the list shows what was counted. The counts here follow analysis.ts.
import { GRADES, RUN_MIN, RUN_TOP, inSplit, isGrade, other, rallyFacts, runSpans, serveType, type AttackRef, type AttackSplit, type Grade, type RallyFact, type RunSpan } from './analysis'
import type { PlayFilter } from './filter'
import type { ReportMatch } from './report'
import type { Play, Side } from './types'

export type Pin = Record<string, number[]> // a match's id → the ids of the plays
export interface AnalysisPick { m: string[]; f: Partial<PlayFilter>; pin?: Pin }
export type Who = 'team' | 'opp' // the target team, or its opponents
export type Pick = AnalysisPick | null // null: the number can't be clicked

const sideOf = (m: ReportMatch, who: Who): Side => (who === 'team' ? m.side : other(m.side))
const ids = (list: ReportMatch[]) => list.flatMap(m => (m.id ? [m.id] : []))

// The team's (or the opponents') plays that a search finds.
export function filterPick(list: ReportMatch[], who: Who, f: Partial<PlayFilter>): Pick {
  const m = ids(list)
  return m.length ? { m, f: { team: who === 'team' ? 'our' : 'opp', ...f } } : null
}

// Plays named one by one: from each match's rallies (by the team's side s in it), the plays `pick` returns.
type RallyPicker = (f: RallyFact, s: Side) => Play[] | false | null | undefined
export function rallyPick(list: ReportMatch[], who: Who, pick: RallyPicker): Pick {
  const pin: Pin = {}
  for (const m of list) {
    if (!m.id) continue
    const s = sideOf(m, who), got = new Set<number>()
    for (const f of rallyFacts(m.d)) for (const p of pick(f, s) || []) got.add(p.id)
    if (got.size) pin[m.id] = [...got]
  }
  return pinPick(pin, ids(list))
}
// A pin as a pick (order: the matches' order).
export function pinPick(pin: Pin, order: string[] = Object.keys(pin)): Pick {
  const m = order.filter(id => pin[id]?.length)
  return m.length ? { m, f: {}, pin } : null
}

const serveOf = (f: RallyFact) => f.plays.filter(p => p.skill === 'S').slice(0, 1)
const recOf = (f: RallyFact, s: Side) => (f.server === other(s) && f.rec[s] ? [f.rec[s]!] : null)

// ---- side-out and break point ---------------------------------------------------------------------
// The cells of a row of the first table, in order: 相手サーブ, SO 得点, SO%, レセプション, うち SO, レセプション SO%,
// 1 本目で得点, 1 本目 SO%, サーブ, BP 得点, BP%.
export function sideOutPicks(list: ReportMatch[], who: Who): Pick[] {
  const p = (pick: RallyPicker) => rallyPick(list, who, pick)
  return [
    p((f, s) => f.server === other(s) && f.plays),
    p((f, s) => f.server === other(s) && f.wonBy === s && f.plays),
    null,
    p(recOf),
    p((f, s) => f.server === other(s) && !!f.rec[s] && f.wonBy === s && f.plays),
    null,
    p((f, s) => f.server === other(s) && !!f.rec[s] && f.first[s]?.effect === '#' && [f.first[s]!]),
    null,
    p((f, s) => f.server === s && serveOf(f)),
    p((f, s) => f.server === s && f.wonBy === s && f.plays),
    null,
  ]
}
// The second table: per reception evaluation, 本数 and SO%.
export function sideOutGradePicks(list: ReportMatch[], who: Who): Pick[] {
  return GRADES.flatMap(g => [rallyPick(list, who, (f, s) => f.server === other(s) && f.rec[s]?.effect === g && [f.rec[s]!]), null])
}

// ---- serving ---------------------------------------------------------------------------------------
// A row of a serve table (person: the server, type: the serve type; null: any): 本数, エース, ミス, BP%,
// with idx (the team's own) Idx, then the receptions by each of grades, 打数, 決定率, 効果率.
export function servePicks(list: ReportMatch[], who: Who, person: string | null, type: string | null, grades: Grade[], idx: boolean): Pick[] {
  // One walk over the rallies fills every cell: a table has a row per server.
  const cell = () => ({}) as Pin
  const all = cell(), ace = cell(), err = cell(), first = cell(), kill = cell(), rec = grades.map(cell)
  for (const m of list) {
    const id = m.id
    if (!id) continue
    const s = sideOf(m, who), o = other(s)
    const add = (pin: Pin, p: Play) => { (pin[id] ??= []).push(p.id) }
    for (const f of rallyFacts(m.d)) {
      if (f.server !== s) continue
      const sv = f.plays.find(p => p.skill === 'S')!
      if ((person !== null && sv.playerKey !== person) || (type !== null && serveType(sv) !== type)) continue
      add(all, sv)
      if (sv.effect === '#') add(ace, sv)
      if (sv.effect === '=') add(err, sv)
      const r = f.rec[o], a = f.first[o]
      if (!r) continue
      grades.forEach((g, i) => { if (r.effect === g) add(rec[i], r) })
      if (!a) continue
      add(first, a)
      if (a.effect === '#') add(kill, a)
    }
  }
  const order = ids(list), pick = (pin: Pin) => pinPick(pin, order)
  return [pick(all), pick(ace), pick(err), null, ...(idx ? [null] : []), ...rec.map(pick), pick(first), pick(kill), null]
}

// ---- reception and the attack after it -------------------------------------------------------------
// A line of the first table (g: the reception evaluation; null: all of them): 本数, 割合, SO%, 打数, 決定, ミス, 被ブロック,
// 決定率, 効果率, and with pos (the team's own) ポジティブ and ポジ率.
export function recGradePicks(list: ReportMatch[], who: Who, g: Grade | null, pos: boolean): Pick[] {
  const rec = (f: RallyFact, s: Side) => { const r = f.rec[s]; return f.server === other(s) && r && isGrade(r.effect) && (!g || r.effect === g) ? r : null }
  const first = (effect?: string) => rallyPick(list, who, (f, s) => { const r = rec(f, s), a = f.first[s]; return !!r && !!a && (!effect || a.effect === effect) && [a] })
  return [
    rallyPick(list, who, (f, s) => { const r = rec(f, s); return !!r && [r] }), null, null,
    first(), first('#'), first('='), first('/'), null, null,
    ...(pos ? [first('+'), null] : []),
  ]
}
// A receiver's row: 本数, each evaluation, #+%, SO%.
export function receiverPicks(list: ReportMatch[], key: string): Pick[] {
  return [filterPick(list, 'team', { skills: ['R'], persons: [key] }), ...GRADES.map(g => filterPick(list, 'team', { skills: ['R'], persons: [key], effects: [g] })), null, null]
}
// An attacker's row: for each group its 打数, 決定率 (the kills), 効果率 (none) and with pos ポジ率 (the positive attacks).
// The groups: the first attack after each of grades, all of those, and the transition attacks.
export function attackerPicks(list: ReportMatch[], key: string, grades: Grade[], pos: boolean): Pick[] {
  const after = (g: Grade | null, effect?: string) => rallyPick(list, 'team', (f, s) => { const r = f.rec[s], a = f.first[s]; return f.server === other(s) && !!r && isGrade(r.effect) && (!g || r.effect === g) && !!a && a.playerKey === key && (!effect || a.effect === effect) && [a] })
  const group = (g: Grade | null): Pick[] => [after(g), after(g, '#'), null, ...(pos ? [after(g, '+')] : [])]
  const trans = (effect?: string) => filterPick(list, 'team', { skills: ['A'], persons: [key], phase: 'transition', ...(effect ? { effects: [effect] } : {}) })
  return [...grades.flatMap(group), ...group(null), trans(), trans('#'), null, ...(pos ? [trans('+')] : [])]
}

// ---- by rotation -----------------------------------------------------------------------------------
// A row of the table (rot: the rotation; null: the total): 相手サーブ, SO 得点, SO%, #+%, 1 本目 SO%, 打数, 決定率, 効果率,
// サーブ, BP 得点, BP%, ACE%, ERR%, 打数, 決定率, 効果率, 得点, 失点, +/−.
export function rotationPicks(list: ReportMatch[], rot: number | null): Pick[] {
  const inRot = (f: RallyFact, s: Side) => (rot === null ? (f.rot[s] ?? 0) >= 1 && (f.rot[s] ?? 0) <= 6 : f.rot[s] === rot)
  const p = (pick: RallyPicker) => rallyPick(list, 'team', (f, s) => !!f.server && inRot(f, s) && pick(f, s))
  return [
    p((f, s) => f.server === other(s) && f.plays),
    p((f, s) => f.server === other(s) && f.wonBy === s && f.plays),
    null, null, null,
    p((f, s) => f.server === other(s) && !!f.rec[s] && !!f.first[s] && [f.first[s]!]),
    null, null,
    p((f, s) => f.server === s && serveOf(f)),
    p((f, s) => f.server === s && f.wonBy === s && f.plays),
    null, null, null,
    p((f, s) => f.server === s && f.plays.filter(x => x.side === s && x.skill === 'A' && x.phase === 't')),
    null, null,
    p((f, s) => f.wonBy === s && f.plays),
    p((f, s) => f.wonBy !== s && f.plays),
    null,
  ]
}

// ---- runs ---------------------------------------------------------------------------------------
// A row of a runs table (rot: the rotation at the run's last rally, null: any): for the team's runs and then the
// opponents', 回数, 最長, 点数 and a column for each length from RUN_MIN to RUN_TOP. The rallies of those runs.
export function runPicks(list: ReportMatch[], rot: number | null): Pick[] {
  return (['for', 'against'] as const).flatMap(kind => {
    const spans: { m: ReportMatch; span: RunSpan }[] = list.flatMap(m => (m.id ? runSpans(rallyFacts(m.d))
      .filter(x => (x.last.wonBy === m.side ? 'for' : 'against') === kind && (rot === null || x.last.rot[m.side] === rot)).map(span => ({ m, span })) : []))
    const longest = Math.max(0, ...spans.map(x => x.span.n))
    const pick = (keep: (n: number) => boolean): Pick => {
      const pin: Pin = {}
      for (const { m, span } of spans) if (keep(span.n)) (pin[m.id!] ??= []).push(...span.facts.flatMap(f => f.plays.map(p => p.id)))
      return pinPick(pin, ids(list))
    }
    const sizes = Array.from({ length: RUN_TOP - RUN_MIN + 1 }, (_, i) => RUN_MIN + i)
    return [pick(() => true), pick(n => n === longest), pick(() => true), ...sizes.map(sz => pick(n => (sz === RUN_TOP ? n >= RUN_TOP : n === sz)))]
  })
}

// ---- attacks by combination ---------------------------------------------------------------------
// The attacks of a cell of アタック詳細: those of the split, with this effect when given.
export function attackRefsPick(refs: AttackRef[], split: AttackSplit = 'all', effect?: string): Pick {
  const pin: Pin = {}, order: string[] = []
  for (const r of refs) {
    if (!r.m || !inSplit(r.p, split) || (effect && r.p.effect !== effect)) continue
    if (!pin[r.m]) { pin[r.m] = []; order.push(r.m) }
    pin[r.m].push(r.p.id)
  }
  return pinPick(pin, order)
}
