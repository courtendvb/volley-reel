// How the 資料を作る window was last left, kept on this PC: which sheet, how the attack sheet splits its charts and
// draws its courts, and how large the page shows. Anything unknown falls back to the usual.
import type { AttackSplit } from './attackScout'

export const SHEET_KINDS = ['serve', 'attack', 'setter', 'rotation', 'player', 'custom'] as const // which sheet
export type SheetKind = (typeof SHEET_KINDS)[number]
export const SHEET_ZOOMS = [1, 1.15, 1.3, 1.5, 1.75, 2]
export interface SheetView { kind: SheetKind; split: AttackSplit; attackView: 'coords' | 'fan'; zoom: number }
export const SHEET_VIEW: SheetView = { kind: 'serve', split: 'block', attackView: 'coords', zoom: 1.15 }

export function cleanSheetView(raw: unknown): SheetView {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const pick = <T,>(x: unknown, of: readonly T[], usual: T) => (of.includes(x as T) ? x as T : usual)
  return {
    kind: pick(v.kind, SHEET_KINDS, SHEET_VIEW.kind),
    split: pick(v.split, ['block', 'pass', 'code'] as const, SHEET_VIEW.split),
    attackView: pick(v.attackView, ['coords', 'fan'] as const, SHEET_VIEW.attackView),
    zoom: pick(v.zoom, SHEET_ZOOMS, SHEET_VIEW.zoom),
  }
}
