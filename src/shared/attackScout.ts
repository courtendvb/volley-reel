// A attack scouting sheet: one team's attackers over the chosen matches, a row each, with a chart per
// kind of attack: where they were hit from and where they went, and how they came off. Outside
// hitters by Zone4 attacks that weren't high balls (against the other team's opposite blocking on
// their right, then against their setter), Zone4 high balls and the pipe; opposites by
// Zone2 attacks that weren't high balls, Zone2 high balls, then the same from Zone1 (start zone 9);
// middles by the two attacks (combinations) they hit most, two middles to a row. Outside hitters and
// opposites can be split by the pass or by attack code instead (AttackSplit). With a code table
// (codeTable.ts), its names are used, and codes it names the same count as one attack.
// Pure: no files, no DOM. attackScoutHtml draws it.
import { seasonMarks } from './seasonColors'
import { clamp, type ServeLine, zoneLanding } from './serveScout'
import type { CodeCharts } from './attackCodeCharts'
import { EVERY_ATTACK } from './customReport'
import { ATTACK_SLOTS, CODE_SLOT, TOP_SLOTS, type ChartSlot } from './sheetSlots'
import type { ParsedDVW, Play, Player, PlayerRole } from './types'

// The attack as the code has it: its tempo (the fifth character; H a high ball), its combination
// (the seventh and eighth: P8 the pipe and the like), and where it was hit from (the start zone: 4 3 2
// at the net, 7 8 9 behind the attack line).
const tempoOf = (p: Play) => p.code.charAt(4)
const comboOf = (p: Play) => p.code.slice(6, 8).replace(/~/g, '')
const isHigh = (p: Play) => tempoOf(p) === 'H'

export interface AttackCounts { n: number; kill: number; err: number; blocked: number }
export interface AttackChart { id: string; label: string; counts: AttackCounts; lines: ServeLine[] }
// Split by attack code: the codes of each chart, in order, and the player's codes that have none, to add.
export interface CodeChoice { codes: string[]; label: string; n: number }
export interface CodePick { shown: CodeChoice[]; rest: CodeChoice[] }
export interface Attacker {
  key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null
  counts: AttackCounts // all their attacks
  charts: AttackChart[] // their kinds of attack, in the sheet's order
  codePick?: CodePick // outside hitters and opposites, split by attack code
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
  else if (zoneLanding(p)) [x, depth] = zoneLanding(p)!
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
interface Kind { id: string; label: string; has: (p: Play, block: RightBlock, own: boolean) => boolean }
// own: the attacker had received the serve this attack answered.
const OWN_RECEPTION: Kind = { id: 'ownrec', label: 'After own reception', has: (p, _b, own) => own && !isHigh(p) }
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
// How the outside hitters' and opposites' attacks are split: by who blocks (block), by the pass (pass),
// or by attack code, the most hit first (code).
export type AttackSplit = 'block' | 'pass' | 'code'
// Every kind of attack by its id, for the player sheet's places (the same id means the same attacks).
const ATTACK_KINDS = new Map([...Object.values(KINDS), ...Object.values(KINDS_BY_PASS), OWN_RECEPTION].flat().map(k => [k!.id, k!]))

// The team's first attack after the reception at plays[k]: among its contacts before the ball went over.
export function firstAttackAfter(plays: Play[], k: number): Play | null {
  const r = plays[k]
  for (let j = k + 1; j < plays.length; j++) {
    const q = plays[j]
    if (q.rallyId !== r.rallyId || q.setNum !== r.setNum || q.side !== r.side) break
    if (q.skill === 'A') return q
  }
  return null
}

export const kindLabel = (id: string): string | undefined => ATTACK_KINDS.get(id)?.label

// One attacker's plays, with the names the files give their combinations.
interface Hitter { a: Attacker; plays: Play[]; names: Record<string, string> }
export interface AttackBook {
  hitters: Map<string, Hitter> // by player key
  blockOf: Map<Play, RightBlock>
  ownRec: Set<Play> // first attacks by the player who had received
  name: string; matches: number; dates: string[]; total: AttackCounts
  tableNames: Record<string, string> // the season's names for attack codes, by code (codeTable.ts)
}

// The team's attacks over these matches (the team by its code), by attacker. roles: positions set by
// hand in the project, by player key, over the rosters'. tableNames: the season's names for attack
// codes, by code; codes it names the same count as one attack.
export function attackBook(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}, tableNames: Record<string, string> = {}): AttackBook {
  const by = new Map<string, Hitter>(), total = zero(), dates = new Set<string>()
  const blockOf = new Map<Play, RightBlock>(), ownRec = new Set<Play>()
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
    const keyOf = (p: Play) => p.playerKey || roster.find(r => r.jersey === p.jersey)?.key || `${side}${p.jersey}`
    d.plays.forEach((p, k) => {
      if (p.skill !== 'R' || p.side !== side) return
      const q = firstAttackAfter(d.plays, k)
      if (q && keyOf(q) === keyOf(p)) ownRec.add(q)
    })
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
  return { hitters: by, blockOf, ownRec, name, matches, dates: [...dates].sort(), total, tableNames }
}

function chart(id: string, label: string, plays: Play[]): AttackChart {
  const counts = zero(), lines: ServeLine[] = []
  for (const p of plays) { count(counts, p); const l = attackLine(p); if (l) lines.push(l) }
  return { id, label, counts, lines }
}

// An attack's combination; without one, its tempo and start zone.
const comboKey = (p: Play) => comboOf(p) || `${tempoOf(p)}${p.startZone ?? ''}`
// Attacks by combination, the most hit first: id, the code first met (what a place keeps); label, the
// season's name for it, else the file's, else the code. Codes the season names the same are one attack.
interface Combo { id: string; label: string; plays: Play[] }
const groupOf = (c: string, table: Record<string, string>) => { const own = table[c.toUpperCase()]; return own ? `name:${own}` : c }
function byCombo(plays: Play[], table: Record<string, string>, names: Record<string, string>): Combo[] {
  const by = new Map<string, Combo>()
  for (const p of plays) {
    const c = comboKey(p), g = groupOf(c, table)
    const x = by.get(g) ?? { id: c, label: table[c.toUpperCase()] ?? names[c] ?? c, plays: [] }
    x.plays.push(p); by.set(g, x)
  }
  return [...by.values()].sort((x, y) => y.plays.length - x.plays.length)
}
const fileNames = (book: AttackBook) => Object.assign({}, ...[...book.hitters.values()].map(h => h.names)) as Record<string, string>

// The team's combinations (or tempo and zone), the most hit first: what a place can name.
export function attackCodes(book: AttackBook): { code: string; name: string; n: number }[] {
  return byCombo([...book.hitters.values()].flatMap(h => h.plays), book.tableNames, fileNames(book)).map(x => ({ code: x.id, name: x.label, n: x.plays.length }))
}

// One player's chart for a place on their sheet (sheetSlots.ts). null: the place has nothing of
// theirs to name (fewer combinations than asked for, or not an attack's place).
export function slotChart(book: AttackBook, key: string, slot: ChartSlot): AttackChart | null {
  const x = slotPlays(book, key, slot)
  return x && chart(slot, x.label, x.plays)
}
// The attacks of one player that a chart of that place draws, and its name (a court drawing's landings too).
export function slotPlays(book: AttackBook, key: string, slot: ChartSlot): { label: string; plays: Play[] } | null {
  const h = book.hitters.get(key)
  if (!h) return null
  const kind = ATTACK_KINDS.get(slot)
  if (kind) return { label: kind.label, plays: h.plays.filter(p => kind.has(p, book.blockOf.get(p) ?? null, book.ownRec.has(p))) }
  if (slot === EVERY_ATTACK) return { label: 'Attacks', plays: h.plays }
  const top = TOP_SLOTS.indexOf(slot)
  if (top >= 0) {
    const hit = byCombo(h.plays, book.tableNames, h.names)[top]
    return hit ? { label: hit.label, plays: hit.plays } : null
  }
  if (!slot.startsWith(CODE_SLOT)) return null
  // A code's place: that code, and the codes the season names the same.
  const code = slot.slice(CODE_SLOT.length), g = groupOf(code, book.tableNames)
  return { label: book.tableNames[code.toUpperCase()] ?? fileNames(book)[code] ?? code, plays: h.plays.filter(p => groupOf(comboKey(p), book.tableNames) === g) }
}
// Every chart of one player's attacks there is something in, with how many: as the attack part offers them.
export function playerSlots(book: AttackBook, key: string): { slot: ChartSlot; label: string; n: number }[] {
  const h = book.hitters.get(key)
  if (!h) return []
  // The combinations by code, the most hit first (which stand for the most-hit places too).
  const codes = byCombo(h.plays, book.tableNames, h.names).map(x => x.id)
  return [EVERY_ATTACK, ...ATTACK_SLOTS, ...codes.map(c => CODE_SLOT + c)].flatMap(slot => {
    const x = slotPlays(book, key, slot)
    if (!x || !x.plays.length) return []
    const code = slot.startsWith(CODE_SLOT) ? slot.slice(CODE_SLOT.length) : ''
    return [{ slot, label: code && x.label !== code ? `${code} ${x.label}` : x.label, n: x.plays.length }]
  })
}

// One player's charts split by attack code: those chosen by hand, else the codes hit most, a row of
// them. A chosen code with no attacks in these matches keeps its (empty) chart; codes the season names
// the same are one, so a second chart of them is left out.
export const CODE_CHARTS = 4
function codeCharts(plays: Play[], table: Record<string, string>, names: Record<string, string>, chosen?: CodeCharts): { charts: AttackChart[]; pick: CodePick } {
  const combos = byCombo(plays, table, names), used = new Set<string>()
  // A code by its season's name, else the code with the file's name for it (the code alone where it is one of several).
  const named = (c: string) => (names[c]?.includes(c) ? names[c] : `${c} ${names[c] ?? ''}`.trim())
  const label = (c: string, short: boolean) => table[c.toUpperCase()] ?? (short ? c : named(c))
  const shown = (chosen ?? combos.slice(0, CODE_CHARTS).map(x => [x.id])).flatMap(codes => {
    const own = codes.filter(c => { const g = groupOf(c, table); return !used.has(g) && !!used.add(g) })
    if (!own.length) return []
    const groups = own.map(c => groupOf(c, table))
    return [{ codes: own, label: own.map(c => label(c, own.length > 1)).join(' + '), plays: plays.filter(p => groups.includes(groupOf(comboKey(p), table))) }]
  })
  return {
    charts: shown.map(x => chart(x.codes.join('+'), x.label, x.plays)),
    pick: {
      shown: shown.map(x => ({ codes: x.codes, label: x.label, n: x.plays.length })),
      rest: combos.filter(x => !used.has(groupOf(x.id, table))).map(x => ({ codes: [x.id], label: label(x.id, false), n: x.plays.length })),
    },
  }
}

// The team's attackers over these matches (the team by its code). roles and tableNames: as in
// attackBook; chosen: the charts chosen by hand for the split by attack code, by player key.
export function attackScout(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}, split: AttackSplit = 'block', tableNames: Record<string, string> = {}, chosen: Record<string, CodeCharts> = {}): AttackScout | null {
  const book = attackBook(dvws, code, roles, tableNames), { hitters, blockOf, ownRec, name, matches, dates, total } = book
  if (!matches) return null
  const allNames = fileNames(book)
  for (const { a, plays, names } of hitters.values()) {
    const kinds = a.role ? (split === 'pass' ? KINDS_BY_PASS : KINDS)[a.role] : undefined
    if (split === 'code' && (a.role === 'OH' || a.role === 'OP')) {
      const x = codeCharts(plays, tableNames, { ...allNames, ...names }, chosen[a.key])
      a.charts = x.charts; a.codePick = x.pick
    } else if (kinds) a.charts = kinds.map(k => chart(k.id, k.label, plays.filter(p => k.has(p, blockOf.get(p) ?? null, ownRec.has(p)))))
    // A middle's (and anyone else's) two attacks hit most, by combination.
    else a.charts = byCombo(plays, tableNames, names).slice(0, 2).map(x => chart(x.id, x.label, x.plays))
  }
  return { code: code.toUpperCase(), name, matches, dates, total, attackers: [...hitters.values()].map(x => x.a) }
}

// The sheet's rows, four to a page: the outside hitters who attacked most (four), the opposites (two),
// then the middles (four), two to a row. A row: one attacker, or two middles; an attacker with more
// than four charts (an opposite split by the pass, codes added by hand) takes a row for each four.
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
