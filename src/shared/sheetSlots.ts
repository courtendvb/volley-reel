// What the player sheet (playerSheet.ts) puts where: one layout per position, eight charts (four
// across, two rows) and two tables under them. Kept in the project (ProjectSettings.sheetLayouts).
// Pure: no files, no DOM.
import { ROLES } from './roles'
import type { PlayerRole } from './types'

export type Position = PlayerRole | 'other' // 'other': no position known
export const POSITIONS: Position[] = [...ROLES, 'other']

// The attack charts by kind (attackScout.ts ATTACK_KINDS), in the menu's order.
export const ATTACK_SLOTS = ['z4r', 'z4m', 'z4t', 'z4h', 'z4op', 'z4s', 'pipe', 'z2r', 'z2m', 'z2t', 'z2h', 'z2', 'z9r', 'z9m', 'z9t', 'z1', 'z1h', 'ownrec']
export const TOP_SLOTS = ['top1', 'top2', 'top3', 'top4'] // the player's most-hit combinations, the most first
// A chart's place: 'empty' (room for notes), 'serve', one of ATTACK_SLOTS or TOP_SLOTS, or 'code:X5'.
export type ChartSlot = string
export const CODE_SLOT = 'code:'
export const TABLE_SLOTS = ['none', 'setPass', 'setCall'] as const
export type TableSlot = typeof TABLE_SLOTS[number]

export const CHARTS = 8, TABLES = 2
export interface SheetLayout { charts: ChartSlot[]; tables: TableSlot[] }
export type SheetLayouts = Partial<Record<Position, SheetLayout>> // only those changed by hand

export const isAttackSlot = (s: ChartSlot) => ATTACK_SLOTS.includes(s) || TOP_SLOTS.includes(s) || s.startsWith(CODE_SLOT)
const isChartSlot = (s: unknown): s is ChartSlot => typeof s === 'string' && (s === 'empty' || s === 'serve' || (isAttackSlot(s) && s.length > (s.startsWith(CODE_SLOT) ? CODE_SLOT.length : 0)))

const layout = (charts: ChartSlot[], tables: TableSlot[] = []): SheetLayout => ({
  charts: Array.from({ length: CHARTS }, (_, i) => charts[i] ?? 'empty'),
  tables: Array.from({ length: TABLES }, (_, i) => tables[i] ?? 'none'),
})
const MOST_HIT = layout(['serve', 'top1', 'top2', 'top3'])
export const DEFAULT_LAYOUTS: Record<Position, SheetLayout> = {
  OH: layout(['serve', 'z4r', 'z4m', 'z4t', 'z4h', 'pipe', 'ownrec']),
  OP: layout(['serve', 'z2r', 'z2m', 'z2t', 'z2h', 'z1', 'z1h']),
  MB: MOST_HIT,
  S: layout(['serve'], ['setPass', 'setCall']),
  L: layout([]),
  other: MOST_HIT,
}

// A project's layouts read back from project.json: known positions and places only.
export function readLayouts(v: unknown): SheetLayouts | undefined {
  if (!v || typeof v !== 'object') return undefined
  const out: SheetLayouts = {}
  for (const pos of POSITIONS) {
    const l = (v as Record<string, Partial<SheetLayout> | undefined>)[pos]
    if (!l || !Array.isArray(l.charts)) continue
    const tables: unknown[] = Array.isArray(l.tables) ? l.tables : []
    out[pos] = layout(l.charts.slice(0, CHARTS).map(s => (isChartSlot(s) ? s : 'empty')), tables.slice(0, TABLES).map(s => (TABLE_SLOTS.includes(s as TableSlot) ? s as TableSlot : 'none')))
  }
  return Object.keys(out).length ? out : undefined
}
