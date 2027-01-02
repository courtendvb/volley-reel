// The custom report (customReportHtml.ts): pages of parts a team puts together itself. A template is
// the form (which parts, in what order, how wide), kept in the library for every project and opponent;
// what is written into it for one opponent (comments, pictures) is kept in the project. A template
// names players by position or rank, so it works for the next opponent too. Pure: no files, no DOM.
import type { PlayerRole } from './types'
import { readPartScope, type PartScope } from './reportPartScope'
import { DEFAULT_LINES, PIE_PHASES, PIE_SPLITS, TREND_LINES, type PieSplit, type PiePhase, type TrendLine } from './reportCharts'
import { cleanRoles } from './roles'
import { readSplit, type ServeSplit } from './serveSplit'
import { DOT_SIZE } from './serveScoutHtml'
import { GRADES, type Grade } from './receptionTable'
import { DEFAULT_LAYOUTS, isAttackSlot, type ChartSlot } from './sheetSlots'
import { COURT_ANGLES, COURT_PAINTS, COURT_RANGES, COURT_TURNS, courtViewOf, type CourtAngle, type CourtPaint, type CourtRange, type CourtTurn } from './reportBoard'

import { TACTICS, isTactic } from './reportTactics'
export const BLOCK_TYPES = [...TACTICS, 'heading', 'basic', 'lineup', 'photo', 'playerSummary', 'reception', 'attackTable', 'serveTable', 'sets', 'rotationSets', 'rotationTable', 'recAttack', 'sideOut', 'trend', 'attackPie', 'attack', 'serve', 'text', 'memo', 'image', 'board', 'divider', 'attackCombos', 'insights', 'setPlaces', 'versus', 'pointShare', 'scoreFlow', 'lateGame', 'playerCard', 'qr', 'video'] as const
export type BlockType = typeof BLOCK_TYPES[number]
// The parts as the 「＋ 部品」 list shows them, under headings: every type once.
export const PART_GROUPS = [
  { id: 'words', types: ['heading', 'text', 'memo', 'image', 'divider'] },
  { id: 'team', types: ['basic', 'lineup', 'photo', 'playerCard'] },
  { id: 'tables', types: ['playerSummary', 'reception', 'attackTable', 'serveTable'] },
  { id: 'charts', types: ['attack', 'serve', 'board'] },
  { id: 'sets', types: ['sets', 'rotationSets', 'setPlaces', 'attackPie'] },
  { id: 'analysis', types: [...TACTICS, 'rotationTable', 'recAttack', 'sideOut', 'attackCombos', 'lateGame', 'versus', 'insights'] },
  { id: 'graphs', types: ['trend', 'pointShare', 'scoreFlow'] },
  { id: 'links', types: ['video', 'qr'] },
] as const satisfies readonly { id: string; types: readonly BlockType[] }[]
export type PartGroup = typeof PART_GROUPS[number]['id']
export const WIDTHS = [1, 2, 3, 4] as const // of four columns
// The typefaces on offer (all come with Windows); '' is the sheet's own.
export const FONTS = { '': '', meiryo: 'Meiryo', yugothic: "'Yu Gothic UI', 'Yu Gothic'", mincho: "'Yu Mincho', serif", biz: "'BIZ UDPGothic'", arial: 'Arial, sans-serif', georgia: 'Georgia, serif' } as const
export type FontId = keyof typeof FONTS
export const FONT_PX = { min: 6, max: 40, heading: 12, text: 10 }
export const IMAGE_SCALE = { min: 10, max: 100 }
// A court part's height, % of its width (none: TALL.base, the 4:3 it always had).
export const TALL = { min: 40, max: 150, base: 75 }
// A memo's height on the page, mm (none: as tall as what is written, at least MEMO_MM.base).
export const MEMO_MM = { min: 10, max: 250, base: 25 }
// How large a court drawing part draws its court inside its frame, %: more cuts the margin off, less shows what lies beyond.
export const ZOOM = { min: 50, max: 200 }
export const isWritten = (type: BlockType) => type === 'heading' || type === 'text' || type === 'memo'
// The players of a chart part left out for one opponent, as kept in its content.
export const offKey = (block: string) => `${block}:off`
export type Width = typeof WIDTHS[number]
// Whose chart. Attacks: position by position (BY_POSITION) or the players picked. Serves: those with
// most ('most:N') or the players picked. `key:` is one picked player, as it was once saved.
export const WHO_PLAYER = 'key:'
export const BY_POSITION = 'positions' // an attack part that goes position by position, each player on a line
export const EVERY_ATTACK = 'every' // an attack chart of all the player's attacks
export const PICKED = 'picked' // an attack row's players ticked one by one (Block.keys)
export const GROUP_ROLES = ['OH', 'OP', 'MB', 'S'] as const
export type GroupRole = typeof GROUP_ROLES[number]
export interface Group { top?: number; slots?: ChartSlot[] } // only what differs from the usual
export const GROUP_TOP: Record<GroupRole, number> = { OH: 2, OP: 1, MB: 2, S: 0 }
export const groupSlots = (role: GroupRole): ChartSlot[] => {
  const own = DEFAULT_LAYOUTS[role].charts.filter(isAttackSlot)
  return own.length ? own : [EVERY_ATTACK]
}
export const groupOf = (b: Block, role: GroupRole) => ({ top: b.groups?.[role]?.top ?? GROUP_TOP[role], slots: b.groups?.[role]?.slots ?? groupSlots(role) })
// One opponent's own choice of charts for one player, as kept in its content.
export const ownSlotsKey = (block: string, player: string) => `${block}:slots:${player}`
// The attacks a chart part draws for one player.
export function playerSlots(b: Block, p: { key: string; role: string | null }, content: Record<string, string> = {}): ChartSlot[] {
  if (b.who !== BY_POSITION) return b.slots ?? [EVERY_ATTACK]
  const own = content[ownSlotsKey(b.id, p.key)]
  if (own) return own.split(',')
  const role = GROUP_ROLES.find(r => r === p.role)
  return role ? groupOf(b, role).slots : [EVERY_ATTACK]
}
// How one row's comments are written, as one opponent's content keeps it: an attack part's row is a
// player's, a serve part's charts share one. Unset is the report's own look.
export interface RowStyle { font?: FontId; size?: number; bold?: boolean; color?: 'red' | 'blue'; align?: 'center' | 'right' }
export const styleKey = (block: string, player?: string) => `${block}:style${player ? `:${player}` : ''}`
export function rowStyle(value: string | undefined): RowStyle {
  const [font, px, bold, color, align] = (value ?? '').split('|'), size = Number(px)
  return {
    ...(font && font in FONTS ? { font: font as FontId } : {}),
    ...(size >= FONT_PX.min && size <= FONT_PX.max ? { size } : {}),
    ...(bold ? { bold: true } : {}),
    ...(color === 'red' || color === 'blue' ? { color } : {}),
    ...(align === 'center' || align === 'right' ? { align } : {}),
  }
}
export const styleValue = ({ font, size, bold, color, align }: RowStyle) =>
  [font, size, bold ? 'b' : '', color, align].map(v => v ?? '').join('|').replace(/\|+$/, '')
// A chart's comment in the content: one per player, and per attack when the row draws a kind of attack.
export const commentKey = (block: string, player: string, slot: ChartSlot = EVERY_ATTACK) => (slot === EVERY_ATTACK ? `${block}:${player}` : `${block}:${player}:${slot}`)

// A chart part's own look, where it is not the report's: only what was changed for it. fan: an attack
// part drawn as each fifth of the court's share (true) or as each attack's line (false).
export const PART_CONES = ['polygon', 'triangle', 'none'] as const
export type PartCone = typeof PART_CONES[number]
export interface PartLook { fan?: boolean; grid?: boolean; lines?: boolean; dots?: boolean; heat?: boolean; cone?: PartCone; dotSize?: number; fanClear?: number }
export const LOOK_SWITCHES = ['grid', 'lines', 'heat', 'dots'] as const
export const FAN_SWITCHES: readonly (typeof LOOK_SWITCHES[number])[] = ['grid', 'heat'] // those a fan has too
function readLook(v: unknown, attack: boolean): PartLook | undefined {
  const l = (v ?? {}) as Record<string, unknown>, out: PartLook = {}
  if (attack && typeof l.fan === 'boolean') out.fan = l.fan
  for (const k of LOOK_SWITCHES) if (typeof l[k] === 'boolean') out[k] = l[k] as boolean
  if (PART_CONES.includes(l.cone as PartCone)) out.cone = l.cone as PartCone
  if (typeof l.dotSize === 'number' && l.dotSize >= DOT_SIZE.min && l.dotSize <= DOT_SIZE.max) out.dotSize = l.dotSize
  if (attack && typeof l.fanClear === 'number' && l.fanClear >= 0 && l.fanClear <= 1) out.fanClear = l.fanClear
  return Object.keys(out).length ? out : undefined
}

// The reception table's columns, in its order; each can be turned off.
export const RECEPTION_COLUMNS = ['n', 'share', 'floatN', 'floatGood', 'floatBad', 'jumpN', 'jumpGood', 'jumpBad', 'good', 'error', 'score', 'own', 'other', 'so', 'fbso'] as const
export type ReceptionColumn = typeof RECEPTION_COLUMNS[number]
export const ATTACK_COLUMNS = ['n', 'share', 'kill', 'error', 'blocked', 'eff', 'recN', 'recKill', 'recEff', 'transN', 'transKill', 'transEff', 'goodKill', 'poorKill'] as const
export type AttackColumn = typeof ATTACK_COLUMNS[number]
export const SERVE_COLUMNS = ['n', 'spin', 'ace', 'half', 'error', 'eff', 'oppGood', 'bp', 'run'] as const
export type ServeColumn = typeof SERVE_COLUMNS[number]
// The summary table: each player's basic skills side by side, attack, serve and reception.
export const SUMMARY_COLUMNS = ['atkN', 'atkKill', 'atkEff', 'srvN', 'srvAce', 'srvErr', 'recN', 'recGood', 'recErr'] as const
export type SummaryColumn = typeof SUMMARY_COLUMNS[number]
export type Column = ReceptionColumn | AttackColumn | ServeColumn | SummaryColumn
// The passes a rotation table of sets can count, and the parts that are tables: always the page's width.
export const SET_PASSES = ['#', '+', '!', '-', '/'] as const
export type SetPass = typeof SET_PASSES[number]
// The parts of sets that can show one setter, chosen for each opponent (ReportContent).
export const pickSetter = (type: BlockType) => type === 'sets' || type === 'rotationSets' || type === 'setPlaces'
// The analysis parts (the 分析 window's numbers) are tables too, each of its own width: by rotation a
// quarter, the attack after each reception and side-out and break match by match the whole page.
export const isTable = (type: BlockType) => isTactic(type) || type === 'playerSummary' || type === 'reception' || type === 'attackTable' || type === 'serveTable' || type === 'sets' || type === 'rotationSets' || type === 'rotationTable' || type === 'recAttack' || type === 'sideOut' || type === 'attackCombos' || type === 'setPlaces' || type === 'scoreFlow'
// The widths a part can be given; none for those always the page's width. A rotation table reads at half too.
// The graphs: the trend reads at half the page and across it, the ring at a quarter and a half.
// The newer parts: the habits, the team against its opponents, the points, the late game and a player's card at half the page
// or across it; a QR code at a quarter or a half.
export const widthsOf = (type: BlockType): readonly Width[] => (type === 'rotationSets' || type === 'trend' || type === 'insights' || type === 'versus' || type === 'pointShare' || type === 'lateGame' || type === 'playerCard' ? [2, 4] : type === 'attackPie' || type === 'lineup' || type === 'qr' ? [1, 2] : type === 'photo' ? [1] : type === 'attack' || type === 'divider' || isTable(type) ? [] : WIDTHS)
// The parts with a number of rows to show (the most first): the players' tables, the combinations, the habits.
export const hasTop = (type: BlockType) => isTactic(type) || columnsOf(type).length > 0 || type === 'attackCombos' || type === 'insights'
export const columnsOf = (type: BlockType): readonly Column[] => (type === 'reception' ? RECEPTION_COLUMNS : type === 'attackTable' ? ATTACK_COLUMNS : type === 'serveTable' ? SERVE_COLUMNS : type === 'playerSummary' ? SUMMARY_COLUMNS : [])

// threshold: the value as shown, or 'team' for the team's own over the same plays (whichever opponent the form is used for).
export interface ColorRule { column: Column; threshold: number | 'team'; below: boolean; red: boolean }
// The columns where more is worse: coloured red from the threshold up.
const WORSE: readonly Column[] = ['floatBad', 'jumpBad', 'error', 'blocked', 'srvErr', 'recErr']
// A column's colours before anything is set: what is at or over the team's own, green, or red where more is worse.
export const usualRule = (column: Column): ColorRule => ({ column, threshold: 'team', below: false, red: WORSE.includes(column) })

export function readFavorites(value: unknown): Block[] {
  return Array.isArray(value) ? value.map(readBlock).filter(b => b !== null) : []
}

export function reusePart(block: Block): Block {
  return { ...structuredClone(block), id: newId() }
}

export interface Block {
  colors?: ColorRule[]
  id: string; type: BlockType; width: Width
  scope?: PartScope
  title?: string // a heading's words, a text's or memo's or picture's caption
  who?: string // attack, serve
  keys?: string[] // attack: the players, with who = PICKED
  slots?: ChartSlot[] // attack: the attacks drawn, one chart of each per player
  groups?: Partial<Record<GroupRole, Group>> // attack, with who = BY_POSITION
  serveSplit?: ServeSplit // serve, two columns wide or more: several charts a player; none: one of every serve
  look?: PartLook // attack, serve: how its charts are drawn, where not as the report's
  plain?: boolean // board: drawn on nothing, not on a court; basic: without the starting six (a lineup part shows them); video: without its QR code
  zoom?: number // board: ZOOM; none: 100
  pan?: [number, number] // board: its court moved on the picture (reportBoard.ts CourtView); none: in the middle
  turn?: CourtTurn // board: from behind a corner; none: straight down the court
  paint?: CourtPaint // board: what its court's floor is painted with; none: lines alone
  angle?: CourtAngle; range?: CourtRange // board: how its court is seen, and how much of it; none: the usual
  table?: 'setPass' | 'setCall' // sets
  font?: FontId; fontSize?: number // heading, text, memo
  ruled?: boolean; align?: 'center' | 'right' // text, memo: lines to write on; the words centred or to the right (none: to the left)
  scale?: number // image: its share of the part's width, %
  height?: number // memo: MEMO_MM
  tall?: number // board: TALL
  passes?: SetPass[] // rotationSets, setPlaces: the passes counted; none: every one
  hide?: Column[] // the tables: the columns turned off
  total?: boolean // the players' tables: the team's row under them. Kept only where on: a table made before it had one is left as it was, with what was written over it
  top?: number // the tables: this many players, those with most; none: defaultTop
  points?: Partial<Record<Grade, number>> // reception: what each evaluation is worth, where it is not the usual
  lines?: TrendLine[] // trend: the numbers drawn; none: DEFAULT_LINES
  split?: PieSplit; phase?: PiePhase // attackPie: how its attacks are shared out, and which; none: by player, all of them
}
// head: the colour of the tables' headings (#rrggbb), the whole report's; none: the usual grey.
// lineup: the lineup circles' colours (#rrggbb): the players (none: the team's colour, else dark), the setter and the liberos.
export const LINEUP_ROLES = ['player', 'setter', 'libero'] as const
export type LineupColors = Partial<Record<typeof LINEUP_ROLES[number], string>>
export interface ReportTemplate { headerText?: string; footerText?: string; numbered?: boolean; id: string; name: string; font?: FontId; head?: string; lineup?: LineupColors; pages: Block[][] }
export const HEAD_COLOR = '#E2E8F0'
export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
// What one opponent's report has written in it: by block id (a chart's comment: `id:player key`). A photo or
// player card part: the player's key; a set part: its setter's, where one is chosen; a score part: the match's (reportParts.ts matchKey); a QR or video part: its link.
export type ReportContent = Record<string, string>
export type ReportContents = Record<string, ReportContent> // by contentKey
export const contentKey = (templateId: string, team: string) => `${templateId}|${team.toUpperCase()}`
export const MAX_PAGES = 20
export const MAX_TOP = 99
export const defaultTop = (type: BlockType) => (isTactic(type) ? 15 : type === 'playerSummary' ? 12 : type === 'reception' ? 4 : type === 'attackCombos' ? 8 : type === 'insights' ? 5 : 6)

export const newId = () => Math.random().toString(36).slice(2, 10)
export const defaultBlockWidth = (type: BlockType): Width => type === 'serve' || type === 'rotationTable' || type === 'attackPie' || type === 'photo' || type === 'qr' ? 1 : type === 'lineup' ? 2 : type === 'text' || type === 'memo' || type === 'image' || type === 'board' || type === 'versus' || type === 'pointShare' || type === 'lateGame' || type === 'playerCard' || type === 'video' ? 2 : 4
export const newBlock = (type: BlockType): Block => ({
  id: newId(), type,
  width: defaultBlockWidth(type),
  ...(type === 'attack' ? { who: BY_POSITION, slots: [EVERY_ATTACK] } : type === 'serve' ? { who: 'most:8' } : type === 'sets' ? { table: 'setPass' as const } : columnsOf(type).length ? { total: true } : {}),
})

// The form a team starts from: the team on a page, its players' attacks and serves on another.
export const DEFAULT_TEMPLATE: ReportTemplate = {
  id: 'default', name: 'Basic',
  pages: [
    [
      { id: 'basic', type: 'basic', width: 4 },
      { id: 'reception', type: 'reception', width: 4 },
      { id: 'attacks', type: 'attackTable', width: 4 },
      { id: 'serves', type: 'serveTable', width: 4 },
      { id: 'sets', type: 'sets', width: 4, table: 'setPass' },
      { id: 'rotations', type: 'rotationSets', width: 4 },
      { id: 'setter', type: 'text', width: 2, title: 'Setter' },
      { id: 'keys', type: 'text', width: 2, title: 'Keys to beat' },
    ],
    [
      { id: 'h-attack', type: 'heading', width: 4, title: 'Attack Directions' },
      { id: 'oh', type: 'attack', width: 4, who: BY_POSITION, slots: [EVERY_ATTACK] },
      { id: 'h-serve', type: 'heading', width: 4, title: 'Serve Directions' },
      { id: 'serve', type: 'serve', width: 1, who: 'most:8' },
    ],
  ],
}

const text = (v: unknown, max?: number) => (typeof v === 'string' && v ? v.slice(0, max) : undefined)
const fontOf = (v: unknown) => (typeof v === 'string' && v && Object.keys(FONTS).includes(v) ? v as FontId : undefined)
const within = (v: unknown, r: { min: number; max: number }) => (typeof v === 'number' && Number.isFinite(v) && v >= r.min && v <= r.max ? v : undefined)
function readBlock(v: unknown): Block | null {
  const b = (v ?? {}) as Partial<Block>
  if (!text(b.id, 40) || !BLOCK_TYPES.includes(b.type!)) return null
  const fresh = newBlock(b.type!)
  let who = typeof b.who === 'string' && (/^most:[1-9]\d?$/.test(b.who) || b.who === PICKED || b.who === BY_POSITION || b.who.startsWith(WHO_PLAYER)) ? b.who : fresh.who
  // An attack part saved as one chart a player (`slot`, one player as `key:`) is read as a row.
  const attack = b.type === 'attack', old = (v as { slot?: unknown }).slot
  const known = (s: unknown): s is ChartSlot => typeof s === 'string' && (s === EVERY_ATTACK || isAttackSlot(s))
  const slots = attack ? [...new Set((Array.isArray(b.slots) ? b.slots : [old]).filter(known))].slice(0, 40) : []
  let keys = (attack || b.type === 'serve') && Array.isArray(b.keys) ? b.keys.filter(k => typeof k === 'string' && !!k) : []
  if ((attack || b.type === 'serve') && who?.startsWith(WHO_PLAYER)) { keys = [who.slice(WHO_PLAYER.length)]; who = PICKED }
  if (attack && who !== PICKED) who = BY_POSITION
  const title = text(b.title)
  const points: Partial<Record<Grade, number>> = {}
  if (b.type === 'reception') for (const g of GRADES) {
    const v: unknown = b.points?.[g]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100) points[g] = v
  }
  const colors = columnsOf(b.type!).flatMap(column => {
    const rule = Array.isArray(b.colors) && b.colors.find(r => r?.column === column)
    return rule && (rule.threshold === 'team' || Number.isFinite(rule.threshold)) ? [{ column, threshold: rule.threshold, below: rule.below === true, red: rule.red === true }] : []
  })
  const hide = Array.isArray(b.hide) ? columnsOf(b.type!).filter(c => b.hide!.includes(c)) : []
  const top = hasTop(b.type!) && Number.isInteger(b.top) && b.top! > 0 && b.top! <= MAX_TOP ? b.top : undefined
  const lines = b.type === 'trend' && Array.isArray(b.lines) ? TREND_LINES.filter(l => b.lines!.includes(l)) : []
  const pie = b.type === 'attackPie' ? { ...(PIE_SPLITS.includes(b.split!) && b.split !== 'player' ? { split: b.split } : {}), ...(PIE_PHASES.includes(b.phase!) && b.phase !== 'all' ? { phase: b.phase } : {}) } : {}
  const passes = (b.type === 'rotationSets' || b.type === 'setPlaces') && Array.isArray(b.passes) ? SET_PASSES.filter(p => b.passes!.includes(p)) : []
  const font = isWritten(b.type!) ? fontOf(b.font) : undefined
  const fontSize = isWritten(b.type!) ? within(b.fontSize, FONT_PX) : undefined
  const scale = b.type === 'image' ? within(b.scale, IMAGE_SCALE) : undefined
  const height = b.type === 'memo' && b.height !== MEMO_MM.base ? within(b.height, MEMO_MM) : undefined
  const tall = b.type === 'board' && b.tall !== TALL.base ? within(b.tall, TALL) : undefined
  const zoom = b.type === 'board' && b.zoom !== 100 ? within(b.zoom, ZOOM) : undefined
  const groups: Partial<Record<GroupRole, Group>> = {}
  if (attack) for (const role of GROUP_ROLES) {
    const g = b.groups?.[role]
    const top = Number.isInteger(g?.top) && g!.top! >= 0 && g!.top! <= MAX_TOP ? g!.top : undefined
    const own = Array.isArray(g?.slots) ? g!.slots.filter(known).slice(0, 40) : []
    if (top !== undefined || own.length) groups[role] = { ...(top !== undefined ? { top } : {}), ...(own.length ? { slots: own } : {}) }
  }
  const look = attack || b.type === 'serve' ? readLook(b.look, attack) : undefined
  const scope = readPartScope(b.scope, b.type!)
  const serveSplit = b.type === 'serve' ? readSplit(b.serveSplit) : undefined
  return {
    ...(colors.length ? { colors } : {}), ...(scope ? { scope } : {}),
    ...(serveSplit ? { serveSplit } : {}), ...(look ? { look } : {}), ...(zoom ? { zoom } : {}),
    id: b.id!, type: b.type!, width: widthsOf(b.type!).includes(b.width!) ? b.width! : fresh.width,
    ...(title ? { title } : {}), ...(hide.length ? { hide } : {}), ...(columnsOf(b.type!).length && b.total === true ? { total: true } : {}), ...(top ? { top } : {}), ...(Object.keys(points).length ? { points } : {}), ...(passes.length ? { passes } : {}), ...(font ? { font } : {}), ...(fontSize ? { fontSize } : {}), ...(scale ? { scale } : {}), ...(height ? { height } : {}), ...(tall ? { tall } : {}), ...((b.type === 'board' || b.type === 'basic' || b.type === 'video') && b.plain === true ? { plain: true } : {}), ...(b.type === 'board' && COURT_ANGLES.includes(b.angle!) ? { angle: b.angle } : {}), ...(b.type === 'board' && COURT_RANGES.includes(b.range!) ? { range: b.range } : {}), ...(b.type === 'board' && b.turn !== 'front' && COURT_TURNS.includes(b.turn!) ? { turn: b.turn } : {}), ...(b.type === 'board' && COURT_PAINTS.includes(b.paint!) ? { paint: b.paint } : {}), ...(b.type === 'board' && courtViewOf(b).pan ? { pan: courtViewOf(b).pan } : {}), ...(who ? { who } : {}), ...(attack ? { slots: slots.length ? slots : fresh.slots, ...(Object.keys(groups).length ? { groups } : {}) } : {}), ...(keys.length ? { keys } : {}),
    ...(lines.length && lines.join() !== DEFAULT_LINES.join() ? { lines } : {}), ...pie,
    ...((b.type === 'text' || b.type === 'memo') && b.ruled === true ? { ruled: true } : {}), ...((b.type === 'text' || b.type === 'memo') && (b.align === 'center' || b.align === 'right') ? { align: b.align } : {}),
    ...(fresh.table ? { table: b.table === 'setCall' ? 'setCall' as const : 'setPass' as const } : {}),
  }
}

function lineupColors(v: unknown): LineupColors | undefined {
  const l = (v ?? {}) as Record<string, unknown>
  const got = LINEUP_ROLES.flatMap(k => (isHexColor(l[k]) ? [[k, (l[k] as string).toUpperCase()] as const] : []))
  return got.length ? Object.fromEntries(got) : undefined
}
// The library's templates read back.
export function readTemplates(v: unknown): ReportTemplate[] {
  if (!Array.isArray(v)) return []
  return v.flatMap(x => {
    const r = (x ?? {}) as Partial<ReportTemplate>
    if (!text(r.id, 40) || !Array.isArray(r.pages)) return []
    const pages = r.pages.slice(0, MAX_PAGES).map(p => (Array.isArray(p) ? p.map(readBlock).filter(b => b !== null) : []))
    return [{ ...(text(r.headerText) ? { headerText: r.headerText } : {}), ...(text(r.footerText) ? { footerText: r.footerText } : {}), ...(r.numbered === true ? { numbered: true } : {}), id: r.id!, name: text(r.name) ?? '', ...(fontOf(r.font) ? { font: fontOf(r.font) } : {}), ...(isHexColor(r.head) ? { head: r.head.toUpperCase() } : {}), ...(lineupColors(r.lineup) ? { lineup: lineupColors(r.lineup) } : {}), pages: pages.length ? pages : [[]] }]
  })
}

// A project's written content read back: strings only (a picture is a data: URL).
export function readContents(v: unknown): ReportContents | undefined {
  if (!v || typeof v !== 'object') return undefined
  const out: ReportContents = {}
  for (const [k, c] of Object.entries(v as Record<string, unknown>)) {
    const kept = Object.entries((c ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string' && !!e[1])
    if (kept.length) out[k] = Object.fromEntries(kept)
  }
  return Object.keys(out).length ? out : undefined
}

// A report kept as it was made, in the project: its own copy of the form and of what was written, and
// what its numbers are worked out from. Later changes to the forms leave it alone.
export const VERSION_LIMIT = 20
export interface ReportVersion {
  at: number
  template?: ReportTemplate
  previous: ReportContent
  added: string[]
}

function readVersions(value: unknown, id: string): ReportVersion[] {
  if (!Array.isArray(value)) return []
  const versions: ReportVersion[] = []
  for (const v of value.slice(0, VERSION_LIMIT)) {
    if (!Number.isFinite(v?.at) || !Array.isArray(v.added) || !v.previous || typeof v.previous !== 'object') break
    const template = v.template ? readTemplates([{ ...v.template, id }])[0] : undefined
    if (v.template && !template) break
    versions.push({ at: v.at, ...(template ? { template } : {}), previous: readContents({ c: v.previous })?.c ?? {}, added: v.added.filter((k: unknown) => typeof k === 'string') })
  }
  return versions
}

export interface SavedReport {
  folder?: string
  versions?: ReportVersion[]
  id: string; name: string; savedAt: string // YYYY-MM-DD
  template: ReportTemplate // its id is the report's
  content: ReportContent
  team: string; matches: string[]; calls: [string, string, string]
  sourceRevisions?: Record<string, string> // the effective scouts last checked for this report; absent in older reports
  codeTableId?: string // the report's own season, absent in older reports
  roles: Record<string, PlayerRole> // the team's positions as they were
  view: { look: Record<string, unknown>; attackView: 'coords' | 'fan'; photos: boolean } // how the courts are drawn
}
export function withoutTemplateContent(content: ReportContents, id: string): ReportContents {
  return Object.fromEntries(Object.entries(content).filter(([key]) => !key.startsWith(id + '|')))
}

export function searchReports(list: SavedReport[], query: string): SavedReport[] {
  const normalize = (s: string) => s.normalize('NFKC').toLowerCase()
  const terms = normalize(query).trim().split(/\s+/)
  return list.filter(report => {
    const fields = normalize([report.name, report.team, report.savedAt, report.folder ?? ''].join(' '))
    return terms.every(term => fields.includes(term))
  })
}

export const MAX_SAVED = 200

export function readSavedReports(v: unknown): SavedReport[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = v.slice(0, MAX_SAVED).flatMap(x => {
    const r = (x ?? {}) as Partial<SavedReport>
    const template = readTemplates([{ ...r.template, id: r.id }])[0]
    const team = text(r.team, 40), name = text(r.name)
    if (!template || !team || !name) return []
    const versions = readVersions(r.versions, template.id)
    return [{
      ...(versions.length ? { versions } : {}), ...(text(r.folder)?.trim() ? { folder: r.folder!.trim() } : {}),
      id: template.id, name, savedAt: text(r.savedAt, 10) ?? '', template, team,
      content: readContents({ c: r.content })?.c ?? {},
      matches: Array.isArray(r.matches) ? r.matches.filter(m => typeof m === 'string') : [],
      ...(r.sourceRevisions && typeof r.sourceRevisions === 'object' && !Array.isArray(r.sourceRevisions) ? { sourceRevisions: Object.fromEntries(Object.entries(r.sourceRevisions).filter(([id, value]) => typeof value === 'string' && /^[0-9a-f]{16}$/.test(value) && Array.isArray(r.matches) && r.matches.includes(id))) } : {}),
      ...(typeof r.codeTableId === 'string' ? { codeTableId: r.codeTableId } : {}),
      calls: [0, 1, 2].map(i => text(r.calls?.[i], 20) ?? '') as [string, string, string],
      roles: cleanRoles(r.roles) ?? {},
      view: { look: r.view?.look && typeof r.view.look === 'object' ? r.view.look : {}, attackView: r.view?.attackView === 'fan' ? 'fan' as const : 'coords' as const, photos: r.view?.photos !== false },
    }]
  })
  return out.length ? out : undefined
}
