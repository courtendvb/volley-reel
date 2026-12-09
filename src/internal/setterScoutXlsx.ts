// The setter scouting sheet (setterScout.ts) as an Excel file, laid out like its pages (A4 portrait, two
// setters to a page, a page break between pages): the photo, position and number, name and all their
// sets after reception, the tables by pass (#, +, M.pass), the option area (a picture of the court) and
// the tables by the middle's call. The numbers are cells, so they can be edited. The second sheet has
// the same numbers as a table. Pure: the option courts and photos come in drawn.
import { AREA_ZONE, areaName, CALLS, mostSet, OPTION_AREAS, PASSES, PLACE_NAMES, setterPages, share, type SetDist, type SetPlace, type Setter, type SetterScout } from './setterScout'
import { CAPTION, PLACE_FILL } from './setterScoutHtml'
import type { Pic } from '../shared/serveScoutXlsx'
import { colPx, put, rowPx, sheet, xlsx, type CellStyle, type Sheet } from '../shared/xlsx'
import { ROLE_FILL } from '../shared/serveScoutHtml'

const LINE = '#CBD5E1', INK = '#0F172A', MUTED = '#64748B', RED = '#DC2626'
const dateOf = (d: string) => d.split('-').reverse().join('/')
const empty = (): SetDist => ({ n: 0, by: { pipe: 0, right: 0, middle: 0, left: 0 } })

const COL_W = 8.6, COLS = 11 // three tables of three columns with a gap column between
const ROW_PT = 14.5, HEAD = 3, TABLE = 5, NOTES = 2 // the option area takes the rows of the two call tables beside it
const BLOCK = HEAD + 1 + TABLE + 1 + 1 + 2 * TABLE + NOTES // a setter's rows
const TOP = 3 // a page's rows above the setters

// A table of where the sets went, from (row, col): its heading, N and the pipe, then Zone2/1, Quick, Zone4.
function table(sh: Sheet, row: number, col: number, label: string, id: string, d: SetDist) {
  const c = CAPTION[id], b: CellStyle = { border: LINE, align: 'center' }
  const h = (p: SetPlace): CellStyle => ({ ...b, bold: true, fill: PLACE_FILL[p], color: '#FFFFFF' })
  const v = (p: SetPlace): CellStyle => ({ ...b, bold: true, size: 12, percent: true, color: PLACE_FILL[p], ...(mostSet(d) === p ? { border: { color: RED, thick: true } } : {}) })
  const val = (p: SetPlace) => (d.n ? share(d, p) : '–')
  put(sh, row, col, label, { bold: true, align: 'center', fill: c.fill, color: c.color, border: '#94A3B8' }, [1, 3])
  put(sh, row + 1, col, 'N', { ...b, color: MUTED }); put(sh, row + 1, col + 1, PLACE_NAMES.pipe, h('pipe'))
  put(sh, row + 2, col, d.n, { ...b, bold: true }); put(sh, row + 2, col + 1, val('pipe'), v('pipe'))
  ;(['right', 'middle', 'left'] as SetPlace[]).forEach((p, i) => { put(sh, row + 3, col + i, PLACE_NAMES[p], h(p)); put(sh, row + 4, col + i, val(p), v(p)) })
}

function block(sh: Sheet, s: Setter, row: number, court?: Pic, photo?: Pic) {
  put(sh, row, 0, '', {}, [HEAD, 1])
  if (photo) {
    const k = Math.min((colPx(COL_W) - 4) / photo.width, (rowPx(ROW_PT) * HEAD - 4) / photo.height)
    sh.pictures.push({ data: photo.data, type: photo.type, col: 0, row, x: 2, y: 2, w: photo.width * k, h: photo.height * k })
  }
  put(sh, row, 1, s.role ?? '–', s.role ? { bold: true, fill: ROLE_FILL[s.role], color: s.role === 'S' ? INK : '#FFFFFF', align: 'center', size: 11 } : { bold: true, align: 'center' })
  put(sh, row + 1, 1, s.jersey, { bold: true, align: 'center', size: 18 }, [2, 1])
  put(sh, row, 2, s.name, { bold: true, size: 15, shrink: true }, [2, 4])
  put(sh, row, 6, s.total.n, { bold: true, size: 15, align: 'right' })
  put(sh, row + 1, 6, 'sets after reception', { color: MUTED, size: 8, align: 'right', shrink: true })
  ;(['pipe', 'right', 'middle', 'left'] as SetPlace[]).forEach((p, i) => {
    put(sh, row, 7 + i, PLACE_NAMES[p], { color: MUTED, size: 9, align: 'center' })
    put(sh, row + 1, 7 + i, s.total.n ? share(s.total, p) : '–', { bold: true, size: 12, align: 'center', percent: true, color: PLACE_FILL[p] })
  })
  for (let c = 0; c < COLS; c++) { const k = `${row + HEAD - 1},${c}`, v = sh.cells.get(k); sh.cells.set(k, { v: v?.v ?? '', s: { ...(v?.s ?? {}), bottom: LINE } }) }
  const t = row + HEAD + 1
  PASSES.forEach((p, i) => table(sh, t, i * 4, p.label, p.id, s.passes[p.id] ?? empty()))
  const a = t + TABLE + 1
  put(sh, a, 0, s.narrow ? `OPTION AREA · + pass Quick ${Math.round(share(s.passes['+']!, 'middle') * 100)}% ≤ 28%: option zone halved` : 'OPTION AREA', { bold: true, bottom: LINE, ...(s.narrow ? { color: RED } : {}) }, [1, 7])
  if (court) {
    const boxW = colPx(COL_W) * 7, boxH = rowPx(ROW_PT) * 2 * TABLE, k = Math.min((boxW - 6) / court.width, (boxH - 4) / court.height)
    sh.pictures.push({ data: court.data, type: court.type, col: 0, row: a + 1, x: (boxW - court.width * k) / 2, y: 2, w: court.width * k, h: court.height * k })
  }
  CALLS.forEach((c, i) => table(sh, a + 1 + i * TABLE, 8, c.label, c.id, s.calls[c.id] ?? empty()))
  for (let i = 0; i < NOTES; i++) put(sh, a + 1 + 2 * TABLE + i, 0, '', { bottom: LINE }, [1, COLS])
}

// courts: the option area by player key; photos: by player key; logo: at the top left of each page.
export function setterScoutXlsx(r: SetterScout, courts: Record<string, Pic>, photos: Record<string, Pic> = {}, logo?: Pic): Uint8Array {
  const sh = sheet('Setter scouting', { fitPage: true, noGrid: true })
  for (let i = 0; i < COLS; i++) sh.widths.set(i, COL_W)
  const pages = setterPages(r.setters)
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  let row = 0
  pages.forEach((ss, k) => {
    put(sh, row, 0, '', {}, [2, 2])
    if (logo) {
      const boxW = colPx(COL_W) * 2, boxH = rowPx(22) * 2, s = Math.min((boxW - 6) / logo.width, (boxH - 6) / logo.height)
      sh.pictures.push({ data: logo.data, type: logo.type, col: 0, row, x: (boxW - logo.width * s) / 2, y: (boxH - logo.height * s) / 2, w: logo.width * s, h: logo.height * s })
    }
    put(sh, row, 2, r.name, { bold: true, italic: true, size: 20 }, [1, 9])
    put(sh, row + 1, 2, `Setter scouting · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}${pages.length > 1 ? ` · ${k + 1}/${pages.length}` : ''}`, { color: MUTED, size: 9 }, [1, 9])
    sh.heights.set(row, 22); sh.heights.set(row + 1, 22)
    for (let c = 0; c < COLS; c++) put(sh, row + 2, c, '', { bottom: INK })
    row += TOP
    for (const s of ss) {
      for (let i = 0; i < BLOCK; i++) sh.heights.set(row + i, ROW_PT)
      block(sh, s, row, courts[s.key], photos[s.key])
      row += BLOCK + 1
    }
    put(sh, row, 0, "Sets after the team's reception, by where the attack after them came from; the setter's own attacks count in N only · M.pass: reception ! · CALL A / B: setter call KA / KB · Option area: where the set was given: option zone 3, sides 2 and 9, 4 and 7: SHORT when more of their sets went to their own side than across, else LONG; option zone half as deep when the + pass quick is 28% or less (zone 3 A/D then in no area) · Red outline: the place set to most", { color: MUTED, size: 8 }, [1, COLS])
    row += 1
    if (k < pages.length - 1) sh.breaks.push(row)
  })
  return xlsx([sh, data(r)])
}

// The same numbers as a table: a row per setter and split (all, each pass, each call, each area).
function data(r: SetterScout): Sheet {
  const sh = sheet('Data', { landscape: true, fitPage: true })
  const head = ['Pos', 'No', 'Name', 'Sets', 'N', 'Pipe', 'Zone2/1', 'Quick', 'Zone4']
  const hs: CellStyle = { bold: true, fill: '#E2E8F0', align: 'center', border: LINE }
  head.forEach((h, i) => { put(sh, 0, i, h, hs); sh.widths.set(i, i === 2 ? 26 : i === 3 ? 22 : 9) })
  let row = 1
  for (const s of setterPages(r.setters).flat()) {
    const splits: [string, SetDist][] = [['All', s.total], ...PASSES.map(p => [p.label, s.passes[p.id] ?? empty()] as [string, SetDist]),
      ...CALLS.map(c => [c.label, s.calls[c.id] ?? empty()] as [string, SetDist]), ...OPTION_AREAS.map(a => [`Zone ${AREA_ZONE[a]}: ${areaName(a, s.areas[a])}`, s.areas[a]] as [string, SetDist])]
    for (const [label, d] of splits) {
      const b: CellStyle = { border: LINE, ...(label === 'All' ? { bold: true } : {}) }
      ;[s.role ?? '', s.jersey, s.name, label, d.n].forEach((v, i) => put(sh, row, i, v, i === 2 || i === 3 ? b : { ...b, align: 'center' }))
      ;(['pipe', 'right', 'middle', 'left'] as SetPlace[]).forEach((p, i) => put(sh, row, 5 + i, d.n ? share(d, p) : '', { ...b, percent: true, align: 'center' }))
      row++
    }
  }
  return sh
}
