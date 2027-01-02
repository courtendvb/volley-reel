// A part may narrow the report's selected matches, never widen them. Relative filters belong to
// the reusable template; exact match IDs belong to the current opponent's written content.
import { TACTICS } from './reportTactics'
import type { Block, BlockType, ReportContent } from './customReport'
import { GRADES, rallyFacts, type Grade } from './analysis'
import type { ReportMatch } from './report'
import { dateOf } from './serveScoutHtml'
import { t } from './i18n'

// reception: the team's receptions so evaluated, any of them; none: every rally, received or not.
export interface PartScope { recent?: number; rotation?: number; reception?: Grade[] }
const MATCH_PARTS: BlockType[] = [...TACTICS, 'basic', 'lineup', 'playerSummary', 'reception', 'attackTable', 'serveTable', 'sets', 'rotationSets', 'rotationTable', 'recAttack', 'sideOut', 'trend', 'attackPie', 'attack', 'serve', 'attackCombos', 'insights', 'setPlaces', 'versus', 'pointShare', 'lateGame', 'playerCard']
// Full-score or consecutive-rally metrics must never consume a filtered rally sequence.
const RALLY_PARTS: BlockType[] = ['attackTable', 'attack', 'attackPie', 'attackCombos', 'recAttack', 'sets', 'rotationSets', 'setPlaces']
export const supportsPartScope = (type: BlockType) => MATCH_PARTS.includes(type)
export const supportsRallyScope = (type: BlockType) => RALLY_PARTS.includes(type)
// The late-game attacks can be narrowed to those made from a reception, whose score each play carries.
export const supportsReceptionScope = (type: BlockType) => supportsRallyScope(type) || type === 'clutchChoices'
export const partMatchKey = (id: string) => `${id}:matches`
export const RECENT_COUNTS = [1, 3, 5, 10] as const

export function readPartScope(value: unknown, type: BlockType): PartScope | undefined {
  if (!supportsPartScope(type) || !value || typeof value !== 'object') return undefined
  const s = value as PartScope, out: PartScope = {}
  if (RECENT_COUNTS.some(n => n === s.recent)) out.recent = s.recent
  if (supportsRallyScope(type)) {
    if (Number.isInteger(s.rotation) && s.rotation! >= 1 && s.rotation! <= 6) out.rotation = s.rotation
  }
  if (supportsReceptionScope(type)) {
    const asked: unknown[] = Array.isArray(s.reception) ? s.reception : [s.reception] // saved as a single one before several could be picked
    const reception = GRADES.filter(g => asked.includes(g))
    if (reception.length) out.reception = reception
  }
  return Object.keys(out).length ? out : undefined
}

export function exactPartMatches(content: ReportContent, id: string): string[] | undefined {
  const value = content[partMatchKey(id)]
  if (value === undefined) return undefined
  try {
    const ids: unknown = JSON.parse(value)
    return Array.isArray(ids) && ids.every(x => typeof x === 'string' && x.length > 0) ? [...new Set(ids)] : []
  } catch { return [] }
}

// label: for the editor, in the app's language. caption: for the sheet, whose words are English like its headings,
// and short enough to stand over a chart a quarter of the page wide.
export interface ResolvedPartScope { matches: ReportMatch[]; ids: string[]; label: string; caption: string; invalid: boolean; emptyRallies: boolean }
const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
function matchCaption(selected: ReportMatch[], exact: boolean, recent?: number): string[] {
  if (exact && selected.length === 1) return [selected[0].label]
  if (exact) {
    const days = selected.flatMap(m => (m.d.date ? [m.d.date] : [])), last = days[days.length - 1]
    return [counted(selected.length, 'match', 'matches') + (days.length ? ` (${days[0] === last ? dateOf(last) : `${dateOf(days[0])} – ${dateOf(last)}`})` : '')]
  }
  return recent ? [selected.length === 1 ? 'Last match' : `Last ${selected.length} matches`] : [] // else the report's own, in its header
}
export function resolvePartScope(b: Block, content: ReportContent, all: ReportMatch[]): ResolvedPartScope | undefined {
  if (!supportsPartScope(b.type)) return undefined
  const s = readPartScope(b.scope, b.type), exact = exactPartMatches(content, b.id)
  if (!s && exact === undefined) return undefined
  const ordered = [...all].sort((a, c) => (a.d.date ?? '').localeCompare(c.d.date ?? ''))
  let selected = ordered, missing = 0
  if (exact !== undefined) {
    selected = ordered.filter(m => m.id !== undefined && exact.includes(m.id))
    missing = exact.filter(id => !selected.some(m => m.id === id)).length
  } else if (s?.recent) selected = ordered.filter(m => !!m.d.date).slice(-s.recent)
  const ids = selected.flatMap(m => m.id ? [m.id] : [])
  const labels = [exact !== undefined ? t('指定: {0}試合', selected.length) : s?.recent ? t('直近{0}試合（対象: {1}試合）', s.recent, selected.length) : t('対象: {0}試合', selected.length)]
  if (missing) labels.push(t('対象外・未読込: {0}試合', missing))
  const caption = matchCaption(selected, exact !== undefined, s?.recent)
  let emptyRallies = false
  if (s?.rotation || s?.reception) {
    if (s.rotation) { labels.push(`P${s.rotation}`); caption.push(`P${s.rotation}`) }
    if (s.reception) { const passes = s.reception.join(' '); labels.push(t('レセプション {0}', passes)); caption.push(`${passes} pass`) }
    let count = 0
    selected = selected.map(m => {
      const kept = new Set(rallyFacts(m.d).filter(f => (!s.rotation || f.rot[m.side] === s.rotation) && (!s.reception || s.reception.some(g => g === f.rec[m.side]?.effect))).flatMap(f => f.plays.flatMap(p => p.rallyId === null ? [] : [p.rallyId])))
      const rallies = m.d.rallies.filter(r => kept.has(r.id))
      count += rallies.length
      return { ...m, d: { ...m.d, rallies, plays: m.d.plays.filter(p => p.rallyId !== null && kept.has(p.rallyId)) } }
    })
    labels.push(t('該当: {0}ラリー', count)); caption.push(counted(count, 'rally', 'rallies'))
    emptyRallies = count === 0
  }
  return { matches: selected, ids, label: labels.join(' / '), caption: caption.join(' · '), invalid: missing > 0 || selected.length === 0, emptyRallies }
}
