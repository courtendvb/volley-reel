// The attack scouting sheet (attackScout.ts) as an Excel file, laid out like its pages (A4 portrait, a
// row per attacker, two middles to a row, four rows to a page, a page break between pages): the photo,
// position and number, name and all their attacks' numbers, then a chart per kind of attack (its court
// as a picture, the cone over it as a shape of its own that can be moved, how they came off, lines for
// notes). The second sheet has the same numbers as a table. Pure: the courts and photos come in drawn.
import { attackEff, attackPages, CONE_COLOR, type AttackCounts, type Attacker, type AttackScout } from './attackScout'
import { FAN_NOTE } from './attackScoutHtml'
import { attackShape, cones, COURT_SHAPE, courtView, type ConeShape, type CourtShape } from './serveScoutHtml'
import type { Pic } from './serveScoutXlsx'
import { colPx, put, rowPx, sheet, xlsx, type CellStyle, type Sheet } from './xlsx'
import type { PlayerRole } from './types'

const ROLE_FILL: Record<PlayerRole, string> = { OP: '#DC2626', MB: '#16A34A', OH: '#2563EB', S: '#FACC15', L: '#64748B' }
const LINE = '#CBD5E1', INK = '#0F172A', MUTED = '#64748B', RED = '#DC2626'
const share = (n: number, of: number) => (of ? n / of : '–')
const dateOf = (d: string) => d.split('-').reverse().join('/')

const COLS = 5, COL_W = 6.5, GAP_W = 1.5, SLOTS = 4 // a chart's columns and their width; the gap between charts; charts across
const ROW_PT = 15, HEAD = 3, TITLE = 1, COURT_ROWS = 8, STAT_ROWS = 2, NOTE_ROWS = 2
const BLOCK = HEAD + TITLE + COURT_ROWS + STAT_ROWS + NOTE_ROWS // a row's rows
const TOP = 4 // a page's rows above the attackers
const colOf = (slot: number) => slot * (COLS + 1)

// How they came off, as labels over values in four columns from `col`.
function results(sh: Sheet, row: number, col: number, c: AttackCounts, size = 11) {
  const pct: CellStyle = { percent: true, align: 'center', bold: true, size }
  ;['Kill', 'Err', 'Blk', 'Eff.'].forEach((l, i) => put(sh, row, col + i, l, { color: MUTED, align: 'center', size: 9 }))
  put(sh, row + 1, col, share(c.kill, c.n), { ...pct, ...(c.kill ? { color: RED } : {}) })
  put(sh, row + 1, col + 1, share(c.err, c.n), pct)
  put(sh, row + 1, col + 2, share(c.blocked, c.n), pct)
  put(sh, row + 1, col + 3, c.n ? attackEff(c) : '–', { ...pct, ...(attackEff(c) < 0 ? { color: RED } : {}) })
}

// An attacker's heading over `slots` charts from `slot`: photo, position over number, name, attacks and numbers.
function head(sh: Sheet, a: Attacker, row: number, slot: number, slots: number, photo?: Pic) {
  const col = colOf(slot), last = colOf(slot + slots) - 2
  put(sh, row, col, '', {}, [HEAD, 1])
  if (photo) {
    const k = Math.min((colPx(COL_W) - 4) / photo.width, (rowPx(ROW_PT) * HEAD - 4) / photo.height)
    sh.pictures.push({ data: photo.data, type: photo.type, col, row, x: 2, y: 2, w: photo.width * k, h: photo.height * k })
  }
  put(sh, row, col + 1, a.role ?? '–', a.role ? { bold: true, fill: ROLE_FILL[a.role], color: a.role === 'S' ? INK : '#FFFFFF', align: 'center', size: 11 } : { bold: true, align: 'center', size: 11 })
  put(sh, row + 1, col + 1, a.jersey, { bold: true, align: 'center', size: 16 }, [2, 1])
  put(sh, row, col + 2, a.name, { bold: true, size: 13, shrink: true }, [1, Math.max(1, last - col - 6)])
  // All their attacks, and how they came off, at the right end of the heading.
  put(sh, row, last - 4, a.counts.n, { bold: true, align: 'right', size: 14 })
  put(sh, row + 1, last - 4, 'attacks', { color: MUTED, align: 'right', size: 8 })
  results(sh, row + 1, last - 3, a.counts)
  for (let c = col; c <= last; c++) { const k = `${row + 2},${c}`, v = sh.cells.get(k); sh.cells.set(k, { v: v?.v ?? '', s: { ...(v?.s ?? {}), bottom: LINE } }) }
}

// A chart: its title, the court (a picture, the cone a shape over it), how they came off, note lines.
function chart(sh: Sheet, row: number, slot: number, title: string | null, c: Parameters<typeof cones>[0] | null, counts: AttackCounts | null, court: Pic | undefined, cone: ConeShape, id: string, shape: CourtShape = COURT_SHAPE) {
  const col = colOf(slot), cardW = colPx(COL_W) * COLS
  put(sh, row, col, title ?? '', { bold: true, size: 10, bottom: LINE, shrink: true }, [1, COLS])
  const cr = row + TITLE
  if (court && c) {
    const k = Math.min((cardW - 8) / court.width, (rowPx(ROW_PT) * COURT_ROWS - 6) / court.height), w = court.width * k, h = court.height * k, x0 = (cardW - w) / 2, y0 = 3
    sh.pictures.push({ data: court.data, type: court.type, col, row: cr, x: x0, y: y0, w, h })
    const view = courtView(attackShape(shape)), sx = w / view.w, sy = h / view.h
    for (const cn of cones(c, cone, shape, true)) {
      const ps = cn.points.map(([px, py]): [number, number] => [x0 + px * sx, y0 + py * sy])
      const left = Math.min(...ps.map(p => p[0])), top = Math.min(...ps.map(p => p[1]))
      sh.shapes.push({ name: `Cone ${id}`, col, row: cr, x: left, y: top, w: Math.max(...ps.map(p => p[0])) - left, h: Math.max(...ps.map(p => p[1])) - top,
        points: ps.map(([px, py]) => [px - left, py - top]), fill: CONE_COLOR, fillAlpha: 0.16, line: CONE_COLOR, lineAlpha: 0.35 })
    }
  }
  if (counts) {
    put(sh, cr, col + 4, counts.n, { align: 'right', bold: true, color: '#334155', size: 11 })
    results(sh, cr + COURT_ROWS, col, counts)
    put(sh, cr + COURT_ROWS, col + 4, '', {})
  }
  for (let i = 0; i < NOTE_ROWS; i++) put(sh, cr + COURT_ROWS + STAT_ROWS + i, col, '', { bottom: LINE }, [1, COLS])
}

// courts: by `${player key}|${chart id}`; photos: by player key; logo: at the top left of each page.
export function attackScoutXlsx(r: AttackScout, courts: Record<string, Pic>, photos: Record<string, Pic> = {}, logo?: Pic, cone: ConeShape = 'polygon', shape: CourtShape = COURT_SHAPE, fan = false): Uint8Array {
  const sh = sheet('Attack scouting', { fitPage: true, noGrid: true })
  for (let i = 0; i < SLOTS * (COLS + 1) - 1; i++) sh.widths.set(i, i % (COLS + 1) === COLS ? GAP_W : COL_W)
  const t = r.total, pages = attackPages(r.attackers)
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  const heading = (row: number, k: number) => {
    put(sh, row, 0, '', {}, [3, 2])
    if (logo) {
      const boxW = colPx(COL_W) * 2, boxH = rowPx(20) * 2 + rowPx(ROW_PT), s = Math.min((boxW - 6) / logo.width, (boxH - 6) / logo.height)
      sh.pictures.push({ data: logo.data, type: logo.type, col: 0, row, x: (boxW - logo.width * s) / 2, y: (boxH - logo.height * s) / 2, w: logo.width * s, h: logo.height * s })
    }
    put(sh, row, 2, r.name, { bold: true, italic: true, size: 20 }, [2, 9])
    put(sh, row + 2, 2, `Attack scouting · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}${pages.length > 1 ? ` · ${k + 1}/${pages.length}` : ''}`, { color: MUTED, size: 9 }, [1, 10])
    const th: CellStyle = { bold: true, fill: INK, color: '#FFFFFF', align: 'center' }, tv: CellStyle = { bold: true, align: 'center', size: 12, border: LINE }
    ;[['Kill', share(t.kill, t.n)], ['Err', share(t.err, t.n)], ['Blk', share(t.blocked, t.n)], ['Eff.', attackEff(t)], ['TOTAL', t.n]].forEach(([l, v], i) => {
      put(sh, row, 12 + i * 2, l as string, th, [1, 2])
      put(sh, row + 1, 12 + i * 2, v as number, { ...tv, percent: l !== 'TOTAL' }, [1, 2])
    })
    sh.heights.set(row, 20); sh.heights.set(row + 1, 20)
  }
  let row = 0
  pages.forEach((rows, k) => {
    heading(row, k)
    row += TOP
    for (const as of rows) {
      for (let i = 0; i < BLOCK; i++) sh.heights.set(row + i, ROW_PT)
      const per = as.length > 1 ? 2 : SLOTS
      as.forEach((a, j) => {
        head(sh, a, row, j * per, per, photos[a.key])
        for (let i = 0; i < per; i++) {
          const c = a.charts[i]
          chart(sh, row + HEAD, j * per + i, c?.label ?? null, c?.lines ?? null, c?.counts ?? null, c ? courts[`${a.key}|${c.id}`] : undefined, cone, `${a.jersey} ${c?.label ?? ''}`, shape)
        }
      })
      row += BLOCK + 1
    }
    put(sh, row, 0, 'Kill # · Err = · Blk / · Eff. = (# − = − /) ÷ attacks · High ball: tempo H · Zone1: start zone 9 · Pipe: start zone 8 · Rec #+ / Rec !: after the reception of the team, with that pass, not high balls · Transition: the other attacks, not high balls · High ball (by pass): all of them, reception and transition · Middles: their two attacks hit most · ' + (fan ? FAN_NOTE : 'Cone: each course the attacks bunch along'), { color: MUTED, size: 8 }, [1, 23])
    row += 1
    if (k < pages.length - 1) sh.breaks.push(row)
  })
  return xlsx([sh, table(r)])
}

// The same numbers as a table: a row per chart.
function table(r: AttackScout): Sheet {
  const sh = sheet('Data', { landscape: true, fitPage: true })
  const head = ['Pos', 'No', 'Name', 'Attack', 'Attacks', 'Kill', 'Err', 'Blk', 'Eff.']
  const hs: CellStyle = { bold: true, fill: '#E2E8F0', align: 'center', border: LINE }
  head.forEach((h, i) => { put(sh, 0, i, h, hs); sh.widths.set(i, i === 2 ? 26 : i === 3 ? 24 : 9) })
  let row = 1
  const seen = new Set<string>()
  for (const x of attackPages(r.attackers).flat(2)) {
    if (seen.has(x.key)) continue // an opposite on two rows: once, with all their charts
    seen.add(x.key)
    const a = r.attackers.find(y => y.key === x.key) ?? x
    for (const [label, c] of [['All', a.counts], ...a.charts.map(x => [x.label, x.counts])] as [string, AttackCounts][]) {
      const b: CellStyle = { border: LINE, ...(label === 'All' ? { bold: true } : {}) }, p: CellStyle = { ...b, percent: true, align: 'center' }
      ;[a.role ?? '', a.jersey, a.name, label, c.n].forEach((v, i) => put(sh, row, i, v, i === 2 || i === 3 ? b : { ...b, align: 'center' }))
      ;[share(c.kill, c.n), share(c.err, c.n), share(c.blocked, c.n), c.n ? attackEff(c) : ''].forEach((v, i) => put(sh, row, 5 + i, v === '–' ? '' : v, p))
      row++
    }
  }
  return sh
}
