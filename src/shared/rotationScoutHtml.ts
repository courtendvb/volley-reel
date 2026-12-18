// The rotation scouting sheet (rotationScout.ts) as an A4 portrait page of HTML, for the screen and the
// PDF alike: the team at the top, then the six rotations in two columns (P1, P6, P5 down the left,
// P4, P3, P2 down the right). Each: its name with N / SO / FBSO, a court chart on the left (the team on
// the far half, the net across the middle, so their left is on the right) and eight small tables.
import { mix } from './overlayDraw'
import { codeColor, hasPlaceColor, placeColor } from './seasonColors'
import { formationOf, runsOf, type RunEdits, type TeamRuns } from './rotationRuns'
import { PLACES, type Place, type Rotation, type RotationScout, type TableData } from './rotationScout'
import { CSS, dateOf, esc, pc, ROLE_FILL } from './serveScoutHtml'
import type { TeamPt } from './rotationBoard'

// What the chart shows on each side of the net, chosen apart: on the team's own, the formation, the
// run-ins and the shares of the sets; on the other, each usual course (a line or a cone) or every course.
export const OPP_KINDS = ['course', 'cone', 'lines', 'none'] as const
export type OppKind = typeof OPP_KINDS[number]
export interface ChartLook { formation: boolean; runs: boolean; share: boolean; opp: OppKind }
export const DEFAULT_CHART: ChartLook = { formation: true, runs: true, share: false, opp: 'course' }
const USUAL_COLOR: Record<Place, string> = { left: '#2563EB', middle: '#16A34A', right: '#DC2626', pipe: '#7C3AED' }
export const colorOf = (p: Place) => placeColor(p, USUAL_COLOR[p])
// A usual course or its cone: the season's colour of the code, else the place's.
const courseColor = (s: { place: Place; code?: string }) => (s.code ? codeColor(s.code) : undefined) ?? colorOf(s.place)
const NO_ROLE = '#94A3B8'
// The positions in the lines' legend, in the app's colours.
const ROLES_SHOWN = ['OH', 'MB', 'OP', 'S'] as const
// A court table's places, lightly in their colours.
const USUAL_TINT: Record<Place, string> = { left: '#DBEAFE', middle: '#DCFCE7', right: '#FEE2E2', pipe: '#EDE9FE' }
export const tintOf = (p: Place) => (hasPlaceColor(p) ? mix(colorOf(p), '#FFFFFF', 0.84) : USUAL_TINT[p])

// The court is 100 wide and 200 long; a point of the team's frame on it.
const W = 100, L = 200
const at = (p: TeamPt): [number, number] => [(1 - p.u) * W, p.v * L]
const xy = (p: TeamPt) => at(p).map(n => n.toFixed(1)).join(' ')
const text = (x: number, y: number, s: string, size = 9, color = '#0F172A') =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${color}" stroke="#FFFFFF" stroke-width="2.2" paint-order="stroke">${esc(s)}</text>`
const within = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
// A point `reach` metres from a cone's apex at an angle, kept on the picture.
const out = (apex: TeamPt, angle: number, reach: number): TeamPt => ({ u: within(apex.u + (Math.sin(angle) * reach) / 9, -0.03, 1.03), v: within(apex.v + (Math.cos(angle) * reach) / 18, 0, 1.01) })
const arrow = (path: string, color: string) => `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.6" marker-end="url(#head)"/>`

// The receiving six: the front row ringed red, the libero dark.
const players = (r: Rotation, edits?: RunEdits) => formationOf(r, edits).map(s => {
  const [x, y] = at(s.at)
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7.5" fill="${s.libero ? '#334155' : '#FFFFFF'}" stroke="${s.front ? '#DC2626' : '#334155'}" stroke-width="1.4"/>`
    + `<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${s.libero ? '#FFFFFF' : '#0F172A'}">${s.jersey}</text>`
}).join('')

// Each usual spiker's run in (rotationRuns.ts: drawn by shape, or by hand).
const runIns = (r: Rotation, edits?: RunEdits) => runsOf(r, edits).map(x => arrow(`M ${xy(x.start)} C ${xy(x.c1)}, ${xy(x.c2)}, ${xy(x.end)}`, colorOf(x.place))).join('')

// The share of the sets where they are hit from; the hitters' numbers too when the six aren't drawn.
const SHARE_AT: Record<Place, TeamPt> = { left: { u: 0.17, v: 0.43 }, middle: { u: 0.5, v: 0.43 }, right: { u: 0.83, v: 0.43 }, pipe: { u: 0.5, v: 0.28 } }
function shares(r: Rotation, numbers: boolean): string {
  const values = PLACES.map(p => {
    const [x, y] = at(SHARE_AT[p])
    return text(x, y, r.shareN ? `${Math.round((r.shares[p] ?? 0) * 100)}%` : '–', 12, colorOf(p))
  }).join('')
  const nos = numbers ? r.spikers.map(s => { const [x, y] = at(SHARE_AT[s.place]); return text(x, y - 12, `#${s.jersey}`, 8, '#475569') }).join('') : ''
  return values + nos + text(W - 10, 9, `n ${r.shareN}`, 7, '#475569')
}

// The middle of each usual course, from just past the net so it stands apart from the run.
const PAST_NET = 0.53
const courses = (r: Rotation) => r.spikers.map(s => {
  if (!s.course) return ''
  const { apex } = s.course, end = out(apex, (s.course.from + s.course.to) / 2, s.course.reach)
  if (end.v <= PAST_NET) return ''
  const k = Math.max(0, (PAST_NET - apex.v) / (end.v - apex.v))
  return arrow(`M ${xy({ u: apex.u + (end.u - apex.u) * k, v: apex.v + (end.v - apex.v) * k })} L ${xy(end)}`, courseColor(s))
}).join('')

// Each usual course as a cone, with whose it is.
const cones = (r: Rotation) => r.spikers.map(s => {
  const c = s.course
  if (!c) return ''
  const rim = Array.from({ length: 9 }, (_, i) => out(c.apex, c.from + ((c.to - c.from) * i) / 8, c.reach))
  const [x, y] = at(rim[4])
  return `<polygon points="${[c.apex, ...rim].map(p => at(p).join(',')).join(' ')}" fill="${courseColor(s)}" fill-opacity="0.35" stroke="${courseColor(s)}" stroke-width="0.8"/>`
    + text(within(x, 8, 92), within(y, 110, 198), `#${s.jersey}`, 9, courseColor(s))
}).join('')

// Every attack's course in the latest matches, in the colour of the attacker's position.
const lines = (r: Rotation) => r.recent.map(a => {
  if (!a.line) return ''
  const color = a.role ? ROLE_FILL[a.role] : NO_ROLE
  const [x1, y1] = at(a.line.from), [x2, y2] = at(a.line.to)
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="0.9" stroke-opacity="0.8"/>`
    + `<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="1.4" fill="${color}"/>`
}).join('')

// Cones and every-course lines start where the ball is hit: only their part past the net is shown, so
// the other side is the team's own.
const pastNet = (s: string) => `<clipPath id="past-net"><rect x="-6" y="${L / 2}" width="${W + 12}" height="${L / 2 + 6}"/></clipPath><g clip-path="url(#past-net)">${s}</g>`
const OPP: Record<OppKind, (r: Rotation) => string> = { course: courses, cone: r => pastNet(cones(r)), lines: r => pastNet(lines(r)), none: () => '' }

export function rotationChart(r: Rotation, look: ChartLook = DEFAULT_CHART, edits?: RunEdits): string {
  const attackLines = [L / 3, (L * 2) / 3].map(y => `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="#CBD5E1" stroke-width="0.8"/>`).join('')
  const own = (look.runs ? runIns(r, edits) : '') + (look.formation ? players(r, edits) : '') + (look.share ? shares(r, !look.formation) : '')
  return `<svg class="chart" viewBox="-6 -4 112 210" overflow="visible" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">`
    + '<defs><marker id="head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>'
    + `<rect x="0" y="0" width="${W}" height="${L}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1"/>${attackLines}`
    + `<line x1="-4" y1="${L / 2}" x2="${W + 4}" y2="${L / 2}" stroke="#0F172A" stroke-width="2.2"/>${own}${OPP[look.opp](r)}</svg>`
}

function table(t: TableData): string {
  const cols = t.kind === 'grid' ? 3 : t.head.length
  const caption = `<thead><tr><th colspan="${cols}">${esc(t.title)} <em>(${t.n})</em></th></tr></thead>`
  // Every table of a kind is as tall in every rotation: a court table keeps its note's line, a list its
  // four rows.
  if (t.kind === 'grid') {
    const cell = (c: typeof t.cells[number]) => (c.hidden ? '<td class="out"></td>'
      : `<td${c.hot ? ' class="hot"' : ''} style="background:${tintOf(c.place)}"><s style="color:${colorOf(c.place)}">${c.zone}</s>${c.value}${c.sub ? `<i>${c.sub}</i>` : ''}</td>`)
    const row = (from: number) => `<tr class="zone">${t.cells.slice(from, from + 3).map(cell).join('')}</tr>`
    return `<table>${caption}<tbody>${row(0)}${row(3)}<tr><td class="foot" colspan="3">${t.foot ? esc(t.foot) : '&nbsp;'}</td></tr></tbody></table>`
  }
  const rows = Array.from({ length: Math.max(4, t.rows.length) }, (_, i) => t.rows[i] ?? t.head.map(() => ''))
  return `<table>${caption}<tbody><tr class="h">${t.head.map(h => `<td>${esc(h)}</td>`).join('')}</tr>${rows.map(row => `<tr>${row.map(v => `<td>${v ? esc(v) : '&nbsp;'}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}

function block(r: Rotation, look: ChartLook, edits?: RunEdits): string {
  const { n, won, firstBall } = r.rate
  const per = r.tables.length / 2
  const column = (from: number) => `<div class="tables${per < 4 ? ' tall' : ''}">${r.tables.slice(from, from + per).map(table).join('')}</div>`
  return `<section class="rot"><div class="rhead"><b>P${r.rot}</b><table><tr><td>N</td><td>SO</td><td>FBSO</td></tr><tr><th>${n}</th><th>${n ? pc(won / n) : '–'}</th><th>${n ? pc(firstBall / n) : '–'}</th></tr></table></div>`
    + `<div class="body">${rotationChart(r, look, edits)}${column(0)}${column(per)}</div><div class="memo"><i></i><i></i><i></i></div></section>`
}

// What the chart's two sides show, in words, for the foot of the page.
export function chartNote(r: Pick<RotationScout, 'shareRec' | 'recent'>, look: ChartLook): string {
  const own = [
    ...(look.formation ? ['serve receive (the usual 5-1 formation, not from the DVW; front row ringed red)'] : []),
    ...(look.runs ? ['each usual spiker\'s run in (estimated, not from the DVW)'] : []),
    ...(look.share ? [`share of the sets after ${r.shareRec === 'all' ? 'reception' : `a ${r.shareRec.split('').join(' or ')} reception`} (n: how many)`] : []),
  ]
  const opp: Record<OppKind, string> = {
    course: 'each usual spiker\'s course', cone: 'each usual spiker\'s course as a cone',
    lines: `every attack's course in the latest ${r.recent} ${r.recent === 1 ? 'match' : 'matches'}, in the colour of the attacker's position (grey: none set)`, none: '',
  }
  return `Chart: ${[...own, opp[look.opp]].filter(Boolean).join(', ') || 'the court'}`
}
export const SHEET_NOTE = 'Rallies the team received, by the rotation at the reception (P: the setter\'s zone) · SO: rallies won · FBSO: won by a kill with the first attack · Court tables: set %, net at the bottom, zones 1 · Pipe · 5 over 2 3 4; not shown or counted: zone 5, zone 1 in P1 P6 P5, zone 2 in P4 P3 P2 · REC and setter call tables: first attacks; TRANSITION: later attacks of those rallies; ATTACKERS, COMBINATIONS: all attacks of those rallies · (n): how many are counted'

export function rotationScoutHtml(r: RotationScout, look: ChartLook = DEFAULT_CHART, logo?: string, runs: TeamRuns = {}): string {
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  const column = (from: number) => `<div class="col">${r.rotations.slice(from, from + 3).map(x => block(x, look, runs[x.rot])).join('')}</div>`
  const note = chartNote(r, look)
  const legend = look.opp === 'lines' ? `<div class="legend" style="grid-template-columns: repeat(4, auto)">${ROLES_SHOWN.map(x => `<span><i style="background:${ROLE_FILL[x]}"></i>${x}</span>`).join('')}</div>` : ''
  return `<!doctype html><html><head><meta charset="utf-8"><title>Rotation scouting</title><style>${CSS}${ROTATION_CSS}</style></head><body><div class="page">`
    + `<header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(r.name)}</h1><div class="sub">Side-out by rotation · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}</div></div>${legend}</header>`
    + `<div class="rots">${column(0)}${column(3)}</div><footer>${esc(note)} · ${esc(SHEET_NOTE)}</footer></div></body></html>`
}

const ROTATION_CSS = `
.rots { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: minmax(0, 1fr); gap: 3mm; margin-top: 1.5mm; flex: 1; min-height: 0; }
.col { display: grid; grid-template-rows: repeat(3, minmax(0, 1fr)); gap: 1.5mm; min-width: 0; min-height: 0; }
.rot { border-top: 1.5px solid #0F172A; padding-top: 0.8mm; display: flex; flex-direction: column; min-height: 0; }
.memo { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.memo i { flex: 1; border-bottom: 1px solid #CBD5E1; }
.rhead { display: flex; justify-content: space-between; align-items: end; }
.rhead b { font-size: 17px; line-height: 1; }
.rhead table { border-collapse: collapse; font-size: 8px; text-align: center; }
.rhead td, .rhead th { border: 1px solid #94A3B8; width: 11mm; padding: 0 2px; line-height: 1.25; }
.rhead th { font-size: 10.5px; }
.body { display: grid; grid-template-columns: 37% minmax(0, 1fr) minmax(0, 1fr); gap: 1mm; margin-top: 1mm; }
svg.chart { display: block; width: 100%; height: auto; align-self: start; }
/* the tables' columns are as tall as the chart: its rows stretch to fill them */
.tables { display: flex; flex-direction: column; gap: 0.5mm; }
.tables table { flex: 1 0 auto; }
.tables table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 7.5px; text-align: center; font-variant-numeric: tabular-nums; }
.tables th { font-size: 7.5px; background: #E2E8F0; border: 1px solid #94A3B8; padding: 0; line-height: 1.15; }
.tables th em { font-style: normal; font-weight: 400; color: #475569; }
.tables td { border: 1px solid #CBD5E1; padding: 0; line-height: 1.1; height: 8px; overflow: hidden; white-space: nowrap; }
.tables tr.h td { color: #64748B; font-size: 6.5px; }
.tables tr.zone td { height: 14px; font-size: 8px; font-weight: 700; line-height: 1; }
.tables td i { display: block; font-style: normal; font-weight: 400; font-size: 6.5px; color: #475569; line-height: 1; }
.tables td.hot { color: #DC2626; box-shadow: inset 0 0 0 1.5px #DC2626; }
.tables td.foot { font-size: 6px; line-height: 1; color: #475569; }
.tables td s { display: block; text-decoration: none; font-size: 6px; line-height: 1; }
.tables td.out { border-color: transparent; }
.tables.tall { gap: 0.8mm; }
.tables.tall th { font-size: 8.5px; line-height: 1.25; }
.tables.tall tr.zone td { height: 27px; font-size: 11px; }
.tables.tall td s { font-size: 6.5px; margin-bottom: 1px; }
`
