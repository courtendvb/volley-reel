// The rotation scouting sheet (rotationScout.ts) as an Excel file, laid out like its page (A4
// portrait): the team at the top, the rotations in two columns, each with its N / SO / FBSO, its court
// chart (a picture) and its eight tables. The numbers are cells, so they can be edited. The second
// sheet has the tables as a list. Pure: the charts come in drawn.
import type { Rotation, RotationScout, TableData } from './rotationScout'
import { chartNote, colorOf, DEFAULT_CHART, seenTable, sheetNote, tintOf, type ChartLook } from './rotationScoutHtml'
import { dateOf } from './serveScoutHtml'
import type { Pic } from './serveScoutXlsx'
import { colPx, put, rowPx, sheet, xlsx, type CellStyle, type Sheet } from './xlsx'

const LINE = '#CBD5E1', INK = '#0F172A', MUTED = '#64748B', RED = '#DC2626'

// A block is its chart over CHART columns, then two tables of TABLE columns with a gap column between
// (12: three zones of four, or four columns of three).
const CHART = 13, TABLE = 12, BLOCK = CHART + TABLE * 2 + 1, GAP = 1, COLS = BLOCK * 2 + GAP
const COL_W = 1.3, ROW_PT = 8.6
const DOWN = 28 // a column of tables, in rows: four of seven, or three of nine
const MEMO = 3 // ruled rows to write on, under each rotation
const ROWS = 3 + DOWN + MEMO // the rotation's name and rates, the tables, then the memo rows

// A table over `high` rows (the last one left as a gap).
function table(sh: Sheet, row: number, col: number, t: TableData, high: number) {
  const tall = high > 7, b: CellStyle = { border: LINE, align: 'center', size: tall ? 8 : 7, shrink: true }
  put(sh, row, col, `${t.title} (${t.n})`, { ...b, bold: true, fill: '#E2E8F0' }, [1, TABLE])
  if (t.kind === 'grid') {
    const g = tall ? 3 : 2 // a place's rows: its zone, then its share
    t.cells.forEach((c, i) => {
      if (c.hidden) return
      const r = row + 1 + Math.floor(i / 3) * g, x = col + (i % 3) * 4, fill = tintOf(c.place)
      const under = tall && !!c.sub // the small number has its own row under the share
      put(sh, r, x, under ? c.zone : [c.zone, c.sub].filter(Boolean).join(' '), { ...b, size: 6, color: colorOf(c.place), fill }, [1, 4])
      put(sh, r + 1, x, c.value, { ...b, bold: true, size: tall ? 11 : 8, fill, ...(c.hot ? { color: RED, border: { color: RED, thick: true } } : {}) }, [under ? 1 : g - 1, 4])
      if (under) put(sh, r + 2, x, c.sub!, { ...b, size: 6, color: MUTED, fill }, [1, 4])
    })
    if (t.foot) put(sh, row + 1 + 2 * g, col, t.foot, { size: 6, color: MUTED, align: 'center', shrink: true }, [1, TABLE])
    return
  }
  const w = TABLE / t.head.length
  t.head.forEach((h, i) => put(sh, row + 1, col + i * w, h, { ...b, color: MUTED }, [1, w]))
  t.rows.forEach((cells, k) => cells.forEach((v, i) => put(sh, row + 2 + k, col + i * w, v, b, [1, w])))
}

function block(sh: Sheet, r: Rotation, row: number, col: number, look: ChartLook, chart?: Pic) {
  const { n, won, firstBall } = r.rate
  put(sh, row, col, `P${r.rot}`, { bold: true, size: 14 }, [2, CHART])
  ;([['N', n, false], ['SO', n ? won / n : '–', true], ['FBSO', n ? firstBall / n : '–', true]] as const).forEach(([head, v, percent], i) => {
    const x = col + CHART + TABLE + 1 + i * 4
    put(sh, row, x, head, { border: LINE, align: 'center', size: 7, color: MUTED }, [1, 4])
    put(sh, row + 1, x, v, { border: LINE, align: 'center', bold: true, size: 9, percent }, [1, 4])
  })
  for (let c = 0; c < BLOCK; c++) { const k = `${row + 2},${col + c}`; sh.cells.set(k, { v: '', s: { bottom: INK } }) }
  const top = row + 3
  for (let k = 0; k < MEMO; k++) for (let c = 0; c < BLOCK; c++) sh.cells.set(`${top + DOWN + k},${col + c}`, { v: '', s: { bottom: LINE } })
  const per = r.tables.length / 2, high = Math.floor(DOWN / per)
  r.tables.forEach((t, i) => table(sh, top + (i % per) * high, col + CHART + Math.floor(i / per) * (TABLE + 1), seenTable(t, look), high))
  if (chart) {
    const boxW = colPx(COL_W) * CHART, boxH = rowPx(ROW_PT) * DOWN, k = Math.min((boxW - 4) / chart.width, (boxH - 4) / chart.height)
    sh.pictures.push({ data: chart.data, type: chart.type, col, row: top, x: (boxW - chart.width * k) / 2, y: 2, w: chart.width * k, h: chart.height * k })
  }
}

// charts: each rotation's, by its number; logo: at the top left.
export function rotationScoutXlsx(r: RotationScout, charts: Record<number, Pic>, look: ChartLook = DEFAULT_CHART, logo?: Pic): Uint8Array {
  const sh = sheet('Rotation scouting', { fitPage: true, noGrid: true })
  for (let i = 0; i < COLS; i++) sh.widths.set(i, COL_W)
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  put(sh, 0, 0, '', {}, [2, 8])
  if (logo) {
    const boxW = colPx(COL_W) * 8, boxH = rowPx(20) * 2, s = Math.min((boxW - 6) / logo.width, (boxH - 6) / logo.height)
    sh.pictures.push({ data: logo.data, type: logo.type, col: 0, row: 0, x: (boxW - logo.width * s) / 2, y: (boxH - logo.height * s) / 2, w: logo.width * s, h: logo.height * s })
  }
  put(sh, 0, 8, r.name, { bold: true, italic: true, size: 18 }, [1, COLS - 8])
  put(sh, 1, 8, `Side-out by rotation · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}`, { color: MUTED, size: 9 }, [1, COLS - 8])
  sh.heights.set(0, 20); sh.heights.set(1, 20)
  let row = 3
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < ROWS; k++) sh.heights.set(row + k, ROW_PT)
    ;[r.rotations[i], r.rotations[i + 3]].forEach((rot, c) => block(sh, rot, row, c * (BLOCK + GAP), look, charts[rot.rot]))
    row += ROWS + 1
  }
  put(sh, row, 0, `${chartNote(r, look)} · ${sheetNote(look)}`, { color: MUTED, size: 7, wrap: true }, [1, COLS])
  sh.heights.set(row, 46)
  return xlsx([sh, data(r)])
}

// The same tables as a list: a row per rotation, table and line of it.
function data(r: RotationScout): Sheet {
  const sh = sheet('Data', { landscape: true, fitPage: true })
  const hs: CellStyle = { bold: true, fill: '#E2E8F0', border: LINE }
  ;['Rotation', 'Table', 'Count', 'Row', '', '', '', ''].forEach((h, i) => { put(sh, 0, i, h, hs); sh.widths.set(i, i === 1 ? 18 : 10) })
  let row = 1
  const line = (values: (string | number)[]) => { values.forEach((v, i) => put(sh, row, i, v, { border: LINE })); row++ }
  for (const rot of r.rotations) for (const t of rot.tables) {
    const lead = [`P${rot.rot}`, t.title, t.n]
    if (t.kind === 'list') { line([...lead, 'head', ...t.head]); for (const cells of t.rows) line([...lead, '', ...cells]) }
    else {
      const words = (c: typeof t.cells[number]) => (c.hidden ? '' : [c.zone, c.value, c.sub].filter(Boolean).join(' '))
      line([...lead, 'back (1 6 5)', ...t.cells.slice(0, 3).map(words)])
      line([...lead, 'net (2 3 4)', ...t.cells.slice(3).map(words)])
    }
  }
  return sh
}
