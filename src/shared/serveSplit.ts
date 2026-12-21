// A custom report's serve part drawn as several charts a player: their serves shared out by kind or by
// where they were served from. Each chart names what it shows; nothing keeps two charts from sharing.
import { SERVE_KINDS, serveKindOf, serverOf, START_ZONES, startZoneOf, type Server } from './serveScout'
import type { Play } from './types'

export const SPLIT_BY = ['kind', 'zone'] as const
export type SplitBy = typeof SPLIT_BY[number]
export interface ServeSplit { by: SplitBy; charts: string[][] } // each chart's kinds (ServeKind) or start zones ('1')
export const MAX_CHARTS: Record<SplitBy, number> = { kind: SERVE_KINDS.length, zone: START_ZONES.length }
export const splitValues = (by: SplitBy): string[] => (by === 'kind' ? [...SERVE_KINDS] : START_ZONES.map(String))

// What the charts show until they are changed: between them, every serve once.
const START: Record<SplitBy, Record<number, string[][]>> = {
  kind: { 2: [['jump'], ['jumpFloat', 'standFloat']], 3: [['jump'], ['jumpFloat'], ['standFloat']] },
  zone: { 2: [['1', '9'], ['6', '7', '5']], 3: [['1', '9'], ['6'], ['7', '5']], 4: [['1'], ['9'], ['6'], ['7', '5']], 5: [['1'], ['9'], ['6'], ['7'], ['5']] },
}
export const startSplit = (by: SplitBy, n: number): ServeSplit => ({ by, charts: START[by][Math.min(Math.max(n, 2), MAX_CHARTS[by])] })

// The split with this many charts (one: none). Charts ticked by hand are kept, new ones come empty.
export function resizeSplit(split: ServeSplit | undefined, n: number): ServeSplit | undefined {
  if (n < 2) return undefined
  const by = split && n <= MAX_CHARTS[split.by] ? split.by : 'zone'
  if (!split || by !== split.by || JSON.stringify(split.charts) === JSON.stringify(START[by][split.charts.length])) return startSplit(by, n)
  return { by, charts: Array.from({ length: n }, (_, i) => split.charts[i] ?? []) }
}

export function readSplit(v: unknown): ServeSplit | undefined {
  const s = (v ?? {}) as Partial<ServeSplit>
  if (!SPLIT_BY.includes(s.by!) || !Array.isArray(s.charts) || s.charts.length < 2) return undefined
  return { by: s.by!, charts: s.charts.slice(0, MAX_CHARTS[s.by!]).map(c => (Array.isArray(c) ? splitValues(s.by!).filter(x => c.includes(x)) : [])) }
}

const valueOf = (by: SplitBy, p: Play): string | null => (by === 'kind' ? serveKindOf(p.code) : startZoneOf(p)?.toString() ?? null)
export const splitServer = (s: Server, by: SplitBy, chart: string[]): Server => serverOf(s, p => chart.includes(valueOf(by, p) ?? ''))
// How many of the player's serves no chart shows.
export const unsplit = (s: Server, { by, charts }: ServeSplit): number => s.serves.filter(x => !charts.some(c => c.includes(valueOf(by, x.play) ?? ''))).length

const KIND_LABELS: Record<string, string> = { jump: 'Jump', jumpFloat: 'Jump float', standFloat: 'Standing float' }
// A chart's heading on the sheet.
export function splitLabel(by: SplitBy, chart: string[]): string {
  if (!chart.length) return '–'
  if (by === 'zone') return `From Zone${chart.join(', ')}`
  return chart.length > 1 && !chart.includes('jump') ? 'Float' : chart.map(k => KIND_LABELS[k]).join(' · ')
}
