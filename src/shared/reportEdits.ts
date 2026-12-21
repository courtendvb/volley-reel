import { newId, type Block, type ReportContent, type ReportTemplate } from './customReport'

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
