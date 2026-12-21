import { describe, expect, it } from 'vitest'
import { copyReportParts, copyReportTemplate, emptyReportHistory, moveReportPage, recordReportEdit, redoReportEdit, undoReportEdit, withoutReportParts, type ReportPaper } from './reportEdits'
import type { ReportTemplate } from './customReport'

const template: ReportTemplate = { id: 'form', name: 'Scouting', font: 'arial', head: '#112233', lineup: { setter: '#445566' }, pages: [[{ id: 'a', type: 'attack', width: 4, groups: { OH: { top: 2 } } }], [{ id: 'ab', type: 'board', width: 2 }]] }
const content = { a: 'photo', 'a:player:ink': 'drawing', 'a:off': 'p', 'a:style:player': 'bold', ab: 'court', 'other:ink': 'unrelated' }
const paper: ReportPaper = { template, content }

describe('report copies', () => {
  it('gives copied parts unique IDs and remaps all their content without touching unrelated data', () => {
    const ids = ['a', 'fresh']; const copy = copyReportParts([template.pages[0]], content, template.pages.flat(), () => ids.shift()!)
    expect(copy.pages[0][0].id).toBe('fresh')
    expect(copy.content).toEqual({ fresh: 'photo', 'fresh:player:ink': 'drawing', 'fresh:off': 'p', 'fresh:style:player': 'bold' })
    copy.pages[0][0].groups!.OH!.top = 5
    expect(template.pages[0][0].groups!.OH!.top).toBe(2)
    expect(content.a).toBe('photo')
  })
  it('copies the complete template style and current team content independently', () => {
    const ids = ['copy1', 'copy2']; const copy = copyReportTemplate(template, content, () => ids.shift()!)
    expect(copy.template).toMatchObject({ font: 'arial', head: '#112233', lineup: { setter: '#445566' } })
    expect(copy.template.pages.map(p => p.map(b => b.id))).toEqual([['copy1'], ['copy2']])
    expect(copy.content.copy2).toBe('court')
    expect(copy.content['other:ink']).toBeUndefined()
  })
  it('removes only the deleted part and keeps content with a similar ID', () => {
    expect(withoutReportParts(content, ['a'])).toEqual({ ab: 'court', 'other:ink': 'unrelated' })
  })
  it('moves pages without changing their identity or contents', () => {
    expect(moveReportPage(template, 0, 1).pages).toEqual([template.pages[1], template.pages[0]])
    expect(moveReportPage(template, 0, -1)).toBe(template)
  })
})

describe('report history', () => {
  it('undoes and redoes a deletion as one layout and content operation', () => {
    const after = { template: { ...template, pages: [[], template.pages[1]] }, content: withoutReportParts(content, ['a']) }
    const initial = recordReportEdit(emptyReportHistory(), paper, after)
    const undone = undoReportEdit(initial, after)!
    expect(undone.paper).toEqual(paper)
    expect(redoReportEdit(undone.history, paper)!.paper).toEqual(after)
    const edited = recordReportEdit(undone.history, paper, { ...paper, content: { ...content, a: 'new' } })
    expect(edited.future).toHaveLength(0)
  })
  it('ignores no-op edits and limits in-memory history', () => {
    let history = emptyReportHistory(); expect(recordReportEdit(history, paper, structuredClone(paper))).toBe(history)
    let current = paper
    for (let i = 0; i < 40; i++) {
      const next = { ...current, content: { ...content, a: String(i) } }
      history = recordReportEdit(history, current, next); current = next
    }
    expect(history.past).toHaveLength(30)
  })
})
