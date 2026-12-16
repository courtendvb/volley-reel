// A attack scouting sheet: one team's attackers over the chosen matches, a row each, with a chart per
// kind of attack: where they were hit from and where they went, and how they came off. Outside
// hitters by Zone4 attacks that weren't high balls (against the other team's opposite blocking on
// their right, then against their setter), Zone4 high balls and the pipe; opposites by
// Zone2 attacks that weren't high balls, Zone2 high balls, then the same from Zone1 (start zone 9);
// middles by the two attacks (combinations) they hit most, two middles to a row. With a code table
// (codeTable.ts), its names are used, and codes it names the same count as one attack.
// Pure: no files, no DOM. attackScoutHtml draws it.
import { seasonMarks } from './seasonColors'
import { clamp, LAND, spread, type ServeLine } from './serveScout'
import type { ParsedDVW, Play, Player, PlayerRole } from './types'

// The attack as the code has it: its tempo (the fifth character; H a high ball), its combination
// (the seventh and eighth: P8 the pipe and the like), and where it was hit from (the start zone: 4 3 2
// at the net, 7 8 9 behind the attack line).
const tempoOf = (p: Play) => p.code.charAt(4)
const comboOf = (p: Play) => p.code.slice(6, 8).replace(/~/g, '')
const isHigh = (p: Play) => tempoOf(p) === 'H'

export interface AttackCounts { n: number; kill: number; err: number; blocked: number }
export interface AttackChart { id: string; label: string; counts: AttackCounts; lines: ServeLine[] }
export interface Attacker {
  key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null
  counts: AttackCounts // all their attacks
  charts: AttackChart[] // their kinds of attack, in the sheet's order
}
export interface AttackScout { code: string; name: string; matches: number; dates: string[]; total: AttackCounts; attackers: Attacker[] }

// Efficiency: kills minus errors and blocked attacks, of all attacks.
export const attackEff = (c: AttackCounts) => (c.n ? (c.kill - c.err - c.blocked) / c.n : 0)

// The colours of an attack by how it came off: a kill, an error or a blocked attack, the rest.
export const RESULT_COLOR = { kill: '#DC2626', out: '#475569', play: '#2563EB' }
export const CONE_COLOR = '#2563EB'

// Where the attacker hit from, across, as the defenders see it, when the scout didn't click it.
const HIT: Record<number, [number, number]> = { 4: [5 / 6, 0.15], 3: [0.5, 0.15], 2: [1 / 6, 0.15], 7: [5 / 6, 0.55], 8: [0.5, 0.55], 9: [1 / 6, 0.55] }

// An attack as a line on the defenders' court, drawn like a serve: from where it was hit (on the
// attacker's side) to where it went. null: where it went is not known.
export function attackLine(p: Play): ServeLine | null {
  let x: number, depth: number
  if (p.endClick && p.endClick.v > 0.45) { x = 1 - p.endClick.u; depth = (p.endClick.v - 0.5) * 2 }
  else if (p.endZone && LAND[p.endZone]) { const c = LAND[p.endZone]; x = c[0] + spread(p.id, 1); depth = c[1] + spread(p.id, 2) }
  else return null
  const clicked = p.startClick && p.startClick.v < 0.55 ? p.startClick : null
  const hit = p.startZone !== null ? HIT[p.startZone] : undefined
  const from = clicked ? 1 - clicked.u : hit ? hit[0] : 0.5
  const fromDepth = clicked ? 1 - clicked.v * 2 : hit ? hit[1] : 0.2
  const color = p.effect === '#' ? RESULT_COLOR.kill : p.effect === '=' || p.effect === '/' ? RESULT_COLOR.out : RESULT_COLOR.play
  return { from: clamp(from, -0.1, 1.1), fromDepth: clamp(fromDepth, 0, 1.4), x: clamp(x, -0.05, 1.05), depth: clamp(depth, 0, 1.05), type: 'jump', ace: p.effect === '#', short: false, color, ...seasonMarks('A', p.effect) }
}

const zero = (): AttackCounts => ({ n: 0, kill: 0, err: 0, blocked: 0 })
const count = (c: AttackCounts, p: Play) => { c.n++; if (p.effect === '#') c.kill++; else if (p.effect === '=') c.err++; else if (p.effect === '/') c.blocked++ }

// The kinds of attack a position's chart shows, in order: an id, a label and which attacks are in it.
// Who blocks on the other team's right (their zone 2, facing a Zone4 attack): their setter when the
// setter is in the front row, else their opposite. null: not known (no lineups, or neither in front).
export type RightBlock = 'S' | 'OP' | null
interface Kind { id: string; label: string; has: (p: Play, block: RightBlock) => boolean }
const KINDS: Partial<Record<PlayerRole, Kind[]>> = {
  OH: [
    { id: 'z4op', label: 'Zone4 vs OP block', has: (p, b) => p.startZone === 4 && !isHigh(p) && b === 'OP' },
    { id: 'z4s', label: 'Zone4 vs S block', has: (p, b) => p.startZone === 4 && !isHigh(p) && b === 'S' },
    { id: 'z4h', label: 'Zone4 High ball', has: p => p.startZone === 4 && isHigh(p) },
    { id: 'pipe', label: 'Pipe', has: p => p.startZone === 8 },
  ],
  OP: [
    { id: 'z2', label: 'Zone2', has: p => p.startZone === 2 && !isHigh(p) },
    { id: 'z2h', label: 'Zone2 High ball', has: p => p.startZone === 2 && isHigh(p) },
    { id: 'z1', label: 'Zone1', has: p => p.startZone === 9 && !isHigh(p) },
    { id: 'z1h', label: 'Zone1 High ball', has: p => p.startZone === 9 && isHigh(p) },
  ],
}

// Or by how the attack came about: after the team's reception, by the pass (# or +, then !), then in
// transition, those not high balls; then every high ball (reception and transition alike, so the
// reception charts leave them out); for an opposite the same from Zone2 (a row) and Zone1.
const rec = (p: Play, ok: string) => p.phase === 'r' && ok.includes(p.recEffect ?? '?')
const byPass = (zone: number, name: string): Kind[] => [
  { id: `z${zone}r`, label: `${name} Rec #+`, has: p => p.startZone === zone && rec(p, '#+') && !isHigh(p) },
  { id: `z${zone}m`, label: `${name} Rec !`, has: p => p.startZone === zone && rec(p, '!') && !isHigh(p) },
  { id: `z${zone}t`, label: `${name} Transition`, has: p => p.startZone === zone && p.phase === 't' && !isHigh(p) },
  { id: `z${zone}h`, label: `${name} High ball`, has: p => p.startZone === zone && isHigh(p) },
]
const KINDS_BY_PASS: Partial<Record<PlayerRole, Kind[]>> = { OH: byPass(4, 'Zone4'), OP: [...byPass(2, 'Zone2'), ...byPass(9, 'Zone1')] }
// How the outside hitters' and opposites' attacks are split: by who blocks (block), or by the pass (pass).
export type AttackSplit = 'block' | 'pass'

// The team's attackers over these matches (the team by its code). roles: positions set by hand in
// the project, by player key, over the rosters'.
export function attackScout(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}, split: AttackSplit = 'block', tableNames: Record<string, string> = {}): AttackScout | null {
  const by = new Map<string, { a: Attacker; plays: Play[]; names: Record<string, string> }>(), total = zero(), dates = new Set<string>()
  const blockOf = new Map<Play, RightBlock>()
  let name = '', matches = 0
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    matches++; name ||= d.teams[i].name || d.teams[i].code
    if (d.date) dates.add(d.date)
    const roster = Object.values(d.players).filter(p => p.side === side)
    // The other team's positions by player key (the project's over the roster's), for who blocks on their right.
    const theirRole = new Map(Object.values(d.players).filter(p => p.side !== side).map(p => [p.key, roles[p.key] ?? p.role ?? null]))
    for (const p of d.plays) {
      if (p.skill !== 'A' || p.side !== side) continue
      const front = (p.front ?? []).map(k => theirRole.get(k)).filter(Boolean)
      blockOf.set(p, front.includes('S') ? 'S' : front.includes('OP') ? 'OP' : null)
      const pl = roster.find(r => r.jersey === p.jersey)
      const key = p.playerKey || pl?.key || `${side}${p.jersey}`
      let x = by.get(key)
      if (!x) {
        x = { a: { key, jersey: p.jersey, name: pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : '', role: null, player: pl ?? null, counts: zero(), charts: [] }, plays: [], names: {} }
        by.set(key, x)
      }
      x.a.jersey = p.jersey
      if (pl) x.a.player = pl
      x.a.role = roles[key] ?? pl?.role ?? x.a.role
      count(x.a.counts, p); count(total, p)
      x.plays.push(p)
      const combo = comboOf(p)
      if (combo && d.codeNames[combo]) x.names[combo] = d.codeNames[combo]
    }
  }
  if (!matches) return null
  const chart = (id: string, label: string, plays: Play[]): AttackChart => {
    const counts = zero(), lines: ServeLine[] = []
    for (const p of plays) { count(counts, p); const l = attackLine(p); if (l) lines.push(l) }
    return { id, label, counts, lines }
  }
  for (const { a, plays, names } of by.values()) {
    const kinds = a.role ? (split === 'pass' ? KINDS_BY_PASS : KINDS)[a.role] : undefined
    if (kinds) a.charts = kinds.map(k => chart(k.id, k.label, plays.filter(p => k.has(p, blockOf.get(p) ?? null))))
    else if (a.role === 'MB') {
      // A middle's two attacks hit most, by combination, named by the code table, else by the file.
      const byCombo = new Map<string, { id: string; label: string; plays: Play[] }>()
      for (const p of plays) {
        const c = comboOf(p) || `${tempoOf(p)}${p.startZone ?? ''}`, own = tableNames[c.toUpperCase()]
        const key = own ?? c, x = byCombo.get(key) ?? { id: c, label: own ?? names[c] ?? c, plays: [] }
        x.plays.push(p); byCombo.set(key, x)
      }
      a.charts = [...byCombo.values()].sort((x, y) => y.plays.length - x.plays.length).slice(0, 2).map(x => chart(x.id, x.label, x.plays))
    }
  }
  return { code: code.toUpperCase(), name, matches, dates: [...dates].sort(), total, attackers: [...by.values()].map(x => x.a) }
}

// The sheet's rows, four to a page: the outside hitters who attacked most (four), the opposites (two),
// then the middles (four), two to a row. A row: one attacker, or two middles; an attacker with more
// than four charts (an opposite split by the pass) takes a row for each four.
export const ATTACK_ROWS_PER_PAGE = 4
export function attackRows(list: Attacker[]): Attacker[][] {
  const most = (role: PlayerRole, n: number) => list.filter(a => a.role === role && a.counts.n > 0).sort((a, b) => b.counts.n - a.counts.n).slice(0, n)
  const own = (a: Attacker): Attacker[][] => Array.from({ length: Math.max(1, Math.ceil(a.charts.length / 4)) }, (_, i) => [i ? { ...a, charts: a.charts.slice(i * 4, i * 4 + 4) } : { ...a, charts: a.charts.slice(0, 4) }])
  const mb = most('MB', 4), rows: Attacker[][] = [...most('OH', 4).flatMap(own), ...most('OP', 2).flatMap(own)]
  for (let i = 0; i < mb.length; i += 2) rows.push(mb.slice(i, i + 2))
  return rows
}
export const attackPages = (list: Attacker[]): Attacker[][][] => {
  const rows = attackRows(list), pages: Attacker[][][] = []
  for (let i = 0; i < rows.length; i += ATTACK_ROWS_PER_PAGE) pages.push(rows.slice(i, i + ATTACK_ROWS_PER_PAGE))
  return pages
}
