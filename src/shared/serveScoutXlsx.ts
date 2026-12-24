// The serve scouting sheet (serveScout.ts) as an Excel file: the first sheet laid out like the pages
// (A4 portrait, four cards to a row and three rows to a page (sheetPages), a page break between pages, each with the player's photo, numbers, their serves' court as a picture, the
// kinds of serve, courses and lines for notes), so the staff can carry on editing it; the second the
// same numbers as a table. Pure: the courts and photos come in as pictures already drawn.
import { aceHot, cardNotes, COURSE_NAMES, COURSES, PER_ROW, sheetPages, SERVE_TYPES, TYPE_NAMES, type Server, type ServeScout } from './serveScout'
import { cones, COURT_SHAPE, courtView, serveSheetShape, TYPE_COLOR, type ConeShape, type CourtShape, type TypeColors } from './serveScoutHtml'
import { colPx, put, rowPx, sheet, xlsx, type CellStyle, type Sheet } from './xlsx'
import type { PlayerRole } from './types'

export interface Pic { data: Uint8Array; type: 'png' | 'jpeg'; width: number; height: number }
const ROLE_FILL: Record<PlayerRole, string> = { OP: '#DC2626', MB: '#16A34A', OH: '#2563EB', S: '#FACC15', L: '#64748B' }
const LINE = '#CBD5E1', INK = '#0F172A', MUTED = '#64748B'
const share = (n: number, of: number) => (of ? n / of : '–')
const dateOf = (d: string) => d.split('-').reverse().join('/')

const COLS = 5, COL_W = 6.5, GAP_W = 1.5 // a card's columns and their width; the gap between cards
const ROW_PT = 15, HEAD = 3, TYPE_ROWS = 2
// The court's rows and the rows for notes: the flat court is taller, for fewer notes.
const rowsOf = (g: CourtShape) => (g.persp === 0 ? { court: 14, notes: 1 } : { court: 8, notes: 4 })
const blockOf = (g: CourtShape) => HEAD + rowsOf(g).court + TYPE_ROWS + 2 + rowsOf(g).notes // a card's rows
const TOP = 4 // a page's rows above the cards

function card(sh: Sheet, s: Server, row: number, col: number, court?: Pic, photo?: Pic, cone: ConeShape = 'polygon', shape: CourtShape = COURT_SHAPE, withIdx = false, TC: TypeColors = TYPE_COLOR): void {
  const { court: COURT_ROWS, notes: NOTE_ROWS } = rowsOf(shape)
  const c = s.counts, notes = cardNotes(s), pct: CellStyle = { percent: true, align: 'center', bold: true, size: 11 }
  // The photo in the first column, beside the name and the numbers.
  put(sh, row, col, '', {}, [HEAD, 1])
  const cardW = colPx(COL_W) * COLS
  if (photo) {
    const k = Math.min((colPx(COL_W) - 4) / photo.width, (rowPx(ROW_PT) * HEAD - 4) / photo.height)
    sh.pictures.push({ data: photo.data, type: photo.type, col, row, x: 2, y: 2, w: photo.width * k, h: photo.height * k })
  }
  // The position and the number, then the name, over Idx, BP%, S= and Ace (the four columns after the photo's;
  // without Idx, BP% takes its column too).
  const idxCell: CellStyle = { index: true, align: 'center', bold: true, size: 11, bottom: LINE }
  put(sh, row, col + 1, s.role ?? '–', s.role ? { bold: true, fill: ROLE_FILL[s.role], color: s.role === 'S' ? INK : '#FFFFFF', align: 'center', size: 11 } : { bold: true, align: 'center', size: 11 })
  put(sh, row, col + 2, s.jersey, { bold: true, align: 'center', size: 13 })
  put(sh, row, col + 3, s.name, { bold: true, size: 11, shrink: true }, [1, 2])
  // How many serves, in the court's top right cell (its corner of the picture is see-through).
  put(sh, row + HEAD, col + 4, c.n, { align: 'right', bold: true, color: '#334155', size: 11 })
  const label: CellStyle = { color: MUTED, align: 'center', size: 9 }, bp = withIdx ? col + 2 : col + 1, wide: [number, number] = [1, withIdx ? 1 : 2]
  if (withIdx) { put(sh, row + 1, col + 1, 'Idx', label); put(sh, row + 2, col + 1, c.n ? c.idx / c.n : '–', idxCell) }
  put(sh, row + 1, bp, 'BP%', label, wide)
  ;['S=', 'Ace'].forEach((l, i) => put(sh, row + 1, col + 3 + i, l, label))
  put(sh, row + 2, bp, share(c.brk, c.n), { ...pct, bottom: LINE }, wide)
  put(sh, row + 2, col + 3, share(c.err, c.n), { ...pct, bottom: LINE })
  put(sh, row + 2, col + 4, share(c.ace, c.n), { ...pct, bottom: LINE, ...(aceHot(c) ? { color: '#DC2626' } : {}) })
  // The court, over its rows.
  if (court) {
    // Inside its rows and the card's columns, with a little room round it.
    const k = Math.min((cardW - 8) / court.width, (rowPx(ROW_PT) * COURT_ROWS - 6) / court.height), w = court.width * k
    const x0 = (cardW - w) / 2, y0 = 3, h = court.height * k
    sh.pictures.push({ data: court.data, type: court.type, col, row: row + HEAD, x: x0, y: y0, w, h })
    // The cones over it as shapes of their own (the picture has none), so each can be moved or reshaped.
    const view = courtView(shape), sx = w / view.w, sy = h / view.h
    for (const c of cones(s.lines, cone, shape)) {
      const ps = c.points.map(([px, py]): [number, number] => [x0 + px * sx, y0 + py * sy])
      const left = Math.min(...ps.map(p => p[0])), top = Math.min(...ps.map(p => p[1]))
      const color = TC[c.type]
      sh.shapes.push({ name: `Cone ${s.jersey} ${TYPE_NAMES[c.type]}`, col, row: row + HEAD, x: left, y: top,
        w: Math.max(...ps.map(p => p[0])) - left, h: Math.max(...ps.map(p => p[1])) - top,
        points: ps.map(([px, py]) => [px - left, py - top]), fill: color, fillAlpha: 0.16, line: color, lineAlpha: 0.35 })
    }
  }
  // The kinds of serve, each in a box of its colour.
  const tr = row + HEAD + COURT_ROWS
  for (let i = 0; i < TYPE_ROWS; i++) {
    const x = notes.types[i]
    put(sh, tr + i, col, x ? `${TYPE_NAMES[x.type]}${notes.types.length > 1 ? ` (${Math.round(x.share * 100)}%)` : ''}` : '', x ? { bold: true, align: 'center', size: 11, border: { color: TC[x.type], thick: true } } : {}, [1, COLS])
  }
  // Where the serves in play went.
  const cr = tr + TYPE_ROWS, placed = COURSES.reduce((a, k) => a + (s.courses[k] ?? 0), 0)
  put(sh, cr, col, 'Course', { color: MUTED, size: 9 }, [2, 1])
  COURSES.forEach((k, i) => {
    put(sh, cr, col + 1 + i, COURSE_NAMES[k], { color: MUTED, align: 'center', size: 9 })
    put(sh, cr + 1, col + 1 + i, share(s.courses[k] ?? 0, placed), { percent: true, align: 'center', size: 11, ...(k === 4 && notes.short ? { bold: true, color: '#DC2626' } : {}) })
  })
  // Notes: what the sheet can tell, then room to write.
  const lines = [notes.main, notes.one ? 'Only one serve' : null, notes.short ? (notes.short === 'many' ? 'Many Short' : 'Short Serve') : null].filter((v): v is string => !!v)
  for (let i = 0; i < NOTE_ROWS; i++) put(sh, cr + 2 + i, col, i === NOTE_ROWS - 1 ? lines.slice(i).join(' / ') : lines[i] ?? '', { bottom: LINE, size: 11, ...(/Short/.test(lines[i] ?? '') ? { bold: true, color: '#DC2626' } : {}) }, [1, COLS])
}

// courts / photos: by player key. logo: the team's, at the top left of each page (none: the place is left empty).
// courts drawn in serveSheetShape(look). cone: the cones' shape (none: no cones). withIdx: the serve index too (the team's own: src/internal/README.md).
export function serveScoutXlsx(r: ServeScout, courts: Record<string, Pic>, photos: Record<string, Pic> = {}, logo?: Pic, cone: ConeShape = 'polygon', look: CourtShape = COURT_SHAPE, withIdx = false, TC: TypeColors = TYPE_COLOR): Uint8Array {
  const shape = serveSheetShape(look), BLOCK = blockOf(shape)
  const sh = sheet('Serve scouting', { fitPage: true, noGrid: true })
  for (let i = 0; i < PER_ROW * (COLS + 1) - 1; i++) sh.widths.set(i, i % (COLS + 1) === COLS ? GAP_W : COL_W)
  const t = r.total, when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  const pages = sheetPages(r.servers)
  // A page's heading: the team, the matches, the team's totals, the kinds of serve.
  const heading = (row: number, k: number) => {
    // The logo's place: the first two columns of the heading's rows.
    put(sh, row, 0, '', {}, [3, 2])
    if (logo) {
      const boxW = colPx(COL_W) * 2, boxH = rowPx(20) * 2 + rowPx(ROW_PT), k = Math.min((boxW - 6) / logo.width, (boxH - 6) / logo.height)
      sh.pictures.push({ data: logo.data, type: logo.type, col: 0, row, x: (boxW - logo.width * k) / 2, y: (boxH - logo.height * k) / 2, w: logo.width * k, h: logo.height * k })
    }
    put(sh, row, 2, r.name, { bold: true, italic: true, size: 20 }, [2, 7])
    put(sh, row + 2, 2, `Serve scouting · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}${pages.length > 1 ? ` · ${k + 1}/${pages.length}` : ''}`, { color: MUTED, size: 9 }, [1, 10])
    const th: CellStyle = { bold: true, fill: INK, color: '#FFFFFF', align: 'center' }, tv: CellStyle = { bold: true, align: 'center', size: 12, border: LINE }
    ;[...(withIdx ? [['Idx', t.n ? t.idx / t.n : '–']] : []), ['BP%', share(t.brk, t.n)], ['S=', share(t.err, t.n)], ['Ace', share(t.ace, t.n)], ['TOTAL', t.n]].forEach(([l, v], i) => {
      put(sh, row, 9 + i * 2, l as string, th, [1, 2])
      put(sh, row + 1, 9 + i * 2, v as number, { ...tv, percent: l === 'BP%' || l === 'S=' || l === 'Ace', index: l === 'Idx' }, [1, 2])
    })
    SERVE_TYPES.forEach((k, i) => put(sh, row + i, 20, TYPE_NAMES[k], { bold: true, align: 'center', size: 9, border: { color: TC[k], thick: true } }, [1, 3]))
    sh.heights.set(row, 20); sh.heights.set(row + 1, 20)
  }
  // The pages: three rows of four cards each, a page break after each page.
  let row = 0
  pages.forEach((rows, k) => {
    heading(row, k)
    row += TOP
    for (const line of rows) {
      for (let i = 0; i < BLOCK; i++) sh.heights.set(row + i, ROW_PT)
      line.forEach((s, i) => { if (s) card(sh, s, row, i * (COLS + 1), courts[s.key], photos[s.key], cone, shape, withIdx, TC) })
      row += BLOCK + 1
    }
    put(sh, row, 0, (withIdx ? 'Idx = serve index, (# × 1 + / × 0.752 + + × 0.455 + ! × 0.344 + - × 0.281) ÷ serves · ' : '') + 'BP% = serves whose rally was won · S= errors · Ace # · Course: the serves in play (Short: zones 2 3 4 and the near half of 9 8 7) · Cone: where most serves of a kind go', { color: MUTED, size: 8, shrink: true }, [1, 23])
    row += 1
    if (k < pages.length - 1) sh.breaks.push(row)
  })
  return xlsx([sh, table(r, withIdx)])
}

// The same numbers as a table, a row per server.
function table(r: ServeScout, withIdx: boolean): Sheet {
  const sh = sheet('Data', { landscape: true, fitPage: true })
  const head = ['Pos', 'No', 'Name', 'Serves', ...(withIdx ? ['Idx'] : []), 'BP%', 'S=', 'Ace', ...SERVE_TYPES.map(k => TYPE_NAMES[k]), ...COURSES.map(k => COURSE_NAMES[k]), 'Notes']
  const hs: CellStyle = { bold: true, fill: '#E2E8F0', align: 'center', border: LINE }
  head.forEach((h, i) => { put(sh, 0, i, h, hs); sh.widths.set(i, i === 2 ? 26 : i === head.length - 1 ? 30 : 8) })
  sheetPages(r.servers).flat(2).filter((s): s is Server => !!s).forEach((s, k) => {
    const row = k + 1, c = s.counts, n = cardNotes(s), typed = SERVE_TYPES.reduce((a, x) => a + (s.types[x] ?? 0), 0), placed = COURSES.reduce((a, x) => a + (s.courses[x] ?? 0), 0)
    const p: CellStyle = { percent: true, align: 'center', border: LINE }, b: CellStyle = { border: LINE }
    ;[s.role ?? '', s.jersey, s.name, c.n].forEach((v, i) => put(sh, row, i, v, i === 2 ? b : { ...b, align: 'center' }))
    if (withIdx) put(sh, row, 4, c.n ? c.idx / c.n : '', { ...b, align: 'center', index: true })
    ;[share(c.brk, c.n), share(c.err, c.n), share(c.ace, c.n), ...SERVE_TYPES.map(x => share(s.types[x] ?? 0, typed)), ...COURSES.map(x => share(s.courses[x] ?? 0, placed))]
      .forEach((v, i) => put(sh, row, (withIdx ? 5 : 4) + i, v === '–' ? '' : v, p))
    put(sh, row, head.length - 1, [n.main, n.short ? (n.short === 'many' ? 'Many Short' : 'Short Serve') : null, n.one ? 'Only one serve' : null].filter(Boolean).join(' / '), b)
  })
  return sh
}
