import { describe, expect, it } from 'vitest'
import { bandHtml, readBands, SAME_LOGO, withBands } from './reportBands'
import { readSavedReports, readTemplates, type SavedReport } from './customReport'
import { recordVersion, versionPaper } from './reportEdits'

const A = 'data:image/png;base64,AAAA', B = 'data:image/webp;base64,BBBB'

describe('a report header and footer', () => {
  it('reads back what it knows and drops the rest and the usual', () => {
    expect(readBands({
      headerText: '春季リーグ\n2027', footerText: 3, numbered: 'yes',
      headerLook: { font: 'mincho', size: 18, bold: true, color: '#aabbcc', back: 'red', align: 'center', left: A, right: 'https://example.com/x.png', logo: 999 },
      footerLook: { size: 10, font: 'nope', bold: false, left: 'data:image/png;base64,A" onerror="x' },
    })).toEqual({ headerText: '春季リーグ\n2027', headerLook: { font: 'mincho', size: 18, color: '#AABBCC', align: 'center', left: A } })
    expect(readBands(null)).toEqual({})
  })

  it('keeps a header made before it had a look as it was', () => {
    const t = readTemplates([{ id: 't', name: 'x', pages: [[]], headerText: 'Team', numbered: true }])[0]
    expect(t).toMatchObject({ headerText: 'Team', numbered: true })
    expect(bandHtml(t, 'header')).toBe('<div class="paper-heading"><div class="band-side"></div><span>Team</span><div class="band-side"></div></div>')
    expect(bandHtml(t, 'footer')).toContain('data-page-number')
  })

  it('draws a logo alone, and nothing where there is nothing', () => {
    expect(bandHtml({}, 'header')).toBe('')
    expect(bandHtml({ headerLook: { size: 20 } }, 'header')).toBe('')
    expect(bandHtml({ headerLook: { right: A, logo: 20 } }, 'header')).toContain(`<img src="${A}" style="height: 20mm" alt="">`)
  })

  it('goes round every page of a sheet, and once round a report the printer cuts', () => {
    const page = (s: string) => `<div class="page">${s}<div>in</div></div>`
    const html = `<html><head><style>x</style></head><body>${page('one $& ')}${page('two')}</body></html>`
    const sheet = withBands(html, { headerText: '<Cup> $1', footerText: 'end' }, 'sheet')
    expect(sheet.match(/&lt;Cup&gt; \$1/g)).toHaveLength(2)
    expect(sheet.match(/<div>/g)?.length).toBe(2)
    expect(sheet.match(/<div/g)?.length).toBe(sheet.match(/<\/div>/g)?.length)
    expect(sheet).toContain('one $& <div>in</div></div></div><div class="paper-footer">')
    const flow = withBands(html, { footerText: 'end', numbered: true }, 'flow')
    expect(flow).toContain('<tfoot>')
    expect(flow).not.toContain('<thead>')
    expect(flow).not.toContain('data-page-number')
    expect(withBands(html, {}, 'sheet')).toBe(html)
    expect(withBands('', { headerText: 'x' }, 'flow')).toBe('')
  })

  it('keeps a logo once for the versions of a saved report that share it', () => {
    const at = (look: object, headerText: string) => ({ ...readTemplates([{ id: 'r', name: 'x', pages: [[]], headerText, headerLook: look }])[0] })
    let r = { id: 'r', name: 'x', savedAt: '', team: 'AAA', content: {}, matches: [], calls: ['', '', ''], roles: {}, view: { look: {}, attackView: 'coords', photos: true }, template: at({ left: A }, '1') } as SavedReport
    const put = (template: SavedReport['template']) => { r = { ...r, versions: recordVersion(r, { template, content: {} }), template } }
    put(at({ left: A }, '2')); put(at({ left: A, right: B }, '3')); put(at({ left: B }, '4'))
    expect(r.versions!.map(v => v.template!.headerLook)).toEqual([{ left: A, right: B }, { left: SAME_LOGO }, { left: SAME_LOGO }])
    const back = readSavedReports(JSON.parse(JSON.stringify([r])))![0]
    expect([0, 1, 2].map(i => versionPaper(back, i).template).map(t => [t.headerText, t.headerLook])).toEqual([['3', { left: A, right: B }], ['2', { left: A }], ['1', { left: A }]])
  })
})
