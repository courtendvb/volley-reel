import type { ParsedDVW } from './types'

// null selects all available matches; an explicit list is never widened, even when empty.
export function reportScope<T extends { id: string }>(available: T[], selected: string[] | null) {
  if (selected === null) return { matches: available, missing: [] as string[] }
  const ids = new Set(selected), present = new Set(available.map(m => m.id))
  return { matches: available.filter(m => ids.has(m.id)), missing: [...ids].filter(id => !present.has(id)) }
}

// Change detection, not a security hash. Include the effective scout data (including corrections),
// rather than the play fingerprints which deliberately survive scout corrections.
export function reportSourceRevision(d: ParsedDVW, codeTable?: unknown): string {
  const value = JSON.stringify([d, codeTable ?? null])
  let a = 0x811c9dc5, b = 0x9e3779b9
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x85ebca6b)
  }
  return `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`
}

export function changedReportSources(saved: Record<string, string> | undefined, current: Record<string, string>): string[] {
  return Object.keys(current).filter(id => !saved || saved[id] !== current[id])
}

export interface DrawnReport { source: string; html: string; over: number[]; failed: boolean }
// Never send raw, stale or overflowing custom HTML to the PDF printer.
export function readyReportPdf(source: string, layout: DrawnReport | null): boolean {
  return !!source && !!layout && layout.source === source && !!layout.html && !layout.failed && !layout.over.length
}
