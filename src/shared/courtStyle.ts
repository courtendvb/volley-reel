// How the court tab draws (court.ts): the grid, the zones and the player's marks, kept per kind of play.
import { DEFAULT_SET_CHART, DEFAULT_SET_COURT, cleanSetChart, cleanSetCourt, cleanSetFilter, setFilterCount, type SetFilter, type SetChartStyle, type SetCourtStyle } from './setChart'
import { DEFAULT_CHART, cleanChart, type ChartStyle } from './chart'
import { isMarkRange, type MarkRange } from './markRange'
import { isLandingFx, type LandingFx } from './courtFx'
import { cleanZoomBefore, cleanZoomScale, cleanZoomSec } from './autoZoom'

export interface GridStyle {
  grid: boolean
  gridSide?: 'top' | 'bottom' // the grid on only the far half (top of the picture) or the near half (bottom); none: the whole court
  color: string
  opacity: number // 0..1
  lineWidth: number // px at 720p, scaled with the picture like the annotations
  playZones: boolean
  flight?: boolean // with the points: the ball's path as a curve
  forecast?: boolean // 先読み (courtForecast.ts): before a serve or attack, the flight's dashed ghost, the landing's ring and zone and a count-in ring on the hit; on unless false
  resultMark?: boolean // 着弾のあと (courtResult.ts): a badge over the landing with its result (ace / kill, error, blocked, or the evaluation symbol); on unless false
  resultTint?: boolean // the curve and the landing point in the result's colour once it has landed; on unless false
  flightStill?: boolean // the whole curve shown for the clip, instead of growing as the play goes
  setSpot?: boolean // セット位置: on the selected attack, where the set before it was given from (court.ts setSpotOf)
  heat?: boolean // on a serve or attack: a heatmap of where the player's shots of that skill landed
  ripple?: boolean // on the selected serve or attack: a ripple of light from where it landed, for 3 s (courtHeat.ts); a heatmap shows as it always does
  rippleKind?: LandingFx // what plays at the landing when `ripple` is on: the ripple (default), lock, flash or trail (courtFx.ts)
  rippleLead?: number // how many seconds before the landing the ripple starts (the landing is the DVW's, to the second); below 0, after it
  rippleColor?: string // the ripple's colour, unless the usual gold
  zoom?: boolean // オート・ズーム (autoZoom.ts): the picture closes in on the selected play's player around the touch
  zoomScale?: number // how far in, unless the usual 1.8x
  zoomBefore?: number // how many seconds before the touch it starts, unless the usual 0.8 (below 0: after it)
  zoomSec?: number // how long it lasts, unless the usual 1.6
  touchGrade?: boolean // 評価 (courtGrade.ts): on the selected reception or dig, its evaluation over where it was touched, as it is played
  grades?: GradeStyle // on a reception or dig: the player's others by their evaluation (courtGrade.ts); none: off
  setBall?: boolean // セットの軌道 (strobe.ts): on the selected set, or the set before the selected attack, the real ball cut out along its path
  heatOpacity?: number // 0..1, the heatmap at its thickest; on slides too
  setNoteLang?: 'ja' | 'en' // the language of the note saying what the set distribution on the court is; none: the interface's
  noLift?: boolean // no dashed line from the floor up to a point in the air
  serveFlights?: boolean // on a serve: all the player's serves flying with it
  landings?: boolean // on a serve or attack: where the player's shots landed, as points
  cones?: boolean // on an attack: the player's shots of that code as cones across the court
  coneColor?: string // their colour, unless the usual one
  chart?: ChartStyle // on an attack: the player's direction chart over the picture; none: off
  setChart?: SetChartStyle // on a set or the attack after one: the setter's distribution in that rotation, as a chart in a corner; none: off
  setFilter?: SetFilter // what the setter's sets above are kept to: rotations, setter calls, the other team's rotations
  range?: MarkRange // which shots all of the above are made from (markRange.ts); none: every shot of the player
  setCourt?: SetCourtStyle // the same laid on the court in the picture: where the sets were given, or each place's share; none: off
  // The marks of the player's other plays above, kept apart for each kind of play selected: a serve, an
  // attack or a set shows its own. When there, these win over the fields above (markStyle).
  bySkill?: Partial<Record<MarkSkill, PlayerMarkStyle>>
  detail: 'zone' | 'sub' | 'point' // the play's zones as whole zones, their sub-zones, or the scout's clicks as points; each falls back to the zone where the DVW lacks it
}

export type MarkSkill = 'S' | 'A' | 'E'
// The player's receptions or digs by evaluation: each as its symbol where it was touched (dots), and the
// zones' share of # and +, by the zone it was played in ('end') or the one the ball came from ('start').
// Which of them: digs after the team's own block touch left out (none, the usual: their point is off where the
// block turned the ball), kept, or alone; digs of hard hits or of soft ones and tips; receptions of one kind of serve.
export interface GradeStyle { dots?: boolean; zones?: 'end' | 'start'; block?: 'with' | 'only'; shot?: 'hard' | 'soft'; serve?: 'Q' | 'M' | 'H' }
const cleanGrades = (x: unknown): GradeStyle | undefined => {
  if (!x || typeof x !== 'object') return undefined
  const o = x as Record<string, unknown>, out: GradeStyle = {}
  if (o.dots) out.dots = true
  if (o.zones === 'end' || o.zones === 'start') out.zones = o.zones
  if (o.block === 'with' || o.block === 'only') out.block = o.block
  if (o.shot === 'hard' || o.shot === 'soft') out.shot = o.shot
  if (o.serve === 'Q' || o.serve === 'M' || o.serve === 'H') out.serve = o.serve
  return out.dots || out.zones ? out : undefined
}
const MARK_KEYS = ['heat', 'serveFlights', 'landings', 'cones', 'chart', 'setChart', 'setCourt', 'setFilter', 'range'] as const
export type PlayerMarkStyle = Pick<GridStyle, typeof MARK_KEYS[number]>
// A reception takes the set's marks: the distribution of the set it was played for (setChart.ts setForReception).
export const markSkill = (skill: string | null | undefined): MarkSkill | null => (skill === 'S' || skill === 'A' || skill === 'E' ? skill : skill === 'R' ? 'E' : null)
// The style for a play of this skill: its own marks, none for other skills. A style without bySkill
// (made in code, or saved before) is taken as it is.
export function markStyle(style: GridStyle, skill: string | null | undefined): GridStyle {
  if (!style.bySkill) return style
  const k = markSkill(skill), rest: GridStyle = { ...style }
  for (const key of MARK_KEYS) delete rest[key]
  return { ...rest, ...(k ? style.bySkill[k] ?? {} : {}) }
}
// A style saved before the marks were kept per skill: each skill takes what applied to it.
export function marksBySkill(style: GridStyle): GridStyle {
  if (style.bySkill) return style
  const pick = (keys: readonly (typeof MARK_KEYS[number])[]): PlayerMarkStyle => Object.fromEntries(keys.filter(k => style[k]).map(k => [k, style[k]]))
  const rest: GridStyle = { ...style }
  for (const key of MARK_KEYS) delete rest[key]
  return { ...rest, bySkill: { S: pick(['heat', 'serveFlights', 'landings', 'chart']), A: pick(['heat', 'landings', 'cones', 'chart', 'setChart']), E: pick(['setChart']) } }
}

// The marks of one kind of play as read back from storage.
export function cleanPlayerMarks(m: Record<string, unknown> | undefined): PlayerMarkStyle {
  return {
    ...(m?.heat ? { heat: true } : {}), ...(m?.serveFlights ? { serveFlights: true } : {}), ...(m?.landings ? { landings: true } : {}), ...(m?.cones ? { cones: true } : {}),
    ...(isMarkRange(m?.range) && m.range !== 'all' ? { range: m.range } : {}),
    ...(m?.chart ? { chart: cleanChart(m.chart) } : {}), ...(m?.setChart ? { setChart: cleanSetChart(m.setChart) } : {}), ...(m?.setCourt ? { setCourt: cleanSetCourt(m.setCourt) } : {}), ...(m?.setFilter && setFilterCount(cleanSetFilter(m.setFilter)) ? { setFilter: cleanSetFilter(m.setFilter) } : {}),
  }
}

// What one clip pins of the 表示 tab (overlayOverride.court), so it looks its own way whatever the tab
// says: the selected play's detail, the landing effect and the marks of the clip's own kind of play
// (a serve, an attack, a set). Each part, when there, replaces the tab's wholesale; a part that is
// missing follows the tab. The grid, its colour and the near team stay the match's and the tab's.
export interface ClipCourtStyle {
  detail?: GridStyle['detail']
  effect?: { on: boolean; kind?: LandingFx; lead?: number; color?: string }
  marks?: PlayerMarkStyle
}

// The style a clip is drawn with: the 表示 tab's, with what the clip pins over it. `skill` is the
// clip's play's, which picks the marks it replaces.
export function clipCourtStyle(style: GridStyle, skill: string | null | undefined, pin: ClipCourtStyle | undefined): GridStyle {
  if (!pin) return style
  const out: GridStyle = { ...style }
  if (pin.detail) out.detail = pin.detail
  if (pin.effect) {
    delete out.ripple; delete out.rippleKind; delete out.rippleLead; delete out.rippleColor
    if (pin.effect.on) {
      out.ripple = true
      if (pin.effect.kind && pin.effect.kind !== 'ripple') out.rippleKind = pin.effect.kind
      if (pin.effect.lead) out.rippleLead = pin.effect.lead
      if (pin.effect.color) out.rippleColor = pin.effect.color
    }
  }
  const k = markSkill(skill)
  if (pin.marks && k) out.bySkill = { ...marksBySkill(out).bySkill, [k]: pin.marks }
  return out
}

// What a clip pins when it is set to look its own way: a copy of how it looks now.
export function pinClipStyle(style: GridStyle, skill: string | null | undefined): ClipCourtStyle {
  const k = markSkill(skill)
  const effect: NonNullable<ClipCourtStyle['effect']> = { on: !!style.ripple }
  if (style.ripple) {
    if (style.rippleKind && style.rippleKind !== 'ripple') effect.kind = style.rippleKind
    if (style.rippleLead) effect.lead = style.rippleLead
    if (style.rippleColor) effect.color = style.rippleColor
  }
  return { detail: style.detail, effect, ...(k ? { marks: { ...(marksBySkill(style).bySkill?.[k] ?? {}) } } : {}) }
}

// A style changed on the 表示 tab while a clip is pinned, as the two things it comes to: the tab's own
// style (only what is not the clip's changes there) and the clip's new pin.
export function splitClipStyle(next: GridStyle, tab: GridStyle, skill: string | null | undefined): { tab: GridStyle; pin: ClipCourtStyle } {
  const rest: GridStyle = { ...next }
  for (const key of ['detail', 'ripple', 'rippleKind', 'rippleLead', 'rippleColor'] as const) {
    if (tab[key] === undefined) delete rest[key]
    else (rest as unknown as Record<string, unknown>)[key] = tab[key]
  }
  if (tab.bySkill) rest.bySkill = tab.bySkill
  else delete rest.bySkill
  return { tab: rest, pin: pinClipStyle(next, skill) }
}

// What a marker pins for all its clips (Reel.markerCourts): the same as a clip's, but with the marks of every
// kind of play, since a marker can hold several. It goes over the 表示 tab, and a clip's own pin over it.
export interface MarkerCourtStyle {
  detail?: GridStyle['detail']
  effect?: ClipCourtStyle['effect']
  bySkill?: GridStyle['bySkill']
}

export function markerCourtStyle(style: GridStyle, pin: MarkerCourtStyle | undefined): GridStyle {
  if (!pin) return style
  const out = clipCourtStyle(style, null, { detail: pin.detail, effect: pin.effect })
  return pin.bySkill ? { ...out, bySkill: { ...marksBySkill(out).bySkill, ...pin.bySkill } } : out
}

export function pinMarkerStyle(style: GridStyle): MarkerCourtStyle {
  const { detail, effect } = pinClipStyle(style, null), by = marksBySkill(style).bySkill
  return { detail, effect, bySkill: { S: { ...by?.S }, A: { ...by?.A }, E: { ...by?.E } } }
}

// splitClipStyle for a style changed while the marker's look is on.
export function splitMarkerStyle(next: GridStyle, tab: GridStyle): { tab: GridStyle; pin: MarkerCourtStyle } {
  return { tab: splitClipStyle(next, tab, null).tab, pin: pinMarkerStyle(next) }
}

// A clip's pin as read back from a saved scene: anything of the wrong kind is dropped, and a pin with nothing left is none.
export function cleanClipCourtStyle(x: unknown): ClipCourtStyle | undefined {
  if (!x || typeof x !== 'object') return undefined
  const o = x as Record<string, unknown>
  const out: ClipCourtStyle = {}
  if (o.detail === 'zone' || o.detail === 'sub' || o.detail === 'point') out.detail = o.detail
  const e = o.effect as Record<string, unknown> | undefined
  if (e && typeof e === 'object') {
    const effect: NonNullable<ClipCourtStyle['effect']> = { on: !!e.on }
    if (effect.on) {
      if (isLandingFx(e.kind) && e.kind !== 'ripple') effect.kind = e.kind
      if (typeof e.lead === 'number' && Number.isFinite(e.lead) && e.lead !== 0) effect.lead = Math.max(-RIPPLE_LEAD_MAX, Math.min(RIPPLE_LEAD_MAX, e.lead))
      if (typeof e.color === 'string' && /^#[0-9a-f]{6}$/i.test(e.color)) effect.color = e.color
    }
    out.effect = effect
  }
  if (o.marks && typeof o.marks === 'object') out.marks = cleanPlayerMarks(o.marks as Record<string, unknown>)
  return out.detail || out.effect || out.marks ? out : undefined
}

// A style as read back from storage: anything missing or of the wrong kind takes the usual value;
// one saved before the marks were per skill is split up (marksBySkill).
export function cleanGridStyle(x: unknown): GridStyle {
  const o = { ...DEFAULT_GRID_STYLE, ...(x && typeof x === 'object' ? x : {}) } as GridStyle & Record<string, unknown>
  const marks = cleanPlayerMarks
  const base: GridStyle = {
    grid: o.grid !== false, ...(o.gridSide === 'top' || o.gridSide === 'bottom' ? { gridSide: o.gridSide } : {}), color: typeof o.color === 'string' ? o.color : DEFAULT_GRID_STYLE.color, opacity: typeof o.opacity === 'number' ? o.opacity : DEFAULT_GRID_STYLE.opacity,
    lineWidth: typeof o.lineWidth === 'number' ? o.lineWidth : DEFAULT_GRID_STYLE.lineWidth, playZones: o.playZones !== false,
    flight: !!o.flight, flightStill: !!o.flightStill, ...(o.forecast === false ? { forecast: false } : {}), ...(o.resultMark === false ? { resultMark: false } : {}), ...(o.resultTint === false ? { resultTint: false } : {}), noLift: !!o.noLift, ...(o.setSpot ? { setSpot: true } : {}), detail: o.detail === 'sub' || o.detail === 'point' ? o.detail : 'zone',
    ...(typeof o.heatOpacity === 'number' ? { heatOpacity: o.heatOpacity } : {}), ...(typeof o.coneColor === 'string' ? { coneColor: o.coneColor } : {}), ...(typeof o.rippleColor === 'string' && /^#[0-9a-f]{6}$/i.test(o.rippleColor) ? { rippleColor: o.rippleColor } : {}),
  }
  const by = o.bySkill as Record<string, Record<string, unknown>> | undefined
  // The ripple was set per kind of play before it moved to the selected play's row: on for one is on.
  if (o.ripple || (by && typeof by === 'object' && Object.values(by).some(m => m?.ripple))) base.ripple = true
  if (isLandingFx(o.rippleKind) && o.rippleKind !== 'ripple') base.rippleKind = o.rippleKind
  if (typeof o.rippleLead === 'number' && Number.isFinite(o.rippleLead) && o.rippleLead !== 0) base.rippleLead = Math.max(-RIPPLE_LEAD_MAX, Math.min(RIPPLE_LEAD_MAX, o.rippleLead))
  if (o.zoom) base.zoom = true
  if (o.setBall) base.setBall = true
  if (o.touchGrade) base.touchGrade = true
  const grades = cleanGrades(o.grades)
  if (grades) base.grades = grades
  if (o.setNoteLang === 'ja' || o.setNoteLang === 'en') base.setNoteLang = o.setNoteLang
  const zoomScale = cleanZoomScale(o.zoomScale)
  if (zoomScale !== undefined) base.zoomScale = zoomScale
  const zoomBefore = cleanZoomBefore(o.zoomBefore), zoomSec = cleanZoomSec(o.zoomSec)
  if (zoomBefore !== undefined) base.zoomBefore = zoomBefore
  if (zoomSec !== undefined) base.zoomSec = zoomSec
  return by && typeof by === 'object'
    ? { ...base, bySkill: { S: marks(by.S), A: marks(by.A), E: marks(by.E) } }
    : marksBySkill({ ...base, ...marks(o) })
}

export const RIPPLE_LEAD_MAX = 3 // seconds either way

// The project's grid 濃さ (ProjectSettings.gridOpacity) as read back: 0.1..1 as the slider gives it, anything else none.
export const cleanGridOpacity = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x >= 0.1 && x <= 1 ? Math.round(x * 100) / 100 : undefined)

export const DEFAULT_GRID_STYLE: GridStyle = {
  grid: true, color: '#FFFFFF', opacity: 0.5, lineWidth: 2, playZones: true, detail: 'zone',
}


// ---- the 表示 tab's look, kept for the user (ProjectSettings.tabLook) ----------------------------
// How the 表示 tab's things look, as against what it shows: the grid's colour and width, how a flight
// is drawn, the landing effect's kind / timing / colour, the heatmap's thickness, the cones' colour and
// each chart's look and place. A user rarely changes these, so they are kept in the library's shared
// settings (sharedSettings.ts) and every video and project uses the last ones set; what is shown (the
// grid, zones, flights, the effect, the player's marks, which shots) stays each video's own. The grid's
// 濃さ is the project's (gridOpacity) and a clip's own look (ClipCourtStyle) still wins over these.
const LOOK_KEYS = ['color', 'lineWidth', 'flightStill', 'forecast', 'resultMark', 'resultTint', 'noLift', 'heatOpacity', 'setNoteLang', 'coneColor', 'rippleKind', 'rippleLead', 'rippleColor', 'zoomScale', 'zoomBefore', 'zoomSec'] as const
type LookKey = typeof LOOK_KEYS[number]
export type ChartLookPart = Omit<ChartStyle, 'scope'> // a direction chart's look; which shots it is made of (scope) is what it shows
export interface MarkLook { chart?: ChartLookPart; setChart?: SetChartStyle; setCourt?: SetCourtStyle }
export type TabLook = Partial<Pick<GridStyle, LookKey>> & { marks?: Partial<Record<MarkSkill, MarkLook>> }
const MARK_SKILLS: MarkSkill[] = ['S', 'A', 'E']

// The look of a style, over the one kept before: a chart, set chart or set court that is off keeps
// the look it had last, for when it is put on again.
export function tabLookOf(style: GridStyle, prev?: TabLook): TabLook {
  const out: TabLook = {}
  for (const k of LOOK_KEYS) if (style[k] !== undefined) (out as Record<string, unknown>)[k] = style[k]
  const marks: Partial<Record<MarkSkill, MarkLook>> = {}
  const by = marksBySkill(style).bySkill ?? {}
  for (const s of MARK_SKILLS) {
    const m: MarkLook = { ...(prev?.marks?.[s] ?? {}) }, b = by[s]
    if (b?.chart) { const { scope: _s, ...look } = b.chart; m.chart = look }
    if (b?.setChart) m.setChart = { ...b.setChart }
    if (b?.setCourt) m.setCourt = { ...b.setCourt }
    if (m.chart || m.setChart || m.setCourt) marks[s] = m
  }
  return Object.keys(marks).length ? { ...out, marks } : out
}

// A style with the kept look laid over it (none kept yet: as it is). Only what the style shows takes it.
export function withTabLook(style: GridStyle, look: TabLook | undefined): GridStyle {
  if (!look) return style
  const out: GridStyle = { ...style }
  for (const k of LOOK_KEYS) delete out[k]
  for (const k of LOOK_KEYS) if (look[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = look[k]
  if (!look.marks || !style.bySkill) return out
  const by: NonNullable<GridStyle['bySkill']> = {}
  for (const s of MARK_SKILLS) {
    const b = style.bySkill[s], m = look.marks[s]
    if (!b) continue
    by[s] = { ...b, ...(b.chart && m?.chart ? { chart: { ...m.chart, scope: b.chart.scope } } : {}), ...(b.setChart && m?.setChart ? { setChart: m.setChart } : {}), ...(b.setCourt && m?.setCourt ? { setCourt: m.setCourt } : {}) }
  }
  return { ...out, bySkill: by }
}

// The usual look, every chart included (設定の「標準に戻す」).
export function defaultTabLook(): TabLook {
  const all = { chart: DEFAULT_CHART, setChart: DEFAULT_SET_CHART, setCourt: DEFAULT_SET_COURT }
  return tabLookOf({ ...DEFAULT_GRID_STYLE, bySkill: { S: all, A: all, E: all } })
}

// What a style is apart from its look, to tell a change of what is shown from a change of look.
export function withoutTabLook(style: GridStyle): unknown {
  const out: Record<string, unknown> = { ...withTabLook(style, {}) }
  const by = marksBySkill(style).bySkill ?? {}
  out.bySkill = Object.fromEntries(MARK_SKILLS.map(s => {
    const { chart, setChart, setCourt, ...rest } = by[s] ?? {}
    return [s, { ...rest, ...(chart ? { chart: chart.scope } : {}), ...(setChart ? { setChart: true } : {}), ...(setCourt ? { setCourt: true } : {}) }]
  }))
  return out
}

// The kept look as read back: anything of the wrong kind is dropped; nothing usable is none.
export function cleanTabLook(x: unknown): TabLook | undefined {
  if (!x || typeof x !== 'object') return undefined
  const o = x as Record<string, unknown>
  const g = cleanGridStyle(o), out: TabLook = {}
  for (const k of LOOK_KEYS) if (g[k] !== undefined && typeof o[k] === typeof g[k]) (out as Record<string, unknown>)[k] = g[k] // the right kind, put in range
  const ms = o.marks as Record<string, Record<string, unknown>> | undefined
  if (ms && typeof ms === 'object') {
    const marks: Partial<Record<MarkSkill, MarkLook>> = {}
    for (const s of MARK_SKILLS) {
      const m = ms[s]
      if (!m || typeof m !== 'object') continue
      const c: MarkLook = {}
      if (m.chart && typeof m.chart === 'object') { const { scope: _s, ...look } = cleanChart(m.chart); c.chart = look }
      if (m.setChart && typeof m.setChart === 'object') c.setChart = cleanSetChart(m.setChart)
      if (m.setCourt && typeof m.setCourt === 'object') c.setCourt = cleanSetCourt(m.setCourt)
      if (c.chart || c.setChart || c.setCourt) marks[s] = c
    }
    if (Object.keys(marks).length) out.marks = marks
  }
  return Object.keys(out).length ? out : undefined
}
