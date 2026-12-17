// The custom report (customReportHtml.ts): pages of parts a team puts together itself. A template is
// the form (which parts, in what order, how wide), kept in the library for every project and opponent;
// what is written into it for one opponent (comments, pictures) is kept in the project. A template
// names players by position or rank, so it works for the next opponent too. Pure: no files, no DOM.
import { GRADES, type Grade } from './receptionTable'
import { isAttackSlot, type ChartSlot } from './sheetSlots'

export const BLOCK_TYPES = ['heading', 'basic', 'roster', 'reception', 'attackTable', 'serveTable', 'sets', 'attack', 'serve', 'text', 'memo', 'image'] as const
export type BlockType = typeof BLOCK_TYPES[number]
export const WIDTHS = [1, 2, 4] as const // of four columns
export type Width = typeof WIDTHS[number]
// Whose chart: everyone, the 4 or 8 with most, a position's everyone or its one with most, or one player.
export const WHO = ['all', 'most:4', 'most:8', 'all:OH', 'all:OP', 'all:MB', 'all:S', 'top:OH', 'top:OP', 'top:MB', 'top:S']
export const WHO_PLAYER = 'key:'
export const EVERY_ATTACK = 'every' // an attack chart of all the player's attacks

// The reception table's columns, in its order; each can be turned off.
export const RECEPTION_COLUMNS = ['n', 'share', 'floatN', 'floatGood', 'floatBad', 'jumpN', 'jumpGood', 'jumpBad', 'good', 'error', 'score', 'own', 'other', 'so', 'fbso'] as const
export type ReceptionColumn = typeof RECEPTION_COLUMNS[number]
export const ATTACK_COLUMNS = ['n', 'share', 'kill', 'error', 'blocked', 'eff', 'recN', 'recKill', 'recEff', 'transN', 'transKill', 'transEff', 'goodKill', 'poorKill'] as const
export type AttackColumn = typeof ATTACK_COLUMNS[number]
export const SERVE_COLUMNS = ['n', 'spin', 'ace', 'half', 'error', 'eff', 'oppGood', 'bp', 'run'] as const
export type ServeColumn = typeof SERVE_COLUMNS[number]
export type Column = ReceptionColumn | AttackColumn | ServeColumn
export const columnsOf = (type: BlockType): readonly Column[] => (type === 'reception' ? RECEPTION_COLUMNS : type === 'attackTable' ? ATTACK_COLUMNS : type === 'serveTable' ? SERVE_COLUMNS : [])

export interface Block {
  id: string; type: BlockType; width: Width
  title?: string // a heading's words, a text's or memo's or picture's caption
  who?: string // attack, serve
  slot?: ChartSlot // attack
  table?: 'setPass' | 'setCall' // sets
  hide?: Column[] // the tables: the columns turned off
  points?: Partial<Record<Grade, number>> // reception: what each evaluation is worth, where it is not the usual
}
export interface ReportTemplate { id: string; name: string; pages: Block[][] }
// What one opponent's report has written in it: by block id (a chart's comment: `id:player key`).
export type ReportContent = Record<string, string>
export type ReportContents = Record<string, ReportContent> // by contentKey
export const contentKey = (templateId: string, team: string) => `${templateId}|${team.toUpperCase()}`
export const MAX_PAGES = 4

export const newId = () => Math.random().toString(36).slice(2, 10)
export const newBlock = (type: BlockType): Block => ({
  id: newId(), type,
  width: type === 'attack' || type === 'serve' ? 1 : type === 'text' || type === 'memo' || type === 'image' ? 2 : 4,
  ...(type === 'attack' ? { who: 'all', slot: EVERY_ATTACK } : type === 'serve' ? { who: 'most:8' } : type === 'sets' ? { table: 'setPass' as const } : {}),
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
      { id: 'setter', type: 'text', width: 2, title: 'Setter' },
      { id: 'keys', type: 'text', width: 2, title: 'Keys to beat' },
    ],
    [
      { id: 'h-attack', type: 'heading', width: 4, title: 'Spike directions' },
      { id: 'oh', type: 'attack', width: 1, who: 'all:OH', slot: EVERY_ATTACK },
      { id: 'op', type: 'attack', width: 1, who: 'top:OP', slot: EVERY_ATTACK },
      { id: 'mb', type: 'attack', width: 1, who: 'all:MB', slot: EVERY_ATTACK },
      { id: 'h-serve', type: 'heading', width: 4, title: 'Serve directions' },
      { id: 'serve', type: 'serve', width: 1, who: 'most:8' },
    ],
  ],
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : undefined)
function readBlock(v: unknown): Block | null {
  const b = (v ?? {}) as Partial<Block>
  if (!text(b.id, 40) || !BLOCK_TYPES.includes(b.type!)) return null
  const fresh = newBlock(b.type!)
  const who = typeof b.who === 'string' && (WHO.includes(b.who) || b.who.startsWith(WHO_PLAYER)) ? b.who : fresh.who
  const slot = typeof b.slot === 'string' && (b.slot === EVERY_ATTACK || isAttackSlot(b.slot)) ? b.slot : fresh.slot
  const title = text(b.title, 120)
  const points: Partial<Record<Grade, number>> = {}
  if (b.type === 'reception') for (const g of GRADES) {
    const v: unknown = b.points?.[g]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100) points[g] = v
  }
  const hide = Array.isArray(b.hide) ? columnsOf(b.type!).filter(c => b.hide!.includes(c)) : []
  return {
    id: b.id!, type: b.type!, width: WIDTHS.includes(b.width!) ? b.width! : fresh.width,
    ...(title ? { title } : {}), ...(hide.length ? { hide } : {}), ...(Object.keys(points).length ? { points } : {}), ...(who ? { who } : {}), ...(slot ? { slot } : {}),
    ...(fresh.table ? { table: b.table === 'setCall' ? 'setCall' as const : 'setPass' as const } : {}),
  }
}

// The library's templates read back.
export function readTemplates(v: unknown): ReportTemplate[] {
  if (!Array.isArray(v)) return []
  return v.flatMap(x => {
    const r = (x ?? {}) as Partial<ReportTemplate>
    if (!text(r.id, 40) || !Array.isArray(r.pages)) return []
    const pages = r.pages.slice(0, MAX_PAGES).map(p => (Array.isArray(p) ? p.map(readBlock).filter(b => b !== null) : []))
    return [{ id: r.id!, name: text(r.name, 80) ?? '', pages: pages.length ? pages : [[]] }]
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
