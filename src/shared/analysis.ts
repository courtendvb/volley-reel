// Analysis reports: what a team is really like over the project's matches. Pure: the 分析 window
// draws them (AnalysisDialog.tsx). More reports go in ANALYSIS_REPORTS as they are added.
import { SERVE_WEIGHTS, type ReportMatch } from './report'
import type { ParsedDVW, Play, PlayerRole, Side } from './types'

// pointError (得点率・ミス率) and block (ブロック): the team's own reports (internal/pointError.ts, blockReport.ts), for the accounts allowed them.
export type AnalysisReportId = 'pointError' | 'sideOut' | 'serve' | 'recAttack' | 'attackDetail' | 'rotation' | 'runs' | 'defence' | 'block' | 'blockPos' | 'recSpots' | 'chrono' | 'setTempo' | 'setShift' | 'winProb' | 'winFactors'
// The tabs' order: winning and losing as a whole first, then as a rally runs: serve, reception, attack and sets, defence.
export const ANALYSIS_REPORTS: AnalysisReportId[] = ['winFactors', 'winProb', 'pointError', 'sideOut', 'rotation', 'runs', 'serve', 'recAttack', 'recSpots', 'attackDetail', 'chrono', 'setTempo', 'setShift', 'defence', 'block', 'blockPos']
export const INTERNAL_REPORTS: AnalysisReportId[] = ['pointError', 'block', 'blockPos', 'recSpots', 'chrono', 'setTempo']

// n of `of` as a percent: whole (12%) or to one place (8.9); '' when there is nothing to share.
export const percent = (n: number, of: number, places = 0) => (of ? `${((n / of) * 100).toFixed(places)}${places ? '' : '%'}` : '')

// ---- what the reports below share -------------------------------------------------------------
// Each rally played to a point: who served, who won, both teams' rotations, each team's reception
// and its first attack in the reception phase (the attack the reception was set for).
export interface RallyFact { set: number; server: Side | null; wonBy: Side; rot: Record<Side, number | null>; rec: Partial<Record<Side, Play>>; first: Partial<Record<Side, Play>>; plays: Play[] }
// Kept per scouting file (one is never changed once read), since every report and every clickable number asks for them.
const factsOf = new WeakMap<ParsedDVW, readonly RallyFact[]>()
export function rallyFacts(d: ParsedDVW): readonly RallyFact[] {
  let facts = factsOf.get(d)
  if (!facts) factsOf.set(d, facts = readFacts(d))
  return facts
}
function readFacts(d: ParsedDVW): RallyFact[] {
  const by = new Map<number, Play[]>()
  for (const p of d.plays) if (p.rallyId !== null) by.set(p.rallyId, [...(by.get(p.rallyId) ?? []), p])
  return d.rallies.flatMap((r): RallyFact[] => {
    if (!r.wonBy) return []
    const ps = by.get(r.id) ?? [], rec: RallyFact['rec'] = {}, first: RallyFact['first'] = {}
    for (const p of ps) {
      if (p.skill === 'R' && !rec[p.side]) rec[p.side] = p
      if (p.skill === 'A' && p.phase === 'r' && !first[p.side]) first[p.side] = p
    }
    return [{ set: r.setNum, server: ps.find(p => p.skill === 'S')?.side ?? null, wonBy: r.wonBy, rot: { '*': ps[0]?.homeRot ?? null, a: ps[0]?.awayRot ?? null }, rec, first, plays: ps }]
  })
}
export const other = (s: Side): Side => (s === '*' ? 'a' : '*')

// Adds b's numbers into a, through nested objects (arrays of numbers too).
function addInto<T>(a: T, b: T): T {
  for (const k of Object.keys(b as object) as (keyof T)[]) {
    const v = b[k] as unknown
    if (typeof v === 'number') (a[k] as unknown as number) += v
    else if (v && typeof v === 'object') addInto(a[k], v as T[keyof T])
  }
  return a
}

// Reception evaluations as DataVolley codes them: # perfect, + positive, ! fair, - poor, / overpass, = error.
export const GRADES = ['#', '+', '!', '-', '/', '='] as const
export type Grade = typeof GRADES[number]
export const isGrade = (e: string): e is Grade => (GRADES as readonly string[]).includes(e)
const byGrade = <T,>(make: () => T) => Object.fromEntries(GRADES.map(g => [g, make()])) as Record<Grade, T>

// An attack's outcome: attempts, kills (#), errors (=), blocked (/), positive (+: the attack was kept up, no point).
export interface AttackCount { att: number; kill: number; err: number; blo: number; pos: number }
export const attackZero = (): AttackCount => ({ att: 0, kill: 0, err: 0, blo: 0, pos: 0 })
export function addAttack(c: AttackCount, p: Play): void { c.att++; if (p.effect === '#') c.kill++; if (p.effect === '=') c.err++; if (p.effect === '/') c.blo++; if (p.effect === '+') c.pos++ }
// Efficiency: kills minus errors and blocked, of the attempts.
export const efficiency = (c: AttackCount) => percent(c.kill - c.err - c.blo, c.att)

type Labeled<C> = C & { label: string }
export interface Sides<R> { team: { rows: R[]; total: R }; opponents: { rows: R[]; total: R } }
// One row per match for the team and its opponents, and a total of each.
function perMatch<C extends object>(list: ReportMatch[], zeroOf: () => C, count: (facts: readonly RallyFact[], side: Side) => C, totalLabel: string): Sides<Labeled<C>> {
  const team: Labeled<C>[] = [], opponents: Labeled<C>[] = []
  for (const m of list) {
    const facts = rallyFacts(m.d)
    team.push({ ...count(facts, m.side), label: m.label })
    opponents.push({ ...count(facts, other(m.side)), label: m.label })
  }
  const sum = (rows: Labeled<C>[]) => {
    const total = { ...zeroOf(), label: totalLabel } as Labeled<C>
    for (const r of rows) { const { label: _l, ...nums } = r; addInto(total as object, nums as object) }
    return { rows, total }
  }
  return { team: sum(team), opponents: sum(opponents) }
}

// ---- side-out and break point -------------------------------------------------------------------
// Side-out: rallies won on the other team's serve (its serve errors too); break point: rallies won
// on the team's own serve. From reception: the rallies the team received, won, and won with the kill
// of its first attack (first-ball side-out); and the side-out after each reception evaluation.
export interface SideOutCounts {
  oppServe: number; soWon: number
  rec: number; recWon: number; firstKill: number
  serve: number; bpWon: number
  grades: Record<Grade, { n: number; won: number }>
}
export type SideOutRow = Labeled<SideOutCounts>
const sideOutZero = (): SideOutCounts => ({ oppServe: 0, soWon: 0, rec: 0, recWon: 0, firstKill: 0, serve: 0, bpWon: 0, grades: byGrade(() => ({ n: 0, won: 0 })) })

export function sideOutReport(list: ReportMatch[], totalLabel = 'TOTAL'): Sides<SideOutRow> {
  return perMatch(list, sideOutZero, (facts, s) => {
    const c = sideOutZero()
    for (const f of facts) {
      const won = f.wonBy === s
      if (f.server === s) { c.serve++; if (won) c.bpWon++ }
      if (f.server !== other(s)) continue
      c.oppServe++; if (won) c.soWon++
      const r = f.rec[s]
      if (!r) continue
      c.rec++; if (won) c.recWon++
      if (f.first[s]?.effect === '#') c.firstKill++
      if (isGrade(r.effect)) { c.grades[r.effect].n++; if (won) c.grades[r.effect].won++ }
    }
    return c
  }, totalLabel)
}

// ---- serving ------------------------------------------------------------------------------------
// What each server's serves did, over all the matches: aces, errors, break points, the reception the
// other team made of them and its first attack after it. By server, by serve type (the code's type
// letter) and by both for the team; its opponents by serve type only.
export interface ServeEffectCounts {
  n: number; ace: number; err: number; brk: number // serves, # and =, rallies the serving side won
  idx: number // every serve's SERVE_WEIGHTS added up (÷ n is the serve index)
  grades: Record<Grade, number> // the receptions of these serves, by their evaluation
  attack: AttackCount // the receiving side's first attack after the reception
}
// key: the server's playerKey, the type letter, or both as `${playerKey}|${type}`.
export interface ServeEffectLine extends ServeEffectCounts { key: string; person: string | null; type: string | null; name: string }
export interface ServeEffectSide { servers: ServeEffectLine[]; types: ServeEffectLine[]; both: ServeEffectLine[]; total: ServeEffectCounts }
export type ServeEffectTypes = Pick<ServeEffectSide, 'types' | 'total'>
export const serveType = (p: Pick<Play, 'code'>) => p.code.charAt(4)

const serveZero = (): ServeEffectCounts => ({ n: 0, ace: 0, err: 0, brk: 0, idx: 0, grades: byGrade(() => 0), attack: attackZero() })

export function serveReport(list: ReportMatch[]): { team: ServeEffectSide; opponents: ServeEffectTypes } {
  const side = (who: (m: ReportMatch) => Side): ServeEffectSide => {
    const total = serveZero()
    const maps = [new Map<string, ServeEffectLine>(), new Map<string, ServeEffectLine>(), new Map<string, ServeEffectLine>()]
    for (const m of list) {
      const s = who(m), o = other(s)
      for (const f of rallyFacts(m.d)) {
        const sv = f.plays.find(p => p.skill === 'S')
        if (!sv || sv.side !== s) continue
        const type = serveType(sv), name = playerName(m.d, sv), r = f.rec[o], a = f.first[o]
        const keys = [[sv.playerKey, sv.playerKey, null, name], [type, null, type, ''], [`${sv.playerKey}|${type}`, sv.playerKey, type, name]] as const
        const lines = keys.map(([key, person, kind, label], i) => {
          const line = maps[i].get(key) ?? { ...serveZero(), key, person, type: kind, name: label }
          maps[i].set(key, line)
          return line
        })
        for (const c of [total, ...lines]) {
          c.n++; c.idx += SERVE_WEIGHTS[sv.effect] ?? 0
          if (sv.effect === '#') c.ace++
          if (sv.effect === '=') c.err++
          if (f.wonBy === s) c.brk++
          if (r && isGrade(r.effect)) c.grades[r.effect]++
          if (r && a) addAttack(c.attack, a)
        }
      }
    }
    const [servers, types, both] = maps.map(x => [...x.values()].sort((a, b) => b.n - a.n))
    // A server's types stay together, the busiest server first.
    const order = servers.map(x => x.key)
    both.sort((a, b) => order.indexOf(a.person!) - order.indexOf(b.person!) || b.n - a.n)
    return { servers, types, both, total }
  }
  const { types, total } = side(m => other(m.side))
  return { team: side(m => m.side), opponents: { types, total } }
}

// ---- reception and the attack after it ----------------------------------------------------------
// For each reception evaluation: receptions, side-outs and the first attack after it, for the team
// and its opponents over all the matches. Then the team's players: each receiver's receptions by
// evaluation and the side-out after them; each attacker's first attacks after each evaluation.
export interface RecGradeLine { n: number; won: number; attack: AttackCount }
export interface ReceiverLine { key: string; name: string; n: number; won: number; grades: Record<Grade, number> }
export interface AttackerLine { key: string; name: string; all: AttackCount; grades: Record<Grade, AttackCount>; trans: AttackCount } // trans: all their transition attacks
export interface RecAttackReport { team: Record<Grade, RecGradeLine>; opponents: Record<Grade, RecGradeLine>; receivers: ReceiverLine[]; attackers: AttackerLine[] }

export const playerName = (d: ParsedDVW, p: Play) => { const x = d.players[`${p.side}${p.jersey}`]; return x ? `${p.jersey} ${[x.lastName, x.firstName].filter(Boolean).join(' ')}` : `#${p.jersey}` }

export function recAttackReport(list: ReportMatch[]): RecAttackReport {
  const grades = () => byGrade((): RecGradeLine => ({ n: 0, won: 0, attack: attackZero() }))
  const out: RecAttackReport = { team: grades(), opponents: grades(), receivers: [], attackers: [] }
  const receivers = new Map<string, ReceiverLine>(), attackers = new Map<string, AttackerLine>()
  const attackerOf = (m: ReportMatch, p: Play) => {
    const al = attackers.get(p.playerKey) ?? { key: p.playerKey, name: playerName(m.d, p), all: attackZero(), grades: byGrade(attackZero), trans: attackZero() }
    attackers.set(p.playerKey, al)
    return al
  }
  for (const m of list) {
    for (const f of rallyFacts(m.d)) {
      for (const p of f.plays) if (p.side === m.side && p.skill === 'A' && p.phase === 't') addAttack(attackerOf(m, p).trans, p)
      for (const s of [m.side, other(m.side)]) {
        const r = f.rec[s]
        if (!r || f.server !== other(s) || !isGrade(r.effect)) continue
        const won = f.wonBy === s, line = (s === m.side ? out.team : out.opponents)[r.effect], a = f.first[s]
        line.n++; if (won) line.won++
        if (a) addAttack(line.attack, a)
        if (s !== m.side) continue
        const rl = receivers.get(r.playerKey) ?? { key: r.playerKey, name: playerName(m.d, r), n: 0, won: 0, grades: byGrade(() => 0) }
        rl.n++; if (won) rl.won++; rl.grades[r.effect]++
        receivers.set(r.playerKey, rl)
        if (!a) continue
        const al = attackerOf(m, a)
        addAttack(al.all, a); addAttack(al.grades[r.effect], a)
      }
    }
  }
  out.receivers = [...receivers.values()].sort((a, b) => b.n - a.n)
  out.attackers = [...attackers.values()].sort((a, b) => b.all.att + b.trans.att - a.all.att - a.trans.att)
  return out
}

// ---- the sets after a player's reception (レシーブ後のセット配分) --------------------------------------
// For each receiver, apart for the rallies they were in the front row and in the back row (a libero,
// who never attacks, in one line): their receptions, the team's first attack after them, their own of
// those, and their own first attacks after a team mate's reception in the same row. And who got the
// others (to). Only the target team: the opponents' receivers are not wanted. The plays are kept, so
// the numbers can be counted and shown.
export type RecRow = 'front' | 'back' | 'libero'
export interface AfterRecLine {
  key: string; name: string; row: RecRow
  rec: AttackRef[] // the receptions
  att: AttackRef[] // the team's first attack after them
  own: AttackRef[] // those the receiver hit
  other: AttackRef[] // the receiver's first attacks after a team mate's reception
  to: Record<string, AttackRef[]> // att by who hit it
}
export interface AfterRecTeam {
  code: string; own: boolean // own: the target team
  lines: AfterRecLine[]
  attackers: { key: string; name: string }[] // who hit the attacks of att, the busiest first
  unknown: number // receptions left out: the file has no lineups
}

export function afterRecReport(list: ReportMatch[]): AfterRecTeam[] {
  type Team = { code: string; own: boolean; unknown: number; lines: Map<string, AfterRecLine>; other: Map<string, AttackRef[]>; attackers: Map<string, { key: string; name: string; n: number }> }
  const teams = new Map<string, Team>()
  for (const m of list) {
    // The row a player was in: null when the play has no lineup of their side.
    const rowOf = (p: Play, key: string, jersey: number): RecRow | null => {
      if (m.d.players[`${p.side}${jersey}`]?.role === 'L') return 'libero'
      if (p.front?.includes(key)) return 'front'
      if (p.back?.includes(key)) return 'back'
      return p.front?.length ? 'libero' : null // liberos are not in the lineups
    }
    for (const f of rallyFacts(m.d)) {
      for (const s of [m.side]) {
        const r = f.rec[s]
        if (!r || f.server !== other(s) || !isGrade(r.effect)) continue
        const own = s === m.side, code = m.d.teams[s === '*' ? 0 : 1].code
        const id = own ? '' : code.toUpperCase()
        const team = teams.get(id) ?? { code, own, unknown: 0, lines: new Map(), other: new Map(), attackers: new Map() }
        teams.set(id, team)
        const row = rowOf(r, r.playerKey, r.jersey)
        if (!row) { team.unknown++; continue }
        const line = team.lines.get(`${r.playerKey}|${row}`) ?? { key: r.playerKey, name: playerName(m.d, r), row, rec: [], att: [], own: [], other: [], to: {} }
        team.lines.set(`${r.playerKey}|${row}`, line)
        line.rec.push({ m: m.id, p: r })
        const a = f.first[s]
        if (!a) continue
        const ref = { m: m.id, p: a }
        line.att.push(ref);
        (line.to[a.playerKey] ??= []).push(ref)
        const x = team.attackers.get(a.playerKey) ?? { key: a.playerKey, name: playerName(m.d, a), n: 0 }
        x.n++; team.attackers.set(a.playerKey, x)
        if (a.playerKey === r.playerKey) { line.own.push(ref); continue }
        const aRow = rowOf(r, a.playerKey, a.jersey)
        const k = `${a.playerKey}|${aRow}`, got = team.other.get(k) ?? []
        got.push(ref); team.other.set(k, got)
      }
    }
  }
  const rows: RecRow[] = ['front', 'back', 'libero']
  return [...teams.values()].sort((a, b) => Number(b.own) - Number(a.own) || a.code.localeCompare(b.code)).map(t => {
    // A receiver's rows stay together, who received the most first.
    const all = [...t.lines.values()], n = new Map<string, number>()
    for (const l of all) n.set(l.key, (n.get(l.key) ?? 0) + l.rec.length)
    for (const l of all) l.other = t.other.get(`${l.key}|${l.row}`) ?? []
    return {
      code: t.code, own: t.own, unknown: t.unknown,
      lines: all.sort((a, b) => n.get(b.key)! - n.get(a.key)! || a.key.localeCompare(b.key) || rows.indexOf(a.row) - rows.indexOf(b.row)),
      attackers: [...t.attackers.values()].sort((a, b) => b.n - a.n).map(({ key, name }) => ({ key, name })),
    }
  })
}

// ---- runs ---------------------------------------------------------------------------------------
// Runs: RUN_MIN or more points in a row by one team within a set. For each match the team's runs and
// the opponents' (how many, the longest, the points in them, how many of 2, 3, 4 and 5 or more), and
// the same by the team's rotation at the run's last rally (a run of the team's own: the rotation it
// served in; the opponents': the one it could not side out of).
export const RUN_MIN = 2
export const RUN_TOP = 5 // runs of this many points or more go together
export interface RunCounts { runs: number; longest: number; points: number; by: number[] } // by: runs of RUN_MIN, …, RUN_TOP+
export interface RunRow { label: string; for: RunCounts; against: RunCounts }
export interface RunRotation { rot: number; for: RunCounts; against: RunCounts }
export interface RunReport { rows: RunRow[]; total: RunRow; rotations: RunRotation[] }
const runZero = (): RunCounts => ({ runs: 0, longest: 0, points: 0, by: Array<number>(RUN_TOP - RUN_MIN + 1).fill(0) })
const addRun = (c: RunCounts, n: number) => { c.runs++; c.points += n; c.longest = Math.max(c.longest, n); c.by[Math.min(n, RUN_TOP) - RUN_MIN]++ }

// Every run of RUN_MIN or more rallies won in a row within a set, in order: the rallies and the last one.
export interface RunSpan { facts: readonly RallyFact[]; last: RallyFact; n: number }
export function runSpans(facts: readonly RallyFact[]): RunSpan[] {
  const out: RunSpan[] = []
  let start = 0
  for (let i = 1; i <= facts.length; i++) {
    if (i < facts.length && facts[i].wonBy === facts[start].wonBy && facts[i].set === facts[start].set) continue
    const n = i - start
    if (n >= RUN_MIN) out.push({ facts: facts.slice(start, i), last: facts[i - 1], n })
    start = i
  }
  return out
}

export function runReport(list: ReportMatch[], totalLabel = 'TOTAL'): RunReport {
  const rotations: RunRotation[] = [1, 2, 3, 4, 5, 6].map(rot => ({ rot, for: runZero(), against: runZero() }))
  const rows = list.map((m): RunRow => {
    const row: RunRow = { label: m.label, for: runZero(), against: runZero() }
    for (const { last, n } of runSpans(rallyFacts(m.d))) {
      const k = last.wonBy === m.side ? 'for' : 'against'
      addRun(row[k], n)
      const r = rotations.find(x => x.rot === last.rot[m.side])
      if (r) addRun(r[k], n)
    }
    return row
  })
  const total: RunRow = { label: totalLabel, for: runZero(), against: runZero() }
  for (const r of rows) for (const k of ['for', 'against'] as const) {
    const longest = Math.max(total[k].longest, r[k].longest)
    addInto(total[k], r[k]); total[k].longest = longest
  }
  return { rows, total, rotations }
}

// ---- by rotation -------------------------------------------------------------------------------
// The team in each of its six rotations (the DVW's number: where its setter stands) over all the
// matches. Receiving (the other team serves): side-out, the reception, the first attack after it.
// Serving: break point, aces and errors, and the counter-attacks in those rallies. And the points
// won and lost there. The rotation is the team's at the serve.
export interface RotationCounts {
  oppServe: number; soWon: number // the other team's serves (its errors too), rallies won on them
  rec: number; recPos: number; firstKill: number // receptions, # and +, the first attack after one a kill
  recAttack: AttackCount // that first attack after the reception
  serve: number; bpWon: number; ace: number; serveErr: number
  trans: AttackCount // the team's counter-attacks (transition) in the rallies it served
  won: number; lost: number
}
export interface RotationRow extends RotationCounts { rot: number }
export interface RotationReport { rows: RotationRow[]; total: RotationCounts }
const rotationZero = (): RotationCounts => ({ oppServe: 0, soWon: 0, rec: 0, recPos: 0, firstKill: 0, recAttack: attackZero(), serve: 0, bpWon: 0, ace: 0, serveErr: 0, trans: attackZero(), won: 0, lost: 0 })

export function rotationReport(list: ReportMatch[]): RotationReport {
  const rows: RotationRow[] = [1, 2, 3, 4, 5, 6].map(rot => ({ ...rotationZero(), rot }))
  for (const m of list) {
    const s = m.side
    for (const f of rallyFacts(m.d)) {
      const c = rows.find(r => r.rot === f.rot[s])
      if (!c || !f.server) continue
      const won = f.wonBy === s
      if (won) c.won++; else c.lost++
      if (f.server === s) {
        c.serve++; if (won) c.bpWon++
        const sv = f.plays.find(p => p.skill === 'S')
        if (sv?.effect === '#') c.ace++
        if (sv?.effect === '=') c.serveErr++
        for (const p of f.plays) if (p.side === s && p.skill === 'A' && p.phase === 't') addAttack(c.trans, p)
        continue
      }
      c.oppServe++; if (won) c.soWon++
      const r = f.rec[s]
      if (!r) continue
      c.rec++
      if (r.effect === '#' || r.effect === '+') c.recPos++
      const a = f.first[s]
      if (a) { addAttack(c.recAttack, a); if (a.effect === '#') c.firstKill++ }
    }
  }
  const total = rotationZero()
  for (const r of rows) { const { rot: _r, ...nums } = r; addInto(total, nums as RotationCounts) }
  return { rows, total }
}

// ---- attacks by combination (アタック詳細) --------------------------------------------------------
// Each of the team's attackers, their attacks by combination (the code's columns 7–8, named from the
// DVW's [3ATTACKCOMBINATION]; attacks with none go together under ''). The plays are kept so the
// window can count them by reception evaluation or transition, and show them when a number is clicked.
export interface AttackRef { m: string | undefined; p: Play } // m: the match's id
export interface ComboRow { code: string; name: string; refs: AttackRef[] }
export interface AttackDetailPlayer { key: string; name: string; role: PlayerRole | null; refs: AttackRef[]; combos: ComboRow[] }
export const comboOf = (p: Play) => { const c = p.code.slice(6, 8); return /^[A-Z0-9]{2}$/i.test(c) ? c.toUpperCase() : '' }

// Which of a player's attacks: all of them, those in the reception phase after a reception of an evaluation, or the transition ones.
export type AttackSplit = 'all' | Grade | 'trans'
export const inSplit = (p: Play, s: AttackSplit) => (s === 'all' ? true : s === 'trans' ? p.phase === 't' : p.phase === 'r' && p.recEffect === s)
export function countAttacks(refs: AttackRef[], s: AttackSplit = 'all'): AttackCount {
  const c = attackZero()
  for (const r of refs) if (inSplit(r.p, s)) addAttack(c, r.p)
  return c
}

// roles: the project's positions set by hand (ProjectSettings.roles), before the DVW's roster.
// merge: the combination a code counts under, when some go together (the merged row has the parts' names joined by ' / ').
export function attackDetailReport(list: ReportMatch[], roles?: Record<string, PlayerRole>, merge?: (code: string) => string): AttackDetailPlayer[] {
  const players = new Map<string, AttackDetailPlayer & { byCode: Map<string, ComboRow> }>()
  for (const m of list) {
    for (const p of m.d.plays) {
      if (p.side !== m.side || p.skill !== 'A') continue
      const x = players.get(p.playerKey) ?? { key: p.playerKey, name: playerName(m.d, p), role: roles?.[p.playerKey] ?? null, refs: [], combos: [], byCode: new Map<string, ComboRow>() }
      x.role ??= m.d.players[`${p.side}${p.jersey}`]?.role ?? null
      players.set(p.playerKey, x)
      const own = comboOf(p), code = own && merge ? merge(own) : own, ref = { m: m.id, p }
      const row = x.byCode.get(code) ?? { code, name: '', refs: [] }
      if (code !== own) { const n = m.d.codeNames[own]; if (n && !row.name.split(' / ').includes(n)) row.name = [row.name, n].filter(Boolean).join(' / ') }
      else if (!row.name && code) row.name = m.d.codeNames[code] ?? ''
      x.byCode.set(code, row)
      row.refs.push(ref); x.refs.push(ref)
    }
  }
  return [...players.values()].map(({ byCode, ...x }) => ({
    ...x, combos: [...byCode.values()].sort((a, b) => b.refs.length - a.refs.length || (a.code ? (b.code ? a.code.localeCompare(b.code) : -1) : 1)),
  })).sort((a, b) => b.refs.length - a.refs.length)
}
