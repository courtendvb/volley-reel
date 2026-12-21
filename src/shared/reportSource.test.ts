import { describe, expect, it } from 'vitest'
import { changedReportSources, readyReportPdf, reportScope, reportSourceRevision } from './reportSource'
import type { ParsedDVW } from './types'

describe('report source selection', () => {
  const available = [{ id: 'a' }, { id: 'b' }]
  it('only selects all matches when the user chose all', () => {
    expect(reportScope(available, null)).toEqual({ matches: available, missing: [] })
    expect(reportScope(available, [])).toEqual({ matches: [], missing: [] })
  })
  it('never substitutes another match for a missing one', () => {
    expect(reportScope(available, ['gone'])).toEqual({ matches: [], missing: ['gone'] })
    expect(reportScope(available, ['b', 'gone', 'gone'])).toEqual({ matches: [{ id: 'b' }], missing: ['gone'] })
  })
  it('detects changes to effective scout data and the season, including old reports without a revision', () => {
    const d = { plays: [{ code: '*01A#', fingerprint: 'original' }] } as unknown as ParsedDVW
    const base = reportSourceRevision(d)
    expect(reportSourceRevision(JSON.parse(JSON.stringify(d)))).toBe(base)
    const edited = { ...d, plays: [{ ...d.plays[0], code: '*01A=' }] }
    const updated = reportSourceRevision(edited)
    expect(updated).not.toBe(base)
    expect(reportSourceRevision(d, { id: 'season' })).not.toBe(base)
    expect(changedReportSources({ a: base }, { a: base })).toEqual([])
    expect(changedReportSources({ a: base }, { a: updated, b: base })).toEqual(['a', 'b'])
    expect(changedReportSources(undefined, { a: base })).toEqual(['a'])
  })
})

describe('custom report PDF readiness', () => {
  const layout = { source: 'report a', html: 'paginated html', over: [], failed: false }
  it('requires the current successfully paginated report', () => {
    expect(readyReportPdf('report a', layout)).toBe(true)
    expect(readyReportPdf('report b', layout)).toBe(false)
    expect(readyReportPdf('report a', null)).toBe(false)
    expect(readyReportPdf('report a', { ...layout, over: [2] })).toBe(false)
    expect(readyReportPdf('report a', { ...layout, failed: true })).toBe(false)
    expect(readyReportPdf('report a', { ...layout, html: '' })).toBe(false)
  })
})
