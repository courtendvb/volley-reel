// Court grid (from CourtEnd Vision): the whole court fitted to the video by its four corners and
// split 3 × 6 into zones 1–9 for each side (the DVW's zone layout), drawn with perspective. The
// selected play's DVW start and end zones — or their sub-zones A–D — are lit on it; a serve's start
// zone lies behind the end line, split in five. Pure: the draw function takes a canvas context, no DOM access.
import { placeColor } from './seasonColors'
import type { PlacedChart } from './board'
import { DEFAULT_SET_CHART, SCORE_BANDS, SET_COLORS, SET_TARGETS, drawSetChart, setBefore, foldBack, setChart, setChartBox, setPlayKept, setCurrentArea, setExtremes, setPlaceArea, setPlaceName, type SetChart, type SetCourtLayer, type SetShareLook } from './setChart'
import { LINE_OPACITY, chartBox, chartFlipped, chartResult, chartStats, drawChart, type ChartDot, type ChartStyle, type DirectionChart } from './chart'
import type { ClickPoint, Play } from './types'
import { t, getLang, inLang } from './i18n'
import { DEFAULT_GRID_STYLE, type GridStyle, markStyle } from './courtStyle'
import { rangePlays, type RangeSource } from './markRange'
import { drawLandingFx, landingFxStill, type FxTrack } from './courtFx'
import { afterPhase, drawResultMark, playResult } from './courtResult'
import { type GradeMarks, type GradeZone, drawGradeDots, drawGradeZones, gradeKept, gradeOf, gradeResult, isGradeSkill } from './courtGrade'
import { drawForecastCount, drawForecastGhost, drawForecastTarget, drawForecastZone, forecastPhase } from './courtForecast'
import { COURT_L_M, COURT_W_M, HEAT_SUB_SIGMA_M, HEAT_ZONE_SIGMA_M, RIPPLE_COLOR, RIPPLE_HOLD_SEC, RIPPLE_REVEAL_SEC, type SlideHeat, drawHeat, drawRippleFloor, drawRipplePin } from './courtHeat'
import { COLS, type CourtFit, type Ctx, HALF, type Pt, ROWS, type Spot, courtCamera, homography, inPixels, nearSide, project, serveSpot, spotArea, zoneCell } from './courtGeometry'
export * from './courtGeometry'
export * from './courtStyle'
export * from './courtHeat'
export * from './courtFx'
export * from './courtForecast'
export * from './courtResult'
export * from './courtGrade'
export interface PlayZones {
  start: Spot | null
  end: Spot | null
  points?: PlayPoints // where the scout clicked, in court units (playMarks)
  player?: PlayerMarks // the player's other shots, for the court tab's heatmap and serve paths
  skill?: string // the play's, for the style of its player marks (markStyle)
  effect?: string // the play's evaluation, for what shows after it lands (courtResult.ts)
  setFrom?: SetSpot // セット位置: an attack's set, where it was given from (GridStyle.setSpot)
}
// rough: the DVW has no click for the set, so the point is the middle of its coded zone.
export interface SetSpot { at: Pt; rough?: boolean }
interface ShotMarks extends SlideHeat { plays: Play[] } // points[i] is where plays[i] landed
// chartNear: the chart's player is on the near side of the picture (by the camera), for followCourt.
interface PlayerMarks { grades?: GradeMarks; heat?: ShotMarks; flights?: SlideFlights; landings?: ShotMarks; cones?: SlideCones; chart?: DirectionChart; chartNear?: boolean; setChart?: SetChart; setCourt?: SetCourt }
// The setter's distribution on the court in the picture, on their team's half (near: by the camera).
interface SetCourt { chart: SetChart; near: boolean; layer: SetCourtLayer; look?: SetShareLook; opacity?: number; size?: number }
// x across, y far to near; outside 0–1 is off the court. startZ, endZ: the metres above those spots
// (a set ends at the hitter's hand; the rest land); arc: how far the ball's path rises above the
// straight line between them, in metres.
// startRough, endRough: the DVW has no click there, so the point is the middle of the coded zone.
interface PlayPoints { start: Pt | null; end: Pt | null; startZ?: number; endZ?: number; arc?: number; startRough?: boolean; endRough?: boolean }

type ZonePlay = Pick<Play, 'skill' | 'side' | 'startZone' | 'endZone' | 'startSub' | 'endSub' | 'setNum' | 'score' | 'rallyId'>
const spot = (zone: number | null, sub: string | null, near: boolean): Spot | null => {
  const cell = zone ? zoneCell(zone, near) : null
  return cell ? { cell, sub } : null
}

// Start and end on the court. Serve and attack go from the player's side to the other one;
// reception, dig and block are logged with the ball coming from the other side. A set is coded
// with where it was set from; where it went is the start of the attack that follows it (`next`,
// the rally's next play), when that is the same team's.
export function playZones(play: ZonePlay, fit: CourtFit, next?: ZonePlay | null): PlayZones {
  return zonesFrom(play, nearSide(fit, play) === play.side, next)
}

function zonesFrom(play: ZonePlay, ownNear: boolean, next?: ZonePlay | null): PlayZones {
  if (play.skill === 'E') {
    const hit = next && next.skill === 'A' && next.side === play.side && next.rallyId === play.rallyId ? next : null
    return { start: spot(play.endZone, play.endSub, ownNear), end: hit ? spot(hit.startZone, hit.startSub, ownNear) : null }
  }
  const startNear = play.skill === 'S' || play.skill === 'A' ? ownNear : !ownNear
  // A serve starts behind the end line, and so does the reception of it.
  const served = (play.skill === 'S' || play.skill === 'R') && play.startZone ? serveSpot(play.startZone, startNear) : null
  return { start: served ?? spot(play.startZone, play.startSub, startNear), end: spot(play.endZone, play.endSub, !startNear) }
}

// How high the ball is struck, in metres: a jump serve (Q), other serves, an attack, a set. `code` is
// the shot: the play itself, or what a reception or dig answers. These are the usual ones; a project
// sets its own (ProjectSettings.strikeHeights: a women's or youth team hits lower), and App hands them
// over as the project's settings change, as it does the chart colours.
export const NET_TOP_Z = 2.43 // the men's net; a project can set its own (StrikeHeights.net)
export const JUMP_SERVE_Z = 3.1
export const FLOAT_SERVE_Z = 3
export const ATTACK_Z = 3.15
export const SET_Z = 2.4
export interface StrikeHeights { jumpServe?: number; floatServe?: number; attack?: number; set?: number; net?: number }
export const STRIKE_HEIGHTS: Required<StrikeHeights> = { jumpServe: JUMP_SERVE_Z, floatServe: FLOAT_SERVE_Z, attack: ATTACK_Z, set: SET_Z, net: NET_TOP_Z }
export const STRIKE_HEIGHT_RANGE = { min: 1, max: 4.5, step: 0.05 }
let heights: Required<StrikeHeights> = STRIKE_HEIGHTS
export const getStrikeHeights = (): Required<StrikeHeights> => heights
export function setStrikeHeights(h: StrikeHeights | undefined): void { heights = { ...STRIKE_HEIGHTS, ...cleanStrikeHeights(h) } }
// Only the heights in range and not the usual ones; undefined when none is left.
export function cleanStrikeHeights(x: unknown): StrikeHeights | undefined {
  if (!x || typeof x !== 'object') return undefined
  const out: StrikeHeights = {}
  for (const k of Object.keys(STRIKE_HEIGHTS) as (keyof StrikeHeights)[]) {
    const v = (x as StrikeHeights)[k]
    if (typeof v === 'number' && v >= STRIKE_HEIGHT_RANGE.min && v <= STRIKE_HEIGHT_RANGE.max && v !== STRIKE_HEIGHTS[k]) out[k] = Math.round(v * 100) / 100
  }
  return Object.keys(out).length ? out : undefined
}
// A season's heights (codeTable.ts) are kept as said, the usual ones too: a season can say "the usual"
// over a project's own.
export function cleanSeasonHeights(x: unknown): StrikeHeights | undefined {
  const o = (x ?? {}) as StrikeHeights
  const kept = (Object.keys(STRIKE_HEIGHTS) as (keyof StrikeHeights)[]).flatMap(k => {
    const v = o[k]
    return typeof v === 'number' && v >= STRIKE_HEIGHT_RANGE.min && v <= STRIKE_HEIGHT_RANGE.max ? [[k, Math.round(v * 100) / 100] as const] : []
  })
  return kept.length ? Object.fromEntries(kept) : undefined
}
// The season's heights after an edit in the settings: only those changed there go in.
export function changedHeights(season: StrikeHeights | undefined, before: StrikeHeights, after: StrikeHeights): StrikeHeights | undefined {
  const out: StrikeHeights = { ...season }
  for (const k of Object.keys(STRIKE_HEIGHTS) as (keyof StrikeHeights)[]) {
    const now = after[k] ?? STRIKE_HEIGHTS[k]
    if (now !== (before[k] ?? STRIKE_HEIGHTS[k])) out[k] = now
  }
  return cleanSeasonHeights(out)
}
function strikeHeight(code: string): number {
  const skill = code.charAt(3)
  return skill === 'S' ? (code.charAt(4) === 'Q' ? heights.jumpServe : heights.floatServe) : skill === 'A' ? heights.attack : skill === 'E' ? heights.set : 0
}

// How high the ball is at a play's two clicks, in metres, from its code: where a serve, attack or set is struck
// (the project's strike heights), where a reception or dig is played (about the waist), and where the ball ends: on
// the floor for an ace, a kill or an error, at the block for a blocked attack, at the set for a set, else taken by
// the other team about the waist. Used to put clicks made on the ball in the video on the floor under it.
export const TOUCH_Z = 0.8
export function clickHeights(code: string): { start: number; end: number } {
  const skill = code.charAt(3), effect = code.charAt(5)
  const start = skill === 'R' || skill === 'D' ? TOUCH_Z : skill === 'B' ? heights.attack : strikeHeight(code)
  const end = skill === 'S' ? (effect === '#' || effect === '=' ? 0 : TOUCH_Z)
    : skill === 'A' ? (effect === '#' || effect === '=' ? 0 : effect === '/' ? heights.attack : TOUCH_Z)
    : skill === 'E' ? heights.attack
    : skill === 'R' || skill === 'D' ? heights.set
    : 0
  return { start, end }
}

// The shot's path: seconds in the air, and how far it rises above the straight line. A tip or soft
// attack (T, P) loops; a hard one goes straight down. A set goes by its tempo and by the attack it
// is for (setTo): to a quick (Q) it goes straight; to a slower one in front (M, U) it is quicker,
// and as high as gravity makes it in that time. Rising to the hitter's hand puts its top past halfway.
const FAST_SET = 0.85, GRAVITY = 9.8
function shotPath(code: string, setTo?: string): { sec: number; arc: number } {
  const skill = code.charAt(3), type = code.charAt(4)
  if (skill === 'A') return code.charAt(12) === 'T' || code.charAt(12) === 'P' ? { sec: 0.9, arc: 0.8 } : { sec: 0.5, arc: 0 }
  if (skill === 'E') {
    const set = type === 'H' ? { sec: 1.3, arc: 3 } : type === 'Q' ? { sec: 0.6, arc: 0.5 } : { sec: 1, arc: 1.5 }
    if (setTo === 'Q') return { ...set, arc: 0 }
    if (setTo !== 'M' && setTo !== 'U') return set
    const sec = set.sec * FAST_SET
    return { sec, arc: (GRAVITY * sec * sec) / 8 }
  }
  return { sec: type === 'Q' ? 1 : 1.4, arc: 1.2 }
}

// Where a setter stands when the DVW doesn't say: a metre off the net, between zones 2 and 3, from
// the team's own end line (as a click).
const SETTER_SPOT: ClickPoint = { u: 0.6, v: 0.444 }

// The play's clicks on the court. They are seen from the play's team, whose end line is on the near
// side (v 0 is the bottom) or the far one (turned round). Many DVWs click where a set went but not
// where it left: its coded zone stands in, and without one the usual setter's spot.
export function playPoints(play: ClickPlay & Pick<Play, 'code' | 'shotCode' | 'setTo'>, fit: CourtFit): PlayPoints {
  const near = nearSide(fit, play) === play.side
  const on = clickOn(near), clicks = playClicks(play)
  const end = on(clicks.end)
  const coded = play.skill === 'E' ? spot(play.endZone, play.endSub, near) : null
  const middle = coded ? spotArea(coded, true) : null
  const setFrom = !end || play.skill !== 'E' ? null : middle ? { x: middle.u0 + middle.du / 2, y: middle.v0 + middle.dv / 2 } : on(SETTER_SPOT)
  const shot = play.shotCode ?? play.code, start = on(clicks.start) ?? setFrom, z = strikeHeight(shot)
  // A serve error into the net (coded to zone 3, or marked N) ends at the tape, not on the floor under it.
  const net = !!end && isNetServe(play)
  return {
    start, end: net ? { x: end!.x, y: 0.5 } : end, ...(start && z ? { startZ: z, arc: net ? NET_SERVE_ARC : shotPath(shot, play.setTo).arc } : {}),
    ...(play.skill === 'E' ? { endZ: heights.attack } : net ? { endZ: heights.net - NET_SERVE_UNDER_Z } : {}),
    ...(clicks.startRough ? { startRough: true } : {}), ...(clicks.endRough ? { endRough: true } : {}),
  }
}

// A serve error that went into the net: its end zone is 3 (the net's middle zone) or its code carries an N after the zone.
// Its curve stops NET_SERVE_UNDER_Z (0.3 m) below the top of the net, where the ball hit the net.
const NET_SERVE_UNDER_Z = 0.3
// It was aimed over, but did not rise enough: the path is nearly straight, not the usual serve's high arc.
const NET_SERVE_ARC = 0.2
function isNetServe(play: Pick<Play, 'skill' | 'code' | 'endZone'>): boolean {
  return play.skill === 'S' && play.code.charAt(5) === '=' && (play.endZone === 3 || /N/.test(play.code.substring(11)))
}

// A play's clicks, or where its coded zones say when the DVW has none: the middle of the zone or
// sub-zone, seen from the play's team like a click. A set's zones say too little, so it keeps to
// playPoints' own guess.
type ClickPlay = ZonePlay & Pick<Play, 'startClick' | 'endClick'>
interface Clicks { start: ClickPoint | null; end: ClickPoint | null; startRough?: boolean; endRough?: boolean }
export function playClicks(play: ClickPlay): Clicks {
  const start = play.startClick ?? null, end = play.endClick ?? null
  if ((start && end) || play.skill === 'E') return { start, end }
  const zones = zonesFrom(play, true)
  const middle = (s: Spot | null): ClickPoint | null => { if (!s) return null; const a = spotArea(s, true); return { u: a.u0 + a.du / 2, v: 1 - (a.v0 + a.dv / 2) } }
  const roughStart = start ? null : middle(zones.start), roughEnd = end ? null : middle(zones.end)
  return { start: start ?? roughStart, end: end ?? roughEnd, ...(roughStart ? { startRough: true } : {}), ...(roughEnd ? { endRough: true } : {}) }
}

// A click on the court, for a team whose end line is near or far.
const clickOn = (near: boolean) => (c: ClickPoint | null | undefined): Pt | null => (c ? (near ? { x: c.u, y: 1 - c.v } : { x: 1 - c.u, y: c.v }) : null)

// The tell of a shot that a heatmap keeps to: a serve's start zone, an attack's code (P1, X5...).
const shotKind = (p: Pick<Play, 'skill' | 'startZone' | 'code'>) => (p.skill === 'S' ? p.startZone : p.code.slice(6, 8))

// The chart of a serve's or attack's player: seen with them at the top, as the camera sees the far team.
export function directionChart(play: Pick<Play, 'skill' | 'playerKey' | 'code' | 'startZone'>, style: ChartStyle, plays: () => Play[], source?: ChartSource): DirectionChart {
  const from = style.scope === 'filter' && source?.filtered ? source.filtered() : plays()
  const skill = play.skill === 'S' ? 'S' : 'A', kind = shotKind(play)
  const mine = from.filter(p => p.skill === skill && p.playerKey === play.playerKey && (style.scope === 'zone' ? p.startZone === play.startZone : style.scope !== 'code' || skill === 'S' || shotKind(p) === kind))
  const on = clickOn(false)
  const dots = mine.flatMap((p, i): ChartDot[] => {
    const c = playClicks(p), rough = c.startRough || c.endRough
    const start = c.startRough ? scattered(c.start!, i) : c.start, end = c.endRough ? scattered(c.end!, i) : c.end
    // Each end spreads on its own, as on the court: a sub-zone's narrower than a whole zone's.
    const spread = (isRough: boolean | undefined, sub: string | null) => (isRough ? (sub ? HEAT_SUB_SIGMA_M : HEAT_ZONE_SIGMA_M) : 0)
    return end ? [{
      start: on(start), end: on(end), result: chartResult(p.effect), effect: p.effect,
      ...(rough ? { rough, endSpread: spread(c.endRough, p.endSub), ...(c.startRough ? { startSpread: spread(true, p.startSub) } : {}) } : {}), ...(c.startRough ? { startRough: true } : {}),
    }] : []
  })
  return { name: source?.name ?? '', skill, dots, stats: chartStats(mine, skill), look: { lines: style.lines, stats: style.stats, name: style.name, colors: style.colors, points: style.points !== false, heat: !!style.heat, ...(style.starts ? { starts: true } : {}), lineOpacity: style.lineOpacity ?? LINE_OPACITY } }
}

// The i-th rough point moved a little around its zone's middle, the same way every time.
const ROUGH_SCATTER_M = 1
function scattered(c: ClickPoint, i: number): ClickPoint {
  const r = ROUGH_SCATTER_M * Math.sqrt(((i % 16) + 0.5) / 16), turn = i * 2.4
  return { u: c.u + (r * Math.cos(turn)) / COURT_W_M, v: c.v + (r * Math.sin(turn)) / COURT_L_M }
}

// A serve's or attack's player, from `plays` (every match of the project), on the side of the court
// this play is on: where their shots of the same kind landed (shotKind), all their serves' flights,
// and the landings as points: all their serves, or their attacks of the same code.
// source: for the direction chart, the plays of the search and the player's name.
// setterName: the set chart's title; ranges: where the 範囲 choices look (markRange.ts); matchPlays: the play's own
// match, to find the set before an attack (セット位置).
export interface ChartSource { filtered?: () => Play[]; name?: string; setterName?: (set: Play) => string; ranges?: RangeSource; matchPlays?: Play[] }
export function playerMarks(play: Pick<Play, 'skill' | 'playerKey' | 'code'> & ZonePlay, fit: CourtFit, style0: GridStyle, all: () => Play[], source?: ChartSource): PlayerMarks | null {
  const style = markStyle(style0, play.skill)
  const plays = () => rangePlays(style.range, play, all, { ...source?.ranges, ...(source?.filtered ? { filter: source.filtered } : {}) })
  // A set, an attack after one, or a reception: the setter's distribution in that rotation; none when
  // the set filter leaves out the set next to this play.
  const setsAll = (style.setChart || style.setCourt) && (play.skill === 'E' || play.skill === 'A' || play.skill === 'R') && setPlayKept(play as Play, plays(), style.setFilter)
    ? setChart(play as Play, plays(), source?.setterName, style.setFilter) : null
  const setMarks: PlayerMarks = setsAll ? {
    ...(style.setChart ? { setChart: setsAll } : {}),
    ...(style.setCourt ? { setCourt: { chart: setsAll, near: nearSide(fit, play) === play.side, layer: style.setCourt.layer, ...(style.setCourt.look ? { look: style.setCourt.look } : {}), ...(style.setCourt.opacity !== undefined ? { opacity: style.setCourt.opacity } : {}), ...(style.setCourt.size !== undefined ? { size: style.setCourt.size } : {}) } } : {}),
  } : {}
  const sets = Object.keys(setMarks).length ? setMarks : null
  if (isGradeSkill(play.skill) && (style.grades?.dots || style.grades?.zones)) {
    const grades = gradeMarks(play, fit, style.grades, all())
    return grades ? { ...(sets ?? {}), grades } : sets
  }
  if (play.skill !== 'S' && play.skill !== 'A') return sets
  const heatOn = !!style.heat, flightsOn = !!style.serveFlights && play.skill === 'S'
  const landingsOn = !!style.landings, conesOn = !!style.cones && play.skill === 'A', chartOn = !!style.chart && (play.skill === 'A' || play.skill === 'S')
  if (!heatOn && !flightsOn && !landingsOn && !conesOn && !chartOn) return sets
  const on = clickOn(nearSide(fit, play) === play.side)
  const shots = plays().filter(p => p.skill === play.skill && p.playerKey === play.playerKey && playClicks(p).end)
  const flying = shots.filter(p => playClicks(p).start), kind = shotKind(play)
  const same = shots.filter(p => shotKind(p) === kind)
  // A heatmap spreads a rough point over its zone; as points they are scattered, so they can be told apart.
  const marks = (list: Play[], scatter: boolean): ShotMarks => {
    const clicks = list.map(playClicks), rough = clicks.map((c, i) => (c.endRough ? (list[i].endSub ? HEAT_SUB_SIGMA_M : HEAT_ZONE_SIGMA_M) : 0))
    return { fit, points: clicks.map((c, i) => on(scatter && c.endRough ? scattered(c.end!, i) : c.end)!), plays: list, ...(rough.some(Boolean) ? { rough } : {}) }
  }
  const path = (p: Play, i: number): PlayPoints => {
    const c = playClicks(p)
    return {
      start: on(c.startRough ? scattered(c.start!, i) : c.start), end: on(c.endRough ? scattered(c.end!, i) : c.end), startZ: strikeHeight(p.code), arc: shotPath(p.code).arc,
      ...(c.startRough ? { startRough: true } : {}), ...(c.endRough ? { endRough: true } : {}),
    }
  }
  return {
    ...(heatOn ? { heat: marks(same, false) } : {}),
    ...(landingsOn ? { landings: marks(play.skill === 'S' ? shots : same, true) } : {}),
    ...(flightsOn ? { flights: { fit, paths: flying.map(path) } } : {}),
    ...(chartOn ? { chart: directionChart(play, style.chart!, plays, source), ...(nearSide(fit, play) === play.side ? { chartNear: true } : {}) } : {}),
    ...(sets ?? {}),
    ...(conesOn ? coneMark(fit, style.coneColor, same.flatMap(p => { const c = playClicks(p), start = on(c.start), end = on(c.end); return start && end ? [{ start, end }] : [] })) : {}),
  }
}

// A reception's or dig's player, from `plays` (every match of the project): their plays of the same
// skill on this play's side of the court, each where it was touched with its symbol (dots), and counted
// zone by zone (zones): the zone it was played in, or the one the ball came from on the other side.
function gradeMarks(play: Pick<Play, 'skill' | 'playerKey'> & ZonePlay, fit: CourtFit, style: NonNullable<GridStyle['grades']>, plays: Play[]): GradeMarks | null {
  const ownNear = nearSide(fit, play) === play.side, on = clickOn(ownNear)
  const mine = plays.flatMap(p => { const g = p.skill === play.skill && p.playerKey === play.playerKey && gradeKept(p, style) ? gradeOf(p.effect) : null; return g ? [{ p, g }] : [] })
  if (!mine.length) return null
  const out: GradeMarks = {}
  if (style.dots) out.dots = mine.flatMap(({ p, g }, i) => {
    const c = playClicks(p), at = on(c.endRough && c.end ? scattered(c.end, i) : c.end)
    return at ? [{ at, symbol: g, ...(c.endRough ? { rough: true } : {}) }] : []
  })
  if (style.zones) {
    const by = new Map<string, GradeZone>()
    for (const { p, g } of mine) {
      const z = zonesFrom(p, ownNear), s = style.zones === 'start' && play.skill === 'R' ? z.start : z.end // a dig goes by where it was played
      if (!s) continue
      const key = `${s.cell.row}:${s.cell.col}:${s.behind ? 1 : 0}`
      let zone = by.get(key)
      if (!zone) {
        const { u0, v0, du, dv } = spotArea({ ...s, sub: null }, false)
        zone = { corners: [{ x: u0, y: v0 }, { x: u0 + du, y: v0 }, { x: u0 + du, y: v0 + dv }, { x: u0, y: v0 + dv }], counts: {}, n: 0 }
        by.set(key, zone)
      }
      zone.counts[g] = (zone.counts[g] ?? 0) + 1
      zone.n++
    }
    out.zones = [...by.values()]
  }
  return out
}

// A serve's flight coming down the court toward the camera whichever end it came from, so serves
// from either side and from other matches lie on one picture, the landings on the larger half of
// it; null without both clicks.
export function servePath(play: Pick<Play, 'startClick' | 'endClick' | 'code'>): PlayPoints | null {
  const a = play.startClick, b = play.endClick
  if (!a || !b) return null
  return { start: { x: 1 - a.u, y: a.v }, end: { x: 1 - b.u, y: b.v }, startZ: strikeHeight(play.code), arc: shotPath(play.code).arc }
}

// Whether the set distribution (the chart or the court) is among a play's marks, and the marks without
// it: for an attack's clip, outside the time it is set to show (Clip.setSpan).
export const hasSetMarks = (zones: PlayZones | null | undefined): boolean => !!(zones?.player?.setChart || zones?.player?.setCourt)
export function withoutSetMarks(zones: PlayZones): PlayZones {
  if (!zones.player) return zones
  const { setChart: _c, setCourt: _s, ...player } = zones.player
  return { ...zones, player }
}

// What is drawn for a play: its zones, and its clicks for the 座標 detail.
// plays and style: for the player's other shots (playerMarks), when the court tab shows them.
export function playMarks(play: Play, fit: CourtFit, next?: ZonePlay | null, style?: GridStyle, plays?: () => Play[], source?: ChartSource): PlayZones {
  const player = style && plays ? playerMarks(play, fit, style, plays, source) : null
  const set = style?.setSpot && play.skill === 'A' && source?.matchPlays ? setBefore(source.matchPlays, play) : null
  const setFrom = set ? setSpotOf(set, fit) : null
  return { ...playZones(play, fit, next), points: playPoints(play, fit), skill: play.skill, effect: play.effect, ...(player ? { player } : {}), ...(setFrom ? { setFrom } : {}) }
}

// Where a set was given from, on its team's half: its start click, else the middle of its coded zone
// (a set's zone is where it was set from); null when the DVW has neither.
export function setSpotOf(set: ClickPlay, fit: CourtFit): SetSpot | null {
  const near = nearSide(fit, set) === set.side
  const click = clickOn(near)(set.startClick)
  if (click) return { at: click }
  const coded = spot(set.endZone, set.endSub, near)
  if (!coded) return null
  const a = spotArea(coded, true)
  return { at: { x: a.u0 + a.du / 2, y: a.v0 + a.dv / 2 }, rough: true }
}

// The same place seen from the set's own team, as a click (u across, v from its own end line): for
// putting sets of every set and side on one court.
export function setClickOf(set: Pick<Play, 'startClick' | 'endZone' | 'endSub'>): { at: ClickPoint; rough?: true } | null {
  if (set.startClick) return { at: set.startClick }
  const coded = spot(set.endZone, set.endSub, true)
  if (!coded) return null
  const a = spotArea(coded, true)
  return { at: { u: a.u0 + a.du / 2, v: 1 - (a.v0 + a.dv / 2) }, rough: true }
}

// An attacker's cones: from where they hit, five equal angles over the other half, each with its share
// of the shots. The fan runs from one sideline to the other at the attack line, so a line shot, a
// cross and a sharp cross each fall in a cone from any place along the net. A shot outside the fan
// (a tip by the net) counts in the cone nearest it. apex: the shots' mean start; angles in radians
// on the floor, measured from straight across the court.
export interface SlideCones { fit: CourtFit; apex: Pt; rays: number[]; shares: number[]; color?: string }
const CONES = 5
export function attackCones(fit: CourtFit, shots: { start: Pt; end: Pt }[]): SlideCones | null {
  const fan = coneShares(shots)
  return fan && { fit, ...fan }
}
// The same without a picture to draw it on (the attack sheet draws its own court).
export function coneShares(shots: { start: Pt; end: Pt }[]): Pick<SlideCones, 'apex' | 'rays' | 'shares'> | null {
  if (!shots.length) return null
  const apex = { x: shots.reduce((s, p) => s + p.start.x, 0) / shots.length, y: shots.reduce((s, p) => s + p.start.y, 0) / shots.length }
  const away = apex.y > 0.5 ? 1 : -1 // up the picture, or down it
  const across = (apex.y - (0.5 - away / ROWS)) * away * COURT_L_M, x = apex.x * COURT_W_M
  const lo = Math.atan2(-x, across), hi = Math.atan2(COURT_W_M - x, across), step = (hi - lo) / CONES
  const counts = new Array<number>(CONES).fill(0)
  for (const { end } of shots) {
    const a = Math.atan2((end.x - apex.x) * COURT_W_M, (apex.y - end.y) * away * COURT_L_M)
    counts[Math.max(0, Math.min(CONES - 1, Math.floor((a - lo) / step)))]++
  }
  return { apex, rays: counts.concat(0).map((_, i) => lo + step * i), shares: counts.map(n => n / shots.length) }
}
const coneMark = (fit: CourtFit, color: string | undefined, shots: { start: Pt; end: Pt }[]): { cones?: SlideCones } => {
  const cones = attackCones(fit, shots)
  return cones ? { cones: { ...cones, ...(color ? { color } : {}) } } : {}
}

// Where a ray from the apex goes through the other half: into it and out of it, in court units.
export function coneSpan({ apex }: Pick<SlideCones, 'apex'>, angle: number): [Pt, Pt] | null {
  const away = apex.y > 0.5 ? 1 : -1, ax = apex.x * COURT_W_M, ay = apex.y * COURT_L_M
  const dx = Math.sin(angle), dy = -Math.cos(angle) * away
  const [y0, y1] = away > 0 ? [0, COURT_L_M / 2] : [COURT_L_M / 2, COURT_L_M]
  let t0 = 0, t1 = Infinity
  for (const [p, q] of [[-dx, ax], [dx, COURT_W_M - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
    if (p === 0) { if (q < 0) return null; continue }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r)
  }
  if (t0 >= t1) return null
  const at = (t: number): Pt => ({ x: (ax + dx * t) / COURT_W_M, y: (ay + dy * t) / COURT_L_M })
  return [at(t0), at(t1)]
}

// On the floor, thicker where more shots go: the fill, the rays, and each cone's share.
export const CONE_COLOR = '#DC2626'
const CONE_STEPS = 16
export function drawCones(ctx: Ctx, w: number, h: number, cones: SlideCones): void {
  const H = homography(inPixels(cones.fit, w, h)), top = Math.max(...cones.shares), color = cones.color ?? CONE_COLOR
  const show = (p: Pt) => project(H, p.x, p.y)
  ctx.save()
  cones.shares.forEach((share, i) => {
    const from = cones.rays[i], to = cones.rays[i + 1]
    const spans = Array.from({ length: CONE_STEPS + 1 }, (_, k) => coneSpan(cones, from + ((to - from) * k) / CONE_STEPS)).filter(s => !!s)
    if (spans.length < 2) return
    const outline = [...spans.map(s => s[0]), ...spans.map(s => s[1]).reverse()].map(show)
    ctx.fillStyle = color
    ctx.globalAlpha = 0.08 + (0.6 * share) / (top || 1)
    ctx.beginPath()
    outline.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.closePath()
    ctx.fill()
  })
  ctx.globalAlpha = 0.9
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1.5, w / 640)
  for (const angle of cones.rays) {
    const s = coneSpan(cones, angle)
    if (!s) continue
    const a = show(s[0]), b = show(s[1])
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.font = `bold ${Math.max(13, Math.round(w / 55))}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(3, w / 320)
  cones.shares.forEach((share, i) => {
    const s = coneSpan(cones, (cones.rays[i] + cones.rays[i + 1]) / 2)
    if (!s) return
    const p = show({ x: s[0].x + (s[1].x - s[0].x) * 0.62, y: s[0].y + (s[1].y - s[0].y) * 0.62 }), text = `${Math.round(share * 100)}%`
    ctx.strokeStyle = '#FFFFFF'
    ctx.strokeText(text, p.x, p.y)
    ctx.fillStyle = color
    ctx.fillText(text, p.x, p.y)
  })
  ctx.restore()
}

// The ball's flight, for the moving curve. DVW times are whole seconds, so this shows the shot rather
// than following the real ball: a serve or attack leaves at the play's time, and a reception or dig
// is reached at its time. `sec`: see shotPath. A clip can put its own time on the play, moved by hand
// (skillSec, in place of the DVW's), and on a serve its speed (speedKmh), which sets the time in the air.
export interface Flight { startSec: number; sec: number }
type FlightPlay = ClickPlay & Pick<Play, 'time' | 'code' | 'shotCode' | 'setTo'>
// A serve with its reception's touch marked (touchSec) flies from the hit to the touch.
export function flightTiming(play: FlightPlay, offsetSec: number, clip?: { skillSec?: number; speedKmh?: number; touchSec?: number } | null): Flight {
  const metres = play.skill === 'S' ? serveMetres(play) : null
  const t = clip?.skillSec ?? play.time + offsetSec
  const touched = metres && clip?.touchSec !== undefined && clip.touchSec > t ? clip.touchSec - t : null
  const sec = touched ?? (metres && clip?.speedKmh ? metres / (clip.speedKmh / 3.6) : shotPath(play.shotCode ?? play.code, play.setTo).sec)
  return { startSec: play.shotCode ? t - sec : t, sec }
}

// A serve's average speed from the hit to the reception's touch (video times marked by hand), in
// km/h over the floor distance between the two clicks; null without both clicks or with the touch
// not after the hit.
export function measuredSpeed(play: ClickPlay, hitSec: number, touchSec: number | undefined | null): number | null {
  const metres = play.skill === 'S' ? serveMetres(play) : null
  if (!metres || touchSec === undefined || touchSec === null || touchSec <= hitSec) return null
  return Math.round((metres / (touchSec - hitSec)) * 3.6)
}

// How far a serve goes along the floor, in metres, from its zones without clicks; null without both ends.
function serveMetres(play: ClickPlay): number | null {
  const { start: a, end: b } = playClicks(play)
  return a && b ? Math.hypot((a.u - b.u) * COURT_W_M, (a.v - b.v) * COURT_L_M) : null
}

// The speed a serve flies at when the clip doesn't set one, in km/h, for the field to show.
export function serveSpeed(play: FlightPlay): number | null {
  const metres = serveMetres(play)
  return metres ? Math.round((metres / flightTiming(play, 0).sec) * 3.6) : null
}

// Which flights can be drawn: the points are shown with the curve on, and the play has both ends and a height.
export function hasFlight(style: GridStyle, zones: PlayZones | null | undefined): boolean {
  const p = zones?.points
  return !!(style.playZones && style.detail === 'point' && style.flight && p?.start && p.end && p.startZ)
}

// Whether the curves grow with the play (the play's own, the player's serves): else they are simply shown whole.
export function flightMoves(style: GridStyle, zones: PlayZones | null | undefined): boolean {
  return (hasFlight(style, zones) || !!zones?.player?.flights) && !style.flightStill
}

// Height along the flight, s from 0 to 1: the straight line between the ends, plus the arc. Always a
// parabola, as a ball under gravity flies.
// A ball that crosses the net clears it: the straight line from a high hit to the floor can pass under the net's
// top when struck far from it (a back-row attack), which seen from high up looks like going through the net.
// So where the path crosses the net (y 0.5) and is lower than the tape plus the ball's size, the arc is raised
// until it passes just over (never lowered, and never more than NET_ARC_MAX).
export const BALL_RADIUS_Z = 0.11, NET_ARC_MAX = 3
export function flightZ(p: PlayPoints, s: number): number {
  const z0 = p.startZ ?? 0, z1 = p.endZ ?? 0, arc = p.arc ?? 0
  let lift = arc
  const a = p.start, b = p.end
  if (a && b && (a.y - 0.5) * (b.y - 0.5) < 0) {
    const sn = (0.5 - a.y) / (b.y - a.y), room = 4 * sn * (1 - sn)
    const need = (heights.net + BALL_RADIUS_Z - (z0 * (1 - sn) + z1 * sn)) / room
    if (need > lift) lift = Math.min(need, Math.max(arc, NET_ARC_MAX))
  }
  return z0 * (1 - s) + z1 * s + 4 * lift * s * (1 - s)
}
const FLIGHT_STEPS = 32


// The flight up to `progress` (0–1): the point in the air and its mark on the floor, the curve so
// far with the ball at its tip, and the landing point once it is there.
export function drawFlight(ctx: Ctx, w: number, h: number, fit: CourtFit, zones: PlayZones, progress: number, lift = true, tint?: string): void {
  const p = zones.points
  if (!p?.start || !p.end || !p.startZ) return
  const camera = courtCamera(inPixels(fit, w, h), w, h)
  if (!camera) return
  const H = homography(inPixels(fit, w, h))
  const a = p.start, b = p.end
  const at = (s: number) => camera(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s, flightZ(p, s))
  const air = at(0), lineW = Math.max(3, w / 320), done = Math.min(1, Math.max(0, progress)), rough = p.startRough || p.endRough
  if (lift) drawLift(ctx, project(H, a.x, a.y), air, w)
  if (done > 0) {
    const n = Math.max(1, Math.ceil(FLIGHT_STEPS * done))
    ctx.save()
    ctx.strokeStyle = tint ?? '#FACC15'
    ctx.lineWidth = lineW
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = lineW * 1.5
    if (rough) ctx.setLineDash(ROUGH_DASH(lineW))
    ctx.beginPath()
    ctx.moveTo(air.x, air.y)
    for (let i = 1; i <= n; i++) { const q = at((done * i) / n); ctx.lineTo(q.x, q.y) }
    ctx.stroke()
    ctx.restore()
  }
  drawPoint(ctx, air, START_COLOR, w, p.startRough)
  if (lift && done >= 1 && p.endZ) drawLift(ctx, project(H, b.x, b.y), at(1), w)
  if (done >= 1) drawPoint(ctx, at(1), tint ?? END_COLOR, w, p.endRough)
  else if (done > 0) drawPoint(ctx, at(done), '#FFFFFF', w)
}

// Where shots came down, as points on the floor.
function drawLandings(ctx: Ctx, w: number, h: number, { fit, points, rough }: SlideHeat): void {
  const camera = courtCamera(inPixels(fit, w, h), w, h)
  if (!camera) return
  const r = Math.max(2.2, w / 333)
  ctx.save()
  ctx.fillStyle = END_COLOR
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = Math.max(1, w / 900)
  points.forEach((p, i) => {
    const q = camera(p.x, p.y, 0)
    ctx.beginPath()
    ctx.arc(q.x, q.y, r, 0, Math.PI * 2)
    ringOr(ctx, !!rough?.[i], END_COLOR)
  })
  ctx.restore()
}

// What a slide keeps of the court: the shots' marks and a play's zones, fixed when they were put on.
export interface SlideZones { fit: CourtFit; zones: PlayZones; detail: GridStyle['detail'] }
// setCharts: a setter's set charts placed on the slide (a rotation slide), x / y / h as 0..1 of the picture.
export interface PlacedSetChart { chart: SetChart; x: number; y: number; h: number; rich?: boolean } // rich: jersey discs, no title (drawSetChart)
export interface SlideMarks { heat?: SlideHeat; landings?: SlideHeat; zones?: SlideZones; cones?: SlideCones; chart?: DirectionChart; charts?: PlacedChart[]; setCharts?: PlacedSetChart[] }
export function drawSlideMarks(ctx: Ctx, w: number, h: number, s: SlideMarks, heatOpacity?: number): void {
  if (s.heat) drawHeat(ctx, w, h, s.heat, heatOpacity)
  if (s.cones) drawCones(ctx, w, h, s.cones)
  if (s.zones) drawCourt(ctx, w, h, s.zones.fit, { ...DEFAULT_GRID_STYLE, grid: false, playZones: true, detail: s.zones.detail }, s.zones.zones, 1)
  if (s.landings) drawLandings(ctx, w, h, s.landings)
  if (s.chart) drawChart(ctx, s.chart, chartBox(w, h, 'center', 1, s.chart.look.name))
  for (const c of s.charts ?? []) drawChart(ctx, c.chart, { x: c.x * w, y: c.y * h, h: c.h * h })
  for (const c of s.setCharts ?? []) drawSetChart(ctx, c.chart, { x: c.x * w, y: c.y * h, h: c.h * h }, 'auto', false, !!c.rich)
}

// Many flights at once on a slide: they leave together after a moment and then stay. `progress` as
// in drawFlight; the more there are, the thinner and fainter each is, so the pattern shows.
export interface SlideFlights { fit: CourtFit; paths: PlayPoints[] }
export const FLIGHTS_LEAD_SEC = 0.5, FLIGHTS_SEC = 1.5
export const flightsProgress = (sec: number) => Math.max(0, Math.min(1, (sec - FLIGHTS_LEAD_SEC) / FLIGHTS_SEC))
export function drawFlights(ctx: Ctx, w: number, h: number, { fit, paths }: SlideFlights, progress: number): void {
  const camera = courtCamera(inPixels(fit, w, h), w, h)
  if (!camera) return
  const done = Math.min(1, Math.max(0, progress)), many = paths.length > 12
  const at = (p: PlayPoints, s: number) => camera(p.start!.x + (p.end!.x - p.start!.x) * s, p.start!.y + (p.end!.y - p.start!.y) * s, flightZ(p, s))
  const dot = (q: Pt, color: string, rough?: boolean) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(q.x, q.y, Math.max(2.5, w / (many ? 320 : 240)), 0, Math.PI * 2)
    if (rough) { ctx.strokeStyle = color; ctx.stroke() } else ctx.fill()
  }
  const drawn = paths.filter(p => p.start && p.end)
  ctx.save()
  ctx.strokeStyle = '#FACC15'
  ctx.lineWidth = Math.max(1, w / (many ? 900 : 480))
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.globalAlpha = many ? Math.max(0.35, 12 / paths.length) : 0.95
  if (done > 0) for (const p of drawn) {
    const n = Math.max(1, Math.ceil(FLIGHT_STEPS * done)), o = at(p, 0)
    ctx.setLineDash(p.startRough || p.endRough ? ROUGH_DASH(ctx.lineWidth as number) : [])
    ctx.beginPath()
    ctx.moveTo(o.x, o.y)
    for (let i = 1; i <= n; i++) { const q = at(p, (done * i) / n); ctx.lineTo(q.x, q.y) }
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.setLineDash([])
  for (const p of drawn) {
    dot(at(p, 0), START_COLOR, p.startRough)
    if (done >= 1) dot(at(p, 1), END_COLOR, p.endRough)
    else if (done > 0) dot(at(p, done), '#FFFFFF')
  }
  ctx.restore()
}

// A heatmap on the floor: how thick the landings are, in metres so the spread is the same both ways
// along the court. Coloured like a thermal camera, blue through to red as the count rises; the
// thinnest parts fade out so the floor shows.
// rough: for points that only know their zone, how wide the heatmap spreads them, in metres; 0 for a click.
// A serve or attack goes away from the player's side; every other play (a reception, dig, block,
// freeball, and a set, which doesn't cross the net) is counted coming to it: down the screen on the
// near court, up it on the far one.
export type PlayDir = 'up' | 'down'
export function playDirection(play: ZonePlay, fit: CourtFit): PlayDir | null {
  const ownNear = nearSide(fit, play) === play.side
  if (play.skill === 'S' || play.skill === 'A') return ownNear ? 'up' : 'down'
  return ownNear ? 'down' : 'up'
}

// ---- drawing ---------------------------------------------------------------------------------
const START_COLOR = '#22C55E'
const END_COLOR = '#EF4444'


// The style without anything drawn from the player's other plays (the 選手の全本数 marks and the ripple):
// the grid and the selected play's own zones stay. For a clip that hides them (overlayOverride.courtMarks).
export function withoutPlayerMarks(style: GridStyle): GridStyle {
  const { bySkill: _b, grades: _gr, heat: _h, ripple: _r, serveFlights: _s, landings: _a, cones: _c, chart: _ch, setChart: _sc, setCourt: _co, setFilter: _f, range: _g, ...rest } = style
  return rest
}

// Where the selected serve or attack landed, when a ripple is to spread from there (選んだプレー's 波紋
// box). It is light over the floor only: a heatmap, when on, shows as it always does.
export function rippleImpact(style0: GridStyle, zones: PlayZones | null | undefined): Pt | null {
  return style0.ripple && (zones?.skill === 'S' || zones?.skill === 'A') ? zones.points?.end ?? null : null
}
// When the ripple starts, in video time: the landing (the end of the ball's flight), moved earlier by rippleLead.
export const rippleStart = (flight: Flight, style0: GridStyle): number => flight.startSec + flight.sec - (style0.rippleLead ?? 0)
// The ripple and the landing mark at `sec` seconds from the landing, on a layer of their own (the export's).
export function drawRipple(ctx: Ctx, w: number, h: number, fit: CourtFit, style0: GridStyle, zones: PlayZones, sec: number): void {
  const impact = rippleImpact(style0, zones), style = markStyle(style0, zones.skill)
  if (!impact) return
  const fx = style0.rippleKind ?? 'ripple'
  if (fx !== 'ripple') { drawLandingFx(ctx, w, h, fit, fx, impact, sec, style0.rippleColor, trackOf(zones)); return }
  drawRippleFloor(ctx, w, h, fit, null, style.heatOpacity, { sec, impact, color: style0.rippleColor }) // the ring only: the heatmap is on the court's own layer
  drawRipplePin(ctx, w, h, fit, impact, sec, style0.rippleColor)
}
// The ball's track on the floor, for the trail effect: from where it was hit, when the scout clicked it.
const trackOf = (zones: PlayZones | null | undefined): FxTrack | null => (zones?.points?.start ? { start: zones.points.start } : null)

// 先読み: whether a serve or attack shows what comes next before it happens (courtForecast.ts). It goes
// with the growing curve (the whole curve shown for the clip needs no preview) and is on unless turned off.
export function forecastOn(style0: GridStyle, zones: PlayZones | null | undefined): boolean {
  const style = markStyle(style0, zones?.skill)
  return style.forecast !== false && !style.flightStill && hasFlight(style, zones) && (zones?.skill === 'S' || zones?.skill === 'A')
}

// 着弾のあと: whether a serve or an attack shows its result once it has landed (courtResult.ts); each part is on unless turned off.
// A reception or dig shows its evaluation at the touch the same way, when 評価 is on.
export function afterOn(style0: GridStyle, zones: PlayZones | null | undefined): boolean {
  const style = markStyle(style0, zones?.skill)
  if (isGradeSkill(zones?.skill)) return !!style.touchGrade && !!gradeOf(zones?.effect)
  return (zones?.skill === 'S' || zones?.skill === 'A') && (style.resultMark !== false || style.resultTint !== false)
}
// The colour the curve and the landing take after a landing at `after` seconds (a result with a colour, the tint on).
export function resultTintOf(style: GridStyle, zones: PlayZones | null | undefined, after: number | null | undefined): string | undefined {
  return after != null && after >= 0 && style.resultTint !== false ? playResult(zones?.skill, zones?.effect)?.color ?? undefined : undefined
}
// The result's badge `sec` seconds after the landing (over the court; the export draws it on a layer of its own).
export function drawAfter(ctx: Ctx, w: number, h: number, fit: CourtFit, style0: GridStyle, zones: PlayZones, sec: number): void {
  const phase = afterPhase(sec)
  if (!phase || !afterOn(style0, zones)) return
  const grade = isGradeSkill(zones.skill)
  const style = markStyle(style0, zones.skill), result = grade ? gradeResult(zones.skill, zones.effect) : playResult(zones.skill, zones.effect), H = homography(inPixels(fit, w, h))
  if ((grade || style.resultMark !== false) && result) {
    const e = zones.points?.end, mid = zones.end ? spotArea(zones.end, false) : null
    const at = e ? project(H, e.x, e.y) : mid ? project(H, mid.u0 + mid.du / 2, mid.v0 + mid.dv / 2) : null
    if (at) drawResultMark(ctx, at, result, phase, w)
  }
}

// The forecast at `t` seconds from the hit (`dur`: the time in the air). 'under': the zone and the
// dashed line, beneath the curve; 'over': the landing ring and the count-in, above it; 'both': on a layer of its own (the export's).
export function drawForecast(ctx: Ctx, w: number, h: number, fit: CourtFit, style0: GridStyle, zones: PlayZones, fc: { t: number; dur: number }, part: 'under' | 'over' | 'both' = 'both'): void {
  const p = zones.points, phase = forecastPhase(fc.t, fc.dur)
  if (!phase || !forecastOn(style0, zones) || !p?.start || !p.end || !p.startZ) return
  const style = markStyle(style0, zones.skill)
  const H = homography(inPixels(fit, w, h)), camera = courtCamera(inPixels(fit, w, h), w, h)
  if (!camera) return
  const a = p.start, b = p.end
  if (part !== 'over') {
    // A zone the plain picture doesn't already light (it does when the landing is a zone, not a click).
    if (zones.end && !p.endRough) {
      const { u0, v0, du, dv } = spotArea(zones.end, style.detail === 'sub')
      drawForecastZone(ctx, [project(H, u0, v0), project(H, u0 + du, v0), project(H, u0 + du, v0 + dv), project(H, u0, v0 + dv)], phase, END_COLOR)
    }
    const path = Array.from({ length: FLIGHT_STEPS + 1 }, (_, i) => { const s = i / FLIGHT_STEPS; return camera(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s, flightZ(p, s)) })
    drawForecastGhost(ctx, path, phase, w, fc.t)
  }
  if (part !== 'under') {
    drawForecastTarget(ctx, (mx, my) => project(H, b.x + mx / COURT_W_M, b.y + my / COURT_L_M), phase, w, style0.rippleColor ?? RIPPLE_COLOR)
    drawForecastCount(ctx, camera(a.x, a.y, flightZ(p, 0)), phase, w)
  }
}

// flight: how far the curve has gone (hasFlight), or null to leave it out (the export draws it on its own layers).
// ripple: seconds since the ripple starts (rippleImpact, rippleStart); undefined shows it as it
// stays after it has spread; null leaves it out (the export draws it on its own layers).
export function drawCourt(ctx: Ctx, w: number, h: number, fit: CourtFit, style0: GridStyle, zones: PlayZones | null, flight: number | null = 1, ripple?: number | null, forecast?: { t: number; dur: number } | null, after?: number | null): void {
  const style = markStyle(style0, zones?.skill), tint = resultTintOf(style, zones, after)
  const H = homography(inPixels(fit, w, h))
  const at = (u: number, v: number) => project(H, u, v)
  const area = (s: Spot) => spotArea(s, style.detail === 'sub')
  const spotPath = (s: Spot) => {
    const { u0, v0, du, dv } = area(s), u1 = u0 + du, v1 = v0 + dv
    const pts = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y)
    ctx.closePath()
  }
  const line = (a: Pt, b: Pt) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke() }

  const impact = rippleImpact(style0, zones), still = (RIPPLE_REVEAL_SEC + RIPPLE_HOLD_SEC) / 2
  // The heatmap as it is, whether or not a ripple comes; the ripple is only light over the floor.
  if (zones?.player?.heat) drawHeat(ctx, w, h, zones.player.heat, style.heatOpacity) // on the floor, under everything
  const fxKind = style0.rippleKind ?? 'ripple'
  if (impact && ripple !== null && fxKind === 'ripple') drawRippleFloor(ctx, w, h, fit, null, style.heatOpacity, { sec: ripple ?? still, impact, color: style0.rippleColor })
  if (zones?.player?.cones) drawCones(ctx, w, h, zones.player.cones)
  // The shares are put up last, over the arrows and flights that would otherwise cross them.
  const setCourt = zones?.player?.setCourt
  let shares: ShareLabel[] = []
  if (setCourt) faded(ctx, setCourt.opacity, g => { shares = drawSetCourt(g, w, h, fit, setCourt) })
  const pts = style.detail === 'point' ? zones?.points : null // a click, where the DVW has one, takes the zone's place
  if (style.playZones && zones) {
    ctx.save()
    if (zones.start && (!pts?.start || pts.startRough)) { ctx.globalAlpha = 0.35; ctx.fillStyle = START_COLOR; spotPath(zones.start); ctx.fill() }
    if (zones.end && (!pts?.end || pts.endRough)) { ctx.globalAlpha = 0.35; ctx.fillStyle = END_COLOR; spotPath(zones.end); ctx.fill() }
    ctx.restore()
  }

  if (style.grid) {
    ctx.save()
    ctx.globalAlpha = style.opacity
    ctx.strokeStyle = style.color
    ctx.lineCap = 'round'
    const lw = (style.lineWidth * h) / 720
    ctx.lineWidth = lw
    const r0 = style.gridSide === 'bottom' ? HALF : 0, r1 = style.gridSide === 'top' ? HALF : ROWS // the rows the grid spans (net to end line, or the other way)
    for (let col = 0; col <= COLS; col++) line(at(col / COLS, r0 / ROWS), at(col / COLS, r1 / ROWS))
    for (let row = r0; row <= r1; row++) {
      const net = row === HALF
      ctx.lineWidth = net ? lw * 2.5 : lw
      ctx.setLineDash(net ? [12, 6] : [])
      line(at(0, row / ROWS), at(1, row / ROWS))
    }
    ctx.setLineDash([])
    ctx.restore()
  }

  if (zones?.player?.landings) drawLandings(ctx, w, h, zones.player.landings)
  if (zones?.player?.grades?.zones) drawGradeZones(ctx, w, p => at(p.x, p.y), zones.player.grades.zones)
  if (zones?.player?.grades?.dots) drawGradeDots(ctx, w, p => at(p.x, p.y), zones.player.grades.dots)
  if (forecast && zones) drawForecast(ctx, w, h, fit, style0, zones, forecast, 'under')
  if (zones?.player?.flights && flight !== null) drawFlights(ctx, w, h, zones.player.flights, flight)
  if (hasFlight(style, zones) && courtCamera(inPixels(fit, w, h), w, h)) {
    if (flight !== null) drawFlight(ctx, w, h, fit, zones!, flight, !style.noLift, tint)
  } else if (style.playZones && zones) {
    // From the click, or the middle of the lit zone or sub-zone, to the other.
    const mid = (s: Spot) => { const { u0, v0, du, dv } = area(s); return at(u0 + du / 2, v0 + dv / 2) }
    const place = (p: Pt | null | undefined, s: Spot | null) => (p ? at(p.x, p.y) : s ? mid(s) : null)
    // A struck ball starts in the air, over the spot on the floor (marked, with a line up to it).
    const ground = pts?.start ? at(pts.start.x, pts.start.y) : null
    const camera = pts?.start && pts.startZ ? courtCamera(inPixels(fit, w, h), w, h) : null
    const air = camera && pts?.start ? camera(pts.start.x, pts.start.y, pts.startZ!) : null
    if (ground && air && !style.noLift) drawLift(ctx, ground, air, w)
    const endAir = camera && pts?.end && pts.endZ ? camera(pts.end.x, pts.end.y, pts.endZ) : null
    if (pts?.end && endAir && !style.noLift) drawLift(ctx, at(pts.end.x, pts.end.y), endAir, w)
    const a = air ?? place(pts?.start, zones.start), b = endAir ?? place(pts?.end, zones.end)
    if (a && b) drawArrow(ctx, a, b, Math.max(3, w / 320), tint)
    if (air ?? ground) drawPoint(ctx, (air ?? ground)!, START_COLOR, w, pts?.startRough)
    if (pts?.end) drawPoint(ctx, endAir ?? at(pts.end.x, pts.end.y), tint ?? END_COLOR, w, pts.endRough)
  }
  if (style.setSpot && zones?.setFrom) {
    const hit = zones.points?.start ?? (zones.start ? (() => { const { u0, v0, du, dv } = area(zones.start!); return { x: u0 + du / 2, y: v0 + dv / 2 } })() : null)
    drawSetSpot(ctx, w, at, zones.setFrom, hit)
  }
  if (forecast && zones) drawForecast(ctx, w, h, fit, style0, zones, forecast, 'over')
  if (impact && ripple !== null) {
    if (fxKind === 'ripple') drawRipplePin(ctx, w, h, fit, impact, ripple ?? still, style0.rippleColor)
    else drawLandingFx(ctx, w, h, fit, fxKind, impact, ripple ?? landingFxStill[fxKind], style0.rippleColor, trackOf(zones))
  }
  if (after != null && zones) drawAfter(ctx, w, h, fit, style0, zones, after)
  // The shares: standing on poles with the place's name (the usual), or the number alone on the floor,
  // lying or standing (standing needs the camera; without it, lying).
  // This play's set picked out: over the light of the curtains, under every look's labels.
  const current = (g: Ctx) => { if (zones?.player?.setCourt) drawSetCurrent(g, w, h, fit, zones.player.setCourt) }
  const shareLook = zones?.player?.setCourt?.look, camera = shares.length ? courtCamera(inPixels(fit, w, h), w, h) : null
  const size = zones?.player?.setCourt?.size ?? 1
  // Names and shares too, at the strength set for the distribution.
  faded(ctx, setCourt?.opacity, g => {
    if (shares.length && shareLook === 'curtain' && camera) drawShareCurtains(g, shares, camera, Math.max(12, w / 50) * size, () => current(g))
    else {
      current(g)
      if (shares.length && shareLook === 'stand' && camera) drawShareStand(g, shares, camera, size)
      else if (shares.length && (shareLook === 'floor' || shareLook === 'stand' || shareLook === 'curtain')) drawShareFloor(g, shares, Math.max(16, w / 32) * size, at)
      else if (shares.length) drawSharePoles(g, shares, Math.max(11, w / 55) * size, courtCamera(inPixels(fit, w, h), w, h))
    }
  })
  if (setCourt) drawSetCourtNote(ctx, w, h, setCourt, style0.setNoteLang) // always solid: the 濃さ is not the note's
  if (zones?.player?.setChart) drawSetChart(ctx, zones.player.setChart, setChartBox(w, h, style.setChart ?? DEFAULT_SET_CHART), style.setChart?.view, !!style.setChart?.flip)
  if (zones?.player?.chart) drawChart(ctx, zones.player.chart, chartBox(w, h, style.chart?.corner ?? 'tr', style.chart?.scale, zones.player.chart.look.name), chartFlipped(style.chart, zones.player.chartNear))
}

// Draws at the strength given (missing or 1: as it is): on a layer of its own, solid, laid on the
// picture see-through, so the parts' own see-through and overlaps stay as they are among themselves.
function faded(ctx: Ctx, strength: number | undefined, draw: (g: Ctx) => void): void {
  if (strength === undefined || strength >= 1) { draw(ctx); return }
  const pic = ctx.canvas as { width: number; height: number }
  const layer = typeof OffscreenCanvas !== 'undefined' && pic.width > 0 && pic.height > 0 ? new OffscreenCanvas(pic.width, pic.height).getContext('2d') : null
  ctx.save()
  if (layer) {
    layer.setTransform(ctx.getTransform())
    draw(layer)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = strength
    ctx.drawImage(layer.canvas, 0, 0)
  } else { ctx.globalAlpha = strength; draw(ctx) }
  ctx.restore()
}

// セット位置: a disc marked S on the floor where the set was given from, and a dashed line on the floor
// from there to under where the attack was hit. A set without a click (rough) is a ring, as other rough points.
export const SET_SPOT_COLOR = '#38BDF8'
function drawSetSpot(ctx: Ctx, w: number, at: (u: number, v: number) => Pt, s: SetSpot, hit: Pt | null): void {
  const p = at(s.at.x, s.at.y), r = Math.max(7, w / 110)
  ctx.save()
  if (hit) {
    const q = at(hit.x, hit.y)
    ctx.strokeStyle = '#FFFFFF'
    ctx.globalAlpha = 0.85
    ctx.lineWidth = Math.max(1.5, w / 640)
    ctx.setLineDash([w / 160, w / 200])
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1
  }
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = r / 2
  ctx.beginPath()
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
  ctx.fillStyle = SET_SPOT_COLOR
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = Math.max(1.5, w / 640)
  ringOr(ctx, !!s.rough, SET_SPOT_COLOR)
  ctx.shadowBlur = 0
  ctx.font = `bold ${Math.round(r * 1.2)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = s.rough ? SET_SPOT_COLOR : '#FFFFFF'
  if (s.rough) { ctx.lineWidth = Math.max(2, r / 3); ctx.strokeStyle = '#FFFFFF'; ctx.lineJoin = 'round'; ctx.strokeText('S', p.x, p.y + r * 0.05) }
  ctx.fillText('S', p.x, p.y + r * 0.05)
  ctx.restore()
}

// A small ring on the floor and a thin dashed line up to the point in the air.
function drawLift(ctx: Ctx, ground: Pt, air: Pt, w: number): void {
  ctx.save()
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = Math.max(1, w / 900)
  ctx.globalAlpha = 0.9
  ctx.setLineDash([w / 200, w / 240])
  ctx.beginPath(); ctx.moveTo(ground.x, ground.y); ctx.lineTo(air.x, air.y); ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath(); ctx.ellipse(ground.x, ground.y, w / 200, w / 420, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.restore()
}

// A point from a zone rather than a click: a ring, and a flight's line dashed, here and in the export.
function drawPoint(ctx: Ctx, p: Pt, color: string, w: number, rough?: boolean): void {
  ctx.save()
  ctx.fillStyle = color
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = Math.max(1.5, w / 640)
  ctx.beginPath()
  ctx.arc(p.x, p.y, Math.max(4, w / 160), 0, Math.PI * 2)
  ringOr(ctx, !!rough, color)
  ctx.restore()
}

const ROUGH_DASH = (width: number) => [width * 3, width * 2.5]
function ringOr(ctx: Ctx, rough: boolean, color: string): void {
  if (!rough) { ctx.fill(); ctx.stroke(); return }
  const width = ctx.lineWidth as number
  ctx.lineWidth = width * 3; ctx.stroke() // the white edge, for any floor
  ctx.lineWidth = width * 1.6; ctx.strokeStyle = color; ctx.stroke()
  ctx.lineWidth = width; ctx.strokeStyle = '#FFFFFF'
}

function drawArrow(ctx: Ctx, a: Pt, b: Pt, width: number, color = '#FACC15'): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  if (len < 1) return
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, head = Math.min(len * 0.4, width * 5)
  const base = { x: b.x - ux * head, y: b.y - uy * head }
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = width * 1.5
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(base.x, base.y); ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(b.x, b.y)
  ctx.lineTo(base.x - uy * head * 0.6, base.y + ux * head * 0.6)
  ctx.lineTo(base.x + uy * head * 0.6, base.y - ux * head * 0.6)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

// The setter's distribution on the court in the picture, on their team's half: where each set was
// given (coloured by where it went: filled a kill, open in play, a cross a point lost), or each place
// painted by its share with its name and share, the most set to framed red and the least blue.
// Returns the places' names and shares, for drawCourt to put up over everything else.
function drawSetCourt(ctx: Ctx, w: number, h: number, fit: CourtFit, s: SetCourt): ShareLabel[] {
  const H = homography(inPixels(fit, w, h))
  // The team's view (u from its left, v from its end line) as court units, then the picture.
  const unit = (u: number, v: number) => (s.near ? { x: u, y: 1 - v } : { x: 1 - u, y: v })
  const on = (u: number, v: number) => { const c = unit(u, v); return project(H, c.x, c.y) }
  const c = foldBack(s.chart)
  ctx.save()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  if (s.layer === 'spots') {
    const r = Math.max(3, w / 170)
    for (const d of c.dots) {
      if (!d.click) continue
      const p = on(d.click.u, d.click.v), color = placeColor(d.target, SET_COLORS[d.target])
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(1.5, r * 0.45)
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
      if (d.result === 'kill') ctx.fill(); else { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill(); ctx.stroke() }
      if (d.result === 'lost') {
        const k = r * 0.7
        ctx.beginPath(); ctx.moveTo(p.x - k, p.y - k); ctx.lineTo(p.x + k, p.y + k); ctx.moveTo(p.x + k, p.y - k); ctx.lineTo(p.x - k, p.y + k); ctx.stroke()
      }
    }
    ctx.restore()
    return []
  }
  const top = Math.max(...SET_TARGETS.map(k => c.by[k].n), 1), { most, least } = setExtremes(c)
  const labels: ShareLabel[] = []
  for (const k of SET_TARGETS) {
    const a = setPlaceArea(c, k), n = c.by[k].n
    if (!a || !n) continue
    const ring = [on(a.u[0], a.v[0]), on(a.u[1], a.v[0]), on(a.u[1], a.v[1]), on(a.u[0], a.v[1])]
    ctx.beginPath(); ring.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath()
    // The curtains paint their own floor and outline (and mark the most by a stronger light).
    if (s.look !== 'curtain') { ctx.globalAlpha = 0.2 + 0.45 * (n / top); ctx.fillStyle = placeColor(k, SET_COLORS[k]); ctx.fill(); ctx.globalAlpha = 1 }
    if (s.look !== 'curtain' && (k === most || k === least)) { ctx.strokeStyle = k === most ? '#DC2626' : '#2563EB'; ctx.lineWidth = Math.max(3.5, w / 220); ctx.stroke() }
    const mu = (a.u[0] + a.u[1]) / 2, mv = (a.v[0] + a.v[1]) / 2
    labels.push({ name: setPlaceName(c, k), share: `${Math.round((n / c.total) * 100)}%`, ...on(mu, mv), court: unit(mu, mv), rise: n / top, color: placeColor(k, SET_COLORS[k]), area: [unit(a.u[0], a.v[0]), unit(a.u[1], a.v[0]), unit(a.u[1], a.v[1]), unit(a.u[0], a.v[1])] })
  }
  ctx.restore()
  return labels
}

// Where this play's set went, picked out on the court: its place framed in yellow light, glowing
// (a wide soft line, a narrower one, then a bright core), over the distribution's own marks.
export const SET_CURRENT_COLOR = '#FACC15'
function drawSetCurrent(ctx: Ctx, w: number, h: number, fit: CourtFit, s: SetCourt): void {
  const a = setCurrentArea(s.chart)
  if (!a) return
  const H = homography(inPixels(fit, w, h))
  const on = (u: number, v: number) => project(H, s.near ? u : 1 - u, s.near ? 1 - v : v)
  const ring = [on(a.u[0], a.v[0]), on(a.u[1], a.v[0]), on(a.u[1], a.v[1]), on(a.u[0], a.v[1])]
  const lw = Math.max(2, w / 360)
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.beginPath(); ring.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath()
  ctx.fillStyle = 'rgba(250,204,21,0.14)'; ctx.fill()
  ctx.shadowColor = SET_CURRENT_COLOR
  for (const [k, alpha, blur] of [[5, 0.25, 8], [2.6, 0.5, 5], [1, 1, 2]] as const) {
    ctx.shadowBlur = lw * blur; ctx.strokeStyle = `rgba(250,204,21,${alpha})`; ctx.lineWidth = lw * k; ctx.stroke()
  }
  ctx.restore()
}

// What the distribution on the court is, in the picture's bottom right on a dark plate: which
// rotations, reception or transition (and from which receptions), the setter calls and anything else
// it is kept to, and how many sets it counts. Not the setter: the player caption already names them.
function drawSetCourtNote(ctx: Ctx, w: number, h: number, s: SetCourt, lang?: 'ja' | 'en'): void {
  inLang(lang ?? getLang(), () => writeSetCourtNote(ctx, w, h, s))
}
function writeSetCourtNote(ctx: Ctx, w: number, h: number, s: SetCourt): void {
  const c = s.chart, k = c.kept ?? {}, f = Math.max(11, h / 40), pad = f * 0.6, edge = h * 0.03
  const phase = k.phases?.[0] === 't' ? t('トランジション')
    : k.recs?.length ? `${t('レセプション')} ${k.recs.join('')}`
    : k.phases?.[0] === 'r' ? t('レセプション') : t('レセプション・トランジション') // both only where the DVW has no phases
  const rows: string[] = [
    `${t('ローテ')} ${c.rotLabel === 'All' ? t('すべて') : c.rotLabel}`,
    phase,
    ...(k.calls?.length ? [`${t('セッターコール')} ${k.calls.join(' ')}`] : []),
    ...(k.oppRots?.length ? [`${t('相手ローテ')} ${k.oppRots.map(r => `P${r}`).join('/')}`] : []),
    ...(k.scores?.length ? [`${t('得点域')} ${k.scores.map(b => SCORE_BANDS.find(x => x.band === b)?.label ?? b).join(', ')}`] : []),
  ]
  const lines: [string, number, string][] = [
    [s.layer === 'spots' ? `${t('セット配分')} · ${t('トスの位置')}` : t('セット配分'), f * 0.8, '#CBD5E1'],
    ...rows.map((r): [string, number, string] => [r, f, '#FFFFFF']),
    [t('セット {0} 本', c.total), f * 0.8, '#CBD5E1'],
  ]
  ctx.save()
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
  const width = Math.max(...lines.map(([text, size]) => { ctx.font = `bold ${size}px sans-serif`; return ctx.measureText(text).width }))
  const tall = lines.reduce((sum, [, size]) => sum + size * 1.3, 0)
  const x1 = w - edge, y1 = h - edge, x0 = x1 - width - pad * 2, y0 = y1 - tall - pad * 2
  ctx.fillStyle = 'rgba(15,23,42,0.78)'
  ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, f * 0.4); ctx.fill()
  let y = y0 + pad
  for (const [text, size, color] of lines) {
    ctx.font = `bold ${size}px sans-serif`; ctx.fillStyle = color
    ctx.fillText(text, x1 - pad, y + (size * 1.3) / 2)
    y += size * 1.3
  }
  ctx.restore()
}

// A place's name and share, laid on the court by one of the two looks below.
interface ShareLabel { name: string; share: string; x: number; y: number; court: Pt; rise: number; color: string; area: Pt[] } // area: the place's corners, court units

// SetShareLook 'poles' (the usual): A place's name and share. Where the corners give the camera, each stands on a pole over its place,
// taller the more was set there (SHARE_POLE_M, plus up to SHARE_RISE_M for the most), so it reads
// above the arrows and flights on the floor; else it lies on the place. On a dark plate either way.
// From a low camera the places lie close together on the picture (Zone3 and Pipe above all), so the
// labels are laid out together: two lines when they clear one another, else one line, smaller and
// smaller, and last of all pushed apart upward.
export const SHARE_POLE_M = 1.2, SHARE_RISE_M = 1.6
function drawSharePoles(ctx: Ctx, floor: ShareLabel[], fs: number, camera: ((u: number, v: number, z: number) => Pt) | null): void {
  // Standing: each label's bottom at the top of its pole. Lying: centred on the place.
  const labels = floor.map(l => ({ ...l, foot: { x: l.x, y: l.y }, ...(camera ? camera(l.court.x, l.court.y, SHARE_POLE_M + SHARE_RISE_M * l.rise) : {}) }))
  type Label = (typeof labels)[number]
  type Box = { l: Label; text: [string, number, number][]; x0: number; x1: number; y0: number; y1: number }
  const width = (text: string, size: number) => { ctx.font = `bold ${size}px sans-serif`; return ctx.measureText(text).width }
  const shift = (b: Box, dy: number): Box => ({ ...b, y0: b.y0 + dy, y1: b.y1 + dy, text: b.text.map(([t, y, f]) => [t, y + dy, f] as [string, number, number]) })
  const pad = fs * 0.3
  const lay = (two: boolean, scale: number): Box[] => labels.map(l => {
    const f = fs * scale
    let b: Box
    if (two) {
      const half = Math.max(width(l.name, f * 0.8), width(l.share, f)) / 2 + pad
      b = { l, text: [[l.name, l.y - f * 0.55, f * 0.8], [l.share, l.y + f * 0.45, f]], x0: l.x - half, x1: l.x + half, y0: l.y - f * 1.1, y1: l.y + f * 0.95 }
    } else {
      const t = `${l.name} ${l.share}`, half = width(t, f * 0.9) / 2 + pad
      b = { l, text: [[t, l.y, f * 0.9]], x0: l.x - half, x1: l.x + half, y0: l.y - f * 0.6, y1: l.y + f * 0.6 }
    }
    return camera ? shift(b, l.y - b.y1) : b
  })
  const clash = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  const clear = (bs: Box[]) => bs.every((a, i) => bs.every((b, j) => j <= i || !clash(a, b)))
  const tries: [boolean, number][] = [[true, 1], [false, 1], [false, 0.85], [false, 0.7], [false, 0.55]]
  let boxes: Box[] | null = null
  for (const [two, scale] of tries) { const bs = lay(two, scale); if (clear(bs)) { boxes = bs; break } }
  if (!boxes) {
    // Pushed apart: standing labels upward (on taller poles), lying ones downward.
    boxes = lay(false, 0.55).sort((a, b) => (camera ? b.l.y - a.l.y : a.l.y - b.l.y))
    for (let i = 1; i < boxes.length; i++) {
      for (let j = 0; j < i; j++) {
        if (clash(boxes[i], boxes[j])) boxes[i] = shift(boxes[i], camera ? boxes[j].y0 - boxes[i].y1 : boxes[j].y1 - boxes[i].y0)
      }
    }
  }
  ctx.save()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  if (camera) {
    // The poles first, all of them under every plate: a white line up from a dot on the floor.
    const lw = Math.max(1.5, fs / 9)
    ctx.strokeStyle = '#FFFFFF'; ctx.fillStyle = '#FFFFFF'; ctx.lineWidth = lw
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = lw * 2
    for (const b of boxes) {
      ctx.beginPath(); ctx.moveTo(b.l.foot.x, b.l.foot.y); ctx.lineTo(b.l.x, b.y1); ctx.stroke()
      ctx.beginPath(); ctx.arc(b.l.foot.x, b.l.foot.y, lw * 1.8, 0, Math.PI * 2); ctx.fill()
    }
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0
  }
  for (const b of boxes) {
    ctx.fillStyle = 'rgba(15,23,42,0.78)'
    ctx.beginPath(); ctx.roundRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, fs * 0.3); ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    for (const [text, y, f] of b.text) { ctx.font = `bold ${f}px sans-serif`; ctx.fillText(text, b.l.x, y) }
  }
  ctx.restore()
}

// SetShareLook 'floor': each place's share, written on the floor: the number lies on the court as the camera sees it
// (narrower far away, flattened by the angle; never flatter than SHARE_FLAT_MIN, so it still reads),
// white with a dark edge and nothing else around it. Drawn after the arrows so none crosses it.
// However few the places, no larger than 0.45 of fs. Numbers that would overlap on the picture (Zone3
// and Pipe from a low camera) are made smaller together, and last of all pushed apart.
const SHARE_FLAT_MIN = 0.5
function drawShareFloor(ctx: Ctx, labels: ShareLabel[], fs: number, at: (u: number, v: number) => Pt): void {
  // The floor at a place, as two picture vectors of the same length in metres: across (to the right
  // on the picture) and along the court (toward the camera).
  const floorAt = (c: Pt) => {
    const o = at(c.x, c.y), mx = at(c.x + 1 / COURT_W_M, c.y), my = at(c.x, c.y + 1 / COURT_L_M)
    let ex = { x: mx.x - o.x, y: mx.y - o.y }, ey = { x: my.x - o.x, y: my.y - o.y }
    if (ex.x < 0) ex = { x: -ex.x, y: -ex.y }
    if (ey.y < 0) ey = { x: -ey.x, y: -ey.y }
    const lx = Math.hypot(ex.x, ex.y) || 1, ly = Math.hypot(ey.x, ey.y)
    const flat = Math.min(1, Math.max(SHARE_FLAT_MIN, ly / lx)) // how much a metre along shrinks against one across
    return { a: ex.x / lx, b: ex.y / lx, c: (ey.x / (ly || 1)) * flat, d: (ey.y / (ly || 1)) * flat, size: lx }
  }
  const floors = labels.map(l => floorAt(l.court))
  // Near places are larger, as the floor is: sized against the middle of the places.
  const mid = floors.reduce((s, f) => s + f.size, 0) / (floors.length || 1)
  const width = (text: string, size: number) => { ctx.font = `bold ${size}px sans-serif`; return ctx.measureText(text).width }
  type Box = { i: number; f: number; x0: number; x1: number; y0: number; y1: number; dy: number }
  const lay = (scale: number): Box[] => labels.map((l, i) => {
    const f = fs * scale * Math.min(1.4, Math.max(0.7, floors[i].size / (mid || 1))), half = width(l.share, f) / 2, tall = f * 0.6 * floors[i].d
    return { i, f, x0: l.x - half, x1: l.x + half, y0: l.y - tall, y1: l.y + tall, dy: 0 }
  })
  const clash = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  const clear = (bs: Box[]) => bs.every((a, i) => bs.every((b, j) => j <= i || !clash(a, b)))
  let boxes: Box[] | null = null
  for (const scale of [0.45, 0.35]) { const bs = lay(scale); if (clear(bs)) { boxes = bs; break } }
  if (!boxes) {
    boxes = lay(0.35).sort((a, b) => labels[a.i].y - labels[b.i].y)
    for (let i = 1; i < boxes.length; i++) {
      for (let j = 0; j < i; j++) {
        if (!clash(boxes[i], boxes[j])) continue
        const dy = boxes[j].y1 - boxes[i].y0
        boxes[i] = { ...boxes[i], y0: boxes[i].y0 + dy, y1: boxes[i].y1 + dy, dy: boxes[i].dy + dy }
      }
    }
  }
  ctx.save()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  for (const b of boxes) {
    const l = labels[b.i], m = floors[b.i]
    ctx.save()
    ctx.translate(l.x, l.y + b.dy); ctx.transform(m.a, m.b, m.c, m.d, 0, 0) // on top of the canvas's own scale
    ctx.font = `bold ${b.f}px sans-serif`
    ctx.lineWidth = Math.max(3, b.f * 0.16); ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(l.share, 0, 0)
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(l.share, 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

// SetShareLook 'curtain': walls of light rising from each place's edge (SHARE_CURTAIN_INSET_M in from
// it, so neighbours stay apart), as tall as the place's share against the most set to
// (SHARE_CURTAIN_MAX_M for the most), in the place's colour, fading out upward: no top edge, so the
// light just thins away at its height. The most set to glows a little stronger. The place's outline
// on the floor glows too. Its share and name sit where the light ends. Far places first.
export const SHARE_CURTAIN_INSET_M = 0.2, SHARE_CURTAIN_MAX_M = 2.2, SHARE_CURTAIN_MIN_M = 0.2
const shade = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]
  const to = k < 1 ? c.map(x => x * k) : c.map(x => x + (255 - x) * (k - 1))
  return `rgb(${to.map(x => Math.round(Math.min(255, Math.max(0, x)))).join(',')})`
}
const rgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
function drawShareCurtains(ctx: Ctx, labels: ShareLabel[], camera: (u: number, v: number, z: number) => Pt, fs: number, beforeLabels?: () => void): void {
  const du = SHARE_CURTAIN_INSET_M / COURT_W_M, dv = SHARE_CURTAIN_INSET_M / COURT_L_M
  const bars = labels.map(l => {
    const hm = Math.max(SHARE_CURTAIN_MIN_M, SHARE_CURTAIN_MAX_M * l.rise), { x: u, y: v } = l.court
    const foot = l.area.map(p => [p.x + Math.sign(u - p.x) * du, p.y + Math.sign(v - p.y) * dv]) // drawn in from each corner
    const lo = foot.map(([a, b]) => camera(a, b, 0)), hi = foot.map(([a, b]) => camera(a, b, hm))
    return { l, lo, hi, top: camera(u, v, hm), base: camera(u, v, 0) }
  })
  const order = bars.map((_, i) => i).sort((i, j) => bars[i].base.y - bars[j].base.y) // far (higher on the picture) first
  const poly = (pts: Pt[]) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath() }
  ctx.save()
  for (const i of order) {
    const { l, lo, hi } = bars[i], best = l.rise >= 1, a0 = best ? 0.6 : 0.45
    poly(lo); ctx.fillStyle = rgba(l.color, 0.18); ctx.fill()
    for (let k = 0; k < 4; k++) {
      const a = lo[k], b = lo[(k + 1) % 4], ta = hi[k], tb = hi[(k + 1) % 4]
      const y0 = (a.y + b.y) / 2, y1 = (ta.y + tb.y) / 2
      if (Math.abs(y1 - y0) < 0.5) continue
      const g = ctx.createLinearGradient(0, y0, 0, y1)
      g.addColorStop(0, rgba(l.color, a0)); g.addColorStop(0.55, rgba(l.color, a0 * 0.45)); g.addColorStop(1, rgba(l.color, 0))
      poly([a, b, tb, ta]); ctx.fillStyle = g; ctx.fill()
    }
    ctx.save()
    ctx.strokeStyle = rgba(l.color, 0.95); ctx.lineWidth = Math.max(2, fs / 6); ctx.lineJoin = 'round'
    ctx.shadowColor = l.color; ctx.shadowBlur = fs * 0.6
    poly(lo); ctx.stroke()
    ctx.restore()
  }
  beforeLabels?.()
  // The names and numbers where each light ends; any that would overlap on the
  // picture (a place behind a nearer one, from a low camera) are pushed up, the nearer kept.
  const t: Ctx = ctx
  t.textAlign = 'center'; t.textBaseline = 'bottom'; t.lineJoin = 'round'
  const width = (text: string, size: number) => { t.font = `bold ${size}px sans-serif`; return t.measureText(text).width }
  const boxes = bars.map(({ l, hi, top }) => {
    const across = Math.max(...hi.map(p => p.x)) - Math.min(...hi.map(p => p.x))
    const f = Math.min(fs * 1.4, Math.max(fs * 0.7, across * 0.55)), y = Math.min(...hi.map(p => p.y)) - f * 0.15
    const half = Math.max(width(l.share, f), width(l.name, f * 0.6)) / 2 + f * 0.1
    return { l, f, x: top.x, y, x0: top.x - half, x1: top.x + half, y0: y - f * 1.6, y1: y }
  })
  const nearFirst = [...order].reverse()
  for (let a = 1; a < nearFirst.length; a++) {
    const b = boxes[nearFirst[a]]
    for (let k = 0; k < a; k++) {
      const o = boxes[nearFirst[k]]
      if (b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1) { const dy = o.y0 - b.y1; b.y += dy; b.y0 += dy; b.y1 += dy; k = -1 }
    }
  }
  for (const i of order) {
    const { l, f, x, y } = boxes[i]
    t.font = `bold ${f}px sans-serif`
    t.lineWidth = Math.max(3, f * 0.18); t.strokeStyle = 'rgba(0,0,0,0.85)'; t.strokeText(l.share, x, y)
    t.fillStyle = '#FFFFFF'; t.fillText(l.share, x, y)
    const nf = f * 0.6
    t.font = `bold ${nf}px sans-serif`
    t.lineWidth = Math.max(2, nf * 0.2); t.strokeText(l.name, x, y - f * 0.95)
    t.fillStyle = shade(l.color, 1.6); t.fillText(l.name, x, y - f * 0.95)
  }
  ctx.restore()
}

// SetShareLook 'stand': each place's share, the number alone standing upright on the floor at the
// place's middle like a cut-out sign, its face square to the court's length (read from the camera's
// end), SHARE_STAND_M tall: nearer ones larger, as the camera sees them. White with a dark edge and a
// soft shadow under its foot. However few the places, 0.45 of that height at most. Numbers that would overlap on the picture are made smaller together; any still overlapping
// are drawn far to near, so the nearer stands in front.
export const SHARE_STAND_M = 0.9
function drawShareStand(ctx: Ctx, labels: ShareLabel[], camera: (u: number, v: number, z: number) => Pt, size: number): void {
  const F = 100, cap = F * 0.72 // the number drawn at F px; its digits' height
  ctx.save()
  ctx.font = `bold ${F}px sans-serif`
  const widths = labels.map(l => ctx.measureText(l.share).width)
  // The sign at a place, hm metres tall: its foot's ends and its top's left end on the picture.
  const sign = (l: ShareLabel, tw: number, hm: number) => {
    const half = (hm * tw) / cap / 2 / COURT_W_M
    let a = camera(l.court.x - half, l.court.y, 0), b = camera(l.court.x + half, l.court.y, 0), dir = -1
    if (b.x < a.x) { [a, b] = [b, a]; dir = 1 } // its left on the picture's left
    const top = camera(l.court.x + dir * half, l.court.y, hm), foot = camera(l.court.x, l.court.y, 0)
    const tr = { x: top.x + b.x - a.x, y: top.y + b.y - a.y }
    return { a, b, top, foot, x0: Math.min(a.x, top.x), x1: Math.max(b.x, tr.x), y0: Math.min(top.y, tr.y), y1: Math.max(a.y, b.y) }
  }
  type Sign = ReturnType<typeof sign>
  // Apart by some room (half the taller one's height), so neighbours read as separate numbers.
  const clash = (p: Sign, q: Sign) => { const m = Math.max(p.y1 - p.y0, q.y1 - q.y0) * 0.5; return p.x0 < q.x1 + m && q.x0 < p.x1 + m && p.y0 < q.y1 + m && q.y0 < p.y1 + m }
  let signs: Sign[] = []
  for (const k of [0.45, 0.35, 0.3]) {
    signs = labels.map((l, i) => sign(l, widths[i], SHARE_STAND_M * k * size))
    if (signs.every((p, i) => signs.every((q, j) => j <= i || !clash(p, q)))) break
  }
  const order = labels.map((_, i) => i).sort((i, j) => signs[i].y1 - signs[j].y1) // far (higher on the picture) first
  const g = ctx // solid, as the other looks: the distribution's 濃さ is what makes them see-through
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'
  for (const i of order) {
    const s = signs[i], fw = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)
    // A soft shadow on the floor under the foot.
    g.save()
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.beginPath(); g.ellipse(s.foot.x, s.foot.y, fw * 0.5, Math.max(2, fw * 0.07), Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x), 0, Math.PI * 2); g.fill()
    g.restore()
    // Text space (x across its width, y down from the digits' top to the baseline at 0) onto the sign.
    const tw = widths[i], mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2
    const ux = { x: (s.b.x - s.a.x) / tw, y: (s.b.y - s.a.y) / tw }, uy = { x: (s.a.x - s.top.x) / cap, y: (s.a.y - s.top.y) / cap }
    g.save()
    g.transform(ux.x, ux.y, uy.x, uy.y, mx, my)
    g.lineWidth = F * 0.14; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(labels[i].share, 0, 0)
    g.fillStyle = '#FFFFFF'; g.fillText(labels[i].share, 0, 0)
    g.restore()
  }
  ctx.restore()
}
