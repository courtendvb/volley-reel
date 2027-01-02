import { withoutSameLogos, withSameLogos } from './reportBands'
import { newId, VERSION_LIMIT, type Block, type ReportContent, type ReportTemplate, type SavedReport, type ReportVersion } from './customReport'

// Store inverse patches so an unchanged image is not repeated for every text edit.
export function recordVersion(report: SavedReport, next: ReportPaper, at = Date.now()): ReportVersion[] {
  const previous = Object.fromEntries(Object.entries(report.content).filter(([key, value]) => next.content[key] !== value))
  const added = Object.keys(next.content).filter(key => !Object.hasOwn(report.content, key))
  const template = report.template === next.template || JSON.stringify(report.template) === JSON.stringify(next.template) ? undefined : withoutSameLogos(report.template, next.template)
  if (!template && !added.length && !Object.keys(previous).length) return report.versions ?? []
  return [{ at, template, previous, added }, ...(report.versions ?? [])].slice(0, VERSION_LIMIT)
}

export function versionPaper(report: SavedReport, index: number): ReportPaper {
  let template = report.template
  const content = { ...report.content }
  for (const step of (report.versions ?? []).slice(0, index + 1)) {
    template = step.template ? withSameLogos(step.template, template) : template
    for (const key of step.added) delete content[key]
    for (const [key, value] of Object.entries(step.previous)) Object.defineProperty(content, key, { value, enumerable: true, configurable: true, writable: true })
  }
  return { template, content }
}

export interface ReportPaper { template: ReportTemplate; content: ReportContent }
export interface ReportHistory { past: ReportPaper[]; future: ReportPaper[] }
export const emptyReportHistory = (): ReportHistory => ({ past: [], future: [] })
const LIMIT = 30
// Snapshots are immutable; the strings containing pictures and ink are shared, not copied.
export function recordReportEdit(history: ReportHistory, before: ReportPaper, after: ReportPaper): ReportHistory {
  if (before.template === after.template && before.content === after.content) return history
  // Compare image strings directly rather than serializing multi-megabyte data URLs on each edit.
  const sameContent = before.content === after.content || (Object.keys(before.content).length === Object.keys(after.content).length && Object.entries(before.content).every(([key, value]) => after.content[key] === value))
  if (sameContent && (before.template === after.template || JSON.stringify(before.template) === JSON.stringify(after.template))) return history
  return { past: [...history.past.slice(1 - LIMIT), before], future: [] }
}
export function undoReportEdit(history: ReportHistory, current: ReportPaper) {
  const paper = history.past.at(-1)
  return paper ? { paper, history: { past: history.past.slice(0, -1), future: [current, ...history.future] } } : null
}
export function redoReportEdit(history: ReportHistory, current: ReportPaper) {
  const paper = history.future[0]
  return paper ? { paper, history: { past: [...history.past, current], future: history.future.slice(1) } } : null
}

const belongsTo = (key: string, id: string) => key === id || key.startsWith(`${id}:`)
export function withoutReportParts(content: ReportContent, ids: string[]): ReportContent {
  return Object.fromEntries(Object.entries(content).filter(([key]) => !ids.some(id => belongsTo(key, id))))
}

// A copied part needs its own ID, including every piece of content keyed by the old part:
// the comments, chart selections, handwriting, drawings, player picks and pictures.
export function copyReportParts(pages: Block[][], content: ReportContent, existing: Block[], id = newId): { pages: Block[][]; content: ReportContent } {
  const used = new Set(existing.map(b => b.id)), copies: [string, string][] = []
  const cloned = pages.map(page => page.map(b => {
    let next = id()
    while (used.has(next)) next = id()
    used.add(next); copies.push([b.id, next])
    return { ...structuredClone(b), id: next }
  }))
  const copied = Object.fromEntries(copies.flatMap(([old, fresh]) => Object.entries(content).filter(([key]) => belongsTo(key, old)).map(([key, value]) => [fresh + key.slice(old.length), value])))
  return { pages: cloned, content: copied }
}

export function copyReportTemplate(template: ReportTemplate, content: ReportContent, id = newId): ReportPaper {
  const copy = copyReportParts(template.pages, content, template.pages.flat(), id)
  return { template: { ...structuredClone(template), pages: copy.pages }, content: copy.content }
}

export function moveReportPage(template: ReportTemplate, from: number, to: number): ReportTemplate {
  if (from === to || from < 0 || to < 0 || from >= template.pages.length || to >= template.pages.length) return template
  const pages = [...template.pages], [page] = pages.splice(from, 1)
  pages.splice(to, 0, page)
  return { ...template, pages }
}

// A part taken to a slot of a page (its own or another): the slots are counted as they stand before
// the move, so slot n is in front of the page's n-th part. The same template comes back if nothing moves.
export function moveReportPart(template: ReportTemplate, id: string, page: number, slot: number): ReportTemplate {
  const from = template.pages.findIndex(p => p.some(b => b.id === id))
  if (from < 0 || !template.pages[page]) return template
  const i = template.pages[from].findIndex(b => b.id === id), part = template.pages[from][i]
  const at = Math.max(0, Math.min(slot, template.pages[page].length))
  if (page === from && (at === i || at === i + 1)) return template
  const pages = template.pages.map(p => p.filter(b => b.id !== id))
  pages[page].splice(page === from && at > i ? at - 1 : at, 0, part)
  return { ...template, pages }
}

export interface PartBox { left: number; right: number; top: number; bottom: number; full: boolean } // full: the part takes a whole row
// Where a part dropped at (x, y) goes among a page's parts: beside the nearest one, before or after it
// by its left and right halves, or by its upper and lower ones where it takes a whole row.
export function partDropAt(boxes: PartBox[], x: number, y: number): { at: number; after: boolean } | null {
  let best: { at: number; after: boolean } | null = null, least = Infinity
  boxes.forEach((b, at) => {
    const far = Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom))
    if (far < least) { least = far; best = { at, after: b.full ? y > (b.top + b.bottom) / 2 : x > (b.left + b.right) / 2 } }
  })
  return best
}
