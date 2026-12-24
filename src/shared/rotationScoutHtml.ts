// The rotation scouting sheet (rotationScout.ts) as an A4 portrait page of HTML, for the screen and the
// PDF alike: the team at the top, then the six rotations in two columns (P1, P6, P5 down the left,
// P4, P3, P2 down the right). Each: its name with N / SO / FBSO, a court chart on the left and eight
// small tables. The team is on the far half (the top), seen from across the net; or, for a team reading
// its own sheet, on the near half (the bottom), with the court tables turned round to match. The chart
// is flat, or tilted: from across the net looking down at 55 degrees, from behind the team at 45.
import { mix } from './overlayDraw'
import { courtFloor, type Floor, type FloorKind, type Rect } from './rotationCourtFloor'
import { codeColor, hasPlaceColor, placeColor } from './seasonColors'
import { formationOf, runsOf, type RunEdits, type TeamRuns } from './rotationRuns'
import { PLACES, type Place, type Rotation, type RotationScout, type TableData } from './rotationScout'
import { CSS, dateOf, esc, pc, ROLE_FILL } from './serveScoutHtml'
import type { TeamPt } from './rotationBoard'

// What the chart shows on each side of the net, chosen apart: on the team's own, the formation, the
// run-ins and the shares of the sets; on the other, each usual course (a line or a cone) or every course.
export const OPP_KINDS = ['course', 'cone', 'lines', 'none'] as const
export type OppKind = typeof OPP_KINDS[number]
export interface ChartLook { formation: boolean; runs: boolean; share: boolean; opp: OppKind; tilt: boolean; bottom: boolean; floor: FloorKind }
export const DEFAULT_CHART: ChartLook = { formation: true, runs: true, share: false, opp: 'course', tilt: false, bottom: false, floor: 'white' }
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

// The court is 100 wide and 200 long. A view puts a point of the team's frame on the picture: from
// straight above, or tilted (a camera behind one end line, looking down at the court's middle).
const W = 100, L = 200
const NET = 2.43, FAR = 34, STAND = 1.35 // the net's height, the camera's distance, a player's disc's height
interface View {
  bottom: boolean // the team is on the near half
  at: (p: TeamPt) => [number, number]
  tilt?: {
    elev: number
    high: number // the picture's height
    on: (x: number, y: number, z?: number) => [number, number, number] // metres to the picture, and the size there
  }
}

// From straight above. The run-in editor draws like this (rotationPlan), so a drag is a point of the court.
export const planPoint = (p: TeamPt, bottom = false): [number, number] => (bottom ? [p.u * W, (1 - p.v) * L] : [(1 - p.u) * W, p.v * L])
export const planTeamPoint = (x: number, y: number, bottom = false): TeamPt => (bottom ? { u: x / W, v: 1 - y / L } : { u: 1 - x / W, v: y / L })

// Metres: x across the 9 m, y from the team's end line (0) to the other one (18), z up.
function tiltedView(bottom: boolean): View {
  const elev = ((bottom ? 45 : 55) * Math.PI) / 180, turn = bottom ? -1 : 1
  const camera = (x: number, y: number, z: number): [number, number, number] => {
    const dx = (x - 4.5) * turn, dy = (y - 9) * turn, k = FAR / (FAR - dy * Math.cos(elev) - z * Math.sin(elev))
    return [dx * k, (dy * Math.sin(elev) - z * Math.cos(elev)) * k, k]
  }
  // The picture is fitted round the court, its surround, the net and a player standing on either end line.
  const fit = [[-0.5, -0.4, 0], [9.5, -0.4, 0], [-0.5, 18.4, 0], [9.5, 18.4, 0], [4.5, 0, STAND + 1], [-0.4, 9, NET + 0.1]].map(([x, y, z]) => camera(x, y, z))
  const left = Math.min(...fit.map(p => p[0])), top = Math.min(...fit.map(p => p[1]))
  const scale = 108 / (Math.max(...fit.map(p => p[0])) - left)
  const on = (x: number, y: number, z = 0): [number, number, number] => {
    const [px, py, k] = camera(x, y, z)
    return [(px - left) * scale - 4, (py - top) * scale, k]
  }
  return {
    bottom,
    at: p => { const [x, y] = on((1 - p.u) * 9, p.v * 18); return [x, y] },
    tilt: { elev, high: (Math.max(...fit.map(p => p[1])) - top) * scale, on },
  }
}
const VIEWS = {
  flat: { top: { bottom: false, at: p => planPoint(p) } as View, bottom: { bottom: true, at: p => planPoint(p, true) } as View },
  tilted: { top: tiltedView(false), bottom: tiltedView(true) },
}
const viewOf = (look: ChartLook) => VIEWS[look.tilt ? 'tilted' : 'flat'][look.bottom ? 'bottom' : 'top']
const xy = (v: View, p: TeamPt) => v.at(p).map(n => n.toFixed(1)).join(' ')
const text = (x: number, y: number, s: string, size = 9, color = '#0F172A') =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${color}" stroke="#FFFFFF" stroke-width="2.2" paint-order="stroke">${esc(s)}</text>`
const within = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
// A point `reach` metres from a cone's apex at an angle, kept on the picture.
const out = (apex: TeamPt, angle: number, reach: number): TeamPt => ({ u: within(apex.u + (Math.sin(angle) * reach) / 9, -0.03, 1.03), v: within(apex.v + (Math.cos(angle) * reach) / 18, 0, 1.01) })
const arrow = (path: string, color: string) => `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.6" marker-end="url(#head)"/>`

// A player's number in a disc: the front row ringed red, the libero dark.
function disc(s: Rotation['formation'][number], x: number, y: number, r: number): string {
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${+r.toFixed(1)}" fill="${s.libero ? '#334155' : '#FFFFFF'}" stroke="${s.front ? '#DC2626' : '#334155'}" stroke-width="1.4"/>`
    + `<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${s.libero ? '#FFFFFF' : '#0F172A'}">${s.jersey}</text>`
}

// The receiving six: flat on the court, or standing on the tilted one (a shadow at the feet and the disc
// above them, the far ones drawn first).
function players(v: View, r: Rotation, edits?: RunEdits): string {
  const six = formationOf(r, edits), tilt = v.tilt
  if (!tilt) return six.map(s => disc(s, ...v.at(s.at), 7.5)).join('')
  return [...six].sort((a, b) => (v.bottom ? b.at.v - a.at.v : a.at.v - b.at.v)).map(s => {
    const [fx, fy] = v.at(s.at), [x, y, k] = tilt.on((1 - s.at.u) * 9, s.at.v * 18, STAND)
    return `<ellipse cx="${fx.toFixed(1)}" cy="${fy.toFixed(1)}" rx="5.5" ry="${(5.5 * Math.sin(tilt.elev)).toFixed(1)}" fill="#0F172A" fill-opacity="0.18"/>`
      + `<line x1="${fx.toFixed(1)}" y1="${fy.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#334155" stroke-width="1.1"/>`
      + disc(s, x, y, 7.2 * k)
  }).join('')
}

// Each usual spiker's run in (rotationRuns.ts: drawn by shape, or by hand).
const runIns = (v: View, r: Rotation, edits?: RunEdits) => runsOf(r, edits).map(x => arrow(`M ${xy(v, x.start)} C ${xy(v, x.c1)}, ${xy(v, x.c2)}, ${xy(v, x.end)}`, colorOf(x.place))).join('')

// The share of the sets where they are hit from; the hitters' numbers too when the six aren't drawn.
const SHARE_AT: Record<Place, TeamPt> = { left: { u: 0.17, v: 0.43 }, middle: { u: 0.5, v: 0.43 }, right: { u: 0.83, v: 0.43 }, pipe: { u: 0.5, v: 0.28 } }
function shares(v: View, r: Rotation, numbers: boolean, squares: boolean): string {
  // Seen from across the net it hides the floor just behind it: the figures stand a little further back.
  // With the squares shaded, a right side hit from zone 1 has its figure there.
  const spot = (p: Place) => (squares && p === 'right' && ![1, 6, 5].includes(r.rot) ? v.at({ u: SHARE_AT.right.u, v: 0.25 })
    : v.at(v.tilt && !v.bottom ? { u: SHARE_AT[p].u, v: SHARE_AT[p].v - 0.04 } : SHARE_AT[p]))
  const values = PLACES.map(p => {
    const [x, y] = spot(p)
    return text(x, y, r.shareN ? `${Math.round((r.shares[p] ?? 0) * 100)}%` : '–', 12, colorOf(p))
  }).join('')
  const nos = numbers ? r.spikers.map(s => { const [x, y] = spot(s.place); return text(x, y - 12, `#${s.jersey}`, 8, '#475569') }).join('') : ''
  // How many, in the right corner of the team's half that is away from the net.
  const count: TeamPt = v.bottom ? { u: 0.9, v: 0.015 } : { u: 0.1, v: v.tilt ? -0.025 : 0.045 }
  return values + nos + text(...v.at(count), `n ${r.shareN}`, 7, '#475569')
}

// The middle of each usual course, from just past the net so it stands apart from the run.
const PAST_NET = 0.53
const courses = (v: View, r: Rotation) => r.spikers.map(s => {
  if (!s.course) return ''
  const { apex } = s.course, end = out(apex, (s.course.from + s.course.to) / 2, s.course.reach)
  if (end.v <= PAST_NET) return ''
  const k = Math.max(0, (PAST_NET - apex.v) / (end.v - apex.v))
  return arrow(`M ${xy(v, { u: apex.u + (end.u - apex.u) * k, v: apex.v + (end.v - apex.v) * k })} L ${xy(v, end)}`, courseColor(s))
}).join('')

// Each usual course as a cone, with whose it is.
const cones = (v: View, r: Rotation) => r.spikers.map(s => {
  const c = s.course
  if (!c) return ''
  const rim = Array.from({ length: 9 }, (_, i) => out(c.apex, c.from + ((c.to - c.from) * i) / 8, c.reach))
  const [x, y] = v.at({ u: within(rim[4].u, 0.08, 0.92), v: within(rim[4].v, 0.55, 0.99) })
  return `<polygon points="${[c.apex, ...rim].map(p => v.at(p).join(',')).join(' ')}" fill="${courseColor(s)}" fill-opacity="0.35" stroke="${courseColor(s)}" stroke-width="0.8"/>`
    + text(x, y, `#${s.jersey}`, 9, courseColor(s))
}).join('')

// Every attack's course in the latest matches, in the colour of the attacker's position.
const lines = (v: View, r: Rotation) => r.recent.map(a => {
  if (!a.line) return ''
  const color = a.role ? ROLE_FILL[a.role] : NO_ROLE
  const [x1, y1] = v.at(a.line.from), [x2, y2] = v.at(a.line.to)
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="0.9" stroke-opacity="0.8"/>`
    + `<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="1.4" fill="${color}"/>`
}).join('')

// Cones and every-course lines start where the ball is hit: only their part past the net is shown, so
// the other side is the team's own. (The net's foot is level on the picture in every view.)
const pastNet = (v: View, s: string) => {
  const net = v.at({ u: 0.5, v: 0.5 })[1], id = `past-net-${v.tilt ? 'tilted' : 'flat'}-${v.bottom ? 'bottom' : 'top'}`
  return `<clipPath id="${id}"><rect x="-20" y="${+(v.bottom ? net - L : net).toFixed(1)}" width="${W + 40}" height="${L}"/></clipPath><g clip-path="url(#${id})">${s}</g>`
}
const OPP: Record<OppKind, (v: View, r: Rotation) => string> = { course: courses, cone: (v, r) => pastNet(v, cones(v, r)), lines: (v, r) => pastNet(v, lines(v, r)), none: () => '' }

const svg = (viewBox: string, body: string) => `<svg class="chart" viewBox="${viewBox}" overflow="visible" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">`
  + '<defs><marker id="head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>'
  + `${body}</svg>`

// The court's paint in a view. Flat, the white court has no surround.
const SURROUND: Rect = [-0.5, -0.4, 9.5, 18.4]
const paintOf = (v: View, look: ChartLook, r: Rotation) => courtFloor(look.floor, (x, y) => v.at({ u: 1 - x / 9, v: y / 18 }), SURROUND, r)

// The court and the net from straight above.
function plan(paint?: Floor): string {
  const line = paint?.line ?? '#0F172A'
  const attackLines = [L / 3, (L * 2) / 3].map(y => `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="${paint?.attack ?? (paint?.court ? '#94A3B8' : '#CBD5E1')}" stroke-width="0.8"/>`).join('')
  const court = `<rect x="0" y="0" width="${W}" height="${L}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1"/>`
  const painted = paint?.court ? `${paint.around}${court}${paint.court}<rect x="0" y="0" width="${W}" height="${L}" fill="none" stroke="${line}" stroke-width="1"/>` : court
  return `${painted}${attackLines}<line x1="-4" y1="${L / 2}" x2="${W + 4}" y2="${L / 2}" stroke="#0F172A" stroke-width="2.2"/>`
}

// The floor and the net as a tilted view's camera sees them.
function floorAndNet(on: NonNullable<View['tilt']>['on'], paint: Floor): { floor: string; net: string } {
  const at = (x: number, y: number, z = 0) => on(x, y, z).slice(0, 2).map(n => n.toFixed(1))
  const corners = [at(0, 0), at(9, 0), at(9, 18), at(0, 18)].join(' ')
  const line = (a: [number, number, number?], b: [number, number, number?], color: string, width: number) => {
    const [x1, y1] = at(...a), [x2, y2] = at(...b)
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`
  }
  const foot = NET - 1
  const mesh = Array.from({ length: 13 }, (_, i) => line([i * 0.75, 9, foot], [i * 0.75, 9, NET], '#64748B', 0.25)).join('')
    + [0, 1, 2].map(i => line([0, 9, foot + i / 3], [9, 9, foot + i / 3], '#64748B', 0.25)).join('')
  return {
    floor: paint.around + `<polygon points="${corners}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1"/>`
      + (paint.court ? `${paint.court}<polygon points="${corners}" fill="none" stroke="${paint.line}" stroke-width="1"/>` : '')
      + [6, 12].map(y => line([0, y], [9, y], paint.attack ?? '#94A3B8', 0.8)).join('') + line([0, 9], [9, 9], paint.line, 1),
    net: `<polygon points="${[at(0, 9, foot), at(9, 9, foot), at(9, 9, NET), at(0, 9, NET)].join(' ')}" fill="#0F172A" fill-opacity="0.07"/>${mesh}`
      + line([0, 9, NET], [9, 9, NET], '#0F172A', 1.8) + [-0.4, 9.4].map(x => line([x, 9], [x, 9, NET + 0.1], '#334155', 1.6)).join(''),
  }
}

const own = (v: View, r: Rotation, look: ChartLook, edits?: RunEdits) =>
  (look.runs ? runIns(v, r, edits) : '') + (look.formation ? players(v, r, edits) : '') + (look.share ? shares(v, r, !look.formation, look.floor === 'share') : '')

// The chart from straight above, for moving players and run-ins by hand (RotationRunEditor).
export function rotationPlan(r: Rotation, look: ChartLook = DEFAULT_CHART, edits?: RunEdits): string {
  const v = viewOf({ ...look, tilt: false })
  return svg('-6 -4 112 210', `${plan(paintOf(v, look, r))}${own(v, r, look, edits)}${OPP[look.opp](v, r)}`)
}

// The sheet's chart. Tilted, the near side goes over the net and the far side under it; seen from across
// the net the team's side goes over it too, so every number reads.
export function rotationChart(r: Rotation, look: ChartLook = DEFAULT_CHART, edits?: RunEdits): string {
  const v = viewOf(look)
  if (!v.tilt) return rotationPlan(r, look, edits)
  const { floor, net } = floorAndNet(v.tilt.on, paintOf(v, look, r)), team = own(v, r, look, edits), other = OPP[look.opp](v, r)
  return svg(`-6 -4 112 ${Math.ceil(v.tilt.high) + 8}`, floor + (v.bottom ? other + net + team : net + team + other))
}

// A court table as the chart shows the court: turned round with the team at the bottom.
export const seenTable = (t: TableData, look: ChartLook): TableData => (look.bottom && t.kind === 'grid' ? { ...t, cells: [...t.cells].reverse() } : t)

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
  const column = (from: number) => `<div class="tables${per < 4 ? ' tall' : ''}">${r.tables.slice(from, from + per).map(t => table(seenTable(t, look))).join('')}</div>`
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
  const floor = look.floor === 'share' ? [`the team's 3 m squares shaded by the share of the sets after ${r.shareRec === 'all' ? 'reception' : `a ${r.shareRec.split('').join(' or ')} reception`} (darker: more)`] : []
  const opp: Record<OppKind, string> = {
    course: 'each usual spiker\'s course', cone: 'each usual spiker\'s course as a cone',
    lines: `every attack's course in the latest ${r.recent} ${r.recent === 1 ? 'match' : 'matches'}, in the colour of the attacker's position (grey: none set)`, none: '',
  }
  return `Chart: ${[...own, ...floor, opp[look.opp]].filter(Boolean).join(', ') || 'the court'}`
}
export const sheetNote = (look: ChartLook) => `Rallies the team received, by the rotation at the reception (P: the setter\'s zone) · SO: rallies won · FBSO: won by a kill with the first attack · Court tables: set %, ${look.bottom ? 'net at the top, zones 4 3 2 over 5 · Pipe · 1' : 'net at the bottom, zones 1 · Pipe · 5 over 2 3 4'}; not shown or counted: zone 5, zone 1 in P1 P6 P5, zone 2 in P4 P3 P2 · REC and setter call tables: first attacks; TRANSITION: later attacks of those rallies; ATTACKERS, COMBINATIONS: all attacks of those rallies · (n): how many are counted`

export function rotationScoutHtml(r: RotationScout, look: ChartLook = DEFAULT_CHART, logo?: string, runs: TeamRuns = {}): string {
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  const column = (from: number) => `<div class="col">${r.rotations.slice(from, from + 3).map(x => block(x, look, runs[x.rot])).join('')}</div>`
  const note = chartNote(r, look)
  const legend = look.opp === 'lines' ? `<div class="legend" style="grid-template-columns: repeat(4, auto)">${ROLES_SHOWN.map(x => `<span><i style="background:${ROLE_FILL[x]}"></i>${x}</span>`).join('')}</div>` : ''
  return `<!doctype html><html><head><meta charset="utf-8"><title>Rotation scouting</title><style>${CSS}${ROTATION_CSS}</style></head><body><div class="page">`
    + `<header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(r.name)}</h1><div class="sub">Side-out by rotation · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}</div></div>${legend}</header>`
    + `<div class="rots">${column(0)}${column(3)}</div><footer>${esc(note)} · ${esc(sheetNote(look))}</footer></div></body></html>`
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
