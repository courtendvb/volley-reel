// A report's header and footer: a line of text with a logo at either end, repeated on every page. The
// custom report keeps its own in each form (customReport.ts); the other reports share the project's,
// put around their finished pages by withBands. Pure: no files, no DOM.
import { fontOf, FONTS, type FontId } from './reportFonts'

export const BANDS = ['header', 'footer'] as const
export type BandId = typeof BANDS[number]
export const LOGO_SIDES = ['left', 'right'] as const
export type LogoSide = typeof LOGO_SIDES[number]
export interface BandLook {
  font?: FontId; size?: number // none: the report's own, BAND_PX.base
  bold?: boolean // none: the header is, the footer isn't
  color?: string; back?: string // #rrggbb; none: BAND_COLOR, nothing behind
  align?: 'center' | 'right' // the text; none: to the left
  plain?: boolean // without the rule between it and the page
  left?: string; right?: string // logos, data: URLs
  logo?: number // their height, mm; none: LOGO_MM.base
}
export interface ReportBands { headerText?: string; footerText?: string; numbered?: boolean; headerLook?: BandLook; footerLook?: BandLook }

export const BAND_PX = { min: 6, max: 40, base: 10 }
export const LOGO_MM = { min: 5, max: 40, base: 12 }
export const BAND_COLOR = '#334155'
export const usualBold = (band: BandId) => band === 'header'
export const lookOf = (b: ReportBands, band: BandId): BandLook => b[`${band}Look`] ?? {}

// Where a saved report's earlier version has the same logo as the one after it, this stands for it
// (reportEdits.ts), so a picture isn't kept once for every change.
export const SAME_LOGO = '='
const isLogo = (v: unknown): v is string => typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(v)
const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : undefined)
const within = (v: unknown, r: { min: number; max: number; base: number }) => (typeof v === 'number' && v >= r.min && v <= r.max && v !== r.base ? v : undefined)
const words = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

function readLook(v: unknown, band: BandId, same: boolean): BandLook | undefined {
  if (!v || typeof v !== 'object') return undefined
  const l = v as Record<string, unknown>
  const logo = (x: unknown) => (isLogo(x) || (same && x === SAME_LOGO) ? x as string : undefined)
  const all: BandLook = {
    font: fontOf(l.font), size: within(l.size, BAND_PX), bold: typeof l.bold === 'boolean' && l.bold !== usualBold(band) ? l.bold : undefined,
    color: hex(l.color), back: hex(l.back), align: l.align === 'center' || l.align === 'right' ? l.align : undefined,
    plain: l.plain === true ? true : undefined, left: logo(l.left), right: logo(l.right), logo: within(l.logo, LOGO_MM),
  }
  const kept = Object.entries(all).filter(([, x]) => x !== undefined)
  return kept.length ? Object.fromEntries(kept) : undefined
}
// Read back from a file: only what is known, and only what is not the usual. same: SAME_LOGO is let through.
export function readBands(v: unknown, same = false): ReportBands {
  const r = (v ?? {}) as Record<string, unknown>
  const headerText = words(r.headerText), footerText = words(r.footerText), headerLook = readLook(r.headerLook, 'header', same), footerLook = readLook(r.footerLook, 'footer', same)
  return {
    ...(headerText ? { headerText } : {}), ...(footerText ? { footerText } : {}), ...(r.numbered === true ? { numbered: true } : {}),
    ...(headerLook ? { headerLook } : {}), ...(footerLook ? { footerLook } : {}),
  }
}

function eachLogo<T extends ReportBands>(b: T, next: (logo: string, band: BandId, side: LogoSide) => string | undefined): T {
  let out = b
  for (const band of BANDS) for (const side of LOGO_SIDES) {
    const logo = lookOf(b, band)[side], to = logo && next(logo, band, side)
    if (logo && to !== logo) out = { ...out, [`${band}Look`]: { ...lookOf(out, band), [side]: to } }
  }
  return out
}
// The logos an earlier version shares with the later one left out of it, and put back.
export const withoutSameLogos = <T extends ReportBands>(earlier: T, later: ReportBands): T => eachLogo(earlier, (logo, band, side) => (lookOf(later, band)[side] === logo ? SAME_LOGO : logo))
export const withSameLogos = <T extends ReportBands>(earlier: T, later: ReportBands): T => eachLogo(earlier, (logo, band, side) => (logo === SAME_LOGO ? lookOf(later, band)[side] : logo))

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const shown = (b: ReportBands, band: BandId) => !!(b[`${band}Text`] || lookOf(b, band).left || lookOf(b, band).right || (band === 'footer' && b.numbered))

// One of the two as HTML ('' where it has nothing to show). The page number is filled in once the pages are laid out (reportPages.ts).
export function bandHtml(b: ReportBands, band: BandId): string {
  if (!shown(b, band)) return ''
  const l = lookOf(b, band)
  const style = [
    l.font ? `font-family: ${FONTS[l.font]}` : '', l.size ? `font-size: ${l.size}px` : '', l.bold === undefined ? '' : `font-weight: ${l.bold ? 700 : 400}`,
    l.color ? `color: ${l.color}` : '', l.back ? `background: ${l.back}; padding: 1mm 2.5mm` : '', l.plain ? 'border: 0' : '',
  ].filter(Boolean).join('; ')
  const logo = (url?: string) => (url ? `<img src="${esc(url)}" style="height: ${l.logo ?? LOGO_MM.base}mm" alt="">` : '')
  const number = band === 'footer' && b.numbered ? '<b data-page-number>1 / 1</b>' : ''
  return `<div class="paper-${band === 'header' ? 'heading' : 'footer'}${l.align ? ` to-${l.align}` : ''}"${style ? ` style="${style}"` : ''}>`
    + `<div class="band-side">${logo(l.left)}</div><span>${esc(b[`${band}Text`] ?? '')}</span><div class="band-side">${number}${logo(l.right)}</div></div>`
}

export const BAND_CSS = `
.paper-heading, .paper-footer { flex: none; display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; font-size: 10px; line-height: 1.3; font-synthesis-weight: none; overflow-wrap: anywhere; white-space: pre-wrap; color: ${BAND_COLOR}; }
.paper-heading { font-weight: 700; padding-bottom: 1mm; border-bottom: 1px solid #94a3b8; }
.paper-footer { padding-top: 1mm; border-top: 1px solid #94a3b8; }
.paper-heading.to-center, .paper-footer.to-center { grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr); text-align: center; }
.paper-heading.to-right, .paper-footer.to-right { text-align: right; }
.band-side { display: flex; align-items: center; gap: 3mm; white-space: nowrap; }
.band-side:last-child { justify-content: flex-end; }
.band-side:first-child:not(:empty) { margin-right: 3mm; } .band-side:last-child:not(:empty) { margin-left: 3mm; }
.band-side img { display: block; width: auto; max-width: 60mm; object-fit: contain; }
`

const MM = 96 / 25.4
// How tall it comes out, mm, near enough: full-width characters taken as square, the others as 0.6 of that.
function bandMm(b: ReportBands, band: BandId): number {
  if (!shown(b, band)) return 0
  const l = lookOf(b, band), px = l.size ?? BAND_PX.base, logo = l.left || l.right ? l.logo ?? LOGO_MM.base : 0
  const room = (194 - (l.left ? 30 : 0) - (l.right ? 30 : 0)) * MM
  const lines = (b[`${band}Text`] ?? '').split('\n').reduce((n, line) => n + Math.max(1, Math.ceil([...line].reduce((w, c) => w + (c.charCodeAt(0) > 0xff ? 1 : 0.6), 0) * px / room)), 0)
  return Math.max(logo, (lines * px * 1.3) / MM) + (l.back ? 2 : 1) + 0.5
}

const SHEET_MM = 278 // inside a page of the scouting sheets as printed; on screen 283 (serveScoutHtml.ts CSS)
const SHEET_CSS = `
.band-fit { flex: 1; min-height: 0; position: relative; container-type: size; overflow: hidden; }
.band-body { --tall: ${SHEET_MM}mm; position: absolute; left: 0; top: 0; width: 194mm; height: var(--tall); display: flex; flex-direction: column; padding-top: 1mm; transform-origin: top center; transform: scale(calc(100cqh / var(--tall))); }
@media screen { .band-body { --tall: 283mm; } }
`
const FLOW_CSS = `
.band-table { width: 100%; border-collapse: collapse; } .band-table > * > tr > td { padding: 0; } .band-table > thead > tr > td { padding-bottom: 1.5mm; } .band-table > tfoot > tr > td { padding-top: 1.5mm; }
`
// A finished report with the header and footer on each of its pages.
// sheet: pages of a fixed height (the scouting sheets): what was on one is drawn smaller in the room left, its layout as it was.
// flow: one long page the printer cuts (the match report): a table's head and foot, which it repeats; the
// contents smaller by as much as the two take, so a report of one page stays one.
export function withBands(html: string, b: ReportBands | undefined, kind: 'sheet' | 'flow'): string {
  // The sheets say which page they are themselves, and only the custom report's pages are counted.
  const { numbered: _, ...bands } = b ?? {}
  const head = bandHtml(bands, 'header'), foot = bandHtml(bands, 'footer')
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1]
  if (!body || (!head && !foot)) return html
  const open = '<div class="page">', zoom = Math.max(0.5, 1 - (bandMm(bands, 'header') + bandMm(bands, 'footer') + 3) / 281)
  const pages = body.split(open).slice(1).map(page => {
    const inside = page.slice(0, page.lastIndexOf('</div>'))
    return open + (kind === 'sheet' ? `${head}<div class="band-fit"><div class="band-body">${inside}</div></div>${foot}`
      : `<table class="band-table">${head ? `<thead><tr><td>${head}</td></tr></thead>` : ''}${foot ? `<tfoot><tr><td>${foot}</td></tr></tfoot>` : ''}<tbody><tr><td><div style="zoom: ${zoom.toFixed(3)}">${inside}</div></td></tr></tbody></table>`) + '</div>'
  })
  return html.replace('</style></head>', () => `${BAND_CSS}${kind === 'sheet' ? SHEET_CSS : FLOW_CSS}</style></head>`).replace(body, () => pages.join(''))
}
