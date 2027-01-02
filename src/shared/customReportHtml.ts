// The custom report (customReport.ts) as A4 portrait pages of HTML, for the screen and the PDF alike:
// each page a grid of four columns that the template's parts fill in order. Pure: no files, no DOM.
import { slotChart, type AttackBook } from './attackScout'
import { ATTACK_CSS, chart } from './attackScoutHtml'
import { BY_POSITION, commentKey, rowStyle, styleKey, GROUP_ROLES, groupOf, playerSlots, FONTS, offKey, defaultTop, EVERY_ATTACK, isTable, PICKED, pickSetter, type AttackColumn, type Block, type BlockType, type ColorRule, type Column, type ReceptionColumn, type ReportContent, type ReportTemplate, type ServeColumn, type SummaryColumn } from './customReport'
import { efficiency, killRate, type Attacker, type Attacks } from './attackTable'
import type { CourtPlayer } from './lineupCourt'
import type { SheetPlayer } from './playerSheet'
import { GRADES as PASS_GRADES, GRADE_POINTS, receptionScore, attackRate, type FirstAttack, type PassCount, type Receiver } from './receptionTable'
import type { Calls } from './rotationScout'
import { asFan, card, COURT_LOOK, CSS, dateOf, esc, pc, rate, type CourtLook } from './serveScoutHtml'
import { SET_PLACES, setterOf, zeroDist, type SetCounts } from './setScout'
import { SET_TABLE_CSS, setTable } from './setScoutHtml'
import { serveEfficiency, type Server } from './serveTable'
import { splitLabel, splitServer } from './serveSplit'
import { RECENT, type TeamSummary } from './teamSummary'
import { GRADES, percent, recAttackReport, rotationReport, sideOutReport, type AttackCount, type Grade } from './analysis'
import { isTactic, tacticTable, tacticTitles } from './reportTactics'
import type { ReportMatch } from './report'
import type { PartData } from './reportScopedData'
import { t } from './i18n'
import { inkOn } from './seasonColors'
import { DEFAULT_LINES, pieSlices, pieSvg, trendPoints, trendSvg } from './reportCharts'
import { comboTable, insightList, lateTable, PARTS_CSS, pickedReportMatch, playerCard, pointBars, qrPart, scoreFlow, setPlaces, versusTable, videoPart, webLink } from './reportParts'

// Who a chart block shows: of the players with any of its kind, the most first. By position, an
// opponent with no positions known still gets its most used attackers.
export function blockPlayers(b: Block, players: SheetPlayer[]): SheetPlayer[] {
  const count = (p: SheetPlayer) => (b.type === 'serve' ? p.serve?.counts.n : p.attack?.counts.n) ?? 0
  const have = players.filter(p => count(p) > 0).sort((a, c) => count(c) - count(a))
  if (b.who === PICKED) return have.filter(p => b.keys?.includes(p.key))
  if (b.who === BY_POSITION) return hasRoles(have) ? [...GROUP_ROLES.flatMap(r => have.filter(p => p.role === r).slice(0, groupOf(b, r).top)), ...have.filter(p => !p.role).slice(0, NO_ROLE_TOP)] : have.slice(0, NO_ROLE_TOP)
  return have.slice(0, Number(b.who?.split(':')[1]) || 8)
}
const NO_ROLE_TOP = 6
export const hasRoles = (players: SheetPlayer[]) => players.some(p => GROUP_ROLES.some(r => r === p.role))
// The players a chart part draws for this opponent: those it names, less the ones unticked.
export function drawnPlayers(b: Block, players: SheetPlayer[], content: ReportContent = {}): SheetPlayer[] {
  const off = (content[offKey(b.id)] ?? '').split(',')
  return blockPlayers(b, players).filter(p => !off.includes(p.key))
}
export interface CustomReportInput {
  partData?: PartData
  team: { name: string; matches: number; dates: string[] }
  template: ReportTemplate
  content?: ReportContent
  players: SheetPlayer[]
  book: AttackBook // the team's attacks over the same matches
  receivers: Receiver[]
  attackers: Attacker[]
  servers: Server[]
  sets: SetCounts[]
  lineup: CourtPlayer[]
  summary: TeamSummary
  calls: Calls
  boards?: Record<string, string> // the court parts' drawings as pictures, by block id
  inks?: Record<string, string> // what is written over figures and tables, as pictures, by cell
  photos?: Record<string, string>; logo?: string
  faces?: Record<string, string> // every photo found, for a photo part, shown even with the charts' photos off
  look?: CourtLook; attackLook?: CourtLook
  withIdx?: boolean
  matches?: ReportMatch[] // the team's side in each match, for the analysis parts (analysis.ts)
  teamColor?: string // the team's colour (#rrggbb): the lineup's players, where the report sets none
}

const PASS_TABLES = [{ id: '#', label: '# pass', fill: '#DBEAFE' }, { id: '+', label: '+ pass', fill: '#DCFCE7' }, { id: '!', label: '! pass', fill: '#FFEDD5' }]
const CALL_FILLS = ['#4F63C9', '#E11D48', '#7C3AED']
const family = (name: string) => name.split(' ').slice(-1)[0]

const cell = (b: Block, inner: string, kind = '', column = `span ${b.width}`, key = b.id) => `<div data-ink="${esc(key)}" class="cell ${kind}${b.fontSize ? ' sized' : ''}${b.ruled ? ' ruled' : ''}${b.align ? ` align-${b.align}` : ''}" style="grid-column: ${column}${b.fontSize ? `; font-size: ${b.fontSize}px` : ''}${b.font ? `; font-family: ${esc(FONTS[b.font])}` : ''}">${inner}</div>`
const title = (s: string | undefined) => (s ? `<div class="ctitle"><b>${esc(s)}</b></div>` : '')
// What a part is headed with when it is given no title. sets has its own heading; the charts and tables that stand empty need one.
const TITLES: Partial<Record<BlockType, string>> = { ...tacticTitles, lineup: 'Starting lineup', playerSummary: 'Player summary', reception: 'Reception', serveTable: 'Serve', attackTable: 'Attack', rotationTable: 'By rotation', recAttack: 'Attack after reception', sideOut: 'Side-out and break point', rotationSets: 'Set distribution by rotation', trend: 'Match by match', attackPie: 'Attack distribution', attackCombos: 'Attack by combination', insights: 'Insights', setPlaces: 'Set places by rotation', versus: 'Team vs opponents', pointShare: 'Points won and lost', scoreFlow: 'Score by set', lateGame: 'From 20 points', sets: 'Set distribution', attack: 'Attack', serve: 'Serve' }
const NO_PLAYS = 'No plays match these conditions'
const nameOf = (b: Block) => b.title ?? TITLES[b.type] ?? ''
// The heading a part has when it is given none, for its title box; undefined where the part has no heading to change
// (the charts are headed by their players).
export const usualTitle = (type: BlockType): string | undefined => (type === 'attack' || type === 'serve' ? undefined : type === 'basic' || type === 'playerCard' ? '' : TITLES[type])
// A comment as written, in its row's look.
const COLORS = { red: '#DC2626', blue: '#1D4ED8' }
const written = (s: string | undefined, look?: string): string => {
  if (!s) return ''
  const { font, size, bold, color, align } = rowStyle(look)
  const style = [size ? `font-size: ${size}px` : '', font ? `font-family: ${esc(FONTS[font])}` : '', bold ? 'font-weight: 800' : '', color ? `color: ${COLORS[color]}` : '', align ? `text-align: ${align}` : ''].filter(Boolean).join('; ')
  return `<div class="words"${style ? ` style="${style}"` : ''}>${esc(s)}</div>`
}

// The team's basics: its latest results and rates on the left, the usual starting six on the right.
function basics(x: TeamSummary): string {
  const rows = x.recent.map(m => `<tr><td>${m.date ? dateOf(m.date) : ''}</td><td class="vs">${esc(m.opponent)}</td><td class="${m.won > m.lost ? 'win' : 'loss'}">${m.won > m.lost ? 'W' : 'L'} ${m.won}-${m.lost}</td><td class="pts">${m.sets}</td></tr>`).join('')
  const tile = (label: string, value: string) => `<div class="tile"><span>${label}</span><b>${value}</b></div>`
  return `<div class="facts"><div class="ctitle"><b>${x.recent.length === 1 ? 'Last match' : `Last ${x.recent.length || RECENT} matches`}</b></div><table class="results">${rows}</table>`
    + `<div class="tiles">${tile('Side-out', rate(x.so.n, x.so.of))}${tile('Break', rate(x.bp.n, x.bp.of))}${tile('Attack kill', rate(x.attack.n, x.attack.of))}`
    + `${tile('Serve ace', rate(x.ace.n, x.ace.of))}${tile('Serve error', rate(x.error.n, x.error.of))}${tile('Blocks / set', x.sets ? (x.blocks / x.sets).toFixed(2) : '–')}</div></div>`
}

// The court as the other side of the net sees it (the net at the bottom, Zone4 on the right), the usual
// starting six on it by number, the setter in Zone1; the liberos outside it above, the others beside it.
const SPOTS: Record<number, [number, number]> = { 1: [52, 32], 6: [150, 32], 5: [248, 32], 2: [52, 125], 3: [150, 125], 4: [248, 125] }
// The circles' colours as the report in hand sets them (customReportHtml sets them first): the setter, the
// libero and the others, who take the team's colour where it is known.
const USUAL_CIRCLE = { s: '#DC2626', l: '#2563EB', other: '#1E293B' }
let CIRCLE = USUAL_CIRCLE
const share = (p: CourtPlayer) => (p.libero ? `${p.sets}/${p.setsOf} sets` : pc(p.rate))
const colorOf = (p: CourtPlayer) => (p.role === 'S' ? CIRCLE.s : p.libero ? CIRCLE.l : CIRCLE.other)

// room: how wide a name may be drawn (a longer one is squeezed into it); tx: where its middle is, if not
// under the circle (a name at the court's edge drawn inward).
const tooLong = (name: string, room: number) => name.length * 7.3 > room
function spot(p: CourtPlayer, [x, y]: [number, number], room = 88, tx = x): string {
  const name = family(p.name), squeeze = tooLong(name, room) ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : ''
  return `<g class="spot"><circle cx="${x}" cy="${y + 2}" r="20" fill="#000000" opacity="0.18"/><circle cx="${x}" cy="${y}" r="20" fill="${colorOf(p)}" stroke="#FFFFFF" stroke-width="2.5"/>`
    + `<text x="${x}" y="${y + 7}" font-size="20" font-weight="800" fill="${inkOn(colorOf(p))}">${p.jersey}</text>`
    + `<text x="${tx}" y="${y + 34}" font-size="12" font-weight="700" fill="#0F172A"${squeeze}>${esc(name)}</text>`
    + `<text x="${tx}" y="${y + 47}" font-size="12" fill="#7C2D12">${share(p)}</text></g>`
}

// bench: the others beside it (a part of half the page). None (a quarter of the page): the court alone,
// narrower and taller, the players closer together so they are drawn bigger.
const NARROW_SPOTS: Record<number, [number, number]> = { 1: [38, 38], 6: [110, 38], 5: [182, 38], 2: [38, 148], 3: [110, 148], 4: [182, 148] }
// Staggered, a name has none beside it at its height but the one at the other edge: the middle ones
// may be wide, the edge ones as wide as half the court, drawn in from the edge.
const NARROW_ROOM = 68, DROP = 24, MID_ROOM = 132, EDGE_ROOM = 100
const STAGGERED_SPOTS: Record<number, [number, number]> = { 1: [38, 38 + DROP], 6: [110, 30], 5: [182, 38 + DROP], 2: [38, 140], 3: [110, 140 + DROP], 4: [182, 140] }
function lineupOnCourt(list: CourtPlayer[], bench = true): string {
  // Narrow, a name too long for its room: Zone1 and Zone5 a little lower than Zone6, and Zone3 than
  // Zone2 and Zone4, so no name has one beside it at its height and each can be drawn wider.
  const long = !bench && list.some(p => p.zone && tooLong(family(p.name), NARROW_ROOM))
  const spots = bench ? SPOTS : long ? STAGGERED_SPOTS : NARROW_SPOTS
  const six = Object.entries(spots).map(([z, at]) => {
    const p = list.find(x => x.zone === Number(z))
    if (!p) return ''
    if (bench) return spot(p, at)
    if (!long) return spot(p, at, NARROW_ROOM)
    const edge = at[0] < 100 ? 4 + EDGE_ROOM / 2 : at[0] > 120 ? 216 - EDGE_ROOM / 2 : null
    if (edge === null) return spot(p, at, MID_ROOM)
    return tooLong(family(p.name), 2 * Math.min(at[0], 220 - at[0]) - 4) ? spot(p, at, EDGE_ROOM, edge) : spot(p, at, EDGE_ROOM) // under the circle when it fits there
  })
  const rest = list.filter(p => !p.zone && !p.libero).sort((a, b) => b.rate - a.rate)
  const liberos = list.filter(p => !p.zone && p.libero).sort((a, b) => b.sets - a.sets)
  const sub = (p: CourtPlayer) => `<div class="sub-man"><b style="background:${colorOf(p)};color:${inkOn(colorOf(p))}">${p.jersey}</b><span>${esc(family(p.name))}</span><em>${share(p)}</em></div>`
  // The court: its back half above (lighter), the front half by the net at the bottom.
  const [w, h, front] = bench ? [300, 190, 102] : [220, 232, 118]
  return `<div class="lineup${bench ? '' : ' alone'}">${bench ? `<div class="bench">${rest.map(sub).join('')}</div>` : ''}<div><div class="liberos">${liberos.map(sub).join('')}</div>` + `<svg class="floor" viewBox="0 0 ${w} ${h}" text-anchor="middle">`
    + `<rect x="3" y="3" width="${w - 6}" height="${h - 13}" fill="#FBD5A5"/><rect x="3" y="${front}" width="${w - 6}" height="${h - 10 - front}" fill="#F6B978"/>`
    + `<path d="M3 ${h - 10}V3H${w - 3}V${h - 10}M3 ${front}H${w - 3}" fill="none" stroke="#FFFFFF" stroke-width="3"/>`
    + `<path d="M0 ${h - 8}H${w}" stroke="#0F172A" stroke-width="5"/><path d="M2 ${h - 18}V${h}M${w - 2} ${h - 18}V${h}" stroke="#0F172A" stroke-width="4"/>`
    + `${six.join('')}</svg></div></div>`
}

// The columns turned on, under their headings; a heading with none of its columns goes with them.
interface TableColumn<T, C> { id: C; group?: string; head: string; cell: (r: T, all: number, points?: Block['points']) => string }
const RECEPTION: TableColumn<Receiver, ReceptionColumn>[] = (() => {
  const good = (c: PassCount) => `<td>${rate(c.good, c.n)}</td>`, bad = (c: PassCount) => `<td class="bad">${rate(c.bad, c.n)}</td>`
  const eff = (a: FirstAttack) => `<td>${a.n ? pc(attackRate(a)) : '–'}</td>`
  return [
    { id: 'n', head: 'Rec.', cell: r => `<td>${r.n}</td>` },
    { id: 'share', head: 'Share', cell: (r, all) => `<td>${rate(r.n, all)}</td>` },
    { id: 'floatN', group: 'Float', head: 'Rec.', cell: r => `<td>${r.by.float.n}</td>` },
    { id: 'floatGood', group: 'Float', head: '#+', cell: r => good(r.by.float) },
    { id: 'floatBad', group: 'Float', head: '/=', cell: r => bad(r.by.float) },
    { id: 'jumpN', group: 'Spin', head: 'Rec.', cell: r => `<td>${r.by.jump.n}</td>` },
    { id: 'jumpGood', group: 'Spin', head: '#+', cell: r => good(r.by.jump) },
    { id: 'jumpBad', group: 'Spin', head: '/=', cell: r => bad(r.by.jump) },
    { id: 'good', group: 'Total', head: '#+', cell: r => `<td>${rate(r.grades['#'] + r.grades['+'], r.n)}</td>` },
    { id: 'error', group: 'Total', head: '/=', cell: r => `<td class="bad">${rate(r.grades['/'] + r.grades['='], r.n)}</td>` },
    { id: 'score', head: 'Score', cell: (r, _all, points) => `<td>${receptionScore(r, points)?.toFixed(2) ?? '–'}</td>` },
    { id: 'own', group: 'Own attack Eff.', head: 'received', cell: r => eff(r.own) },
    { id: 'other', group: 'Own attack Eff.', head: 'not received', cell: r => eff(r.other) },
    { id: 'so', head: 'Team SO%', cell: r => `<td>${rate(r.so, r.n)}</td>` },
    { id: 'fbso', head: 'Team FBSO', cell: r => `<td>${rate(r.fbso, r.n)}</td>` },
  ]
})()

const ATTACKS: TableColumn<Attacker, AttackColumn>[] = (() => {
  const num = (a: Attacks) => `<td>${a.n}</td>`
  const kill = (a: Attacks) => `<td>${a.n ? pc(killRate(a)) : '–'}</td>`, eff = (a: Attacks) => `<td>${a.n ? pc(efficiency(a)) : '–'}</td>`
  return [
    { id: 'n', head: 'Att.', cell: r => num(r.all) },
    { id: 'share', head: 'Share', cell: (r, all) => `<td>${rate(r.all.n, all)}</td>` },
    { id: 'kill', head: 'Kill%', cell: r => kill(r.all) },
    { id: 'error', head: '=%', cell: r => `<td class="bad">${rate(r.all.error, r.all.n)}</td>` },
    { id: 'blocked', head: '/%', cell: r => `<td class="bad">${rate(r.all.blocked, r.all.n)}</td>` },
    { id: 'eff', head: 'Eff.', cell: r => eff(r.all) },
    { id: 'recN', group: 'After reception', head: 'Att.', cell: r => num(r.rec) },
    { id: 'recKill', group: 'After reception', head: 'Kill%', cell: r => kill(r.rec) },
    { id: 'recEff', group: 'After reception', head: 'Eff.', cell: r => eff(r.rec) },
    { id: 'transN', group: 'Transition', head: 'Att.', cell: r => num(r.trans) },
    { id: 'transKill', group: 'Transition', head: 'Kill%', cell: r => kill(r.trans) },
    { id: 'transEff', group: 'Transition', head: 'Eff.', cell: r => eff(r.trans) },
    { id: 'goodKill', group: 'Kill% by pass', head: '#+', cell: r => kill(r.good) },
    { id: 'poorKill', group: 'Kill% by pass', head: '!−/', cell: r => kill(r.poor) },
  ]
})()

const tableNames = (list: Attacker[]) => new Map(list.map(a => [a.key, `${a.jersey} ${family(a.name)}`]))

// One row a player: their attacks, serves and receptions (whoever has any of them), the players with most touches first.
interface Summary { key: string; jersey: number; name: string; att: Attacks | null; serve: Server | null; rec: Receiver | null }
export function playerSummaries(attackers: Attacker[], servers: Server[], receivers: Receiver[]): Summary[] {
  const by = new Map<string, Summary>()
  const of = (x: { key: string; jersey: number; name: string }) => { let s = by.get(x.key); if (!s) { s = { key: x.key, jersey: x.jersey, name: x.name, att: null, serve: null, rec: null }; by.set(x.key, s) } return s }
  for (const a of attackers) of(a).att = a.all
  for (const v of servers) of(v).serve = v
  for (const r of receivers) of(r).rec = r
  const touches = (s: Summary) => (s.att?.n ?? 0) + (s.serve?.all.n ?? 0) + (s.rec?.n ?? 0)
  return [...by.values()].filter(s => touches(s) > 0).sort((a, b) => touches(b) - touches(a) || a.jersey - b.jersey)
}
const SUMMARY: TableColumn<Summary, SummaryColumn>[] = (() => {
  const dash = '<td>–</td>'
  return [
    { id: 'atkN', group: 'Attack', head: 'Att.', cell: r => (r.att ? `<td>${r.att.n}</td>` : dash) },
    { id: 'atkKill', group: 'Attack', head: 'Kill%', cell: r => (r.att?.n ? `<td>${pc(killRate(r.att))}</td>` : dash) },
    { id: 'atkEff', group: 'Attack', head: 'Eff.', cell: r => (r.att?.n ? `<td>${pc(efficiency(r.att))}</td>` : dash) },
    { id: 'srvN', group: 'Serve', head: 'Serves', cell: r => (r.serve ? `<td>${r.serve.all.n}</td>` : dash) },
    { id: 'srvAce', group: 'Serve', head: '#%', cell: r => (r.serve?.all.n ? `<td>${rate(r.serve.all.ace, r.serve.all.n)}</td>` : dash) },
    { id: 'srvErr', group: 'Serve', head: '=%', cell: r => (r.serve?.all.n ? `<td class="bad">${rate(r.serve.all.error, r.serve.all.n)}</td>` : dash) },
    { id: 'recN', group: 'Reception', head: 'Rec.', cell: r => (r.rec ? `<td>${r.rec.n}</td>` : dash) },
    { id: 'recGood', group: 'Reception', head: '#+%', cell: r => (r.rec?.n ? `<td>${rate(r.rec.grades['#'] + r.rec.grades['+'], r.rec.n)}</td>` : dash) },
    { id: 'recErr', group: 'Reception', head: '/=%', cell: r => (r.rec?.n ? `<td class="bad">${rate(r.rec.grades['/'] + r.rec.grades['='], r.rec.n)}</td>` : dash) },
  ]
})()

const SERVES: TableColumn<Server, ServeColumn>[] = (() => {
  const share = (n: number, of: number) => `<td>${rate(n, of)}</td>`
  return [
    { id: 'n', head: 'Serves', cell: r => `<td>${r.all.n}</td>` },
    { id: 'spin', head: 'Spin%', cell: r => share(r.spin, r.all.n) },
    { id: 'ace', head: '#%', cell: r => share(r.all.ace, r.all.n) },
    { id: 'half', head: '/%', cell: r => share(r.all.half, r.all.n) },
    { id: 'error', head: '=%', cell: r => `<td class="bad">${rate(r.all.error, r.all.n)}</td>` },
    { id: 'eff', head: 'Eff.', cell: r => `<td>${r.all.n ? pc(serveEfficiency(r.all)) : '–'}</td>` },
    { id: 'oppGood', head: 'Opp. #+%', cell: r => share(r.all.good, r.all.received) },
    { id: 'bp', head: 'BP%', cell: r => share(r.all.won, r.all.n) },
    { id: 'run', head: 'BP/turn', cell: r => `<td>${r.turns ? (r.all.won / r.turns).toFixed(2) : '–'}</td>` },
  ]
})()

// Compare the rounded value shown in the cell, in percentage points for rates.
const shownValue = (html: string): number | null => {
  const match = /^<td[^>]*>(-?\d+(?:\.\d+)?)%?<\/td>$/.exec(html)
  return match ? Number(match[1]) : null
}
export function colorCell(html: string, rule: ColorRule | undefined, team: number | null = null): string {
  const value = rule && shownValue(html), threshold = rule?.threshold === 'team' ? team : rule?.threshold
  if (!rule || value == null || threshold == null || (rule.below ? value > threshold : value < threshold)) return html
  const style = rule.red ? 'background:#ffe4e6;color:#9f1239' : 'background:#d1fae5;color:#065f46'
  return html.replace('<td', '<td style="' + style + ';font-weight:700"')
}

// The players' rows added up into one, every count in them.
function addUp<T>(rows: T[]): T {
  return Object.fromEntries(Object.entries(rows[0] as object).map(([k, first]) => {
    const values = rows.map(r => (r as Record<string, unknown>)[k]), some = first ?? values.find(v => v)
    return [k, typeof some === 'number' ? values.reduce((s: number, v) => s + ((v as number | null) ?? 0), 0) : some && typeof some === 'object' ? addUp(values.filter(v => v)) : some]
  })) as T
}
// Counts and shares of the team's are the sum of the players', so a player is set against the average of them instead.
const SUMMED: readonly Column[] = ['n', 'share', 'floatN', 'jumpN', 'recN', 'transN', 'atkN', 'srvN']
function teamValue<T, C extends Column>(c: TableColumn<T, C>, rows: T[], all: number, points: Block['points']): number | null {
  if (!rows.length) return null
  const value = shownValue(c.cell(addUp(rows), all, points))
  if (value === null || !SUMMED.includes(c.id)) return value
  return Math.round(value / (rows.filter(r => (shownValue(c.cell(r, all, points)) ?? 0) > 0).length || 1)) // those with none are no part of it
}
// What a player table's column is for the whole team, as its colours are set against.
export function teamAverage(b: Block, column: Column, x: Pick<CustomReportInput, 'attackers' | 'servers' | 'receivers'>): number | null {
  const of = <T, C extends Column>(columns: TableColumn<T, C>[], rows: T[], all: number) => {
    const c = columns.find(c => c.id === column)
    return c ? teamValue(c, rows, all, b.points) : null
  }
  return b.type === 'playerSummary' ? of(SUMMARY, playerSummaries(x.attackers, x.servers, x.receivers), 0)
    : b.type === 'reception' ? of(RECEPTION, x.receivers, x.receivers.reduce((s, r) => s + r.n, 0))
    : b.type === 'serveTable' ? of(SERVES, x.servers, x.servers.reduce((s, r) => s + r.all.n, 0))
    : b.type === 'attackTable' ? of(ATTACKS, x.attackers, x.attackers.reduce((s, r) => s + r.all.n, 0)) : null
}

// One row per player, under the columns that are turned on, and the whole team's (shown or not) under them.
function playerTable<T extends { jersey: number; name: string }, C extends Column>(columns: TableColumn<T, C>[], everyone: T[], all: number, b: Block): string {
  const { hide = [], points } = b, list = everyone.slice(0, b.top ?? defaultTop(b.type)) // the lists come with most first
  const cols = columns.filter(c => !hide.includes(c.id))
  const team = b.total && everyone.length ? addUp(everyone) : null
  const rules = new Map(b.colors?.map(rule => [rule.column, rule]))
  const averages = new Map(cols.filter(c => rules.get(c.id)?.threshold === 'team').map(c => [c.id, teamValue(c, everyone, all, points)]))
  const tall = cols.some(c => c.group) ? ' rowspan="2"' : '' // a second heading row only under grouped columns
  const top = cols.map((c, i) => {
    if (!c.group) return `<th${tall}>${c.head}</th>`
    return cols[i - 1]?.group === c.group ? '' : `<th colspan="${cols.filter(x => x.group === c.group).length}">${c.group}</th>`
  }).join('')
  return `<table class="rec"><tr><th${tall}>Player</th>${top}</tr>` + (tall ? `<tr>${cols.filter(c => c.group).map(c => `<th>${c.head}</th>`).join('')}</tr>` : '')
    + list.map(r => `<tr><td class="name">${r.jersey} ${esc(family(r.name))}</td>${cols.map(c => colorCell(c.cell(r, all, points), rules.get(c.id), averages.get(c.id))).join('')}</tr>`).join('')
    + (team ? `<tr class="total"><td class="name">Team</td>${cols.map(c => c.cell(team, all, points)).join('')}</tr>` : '')
    + '</table>'
}

function setsOf({ table, title }: Block, s: SetCounts, calls: Calls): string {
  const tables = table === 'setCall'
    ? calls.map((call, i) => (call ? setTable(`CALL ${call}`, { fill: CALL_FILLS[i], color: '#FFFFFF' }, s.calls[call] ?? zeroDist()) : '<div></div>'))
    : PASS_TABLES.map(p => setTable(p.label, { fill: p.fill, color: '#0F172A' }, s.passes[p.id] ?? zeroDist()))
  return `<div class="ctitle"><b>${title ? esc(title) : `Set distribution ${table === 'setCall' ? 'by setter call' : 'by reception'}`}</b> · #${s.jersey} ${esc(family(s.name))} · ${s.total.n} sets after reception</div><div class="tables">${tables.join('')}</div>`
}

// The team's sets by rotation, as the players stand: P1 P6 P5 over P4 P3 P2.
const ROTATIONS = [1, 6, 5, 4, 3, 2]
function setsByRotation(b: Block, sets: SetCounts[], setter: SetCounts | null): string {
  const dists = ROTATIONS.map(r => {
    const d = zeroDist()
    for (const s of setter ? [setter] : sets) for (const [pass, x] of Object.entries(s.rots[r] ?? {})) {
      if (b.passes && !(b.passes as string[]).includes(pass)) continue
      d.n += x.n
      for (const p of SET_PLACES) d.by[p] += x.by[p]
    }
    return d
  })
  return `<div class="ctitle"><b>${esc(nameOf(b))}</b>${setter ? ` · #${setter.jersey} ${esc(family(setter.name))}` : ''} · ${b.passes ? `${b.passes.join(' ')} pass` : 'all passes'} · ${dists.reduce((s, d) => s + d.n, 0)} sets after reception</div>`
    + `<div class="tables${b.width < 4 ? ' half' : ''}">${dists.map((d, i) => setTable(`P${ROTATIONS[i]}`, { fill: '#E2E8F0', color: '#0F172A' }, d)).join('')}</div>`
}

// ---- the analysis parts (the 分析 window's numbers, analysis.ts) --------------------------------
const dash = (s: string) => s || '–'
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
// By rotation, a quarter of the page: side-out, break point and points won less lost, P1 to P6.
function rotationTable(b: Block, list: ReportMatch[]): string {
  const r = rotationReport(list)
  const row = (label: string, x: typeof r.total) => `<tr><td class="name">${label}</td><td>${dash(percent(x.soWon, x.oppServe))}</td><td>${dash(percent(x.bpWon, x.serve))}</td><td class="${x.won < x.lost ? 'bad' : ''}">${signed(x.won - x.lost)}</td></tr>`
  return title(nameOf(b)) + '<table class="rec"><tr><th>Rot.</th><th>SO%</th><th>BP%</th><th>+/−</th></tr>'
    + r.rows.map(x => row(`P${x.rot}`, x)).join('') + row('Total', r.total) + '</table>'
}
// The team's attackers after each reception evaluation and in transition, the whole page: for each,
// the attempts and the kill rate; the team's numbers (every attacker's, shown or not) in the last row.
const AFTER: Grade[] = ['#', '+', '!', '-']
function recAttack(b: Block, list: ReportMatch[], names: ReadonlyMap<string, string>): string {
  const r = recAttackReport(list)
  const zero = (): AttackCount => ({ att: 0, kill: 0, err: 0, blo: 0, pos: 0 })
  const add = (a: AttackCount, c: AttackCount) => { for (const k of ['att', 'kill', 'err', 'blo', 'pos'] as const) a[k] += c[k] }
  const team = { grades: Object.fromEntries(AFTER.map(g => [g, zero()])) as Record<Grade, AttackCount>, trans: zero() }
  for (const x of r.attackers) { for (const g of AFTER) add(team.grades[g], x.grades[g]); add(team.trans, x.trans) }
  const two = (a: AttackCount) => `<td>${a.att || '–'}</td><td>${dash(percent(a.kill, a.att))}</td>`
  const row = (name: string, x: typeof team, cls = '') => `<tr${cls ? ` class="${cls}"` : ''}><td class="name">${esc(name)}</td>${AFTER.map(g => two(x.grades[g])).join('')}${two(x.trans)}</tr>`
  const shown = [...r.attackers].sort((a, c) => c.all.att + c.trans.att - (a.all.att + a.trans.att)).slice(0, b.top ?? defaultTop(b.type))
  const groups = [...AFTER.map(g => `${g} pass`), 'Transition']
  return title(nameOf(b)) + `<table class="rec"><tr><th rowspan="2">Player</th>${groups.map(g => `<th colspan="2">${g}</th>`).join('')}</tr>`
    + `<tr>${groups.map(() => '<th>Att.</th><th>Kill%</th>').join('')}</tr>`
    + shown.map(x => row(names.get(x.key) ?? x.name.split(' ').slice(0, 2).join(' '), x)).join('') // the number and family name, as the other tables
    + row('Team', team, 'total') + '</table>'
}
// Side-out and break point match by match, the whole page: the rates, and the side-out after each pass.
function sideOut(b: Block, list: ReportMatch[]): string {
  const r = sideOutReport(list, 'Total')
  type Row = typeof r.team.total & { label: string }
  const row = (x: Row, cls = '') => `<tr${cls ? ` class="${cls}"` : ''}><td class="name">${esc(x.label)}</td><td>${dash(percent(x.soWon, x.oppServe))}</td><td>${dash(percent(x.recWon, x.rec))}</td><td>${dash(percent(x.firstKill, x.rec))}</td><td>${dash(percent(x.bpWon, x.serve))}</td>`
    + GRADES.slice(0, 5).map(g => `<td>${dash(percent(x.grades[g].won, x.grades[g].n))}<small> ${x.grades[g].n || ''}</small></td>`).join('') + '</tr>'
  return title(nameOf(b)) + '<table class="rec"><tr><th rowspan="2">Match</th><th rowspan="2">SO%</th><th rowspan="2">Rec. SO%</th><th rowspan="2">FBSO%</th><th rowspan="2">BP%</th><th colspan="5">SO% after a pass (rec.)</th></tr>'
    + `<tr>${GRADES.slice(0, 5).map(g => `<th>${g}</th>`).join('')}</tr>`
    + r.team.rows.map(x => row(x)).join('') + row(r.team.total, 'total') + row({ ...r.opponents.total, label: 'Opponents' }, 'opp') + '</table>'
}

// The tables' headings in the report's colour, the words black or white, whichever reads on it.
function headColor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  return `.rec th { background: ${hex}; color: ${0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#0F172A' : '#FFFFFF'}; }`
}

// The cells with what was written over them laid on top.
const inked = (html: string, inks: Record<string, string> = {}) => html.replace(/<div data-ink="([^"]*)"[^>]*>/g, (open, key: string) => {
  const picture = Object.entries(inks).find(([cell]) => esc(cell) === key)?.[1]
  return picture ? `${open}<img class="ink" src="${esc(picture)}" alt="">` : open
})
// How a chart part is drawn: the report's look (look; an attack part's attackLook, a fan or not), with
// what was changed for the part laid over it. A part drawn as a fan has no lines, dots or cone (asFan).
export function partLook(b: Block, look: CourtLook, attackLook: CourtLook = look): CourtLook {
  const { fan, ...own } = b.look ?? {}
  if (b.type !== 'attack') return { ...look, ...own }
  if (fan ?? !!attackLook.fan) return asFan({ ...look, ...own })
  return { ...look, fan: false, ...own }
}
function cells(b: Block, x: CustomReportInput): string {
  const { content = {}, players, book, receivers, attackers, servers, sets, lineup, summary, calls, photos = {}, faces = photos, withIdx = false } = x
  const look = partLook(b, x.look ?? COURT_LOOK, x.attackLook)
  if (b.type === 'heading') return cell(b, esc(b.title ?? ''), 'heading')
  if (b.type === 'basic') return cell(b, title(b.title) + (b.plain ? basics(summary) : `<div class="basic">${basics(summary)}${lineupOnCourt(lineup)}</div>`))
  if (b.type === 'lineup') return cell(b, title(nameOf(b)) + lineupOnCourt(lineup, b.width >= 2))
  if (isTactic(b.type)) {
    const roles = new Map(players.map(p => [p.key, p.role]))
    return cell(b, title(nameOf(b)) + tacticTable(b.type, x.matches ?? [], b.top ?? defaultTop(b.type), { roleOf: k => roles.get(k) ?? null, passes: b.scope?.reception }))
  }
  if (b.type === 'playerSummary') return cell(b, title(nameOf(b)) + playerTable(SUMMARY, playerSummaries(attackers, servers, receivers), 0, b))
  if (b.type === 'reception') return cell(b, title(nameOf(b)) + playerTable(RECEPTION, receivers, receivers.reduce((s, r) => s + r.n, 0), b))
  if (b.type === 'serveTable') return cell(b, title(nameOf(b)) + playerTable(SERVES, servers, servers.reduce((s, r) => s + r.all.n, 0), b))
  if (b.type === 'attackTable') return cell(b, title(nameOf(b)) + playerTable(ATTACKS, attackers, attackers.reduce((s, r) => s + r.all.n, 0), b))
  // A set part of a chosen setter who gave none of these sets says so, rather than showing someone else's.
  const chosen = pickSetter(b.type) ? content[b.id] : undefined
  if (chosen && !setterOf(sets, chosen)) return cell(b, title(nameOf(b) || 'Set distribution') + `<div class="nothing">${NO_PLAYS}</div>`)
  if (b.type === 'rotationSets') return cell(b, setsByRotation(b, sets, chosen ? setterOf(sets, chosen) : null))
  if (b.type === 'rotationTable') return cell(b, rotationTable(b, x.matches ?? []))
  if (b.type === 'recAttack') return cell(b, recAttack(b, x.matches ?? [], tableNames(attackers)))
  if (b.type === 'sideOut') return cell(b, sideOut(b, x.matches ?? []))
  if (b.type === 'trend') return cell(b, title(nameOf(b)) + trendSvg(trendPoints(x.matches ?? []), b.lines ?? DEFAULT_LINES, b.width >= 4))
  if (b.type === 'attackPie') {
    const roles = new Map(players.map(p => [p.key, p.role]))
    const what = `${{ player: 'by player', position: 'by position', place: 'by set place' }[b.split ?? 'player']}${b.phase === 'rec' ? ' · after reception' : b.phase === 'trans' ? ' · transition' : ''}`
    return cell(b, title(nameOf(b)) + `<div class="graph-what">${what}</div>` + pieSvg(pieSlices(x.matches ?? [], b.split ?? 'player', b.phase ?? 'all', k => roles.get(k) ?? null, tableNames(attackers)), b.width >= 2))
  }
  if (b.type === 'sets') {
    const setter = setterOf(sets, chosen)
    return setter ? cell(b, setsOf(b, setter, calls)) : ''
  }
  if (b.type === 'attackCombos') return cell(b, title(nameOf(b)) + comboTable(x.matches ?? [], b.top ?? defaultTop(b.type), tableNames(attackers)))
  if (b.type === 'insights') return cell(b, title(nameOf(b)) + insightList(x.matches ?? [], b.top ?? defaultTop(b.type)))
  if (b.type === 'setPlaces') { const s = setPlaces(x.matches ?? [], sets, b.passes, chosen); return cell(b, `<div class="ctitle"><b>${esc(nameOf(b))}</b>${s.head}</div>${s.body}`) }
  if (b.type === 'versus') return cell(b, title(nameOf(b)) + versusTable(x.matches ?? [], x.team.name))
  if (b.type === 'pointShare') return cell(b, title(nameOf(b)) + pointBars(x.matches ?? []))
  if (b.type === 'scoreFlow') {
    const match = pickedReportMatch(x.matches ?? [], content[b.id])
    return cell(b, title(nameOf(b)) + (match ? scoreFlow(match, b.id) : `<div class="memo">${esc(t('部品の対象試合を確認してください'))}</div>`))
  }
  if (b.type === 'lateGame') return cell(b, title(nameOf(b)) + lateTable(x.matches ?? []))
  if (b.type === 'playerCard') {
    const p = players.find(y => y.key === content[b.id])
    const drawn = p?.attack?.counts.n ? chart(slotChart(book, p.key, EVERY_ATTACK), look) : ''
    // Across the page (4/4): all the player's attacks and all their serves, side by side.
    const wide = b.width >= 4, serves = wide && p?.serve ? card(p.serve, undefined, look, withIdx, true) : ''
    const charts = wide ? (drawn || serves ? `<div class="pcard-chart two">${drawn}${serves}</div>` : '') : drawn ? `<div class="pcard-chart">${drawn}</div>` : ''
    return cell(b, title(b.title) + playerCard(p, { attackers, servers, receivers, face: p ? faces[p.key] : undefined, chart: charts }), wide ? 'attack every serve' : 'attack every')
  }
  if (b.type === 'qr') return cell(b, title(b.title) + qrPart(webLink(content[b.id])))
  if (b.type === 'video') return cell(b, videoPart(webLink(content[b.id]), b.title ?? 'Watch the video', !b.plain))
  if (b.type === 'text') return cell(b, title(b.title) + written(content[b.id]), 'box')
  if (b.type === 'board') return cell(b, title(b.title) + (x.boards?.[b.id] ? `<img class="board" src="${esc(x.boards[b.id])}" alt="">` : ''))
  if (b.type === 'memo') return cell(b, title(b.title) + `<div class="memo"${b.height ? ` style="min-height: ${b.height}mm"` : ''}>${written(content[b.id])}</div>`)
  if (b.type === 'divider') return cell(b, '', 'rule')
  // A player's photo (from the packs), the one picked for this opponent; none found: their number.
  if (b.type === 'photo') {
    const p = players.find(y => y.key === content[b.id])
    if (!p) return cell(b, '<div class="face none"></div>')
    const bg = p.role === 'S' ? CIRCLE.s : p.role === 'L' ? CIRCLE.l : CIRCLE.other
    const pic = faces[p.key] ? `<img src="${faces[p.key]}" alt="">` : `<b style="background:${bg};color:${inkOn(bg)}">${p.jersey}</b>`
    return cell(b, `<div class="face">${pic}</div><div class="face-name"><b>#${p.jersey}</b> ${esc(family(p.name))}${p.role ? ` <em>${p.role}</em>` : ''}</div>`)
  }
  if (b.type === 'image') return cell(b, title(b.title) + (content[b.id]?.startsWith('data:image/') ? `<img class="pic" style="${b.scale ? `width: ${b.scale}%; max-height: none` : ''}" src="${esc(content[b.id])}" alt="">` : '<div class="memo"></div>'))
  const head = (p: SheetPlayer) => `<div class="pname">${photos[p.key] ? `<img src="${photos[p.key]}" alt="">` : ''}<b>#${p.jersey} ${esc(family(p.name))}</b></div>`
  // Two columns wide or more, a serve part may share a player's serves out over several charts, as many
  // to a line as the part is wide.
  const split = b.width >= 2 ? b.serveSplit : undefined
  const serveCharts = (s: NonNullable<SheetPlayer['serve']>) => !split ? card(s, undefined, look, withIdx, true)
    : `<div class="splits" style="grid-template-columns: repeat(${Math.min(b.width, split.charts.length)}, minmax(0, 1fr))">${split.charts.map(c => `<div><div class="ctitle"><b>${esc(splitLabel(split.by, c))}</b></div>${card(splitServer(s, split.by, c), undefined, look, withIdx, true)}</div>`).join('')}</div>`
  if (b.type === 'serve') return drawnPlayers(b, players, content).map(p => cell(b, head(p) + (p.serve ? serveCharts(p.serve) : '<div class="memo"></div>') + written(content[`${b.id}:${p.key}`], content[styleKey(b.id)]), 'serve', undefined, `${b.id}:${p.key}`)).join('')
  // An attack part is a row of its own: every player's charts, each attack asked for, four across.
  // A player's further charts on the same line leave out their photo and name (the room kept, so the
  // courts stay level); with several kinds asked for, the chart of all attacks says so too. By
  // position, a player starts a line unless they fit beside the one before, and a most-hit code they
  // don't have is left out.
  const drawnFor = drawnPlayers(b, players, content), byPosition = b.who === BY_POSITION && hasRoles(drawnFor)
  const charts = drawnFor.flatMap(p => {
    const list = playerSlots(b, p, content).map(slot => ({ p, slot, drawn: slotChart(book, p.key, slot), only: false }))
    const kept = byPosition ? list.filter(c => c.drawn) : list
    return kept.map((c, at) => ({ ...c, at, only: kept.length === 1 }))
  })
  // By position, a player starts a line unless all their charts fit beside the one before them, of
  // the same position (two players of two charts each share a line).
  const startAt: number[] = [] // the column each chart is in, 0–3
  charts.forEach((c, i) => {
    const prev = charts[i - 1], col = prev ? (startAt[i - 1] + 1) % 4 : 0
    if (!byPosition || c.at > 0) { startAt.push(col); return }
    const count = charts.filter(x => x.p === c.p).length
    startAt.push(prev && prev.p.role === c.p.role && col > 0 && col + count <= 4 ? col : 0)
  })
  return charts.map(({ p, slot, drawn, at, only }, i) => {
    const first = byPosition ? at === 0 && startAt[i] === 0 : i === 0
    const again = byPosition ? at > 0 && startAt[i] !== 0 : i % 4 !== 0 && charts[i - 1].p === p
    return cell(b, (again ? head(p).replace('class="pname"', 'class="pname again"') : head(p)) + chart(drawn, look) + written(content[commentKey(b.id, p.key, slot)], content[styleKey(b.id, p.key)]),
      slot === EVERY_ATTACK && only ? 'attack every' : 'attack', first ? '1 / span 1' : 'span 1', `${b.id}:${p.key}:${slot}`)
  }).join('')
}

function scopedCells(b: Block, x: CustomReportInput): string {
  const part = x.partData?.[b.id]
  if (!part) return cells(b, x)
  const label = part.caption ? `<div class="part-scope">${esc(part.caption)}</div>` : ''
  const empty = (message: string) => cell(b, label + title(nameOf(b)) + `<div class="nothing">${esc(message)}</div>`)
  if (part.invalid) return empty(t('部品の対象試合を確認してください'))
  if (!part.stats || part.emptyRallies) return empty(NO_PLAYS)
  const rendered = cells(b, { ...x, ...part.stats })
  // Rallies, but none of what the part counts: a table of headings alone says nothing (the set places are courts, not cells).
  if (!rendered || (isTable(b.type) && !rendered.includes(b.type === 'setPlaces' ? 'class="sp-court"' : '<td'))) return empty(NO_PLAYS)
  return rendered.replace(/<div data-ink="[^"]*" class="cell [^"]*" style="[^"]*">/g, tag => tag + label)
}

export function customReportHtml(x: CustomReportInput): string {
  const { team, template, logo } = x, { dates, matches } = team
  const own = template.lineup
  CIRCLE = { s: own?.setter ?? USUAL_CIRCLE.s, l: own?.libero ?? USUAL_CIRCLE.l, other: own?.player ?? (x.teamColor && /^#[0-9a-f]{6}$/i.test(x.teamColor) ? x.teamColor : USUAL_CIRCLE.other) }
  const when = dates.length ? (dates.length === 1 ? dateOf(dates[0]) : `${dateOf(dates[0])} – ${dateOf(dates[dates.length - 1])}`) : ''
  const header = `<header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(team.name)}</h1><div class="sub">Scouting report · ${matches} ${matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}</div></div></header>`
  const pages = template.pages.map((blocks, k) => {
    const notes = new Map<string, string[]>()
    const notesFor = (blocks: Block[]) => {
      const has = (type: Block['type']) => blocks.some(b => b.type === type)
      const shows = (c: ReceptionColumn) => blocks.some(b => b.type === 'reception' && !b.hide?.includes(c))
      return [
        has('basic') ? 'Court: the usual starting six, turned so the setter is in Zone1 · %: the share of the rallies on court (liberos: sets played) · Side-out / Break: rallies won when the other team / the team served' : '',
        shows('own') || shows('other') ? 'Eff. = (# − = − /) ÷ attacks, of each player’s first attacks after reception' : '',
        has('attackTable') ? 'Attack Eff. = (# − = − /) ÷ attacks · After reception: the team’s first attack after receiving; Transition: every other attack' : '',
        has('serveTable') ? 'Serve Eff. = (# − =) ÷ serves · Spin%: spin serves ÷ serves · Opp. #+%: the other team’s # and + passes of those they received · BP%: rallies the serving team won · BP/turn: points won each time the player went back to serve, on average' : '',
        shows('share') ? 'Share: of the team’s receptions' : '',
        ...blocks.filter(b => b.type === 'reception' && !b.hide?.includes('score')).slice(0, 1)
          .map(b => `Score: average of ${PASS_GRADES.map(g => `${g} ${b.points?.[g] ?? GRADE_POINTS[g]}`).join(', ')}`),
        shows('so') ? 'Team SO%: receptions whose rally the team won' : '',
        shows('fbso') ? 'Team FBSO: receptions where the team’s first attack was a kill' : '',
        has('attackCombos') ? 'Combination: the attack code’s combination (7th and 8th characters) · Eff. = (# − = − /) ÷ attacks' : '',
        has('pointShare') ? 'Points: a rally won by the team’s attack, block or ace, else by the other team’s error or fault' : '',
        has('lateGame') ? 'From 20 points: rallies with either team on 20 or more before them (fifth set: 10)' : '',
        has('versus') ? 'Team vs opponents: both teams over the same matches' : '',
      ].filter(Boolean)
    }
    for (const block of blocks) for (const note of notesFor([block])) {
      notes.set(note, [...(notes.get(note) ?? []), block.id])
    }
    const foot = [...notes].map(([note, ids]) => '<span data-note-for="' + esc(ids.join(' ')) + '">' + esc(note) + '</span>').join('')
    const topLine = template.headerText ? '<div class="paper-heading">' + esc(template.headerText) + '</div>' : ''
    const bottomLine = template.footerText || template.numbered ? '<div class="paper-footer"><span>' + esc(template.footerText ?? '') + '</span>' + (template.numbered ? '<b data-page-number>1 / 1</b>' : '') + '</div>' : ''
    return `<div class="page">${topLine}${k ? '' : header}<div class="grid">${blocks.map(b => inked(scopedCells(b, x), x.inks)).join('')}</div><div class="spring"></div><footer>${foot}</footer>${bottomLine}</div>`
  })
  return `<!doctype html><html><head><meta charset="utf-8"><title>Scouting report</title><style>${CSS}${ATTACK_CSS}${SET_TABLE_CSS}${REPORT_CSS}${PARTS_CSS}${template.font ? `.page, .page svg text { font-family: ${FONTS[template.font]}; }` : ''}${template.head ? headColor(template.head) : ''}</style></head><body>${pages.join('')}</body></html>`
}

export const REPORT_CSS = `
footer [data-note-for] + [data-note-for]::before { content: ' · '; }
footer { flex: none; }
.paper-heading, .paper-footer { flex: none; font-size: 10px; overflow-wrap: anywhere; white-space: pre-wrap; color: #334155; }
.paper-heading { font-weight: 700; padding-bottom: 1mm; border-bottom: 1px solid #94a3b8; }
.paper-footer { display: flex; justify-content: space-between; gap: 3mm; padding-top: 1mm; border-top: 1px solid #94a3b8; }
.paper-footer b { white-space: nowrap; }
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2mm 4mm; align-content: start; flex: none; padding-top: 2mm; }
.cell { min-width: 0; position: relative; }
.part-scope { font-size: 9px; color: #475569; margin-bottom: 1mm; overflow-wrap: anywhere; }
.cell > .ink { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
.cell.sized .words, .cell.sized .ctitle b { font-size: inherit; }
.tables.half { gap: 2mm; } .tables.half .dist, .tables.half .dist th { font-size: 8.5px; } .tables.half .dist td { padding: 1px 0; height: 13px; } .tables.half .dist td.v { font-size: 10px; }
.pname.again { visibility: hidden; }
.cell.rule { border-top: 1.5px solid #0F172A; margin: 1mm 0; }
.cell.heading { font-size: 12px; font-weight: 700; letter-spacing: 1px; border-bottom: 1.5px solid #0F172A; }
.cell.box { border: 1px solid #94A3B8; border-radius: 6px; padding: 2mm 3mm; min-height: 28mm; }
.board { display: block; width: 100%; height: auto; }
.words { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 10px; line-height: 1.45; margin-top: 1mm; }
.basic { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5mm; align-items: start; }
.facts { min-width: 0; }
.results { width: 100%; border-collapse: collapse; font-size: 8.5px; margin-top: 0.5mm; }
.results td { padding: 1px 3px 1px 0; border-bottom: 1px solid #E2E8F0; white-space: nowrap; }
.results td.vs { max-width: 28mm; overflow: hidden; text-overflow: ellipsis; font-weight: 700; }
.results td.win { color: #15803D; font-weight: 700; } .results td.loss { color: #DC2626; font-weight: 700; }
.results td.pts { color: #64748B; font-size: 7px; text-align: right; padding-right: 0; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5mm; margin-top: 2mm; }
.tile { background: #F1F5F9; border-radius: 4px; padding: 1mm 2mm; text-align: center; }
.tile span { display: block; font-size: 7px; color: #475569; } .tile b { font-size: 14px; }
.lineup { display: flex; justify-content: flex-end; gap: 3mm; align-items: flex-start; }
.floor { flex: none; width: 62mm; display: block; }
.cell > .lineup { justify-content: center; } .cell > .lineup .floor { width: 66mm; } .lineup.alone > div { width: 100%; } .lineup.alone .floor { width: 100%; max-width: 44mm; margin: 0 auto; }
.bench { display: flex; flex-direction: column; gap: 1.2mm; }
.liberos { display: flex; justify-content: center; gap: 6mm; margin-bottom: 1.5mm; }
.sub-man { display: grid; grid-template-columns: 6mm auto; column-gap: 1.5mm; align-items: center; line-height: 1.15; }
.sub-man b { grid-row: span 2; width: 6mm; height: 6mm; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #FFFFFF; font-size: 9px; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.35); }
.sub-man span { font-size: 7.5px; font-weight: 700; white-space: nowrap; max-width: 18mm; overflow: hidden; } .sub-man em { font-style: normal; font-size: 7px; color: #475569; }
.rec { width: 100%; border-collapse: collapse; font-size: 10px; text-align: center; }
.rec th { background: #E2E8F0; font-size: 8.5px; } .rec th, .rec td { border: 1px solid #CBD5E1; padding: 1.5px 3px; }
.rec td.name { display: table-cell; font-size: 11px; line-height: inherit; text-align: left; font-weight: 700; } .rec td.bad { color: #DC2626; }
.graph { display: block; width: 100%; height: auto; } .graph-what { font-size: 8.5px; color: #64748B; margin: -1mm 0 1mm; }
.trend-one { display: flex; flex-wrap: wrap; gap: 2mm 5mm; font-size: 10px; padding: 2mm 0; } .trend-one i, .ring-key i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 3px; vertical-align: -1px; }
.pie { display: flex; flex-direction: column; align-items: center; gap: 1.5mm; } .pie.wide { flex-direction: row; align-items: center; gap: 4mm; }
.pie .ring { width: 100%; max-width: 40mm; height: auto; flex: none; } .pie.wide .ring { width: 40mm; }
.ring-key { border-collapse: collapse; font-size: 9px; width: 100%; } .ring-key td { padding: 0.6px 2px; white-space: nowrap; } .ring-key td + td { text-align: right; color: #475569; } .ring-key b { color: #0F172A; }
.rec small { font-size: 7.5px; color: #64748B; } .rec + .rec { margin-top: 2mm; }
.rec tr.total td { font-weight: 700; border-top: 2px solid #94A3B8; } .rec tr.opp td { color: #475569; background: #F8FAFC; }
.pname { display: flex; align-items: center; gap: 4px; font-size: 11px; white-space: nowrap; overflow: hidden; }
.pname img { width: 7mm; height: 8mm; object-fit: cover; }
.cell.attack .court-box, .cell.serve .court-box { max-width: 62mm; margin-left: auto; margin-right: auto; }
.cell.attack .chart .note, .cell.serve .note { display: none; } .cell.serve .note.warn { display: block; }
.cell.serve .card { border: 0; padding: 0; }
.splits { display: grid; gap: 2mm 4mm; margin-top: 0.5mm; }
.cell.every .ctitle { display: none; } .cell.every > .ctitle { display: block; }
.pcard-chart.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4mm; } .pcard-chart { margin-top: 1.5mm; } .pcard-chart .court-box { max-width: 62mm; margin: 0 auto; }
.tables { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin-top: 1mm; }
.pic { display: block; max-width: 100%; max-height: 90mm; margin: 1mm auto 0; }
.face { aspect-ratio: 3 / 4; border-radius: 2mm; overflow: hidden; background: #F1F5F9; display: flex; align-items: center; justify-content: center; }
.face.none { border: 1px dashed #CBD5E1; background: none; }
.face img { width: 100%; height: 100%; object-fit: cover; object-position: center top; display: block; }
.face b { width: 55%; aspect-ratio: 1; border-radius: 50%; color: #FFFFFF; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 800; }
.face-name { margin-top: 1mm; text-align: center; font-size: 11px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.face-name em { font-style: normal; font-weight: 600; color: #64748B; }
.cell > .memo { min-height: 25mm; height: auto; }
.nothing { border: 1px dashed #CBD5E1; border-radius: 4px; padding: 2mm 3mm; margin-top: 1mm; font-size: 10px; color: #475569; }
.cell.align-center .words { text-align: center; } .cell.align-right .words { text-align: right; }
.cell.ruled .words { margin-top: 0; padding: 0 1mm; } .cell.ruled > .memo, .cell.ruled.box .words { min-height: 25mm; }
.cell.ruled > .memo, .cell.ruled.box .words { background-image: repeating-linear-gradient(to bottom, transparent 0, transparent calc(1.45em - 1px), #CBD5E1 calc(1.45em - 1px), #CBD5E1 1.45em); background-origin: content-box; font-size: 10px; line-height: 1.45; }
.cell.ruled.sized > .memo, .cell.ruled.sized.box .words { font-size: inherit; }
`
