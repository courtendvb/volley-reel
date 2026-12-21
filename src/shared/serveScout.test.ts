import { describe, expect, it } from 'vitest'
import { cardNotes, eff, serveLine, serveScout, serveTypeOf, sheetPages, type Server, type ServeLine } from './serveScout'
import { cones, court, courses, serveScoutHtml } from './serveScoutHtml'
import type { ParsedDVW, Play } from './types'

// The away team (IRI) serves: jersey, type (Q jump, M and H float), effect, where it landed.
const serve = (jersey: number, type: string, effect: string, endZone: number | null, extra: Partial<Play> = {}): Partial<Play> =>
  ({ side: 'a', skill: 'S', jersey, playerKey: `IRI${jersey}`, effect, endZone, endSub: null, startZone: 1, code: `a${String(jersey).padStart(2, '0')}S${type}${effect}`, ...extra })
const match = (plays: Partial<Play>[], date = '2026-10-02') => ({
  date, teams: [{ code: 'jpn', name: 'Japan' }, { code: 'iri', name: 'Iran' }],
  players: {
    a11: { key: 'IRI11', side: 'a', jersey: 11, firstName: 'Ilshan', lastName: 'Davoodipour', role: 'S' },
    a5: { key: 'IRI5', side: 'a', jersey: 5, firstName: 'Mobin', lastName: 'Nasri', role: 'OH' },
    a20: { key: 'IRI20', side: 'a', jersey: 20, firstName: 'Yousef', lastName: 'Kazemi', role: 'MB' },
    a2: { key: 'IRI2', side: 'a', jersey: 2, firstName: 'L', lastName: 'Libero', role: 'L' },
  },
  plays: plays.map((p, i) => ({ id: i, rallyId: i, setNum: 1, ...p })),
}) as unknown as ParsedDVW

describe('serve scouting sheet', () => {
  const d1 = match([
    serve(11, 'Q', '#', 6), serve(11, 'Q', '=', null), serve(11, 'Q', '-', 1), serve(11, 'M', '+', 3),
    serve(5, 'Q', '/', 5), serve(5, 'Q', '!', 4),
    serve(20, 'M', '-', 6),
    { side: '*', skill: 'S', jersey: 9, playerKey: 'JPN9', effect: '#', code: '*09SQ#' }, // the other team's
  ])
  const d2 = match([serve(11, 'Q', '-', 2), serve(5, 'Q', '=', null)], '2026-09-28')
  const r = serveScout([d1, d2], 'IRI')!
  it("counts each of the team's servers over the matches", () => {
    expect(r.matches).toBe(2)
    expect(r.dates).toEqual(['2026-09-28', '2026-10-02'])
    expect(r.total).toMatchObject({ n: 9, err: 2, ace: 1, pos: 2 })
    const s11 = r.servers.find(s => s.jersey === 11)!
    expect(s11).toMatchObject({ name: 'Ilshan Davoodipour', role: 'S', counts: { n: 5, err: 1, ace: 1, pos: 1 }, types: { jump: 4, float: 1 } })
    expect(s11.courses).toEqual({ 2: 1, 1: 1, 4: 2 }) // 6 → Zone6, 1 → Zone1, 3 and 2 → short
    expect(s11.lines).toHaveLength(4) // the error has no line
    expect(eff(s11.counts)).toBeCloseTo((1 + 1 - 1) / 5)
    expect(serveScout([d1], 'XXX')).toBeNull()
  })
  it('takes the project\'s positions over the roster\'s', () => {
    const jerseys = (pages: (Server | null)[][][]) => pages.map(p => p.map(row => row.map(s => s?.jersey ?? null)))
    expect(jerseys(sheetPages(r.servers))).toEqual([[[11, null, null, null], [5, null, null, null], [20, null, null, null]]])
    const moved = serveScout([d1], 'iri', { IRI20: 'OP' })!
    expect(jerseys(sheetPages(moved.servers))).toEqual([[[11, null, 20, null], [5, null, null, null], [null, null, null, null]]])
  })
  it('fills the first page by position, the busier of the fourth middle and the fifth outside last; the rest on the next page', () => {
    let k = 0
    const sv = (role: Server['role'], n: number): Server => ({ key: `k${k}`, jersey: k++, name: '', role, player: null, counts: { n, err: 0, ace: 0, pos: 0, idx: 0, brk: 0 }, types: {}, courses: {}, lines: [], serves: [] })
    const list = [sv('S', 50), sv('S', 10), sv('S', 3), sv('OP', 40), sv('OP', 5), sv('OH', 60), sv('OH', 55), sv('OH', 30), sv('OH', 20), sv('OH', 12),
      sv('MB', 45), sv('MB', 40), sv('MB', 35), sv('MB', 8), sv(null, 4)]
    const pages = sheetPages(list), n = (p: (Server | null)[][]) => p.map(row => row.map(s => (s ? `${s.role}${s.counts.n}` : null)))
    expect(n(pages[0])).toEqual([['S50', 'S10', 'OP40', 'OP5'], ['OH60', 'OH55', 'OH30', 'OH20'], ['MB45', 'MB40', 'MB35', 'OH12']])
    expect(n(pages[1])).toEqual([['S3', 'MB8', 'null4']])
    expect(n(sheetPages(list.map(s => (s.counts.n === 8 ? { ...s, counts: { ...s.counts, n: 15 } } : s)))[0])[2][3]).toBe('MB15')
  })
  it('puts players with no position in the empty places of the first page, most serves first', () => {
    let k = 0
    const sv = (role: Server['role'], n: number): Server => ({ key: `k${k}`, jersey: k++, name: '', role, player: null, counts: { n, err: 0, ace: 0, pos: 0, idx: 0, brk: 0 }, types: {}, courses: {}, lines: [], serves: [] })
    const pages = sheetPages([sv(null, 3), sv(null, 9), sv('OP', 5), sv(null, 6)])
    expect(pages).toHaveLength(1)
    expect(pages[0].flat().map(s => s?.counts.n ?? null)).toEqual([9, 6, 5, 3, null, null, null, null, null, null, null, null])
  })
  it('puts a cone over where most of a kind of serve went', () => {
    const l = (x: number, type: ServeLine['type'] = 'jump', short = false): ServeLine => ({ from: 0.5, fromDepth: 1.1, x, depth: short ? 0.2 : 0.8, type, ace: false, short })
    const c = cones([l(0.1), l(0.3), l(0.5), l(0.7), l(0.9), l(0.5, 'float')])
    expect(c.map(x => x.type)).toEqual(['jump']) // one float: no cone
    expect(c[0].points.length).toBeGreaterThanOrEqual(3)
    // Short serves are left out: the cone reaches no nearer the net than the deep ones, and short ones alone make none.
    const withShort = cones([l(0.1), l(0.3), l(0.5), l(0.7), l(0.9), l(0.5, 'jump', true), l(0.4, 'jump', true)])
    expect(Math.min(...withShort[0].points.slice(1).map(p => p[1]))).toBeCloseTo(Math.min(...c[0].points.slice(1).map(p => p[1])))
    expect(withShort[0].points).toEqual(c[0].points)
    expect(cones([l(0.2, 'jump', true), l(0.5, 'jump', true), l(0.8, 'jump', true)])).toEqual([])
    // A triangle: the server, and the two outermost (kept) landings pushed out to the farthest one; none at all on request.
    const tri = cones([l(0.1), l(0.3), l(0.5), l(0.7), l(0.9)], 'triangle')
    expect(tri).toHaveLength(1)
    expect(tri[0].points).toHaveLength(3)
    expect(cones([l(0.1), l(0.3), l(0.5), l(0.7), l(0.9)], 'none')).toEqual([])
  })
  it('splits landings into the courses they bunch along', () => {
    const id = (a: number) => a
    // Two bunches far apart: two courses; one spread bunch: one; a stray landing makes none of its own.
    expect(courses([-0.8, -0.75, -0.7, -0.72, 0.5, 0.55, 0.6, 0.52], id).map(g => g.length)).toEqual([4, 4])
    expect(courses([-0.2, -0.1, 0, 0.1, 0.2, 0.05], id)).toHaveLength(1)
    expect(courses([-0.8, -0.75, -0.7, -0.72, -0.78, 0.6], id).map(g => g.length)).toEqual([5])
    // As cones: one for each course when asked for, one over them all otherwise.
    const l = (x: number, depth: number): ServeLine => ({ from: 0.5, fromDepth: -0.1, x, depth, type: 'jump', ace: false, short: false })
    const two = [l(0.05, 0.9), l(0.08, 0.85), l(0.1, 0.95), l(0.06, 0.8), l(0.95, 0.5), l(0.9, 0.45), l(0.92, 0.55), l(0.97, 0.5)]
    expect(cones(two, 'polygon', undefined, true)).toHaveLength(2)
    expect(cones(two)).toHaveLength(1)
  })
  it('leaves out of the court what the look turns off', () => {
    const lines: ServeLine[] = [0.2, 0.4, 0.6, 0.8].map(x => ({ from: 0.5, fromDepth: 1.1, x, depth: 0.8, type: 'jump', ace: false, short: false }))
    const all = court(lines, 'x'), only = court(lines, 'x', { grid: false, lines: false, dots: false, cone: 'polygon', heat: false })
    expect(all.match(/<circle/g)).toHaveLength(4)
    expect(only).not.toContain('<circle')
    expect(only.match(/<polygon/g)!.length).toBe(all.match(/<polygon/g)!.length) // the cone stays
    expect(only.match(/<line/g)!.length).toBe(3) // the net and both attack lines, which always stay
  })
  it('reads the serve type: Q jump, M (SM) and H (SH, standing) float', () => {
    expect(['a09SQ-', 'a09SM-', 'a09SH-', 'a09ST-'].map(serveTypeOf)).toEqual(['jump', 'float', 'float', null])
  })
  it('turns the scout\'s clicks to the receivers\' view, else places a serve by its zone', () => {
    const clicked = serveLine({ ...serve(11, 'Q', '-', 1), endClick: { u: 0.8, v: 0.9 }, startClick: { u: 0.85, v: -0.05 } } as Play)!
    expect(clicked.x).toBeCloseTo(0.2); expect(clicked.depth).toBeCloseTo(0.8); expect(clicked.from).toBeCloseTo(0.15)
    const zoned = serveLine({ ...serve(11, 'Q', '-', 5), id: 3 } as Play)!
    expect(zoned.x).toBeLessThan(0.35); expect(zoned.depth).toBeGreaterThan(0.65) // zone 5: the receivers' left, deep
    expect(serveLine({ ...serve(11, 'Q', '=', 5), id: 4 } as Play)).toBeNull()
  })
  it('writes notes like the hand-made sheets', () => {
    const s11 = r.servers.find(s => s.jersey === 11)!
    expect(cardNotes(s11)).toEqual({ types: [{ type: 'jump', share: 0.8 }, { type: 'float', share: 0.2 }], main: null, short: 'many', one: false })
    const s20 = r.servers.find(s => s.jersey === 20)!
    expect(cardNotes(s20).one).toBe(true)
  })
  it('draws a card per server on A4 portrait pages', () => {
    const html = serveScoutHtml(r)
    expect(html).toContain('size: A4 portrait')
    expect(html).toContain('<div class="logo"></div>') // the logo's place, empty
    expect(serveScoutHtml(r, {}, 'data:image/png;base64,AAAA')).toContain('<div class="logo"><img src="data:image/png;base64,AAAA"')
    expect(html.match(/class="page"/g)).toHaveLength(1)
    expect(html.match(/class="card"/g)).toHaveLength(3)
    expect(html).toContain('Iran')
    expect(html).toContain('Jump (80%)')
    expect(html).not.toContain('Libero')
  })
})

describe('serve scouting as Excel', () => {
  it('writes a workbook with the cards, their pictures and a table', async () => {
    const { unzipSync, strFromU8 } = await import('fflate')
    const { serveScoutXlsx } = await import('./serveScoutXlsx')
    const plays = [serve(11, 'Q', '#', 6), serve(11, 'H', '=', null), serve(5, 'Q', '-', 1)]
    const r = serveScout([match(plays)], 'IRI')!
    const png = { data: new Uint8Array([137, 80, 78, 71]), type: 'png' as const, width: 600, height: 366 }
    const jpg = { data: new Uint8Array([255, 216, 255]), type: 'jpeg' as const, width: 120, height: 160 }
    const files = unzipSync(serveScoutXlsx(r, { IRI11: png, IRI5: png }, { IRI11: jpg }))
    expect(Object.keys(files).sort()).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/drawings/drawing1.xml', 'xl/media/image1.jpeg', 'xl/media/image2.png', 'xl/media/image3.png']))
    expect(Object.keys(files).filter(f => f.startsWith('xl/media/'))).toHaveLength(3)
    // Every picture is tied to cells at both corners, and none runs past its card's five columns (a
    // card starts every sixth column) or below the sheet's top rows for the logo.
    const drawing = strFromU8(files['xl/drawings/drawing1.xml'])
    expect(drawing).not.toContain('oneCellAnchor')
    for (const m of drawing.matchAll(/<xdr:from><xdr:col>(\d+)<\/xdr:col>.*?<xdr:to><xdr:col>(\d+)<\/xdr:col><xdr:colOff>(\d+)</g)) {
      const from = Number(m[1]), to = Number(m[2]), card = Math.floor(from / 6)
      expect(to < card * 6 + 5 || (to === card * 6 + 5 && m[3] === '0')).toBe(true)
    }
    // A logo goes in at the top left.
    const withLogo = unzipSync(serveScoutXlsx(r, {}, {}, { ...png, width: 200, height: 200 }))
    expect(strFromU8(withLogo['xl/drawings/drawing1.xml'])).toMatch(/<xdr:from><xdr:col>[01]<\/xdr:col>.*?<xdr:row>0<\/xdr:row>/)
    const s1 = strFromU8(files['xl/worksheets/sheet1.xml']), s2 = strFromU8(files['xl/worksheets/sheet2.xml'])
    expect(s1).toContain('Ilshan Davoodipour')
    expect(s1).toContain('<drawing r:id="rId1"/>')
    expect(s2).toContain('Mobin Nasri')
    expect(strFromU8(files['xl/workbook.xml'])).toContain('name="Serve scouting"')
    // Every cell's style is one the style sheet has.
    const xfs = (strFromU8(files['xl/styles.xml']).match(/<xf numFmtId/g) ?? []).length - 1 // less the cellStyleXfs one
    for (const m of (s1 + s2).matchAll(/ s="(\d+)"/g)) expect(Number(m[1])).toBeLessThan(xfs)
  })
})

describe('Excel shapes', () => {
  it('writes a see-through freeform that sits over its cells', async () => {
    const { unzipSync, strFromU8 } = await import('fflate')
    const { sheet, xlsx } = await import('./xlsx')
    const sh = sheet('S')
    sh.shapes.push({ name: 'Cone 6 Jump', col: 0, row: 1, x: 10, y: 5, w: 40, h: 30, points: [[0, 0], [40, 10], [20, 30]], fill: '#DC2626', fillAlpha: 0.16, line: '#DC2626', lineAlpha: 0.35 })
    const files = unzipSync(xlsx([sh]))
    const d = strFromU8(files['xl/drawings/drawing1.xml'])
    expect(d).toContain('name="Cone 6 Jump"')
    expect(d).toContain('<a:custGeom>')
    expect(d).toContain('<a:alpha val="16000"/>')
    expect(d.match(/<a:lnTo>/g)).toHaveLength(2)
    expect(files['xl/drawings/_rels/drawing1.xml.rels']).toBeUndefined() // no pictures: nothing to link
    expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toContain('<drawing r:id="rId1"/>')
  })
})

describe('heat map', () => {
  it('is densest where most balls landed, and drawn only when asked', async () => {
    const { heatCells, court } = await import('./serveScoutHtml')
    const l = (x: number, depth: number): ServeLine => ({ from: 0.5, fromDepth: 1.1, x, depth, type: 'jump', ace: false, short: false })
    const cells = heatCells([l(0.2, 0.8), l(0.22, 0.82), l(0.8, 0.3)])
    const top = cells.reduce((a, c) => (c.v > a.v ? c : a))
    expect(top.v).toBe(1)
    expect(top.x).toBeLessThan(0.35); expect(top.d).toBeGreaterThan(0.65)
    const lines = [l(0.2, 0.8), l(0.5, 0.5)]
    const plain = court(lines, 'x'), heat = court(lines, 'x', { grid: true, lines: true, dots: true, cone: 'none', heat: true })
    expect(heat.match(/<polygon/g)!.length).toBeGreaterThan(plain.match(/<polygon/g)!.length)
  })
})

describe('serve index', () => {
  it('is on the sheet only when asked for', () => {
    const r = { code: 'X', name: 'X', matches: 1, dates: [], total: { n: 0, err: 0, ace: 0, pos: 0, idx: 0, brk: 0 }, servers: [] }
    expect(serveScoutHtml(r)).not.toMatch(/Idx|serve index/)
    expect(serveScoutHtml(r, {}, undefined, undefined, true)).toContain('<th>Idx</th>')
  })
})
