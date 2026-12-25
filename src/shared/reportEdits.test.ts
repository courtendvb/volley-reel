import { describe, expect, it } from 'vitest'
import { copyReportParts, copyReportTemplate, emptyReportHistory, moveReportPage, moveReportPart, partDropAt, recordReportEdit, redoReportEdit, undoReportEdit, withoutReportParts, type ReportPaper } from './reportEdits'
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

describe('a part dragged on the page map', () => {
  const form: ReportTemplate = { id: 'form', name: 'Form', pages: [['a', 'b', 'c'], ['d'], []].map(p => p.map(id => ({ id, type: 'text' as const, width: 2 as const }))) }
  const ids = (x: ReportTemplate) => x.pages.map(p => p.map(b => b.id).join(''))
  it('goes to the slot it is dropped at, forwards and backwards', () => {
    expect(ids(moveReportPart(form, 'a', 0, 2))).toEqual(['bac', 'd', ''])
    expect(ids(moveReportPart(form, 'a', 0, 3))).toEqual(['bca', 'd', ''])
    expect(ids(moveReportPart(form, 'c', 0, 0))).toEqual(['cab', 'd', ''])
  })
  it('goes to another page, an empty one too', () => {
    expect(ids(moveReportPart(form, 'b', 1, 0))).toEqual(['ac', 'bd', ''])
    expect(ids(moveReportPart(form, 'd', 2, 0))).toEqual(['abc', '', 'd'])
    expect(ids(form)).toEqual(['abc', 'd', ''])
  })
  it('leaves the form alone when dropped where it was, or when it is not there', () => {
    expect(moveReportPart(form, 'b', 0, 1)).toBe(form)
    expect(moveReportPart(form, 'b', 0, 2)).toBe(form)
    expect(moveReportPart(form, 'x', 0, 0)).toBe(form)
    expect(moveReportPart(form, 'a', 9, 0)).toBe(form)
  })
  it('finds the place from the nearest part', () => {
    const boxes = [{ left: 0, right: 48, top: 0, bottom: 20, full: false }, { left: 52, right: 100, top: 0, bottom: 20, full: false }, { left: 0, right: 100, top: 24, bottom: 44, full: true }]
    expect(partDropAt(boxes, 10, 10)).toEqual({ at: 0, after: false })
    expect(partDropAt(boxes, 90, 10)).toEqual({ at: 1, after: true })
    expect(partDropAt(boxes, 90, 28)).toEqual({ at: 2, after: false })
    expect(partDropAt(boxes, 10, 60)).toEqual({ at: 2, after: true })
    expect(partDropAt([], 10, 10)).toBeNull()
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
