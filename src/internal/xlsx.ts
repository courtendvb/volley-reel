// A small Excel (.xlsx) writer: sheets of text and numbers with a few looks (bold, colours, borders,
// percent), merged cells, column widths and row heights, pictures (PNG or JPEG) placed on the sheet, and
// see-through filled shapes (freeforms) that can be moved on their own.
// Enough for the reports the app hands out as Excel; no formulas. Pure: the file's bytes, zipped with fflate.
import { strToU8, zipSync } from 'fflate'

export interface CellStyle {
  bold?: boolean; italic?: boolean; size?: number; color?: string // #RRGGBB
  fill?: string; border?: string | { color: string; thick?: boolean } // a border all round
  bottom?: string // a line under it only
  align?: 'left' | 'center' | 'right'; wrap?: boolean; shrink?: boolean; percent?: boolean; index?: boolean // shrink: smaller text to fit the cell; index: shown as .523 (three places, no leading 0)
}
export interface Picture { data: Uint8Array; type: 'png' | 'jpeg'; col: number; row: number; x?: number; y?: number; w: number; h: number } // col/row: 0-based top-left cell; x/y offset in it, w/h: size, in pixels
// A filled shape (a freeform, which Excel lets one drag and reshape): its box placed like a picture, and its
// outline as points in pixels within that box; colours #RRGGBB with how opaque (0–1).
export interface Shape { name: string; col: number; row: number; x?: number; y?: number; w: number; h: number; points: [number, number][]; fill: string; fillAlpha: number; line: string; lineAlpha: number }
export interface Sheet {
  name: string
  cells: Map<string, { v: string | number; s: CellStyle }> // by `${row},${col}`, 0-based
  merges: [number, number, number, number][] // row, col, last row, last col
  widths: Map<number, number> // column → width in characters
  heights: Map<number, number> // row → height in points
  pictures: Picture[]
  shapes: Shape[] // drawn over the pictures
  breaks: number[] // page breaks: a new page starts at each of these rows (0-based)
  landscape?: boolean; fitPage?: boolean; noGrid?: boolean
}
export const sheet = (name: string, o: Partial<Pick<Sheet, 'landscape' | 'fitPage' | 'noGrid'>> = {}): Sheet =>
  ({ name, cells: new Map(), merges: [], widths: new Map(), heights: new Map(), pictures: [], shapes: [], breaks: [], ...o })
export function put(sh: Sheet, row: number, col: number, v: string | number | null | undefined, s: CellStyle = {}, span?: [number, number]): void {
  sh.cells.set(`${row},${col}`, { v: v ?? '', s })
  if (span && (span[0] > 1 || span[1] > 1)) {
    sh.merges.push([row, col, row + span[0] - 1, col + span[1] - 1])
    // The merged cells carry the same look, so a border goes all round the merged block.
    for (let r = row; r < row + span[0]; r++) for (let c = col; c < col + span[1]; c++) if (r !== row || c !== col) sh.cells.set(`${r},${c}`, { v: '', s })
  }
}
// A column's width in characters as pixels (Calibri 11, as Excel lays it out), and a row's points as pixels.
export const colPx = (w: number) => Math.trunc(w * 7 + 5)
export const rowPx = (pt: number) => (pt * 96) / 72

const colName = (c: number): string => (c < 26 ? String.fromCharCode(65 + c) : colName(Math.floor(c / 26) - 1) + String.fromCharCode(65 + (c % 26)))
const ref = (r: number, c: number) => `${colName(c)}${r + 1}`
const x = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
const argb = (c: string) => `FF${c.replace('#', '').toUpperCase()}`
const EMU = 9525 // per pixel

// The looks used, each once: fonts, fills, borders, and the cell formats made of them.
class Styles {
  fonts = ['<font><sz val="11"/><name val="Calibri"/></font>']
  fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
  borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>']
  xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']
  private idx(list: string[], v: string) { const i = list.indexOf(v); return i >= 0 ? i : list.push(v) - 1 }
  of(s: CellStyle): number {
    const font = this.idx(this.fonts, `<font>${s.bold ? '<b/>' : ''}${s.italic ? '<i/>' : ''}<sz val="${s.size ?? 10}"/>${s.color ? `<color rgb="${argb(s.color)}"/>` : ''}<name val="Calibri"/></font>`)
    const fill = s.fill ? this.idx(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.fill)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0
    const b = typeof s.border === 'string' ? { color: s.border, thick: false } : s.border
    const side = (c: string, thick?: boolean) => `<${'%'} style="${thick ? 'medium' : 'thin'}"><color rgb="${argb(c)}"/></${'%'}>`
    const all = (tag: string) => (b ? side(b.color, b.thick).replace(/%/g, tag) : `<${tag}/>`)
    const border = b || s.bottom
      ? this.idx(this.borders, `<border>${all('left')}${all('right')}${all('top')}${b ? all('bottom') : side(s.bottom!).replace(/%/g, 'bottom')}<diagonal/></border>`) : 0
    const align = s.align || s.wrap || s.shrink ? `<alignment${s.align ? ` horizontal="${s.align}"` : ''} vertical="center"${s.wrap ? ' wrapText="1"' : ''}${s.shrink ? ' shrinkToFit="1"' : ''}/>` : '<alignment vertical="center"/>'
    return this.idx(this.xfs, `<xf numFmtId="${s.percent ? 9 : s.index ? 164 : 0}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1"${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}${s.percent || s.index ? ' applyNumberFormat="1"' : ''} applyAlignment="1">${align}</xf>`)
  }
  xml() {
    const list = (tag: string, a: string[], extra = '') => `<${tag} count="${a.length}"${extra}>${a.join('')}</${tag}>`
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + '<numFmts count="1"><numFmt numFmtId="164" formatCode="#.000"/></numFmts>' + list('fonts', this.fonts) + list('fills', this.fills) + list('borders', this.borders)
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' + list('cellXfs', this.xfs)
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
  }
}

function sheetXml(sh: Sheet, st: Styles, drawing: boolean): string {
  const rows = new Map<number, [number, string][]>()
  for (const [k, c] of sh.cells) {
    const [r, col] = k.split(',').map(Number), s = st.of(c.s)
    const v = typeof c.v === 'number' && Number.isFinite(c.v) ? `<c r="${ref(r, col)}" s="${s}"><v>${c.v}</v></c>`
      : c.v === '' ? `<c r="${ref(r, col)}" s="${s}"/>` : `<c r="${ref(r, col)}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(String(c.v))}</t></is></c>`
    rows.set(r, [...(rows.get(r) ?? []), [col, v]])
  }
  for (const r of sh.heights.keys()) if (!rows.has(r)) rows.set(r, [])
  const data = [...rows.keys()].sort((a, b) => a - b).map(r => {
    const ht = sh.heights.get(r)
    return `<row r="${r + 1}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${rows.get(r)!.sort((a, b) => a[0] - b[0]).map(c => c[1]).join('')}</row>`
  }).join('')
  const cols = [...sh.widths].sort((a, b) => a[0] - b[0]).map(([c, w]) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')
  const merges = sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${ref(m[0], m[1])}:${ref(m[2], m[3])}"/>`).join('')}</mergeCells>` : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `${sh.fitPage ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}<sheetViews><sheetView workbookViewId="0"${sh.noGrid ? ' showGridLines="0"' : ''}/></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${data}</sheetData>${merges}`
    + '<pageMargins left="0.25" right="0.25" top="0.3" bottom="0.3" header="0" footer="0"/>'
    + `<pageSetup paperSize="9"${sh.landscape ? ' orientation="landscape"' : ' orientation="portrait"'}${sh.fitPage ? ` fitToWidth="1" fitToHeight="${sh.breaks.length ? 0 : 1}"` : ''}/>`
    + (sh.breaks.length ? `<rowBreaks count="${sh.breaks.length}" manualBreakCount="${sh.breaks.length}">${sh.breaks.map(r => `<brk id="${r}" max="16383" man="1"/>`).join('')}</rowBreaks>` : '')
    + `${drawing ? '<drawing r:id="rId1"/>' : ''}</worksheet>`
}

// Where a picture sits: from its top-left cell (and the offset in it) to the cell its bottom-right
// corner falls in, worked out from the sheet's column widths and row heights. Tied to cells at both
// corners, it grows and shrinks with them, so it stays in its place however Excel sizes the cells
// (another font, another screen) and never runs over the next ones.
function drawingXml(sh: Sheet, firstImage: number): string {
  const colW = (c: number) => colPx(sh.widths.get(c) ?? 8.43), rowH = (r: number) => rowPx(sh.heights.get(r) ?? 15)
  // From a cell and an offset in it, the cell and offset `len` pixels on.
  const walk = (start: number, off: number, len: number, size: (i: number) => number): [number, number] => {
    let i = start, left = off + len
    while (left > size(i)) { left -= size(i); i++ }
    return [i, left]
  }
  const anchor = (tag: 'from' | 'to', col: number, colOff: number, row: number, rowOff: number) =>
    `<xdr:${tag}><xdr:col>${col}</xdr:col><xdr:colOff>${Math.round(colOff * EMU)}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${Math.round(rowOff * EMU)}</xdr:rowOff></xdr:${tag}>`
  // Both corners of a box; an offset wider than its cell moves on to the next cells.
  const place = (b: { col: number; row: number; x?: number; y?: number; w: number; h: number }) => {
    const [col, colOff] = walk(b.col, 0, b.x ?? 0, colW), [row, rowOff] = walk(b.row, 0, b.y ?? 0, rowH)
    const [toCol, toColOff] = walk(col, colOff, b.w, colW), [toRow, toRowOff] = walk(row, rowOff, b.h, rowH)
    return anchor('from', col, colOff, row, rowOff) + anchor('to', toCol, toColOff, toRow, toRowOff)
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + sh.pictures.map((p, i) => {
      const cx = Math.round(p.w * EMU), cy = Math.round(p.h * EMU)
      return `<xdr:twoCellAnchor editAs="twoCell">${place(p)}`
        + `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 2}" name="Picture ${firstImage + i}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>`
        + `<xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>`
        + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>`
    }).join('')
    + sh.shapes.map((s, i) => {
      const cx = Math.max(1, Math.round(s.w * EMU)), cy = Math.max(1, Math.round(s.h * EMU))
      const p = (q: [number, number]) => `<a:pt x="${Math.round(q[0] * EMU)}" y="${Math.round(q[1] * EMU)}"/>`
      const path = `<a:moveTo>${p(s.points[0])}</a:moveTo>${s.points.slice(1).map(q => `<a:lnTo>${p(q)}</a:lnTo>`).join('')}<a:close/>`
      const color = (c: string, alpha: number) => `<a:solidFill><a:srgbClr val="${c.replace('#', '').toUpperCase()}"><a:alpha val="${Math.round(alpha * 100000)}"/></a:srgbClr></a:solidFill>`
      return `<xdr:twoCellAnchor editAs="oneCell">${place(s)}`
        + `<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${sh.pictures.length + i + 2}" name="${x(s.name)}"/><xdr:cNvSpPr/></xdr:nvSpPr>`
        + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/>`
        + `<a:pathLst><a:path w="${cx}" h="${cy}">${path}</a:path></a:pathLst></a:custGeom>${color(s.fill, s.fillAlpha)}<a:ln w="6350">${color(s.line, s.lineAlpha)}</a:ln></xdr:spPr></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`
    }).join('') + '</xdr:wsDr>'
}

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rels = (list: [string, string, string][]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`

// Sheet names: at most 31 characters, none of : \ / ? * [ ], each once.
const sheetName = (n: string, used: Set<string>) => {
  const base = (n.replace(/[:\\/?*[\]]/g, ' ').trim() || 'Sheet').slice(0, 31)
  let name = base, k = 2
  while (used.has(name.toLowerCase())) name = `${base.slice(0, 28)} ${k++}`
  used.add(name.toLowerCase())
  return name
}

export function xlsx(sheets: Sheet[]): Uint8Array {
  const st = new Styles(), files: Record<string, Uint8Array> = {}, used = new Set<string>()
  let image = 1, drawings = 0
  sheets.forEach((sh, i) => {
    const n = i + 1, hasPics = sh.pictures.length > 0 || sh.shapes.length > 0
    if (hasPics) {
      const d = ++drawings, first = image
      files[`xl/worksheets/_rels/sheet${n}.xml.rels`] = strToU8(rels([['rId1', 'drawing', `../drawings/drawing${d}.xml`]]))
      files[`xl/drawings/drawing${d}.xml`] = strToU8(drawingXml(sh, first))
      if (sh.pictures.length) files[`xl/drawings/_rels/drawing${d}.xml.rels`] = strToU8(rels(sh.pictures.map((p, k) => [`rId${k + 1}`, 'image', `../media/image${first + k}.${p.type === 'png' ? 'png' : 'jpeg'}`])))
      sh.pictures.forEach((p, k) => { files[`xl/media/image${first + k}.${p.type === 'png' ? 'png' : 'jpeg'}`] = p.data })
      image += sh.pictures.length
    }
    files[`xl/worksheets/sheet${n}.xml`] = strToU8(sheetXml(sh, st, hasPics))
  })
  const names = sheets.map(s => sheetName(s.name, used))
  files['xl/workbook.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${names.map((nm, i) => `<sheet name="${x(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`)
  files['xl/_rels/workbook.xml.rels'] = strToU8(rels([...sheets.map((_, i): [string, string, string] => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), [`rId${sheets.length + 1}`, 'styles', 'styles.xml']]))
  files['xl/styles.xml'] = strToU8(st.xml())
  files['_rels/.rels'] = strToU8(rels([['rId1', 'officeDocument', 'xl/workbook.xml']]))
  files['[Content_Types].xml'] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    + Array.from({ length: drawings }, (_, i) => `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('')
    + '</Types>')
  return zipSync(files, { level: 6 })
}
