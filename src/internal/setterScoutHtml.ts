// The setter scouting sheet (setterScout.ts) as A4 portrait pages of HTML, for the screen and the PDF
// alike, in the serve sheet's look: the team at the top, then each setter (two to a page) with their
// set distribution after the reception: a table per pass (#, +, M.pass), one per middle's call (A, B),
// and the option area: the setter's court seen across the net, each area by how often the setter set
// from it and where those sets went. The place set to most in each is outlined in red.
import { areaName, CALLS, distance, mostSet, NARROW_AT, OPTION_AREAS, PASSES, PLACE_NAMES, setterPages, share, type OptionArea, type SetDist, type SetPlace, type Setter, type SetterScout } from './setterScout'
import { CSS, dateOf, esc, pc, ROLE_FILL } from '../shared/serveScoutHtml'

// The places' colours (as set distribution has them, the pipe black as on the paper sheets).
export const PLACE_FILL: Record<SetPlace, string> = { pipe: '#0F172A', right: '#DC2626', middle: '#16A34A', left: '#2563EB' }
// The tables' headings: the passes light, the calls strong.
export const CAPTION: Record<string, { fill: string; color: string }> = {
  '#': { fill: '#DBEAFE', color: '#0F172A' }, '+': { fill: '#DCFCE7', color: '#0F172A' }, '!': { fill: '#FFEDD5', color: '#0F172A' },
  KA: { fill: '#4F63C9', color: '#FFFFFF' }, KB: { fill: '#E11D48', color: '#FFFFFF' },
}
// An option area's colour: the option zone always grey (only its size says something); a side area
// (zones 2 and 9, 4 and 7) red when SHORT, blue when LONG (setterScout distance), the stronger the
// clearer; grey with nothing set to either side.
export const DISTANCE_FILL = { short: '#DC2626', long: '#2563EB' }
export function areaFill(d: SetDist, a: OptionArea = 'option'): { fill: string; opacity: number; ink: string } {
  if (a === 'option') return { fill: '#6B7280', opacity: 0.92, ink: '#FFFFFF' } // always grey; only its size changes
  const k = distance(a, d)
  if (k) { const opacity = 0.45 + 0.55 * k.clear; return { fill: DISTANCE_FILL[k.kind], opacity, ink: opacity < 0.55 ? '#0F172A' : '#FFFFFF' } }
  return d.n ? { fill: '#94A3B8', opacity: 0.6, ink: '#0F172A' } : { fill: '#CBD5E1', opacity: 0.5, ink: '#64748B' }
}

const cell = (d: SetDist, p: SetPlace) => `<td class="v${mostSet(d) === p ? ' hot' : ''}" style="color:${PLACE_FILL[p]}">${d.n ? pc(share(d, p)) : '–'}</td>`

// A table of where the sets went: N and the pipe over Zone2/1, Quick and Zone4.
function table(label: string, id: string, d: SetDist): string {
  const c = CAPTION[id]
  const h = (p: SetPlace) => `<td class="h" style="background:${PLACE_FILL[p]}">${PLACE_NAMES[p]}</td>`
  return `<table class="dist"><tr><th colspan="3" style="background:${c.fill};color:${c.color}">${esc(label)}</th></tr>`
    + `<tr><td class="k">N</td>${h('pipe')}<td class="blank"></td></tr><tr><td class="n">${d.n}</td>${cell(d, 'pipe')}<td class="blank"></td></tr>`
    + `<tr>${h('right')}${h('middle')}${h('left')}</tr><tr>${cell(d, 'right')}${cell(d, 'middle')}${cell(d, 'left')}</tr></table>`
}

// The setter's court seen across the net (the net at the bottom, their end line at the top, narrower
// as further away), so their zone 2 is on the left: x across 0–1 as drawn, d from the net (0) to
// their end line (1).
const CW = 300, CH = 176, BOTTOM = CH - 4, PERSP = 0.55
const scale = (d: number) => 1 / (1 + PERSP * d)
const place = (x: number, d: number): [number, number] => {
  const k = (BOTTOM - 6) * (1 + PERSP) // their end line at the top
  return [CW / 2 + (x - 0.5) * (CW - 8) * scale(d), BOTTOM - k * d * scale(d)]
}
const pt = ([x, y]: [number, number]) => `${x.toFixed(1)},${y.toFixed(1)}`
const quad = (x0: number, x1: number, d0: number, d1: number) => [place(x0, d0), place(x1, d0), place(x1, d1), place(x0, d1)]
// Where each area lies (as drawn: zone 2 and 9 on the left, 4 and 7 on the right).
const AREA_AT: Record<OptionArea, [number, number, number, number]> = {
// SHORT and LONG at the net and a row back fill half the court's depth together (4.5 m, 2.25 m each);
// the option zone is as deep as those at the net.
  short1: [0, 1 / 3, 0, 1 / 4], option: [1 / 3, 2 / 3, 0, 1 / 4], long1: [2 / 3, 1, 0, 1 / 4],
  short2: [0, 1 / 3, 1 / 4, 1 / 2], long2: [2 / 3, 1, 1 / 4, 1 / 2],
}
// The option zone halved (setterScout NARROW_AT): half as deep, by the net.
const NARROW_AT_AREAS: Partial<Record<OptionArea, [number, number, number, number]>> = { option: [1 / 3, 2 / 3, 0, 1 / 8] }

export function optionCourt(s: Setter): string {
  const all = OPTION_AREAS.reduce((n, a) => n + s.areas[a].n, 0)
  const outline = `<polygon points="${quad(0, 1, 0, 1).map(pt).join(' ')}" fill="#FEE2E2" stroke="#0F172A" stroke-width="1.2"/>`
  const lines = [1 / 3].map(d => `<line x1="${place(0, d)[0]}" y1="${place(0, d)[1]}" x2="${place(1, d)[0]}" y2="${place(1, d)[1]}" stroke="#FCA5A5" stroke-width="0.6"/>`).join('')
  const areas = OPTION_AREAS.map(a => {
    const [x0, x1, d0, d1] = (s.narrow ? NARROW_AT_AREAS[a] : undefined) ?? AREA_AT[a], q = quad(x0 + 0.01, x1 - 0.01, d0 + 0.015, d1 - 0.015), d = s.areas[a]
    const mid = (d0 + d1) / 2, [cx] = place((x0 + x1) / 2, mid), top = place(0, d1)[1], bottom = place(0, d0)[1], k = scale(mid)
    const f = (n: number) => (n * k).toFixed(1), y = (t: number) => (top + (bottom - top) * t).toFixed(1)
    const best = mostSet(d), wide = place(x1, mid)[0] - place(x0, mid)[0] > 84 * k // room for the four shares in a row
    const v = (p: SetPlace) => `<tspan fill="${PLACE_FILL[p]}"${p === best ? ` font-size="${f(11)}" font-weight="900"` : ''}>${Math.round(share(d, p) * 100)}</tspan>`
    const dot = '<tspan fill="#94A3B8" font-weight="400"> · </tspan>'
    const line = (ps: SetPlace[], t: number) => `<text x="${cx.toFixed(1)}" y="${y(t)}" text-anchor="middle" font-size="${f(9)}" font-weight="700">${ps.map(v).join(dot)}</text>`
    const pw = wide ? 88 * k : 40 * k, ph = wide ? 13.5 * k : 24 * k, py = Number(y(0.86)) - (wide ? 10 * k : 21 * k)
    const pill = d.n ? `<rect x="${(cx - pw / 2).toFixed(1)}" y="${py.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="${f(3)}" fill="#FFFFFF" fill-opacity="0.95"/>` : ''
    const shares = !d.n ? '' : wide ? line(['pipe', 'right', 'middle', 'left'], 0.86) : line(['pipe', 'right'], 0.7) + line(['middle', 'left'], 0.86)
    const count = `${d.n} <tspan font-size="${f(8)}">(${all ? pc(d.n / all) : '–'})</tspan>`
    const { fill, opacity, ink } = areaFill(d, a), label = areaName(a, d)
    const shape = `<polygon points="${q.map(pt).join(' ')}" fill="${fill}" fill-opacity="${opacity.toFixed(2)}" stroke="#FFFFFF" stroke-width="0.8"/>`
    // A shallow area (the halved option zone): the name and the count on one line, over the shares.
    if (d1 - d0 < 0.2) return shape + `<text x="${cx.toFixed(1)}" y="${y(0.36)}" text-anchor="middle" font-size="${f(7.5)}" font-weight="700" fill="${ink}">${esc(label)} <tspan font-weight="400">${d.n} (${all ? pc(d.n / all) : '–'})</tspan></text>${pill}${shares}`
    const words = wide ? [label] : label.split(' ')
    const name = words.map((w, i) => `<text x="${cx.toFixed(1)}" y="${y(wide ? 0.3 : 0.18 + i * 0.14)}" text-anchor="middle" font-size="${f(label.length > 12 ? 8.5 : wide ? 11 : 9)}" font-weight="700" fill="${ink}">${esc(w)}</text>`).join('')
    return shape + name + `<text x="${cx.toFixed(1)}" y="${y(wide ? 0.55 : 0.47)}" text-anchor="middle" font-size="${f(10)}" fill="${ink}">${count}</text>${pill}${shares}`
  }).join('')
  const net = `<line x1="${place(0, 0)[0] - 4}" y1="${BOTTOM + 1}" x2="${place(1, 0)[0] + 4}" y2="${BOTTOM + 1}" stroke="#0F172A" stroke-width="2.5"/>`
  return `<svg class="option" viewBox="0 0 ${CW} ${CH}" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">${outline}${lines}${areas}${net}</svg>`
}

function block(s: Setter, photo?: string): string {
  const role = s.role ? `<span class="role" style="background:${ROLE_FILL[s.role]};color:${s.role === 'S' ? '#0F172A' : '#FFFFFF'}">${s.role}</span>` : '<span class="role none">–</span>'
  const t = s.total
  const totals = (['pipe', 'right', 'middle', 'left'] as SetPlace[]).map(p => `<span>${PLACE_NAMES[p]} <b style="color:${PLACE_FILL[p]}">${pc(share(t, p))}</b></span>`).join('')
  return `<section class="setter"><div class="head">${photo ? `<img class="photo" src="${photo}" alt="">` : ''}<div class="id">${role}<b class="no">${s.jersey}</b></div>`
    + `<div class="head-text"><span class="name">${esc(s.name)}</span></div><div class="sstats"><span class="att">${t.n} <em>sets after reception</em></span>${totals}</div></div>`
    + `<div class="passes">${PASSES.map(p => table(p.label, p.id, s.passes[p.id] ?? { n: 0, by: { pipe: 0, right: 0, middle: 0, left: 0 } })).join('')}</div>`
    + `<div class="lower"><div class="area"><div class="ctitle"><b>OPTION AREA</b> <span>where the setter set from · sets (share) · Pipe · Z2/1 · Quick · Z4 % · colour: sides red SHORT / blue LONG${s.narrow ? ` · <b class="narrow">+ pass Quick ${pc(share(s.passes['+']!, 'middle'))} ≤ ${pc(NARROW_AT)}: option zone halved</b>` : ''}</span></div>${optionCourt(s)}</div>`
    + `<div class="calls">${CALLS.map(c => table(c.label, c.id, s.calls[c.id] ?? { n: 0, by: { pipe: 0, right: 0, middle: 0, left: 0 } })).join('')}</div></div>`
    + '<div class="note"></div><div class="note"></div></section>'
}

// photos: by player key, data: URLs; logo: the team's, at the top left.
export function setterScoutHtml(r: SetterScout, photos: Record<string, string> = {}, logo?: string): string {
  const pages = setterPages(r.setters)
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  const legend = (['pipe', 'right', 'middle', 'left'] as SetPlace[]).map(p => `<span><i style="background:${PLACE_FILL[p]}"></i>${PLACE_NAMES[p]}</span>`).join('')
  const header = (k: number) => `<header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(r.name)}</h1><div class="sub">Setter scouting · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}${pages.length > 1 ? ` · ${k + 1}/${pages.length}` : ''}</div></div>`
    + `<div class="legend">${legend}</div></header>`
  const page = (ss: Setter[], k: number) => `<div class="page">${header(k)}${ss.map(s => block(s, photos[s.key])).join('')}<div class="spring"></div>`
    + '<footer>Sets after the team\'s reception, by where the attack after them came from (Pipe; Zone2/1: zones 2, 1 and 9; Quick: the middle; Zone4: zones 4 and 7); the setter\'s own attacks count in N only · M.pass: reception ! · CALL A / B: setter call KA / KB · Option area: where the set was given (the zone the set is coded with), the sides SHORT (red) when more of their sets went to the attacker on their own side than across, else LONG (blue), stronger the clearer, the quick and the pipe not counting; the option zone grey: option zone 3, the sides zones 2 and 9, 4 and 7; with the quick off a + pass at 28% or less, the option zone is half as deep (sets from the half of zone 3 away from the net, sub-zones A and D, are in no area) · Red outline: the place set to most</footer></div>'
  const body = pages.length ? pages.map(page).join('') : `<div class="page">${header(0)}<p class="empty-note">No sets after reception.</p></div>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>Setter scouting</title><style>${CSS}${SETTER_CSS}</style></head><body>${body}</body></html>`
}

const SETTER_CSS = `
.legend { flex: none; grid-template-columns: auto auto; white-space: nowrap; }
.setter { padding: 2mm 0 1mm; border-bottom: 1px solid #CBD5E1; }
.setter .head { align-items: center; border-bottom: 1px solid #CBD5E1; padding-bottom: 1mm; }
.setter .photo { width: 15mm; height: 19mm; }
.setter .name { font-size: 17px; }
.sstats { margin-left: auto; display: flex; gap: 9px; align-items: baseline; font-size: 9px; white-space: nowrap; }
.sstats b { font-size: 12px; } .sstats .att { font-size: 15px; font-weight: 700; } .sstats .att em { font-style: normal; font-weight: 400; font-size: 8px; color: #64748B; }
.passes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin-top: 2mm; }
.dist { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 11px; text-align: center; }
.dist th { font-size: 11.5px; padding: 2px; border: 1px solid #94A3B8; }
.dist td { border: 1px solid #CBD5E1; padding: 2px 1px; height: 17px; }
.dist td.h { color: #FFFFFF; font-weight: 700; } .dist td.k { color: #475569; } .dist td.n { font-weight: 700; color: #334155; }
.dist td.v { font-size: 13px; font-weight: 700; } .dist td.hot { box-shadow: inset 0 0 0 2px #DC2626; }
.dist td.blank { border-color: transparent transparent #CBD5E1 #CBD5E1; }
.lower { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 4mm; margin-top: 2mm; align-items: start; }
.area .ctitle { font-size: 10px; border-bottom: 1px solid #E2E8F0; padding-bottom: 1px; line-height: 1.25; }
.area .ctitle span { color: #64748B; font-size: 7.5px; } .area .ctitle .narrow { color: #DC2626; }
svg.option { display: block; width: 100%; height: auto; max-height: 62mm; margin-top: 1mm; }
.calls { display: grid; gap: 2.5mm; margin-top: 4mm; }
.setter .note { min-height: 15px; }
.empty-note { color: #64748B; font-size: 11px; }
`
