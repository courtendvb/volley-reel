// A season's colours (設定 → シーズン, kept with its code table): by the attacker a set is for, and the
// lines' and points' by evaluation, on the direction charts and the serve and attack sheets; an attack
// code's own colour is in its row. Only what is set is kept: everything else keeps each drawing's usual colour. The drawings ask here, as they do
// for the charts' colours (chart.ts), after setSeason has handed them the project's season. Pure.
import { cleanLineColors, POINT_SCALE, type ChartLineColors } from './chart'
import type { AttackCodeRow } from './codeTable'

export type TargetKey = 'F' | 'C' | 'B' | 'P' | 'S'
export const TARGETS: TargetKey[] = ['F', 'C', 'B', 'P', 'S']
// A set's place (setChart.ts and the rest) is the attacker it was for.
const PLACE_TARGET = { left: 'F', middle: 'C', right: 'B', pipe: 'P', dump: 'S' } as const
export type SeasonPlace = keyof typeof PLACE_TARGET

export interface SeasonColors {
  targets?: Partial<Record<TargetKey, string>>
  lines?: ChartLineColors
  points?: ChartLineColors
  pointScale?: number // the charts' point size; missing: the project's
}

export const isColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9A-F]{6}$/i.test(c)

export function cleanSeasonColors(v: unknown): SeasonColors | undefined {
  if (!v || typeof v !== 'object') return undefined
  const x = v as Record<string, unknown>
  const pick = <K extends string>(part: unknown, keys: readonly K[]) => {
    const got = keys.flatMap(k => { const c = (part as Record<string, unknown> | undefined)?.[k]; return isColor(c) ? [[k, c] as const] : [] })
    return got.length ? Object.fromEntries(got) as Partial<Record<K, string>> : undefined
  }
  const out: SeasonColors = {
    targets: pick(x.targets, TARGETS),
    lines: cleanLineColors(x.lines), points: cleanLineColors(x.points),
    pointScale: typeof x.pointScale === 'number' && x.pointScale >= POINT_SCALE.min && x.pointScale <= POINT_SCALE.max ? x.pointScale : undefined,
  }
  for (const k of Object.keys(out) as (keyof SeasonColors)[]) if (out[k] === undefined) delete out[k]
  return Object.keys(out).length ? out : undefined
}

let colors: SeasonColors = {}
let codes: Record<string, string> = {}
export function setSeason(season: { colors?: SeasonColors; attacks: Pick<AttackCodeRow, 'code' | 'color'>[] } | undefined): void {
  colors = season?.colors ?? {}
  codes = Object.fromEntries((season?.attacks ?? []).filter(a => a.code && a.color).map(a => [a.code.toUpperCase(), a.color!]))
}

// The season's colour where one is set, else the drawing's own.
export const placeColor = (place: SeasonPlace, usual: string) => colors.targets?.[PLACE_TARGET[place]] ?? usual
export const hasPlaceColor = (place: SeasonPlace) => !!colors.targets?.[PLACE_TARGET[place]]
// A sheet's line or point by its evaluation, where the season says.
export const lineOn = (skill: 'A' | 'S', effect: string): string | undefined => colors.lines?.[skill]?.[effect]
export const pointOn = (skill: 'A' | 'S', effect: string): string | undefined => colors.points?.[skill]?.[effect]
// The two as a sheet's line carries them (nothing where the season says nothing).
export function seasonMarks(skill: 'A' | 'S', effect: string): { color?: string; dot?: string } {
  const color = lineOn(skill, effect), dot = pointOn(skill, effect)
  return { ...(color ? { color } : {}), ...(dot ? { dot } : {}) }
}
// ---- colours that read against each other ------------------------------------------------------
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
// The words on a colour: white, or dark where the colour is too light for white.
export const inkOn = (fill: string) => (contrast(fill, '#FFFFFF') >= contrast(fill, '#0F172A') ? '#FFFFFF' : '#0F172A')
// A colour as words or thin marks on `bg`: darkened until it reads (a pale season colour on white paper).
export function readableOn(color: string, bg = '#FFFFFF', least = 3): string {
  let c = color
  for (let i = 0; i < 10 && contrast(c, bg) < least; i++) c = '#' + rgb(c).map(v => Math.round(v * 0.85).toString(16).padStart(2, '0')).join('')
  return c.toUpperCase()
}
// Two colours too near to tell apart (a mark over its own colour, a frame beside the words).
export const alike = (a: string, b: string) => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 90 }
// `mark` over `under`, or `other` where the two are alike.
export const apartFrom = (mark: string, under: string, other: string) => (alike(mark, under) ? other : mark)
export const codeColor = (code: string): string | undefined => codes[code.toUpperCase()]

// The season's chart colours over the project's, evaluation by evaluation.
export function overChart(project: ChartLineColors | undefined, part: 'lines' | 'points'): ChartLineColors | undefined {
  const own = colors[part]
  if (!own) return project
  return { A: { ...project?.A, ...own.A }, S: { ...project?.S, ...own.S } }
}
// The season's chart colours after an edit in the settings: only the evaluations changed there go in (or
// out), so that the project's own colours shown beside them do not come along.
export function changedColors(season: ChartLineColors | undefined, before: ChartLineColors, after: ChartLineColors): ChartLineColors | undefined {
  const out: ChartLineColors = { A: { ...season?.A }, S: { ...season?.S } }
  for (const skill of ['A', 'S'] as const) {
    for (const e of new Set([...Object.keys(before[skill] ?? {}), ...Object.keys(after[skill] ?? {})])) {
      const now = after[skill]?.[e]
      if (now === before[skill]?.[e]) continue
      if (now) out[skill]![e] = now
      else delete out[skill]![e]
    }
  }
  return cleanLineColors(out)
}
