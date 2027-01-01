// Automatic overlays from the scout data (design §3.7): scoreboard, player caption, title card.
// Settings live on the reel; each clip can hide an element or rewrite the caption.
import type { Annotation } from './annotation'
import type { ClipCourtStyle } from './courtStyle'
import { displayName } from './dvw'
import { ourSide } from './filter'
import { packCaption, type PackInfo } from './pack'
import { effectName, skillName } from './labels'
import type { ParsedDVW, Play, Side } from './types'
import type { CourtFit } from './court'
import { nearSide } from './courtGeometry'
import { matchReport, type MatchReport } from './report'
import { t } from './i18n'
import { typeShares, type TypeRules, type TypeShare } from './typeShare'
import { matchesOfPlayer } from './playerMatches'

// ml / mr: halfway up a side (9 and 3 o'clock), offered for the type shares only.
export type Anchor = 'tl' | 'tc' | 'tr' | 'ml' | 'mr' | 'bl' | 'bc' | 'br'

export interface OverlayTheme {
  base: string // plate color
  accent: string // number block, winner underline, title card number
}

// The design of the scoreboard, the caption and the serve speed plate (overlayDraw.ts lookOf): slanted
// black plates (the first one), square see-through plates, white plates, or no plates.
export type TelopLook = 'slant' | 'box' | 'light' | 'float'
export const TELOP_LOOKS: { look: TelopLook; name: string }[] = [
  { look: 'slant', name: t('スラント') }, { look: 'box', name: t('ボックス') }, { look: 'light', name: t('ライト') }, { look: 'float', name: t('フロート') },
]
export type LookTheme = OverlayTheme & { look?: TelopLook }

// Where the scoreboard shows each team's rotation at the serve (S4: serving, R1: receiving): a chip by
// the score, a block at each end, or a tab under each team's plate.
export type BoardRotation = 'chip' | 'ends' | 'tabs'

export interface OverlaySettings {
  theme: OverlayTheme
  look?: TelopLook // missing = slant
  // Where the telops' colors come from. Missing: the project's 配色, with each team's color (the
  // library's) as the accent of its telops. 'video': this video's own 配色 (theme), for every team.
  palette?: 'video'
  scoreboard: { enabled: boolean; anchor: Anchor; scale: number; showSets: boolean; pulse: boolean; pulseFrom: number; pulseGap: number; rotation?: BoardRotation } // rotation: missing = not shown. pulse: swells before a serve once a team has pulseFrom points and they are within pulseGap
  // photo: the player's photo from the player packs, above a caption at the bottom (below one at the top).
  playerCaption: { enabled: boolean; anchor: Anchor; scale: number; showNumber: boolean; showName: boolean; showSkill: boolean; showEvaluation: boolean; photo: boolean; showStats?: boolean; showTypes?: boolean } // showStats / showTypes: the figures inside the caption
  // The same figures on a plate of their own, placed apart from the caption: the statistics, the type shares (typeShare.ts) or both.
  figures: { enabled: boolean; anchor: Anchor; scale: number; stats: boolean; types: boolean
    scope?: 'project' } // what the statistics count, here and inside the caption: missing = the play's match. The type shares always count the project's
  // A serve's measured speed (hit to the reception's touch, serveMark.ts) on its own plate, from the touch on.
  serveSpeed: { enabled: boolean; anchor: Anchor; scale: number }
  // The six players of each team on a small court, as a broadcast shows them (drawLineup).
  lineup: { enabled: boolean; anchor: Anchor; scale: number }
  // The set's last points as tiles, a row (halfway up a side: a column) for each team (drawProgress).
  // whole: every point of the set, in smaller tiles; missing: the last PROGRESS_POINTS.
  progress: { enabled: boolean; anchor: Anchor; scale: number; whole?: boolean }
  // The team's chance of winning the set (winProb.ts), its line over the set growing touch by touch.
  // monitor: across the bottom of the picture instead (winMonitor), the plate's place kept for going back to it.
  winProb: { enabled: boolean; anchor: Anchor; scale: number; monitor: boolean }
  // The monitor's own settings: the whole set's line, a red marker following the video (scale 1: a quarter of the
  // picture's height); playPops (off unless ticked): each touch's change (+12pts) above the player who made it, where the court is fitted.
  winMonitor: { scale: number; playPops: boolean }
  // The team's reception areas (reception.ts) on the floor of the receiving half, where the court is fitted.
  reception: { enabled: boolean }
  // Which clip of its marker group this is, as "2 / 5" (with the marker's number), so the viewer knows how many are left.
  clipCount: { enabled: boolean; anchor: Anchor; scale: number }
  // The name of the clip's marker (a telop on its own plate), so the viewer can tell what is being watched. Nothing for a clip without a marker or a name.
  markerName: { enabled: boolean; anchor: Anchor; scale: number }
  // enabled = a card before each marker group; sceneCards = a card with the scene name before each scene.
  // markerLayout / sceneLayout: where the title sits and how big, set in the card editor.
  titleCard: { enabled: boolean; sceneCards: boolean; durationSec: number; showMarkerName: boolean; showMatch: boolean
    showMarkerNumber?: boolean // the marker's number on its cards; missing = shown
    markerLayout?: CardLayout; sceneLayout?: CardLayout
    videoCard?: boolean; videoLayout?: CardLayout // videoCard: an opening card with the video's name
    videoBackground?: string | null // the video card's own background; null: the theme's; missing: as `background` (setCardBackground)
    objects?: Partial<Record<CardKind, Annotation[]>> // objects on every card of a kind (a photo frame, a logo…), under each card's own
    background?: string } // the cards' (and blank slides') background; missing = a darker shade of the theme's base
  // Fade from and to black at the start and end of every clip and card.
  transition: { fade: boolean; durationSec: number }
  // The court grid and the play's zones in the export, drawn as the player shows them (the
  // look is set under the video). Only for matches whose court is fitted.
  court: { enabled: boolean }
  // YouTube chapters (a .txt beside the MP4) when the whole video is exported.
  chapters: { enabled: boolean }
  // The MP4's height. 1080 is offered only when every video in the export is at least 1080 high (exportHeight):
  // most volleyball footage is 720p, and a larger export would not be sharper than its source.
  output: { height: ExportHeight }
}

export type ExportHeight = 720 | 1080
// Whether 1080p can be picked: every match video in the export is at least 1080 high.
export const can1080 = (heights: (number | undefined)[]): boolean => heights.length > 0 && heights.every(h => (h ?? 0) >= 1080)
// The height the MP4 is made at: the one picked, when the sources allow it; else 720.
export const exportHeight = (s: Pick<OverlaySettings, 'output'>, heights: (number | undefined)[]): ExportHeight =>
  s.output.height === 1080 && can1080(heights) ? 1080 : 720

// The background of the video card (video) or of every other card and blank slide set; undefined:
// the theme's color. The video card keeps what it had when the others change.
export function setCardBackground(tc: OverlaySettings['titleCard'], color: string | undefined, video: boolean): OverlaySettings['titleCard'] {
  if (video) return { ...tc, videoBackground: color ?? null }
  const { background: _bg, ...rest } = tc
  return { ...rest, ...(color ? { background: color } : {}), videoBackground: tc.videoBackground === undefined ? tc.background ?? null : tc.videoBackground }
}

// x / y: the title's top-left (0..1 of the frame), so a longer title only grows to the right and down;
// scale: 1 = default size. A scene or video card's layout saved before origin was its title's centre:
// sceneTopLeft reads it as a top-left.
export interface CardLayout { x: number; y: number; scale: number; origin?: 'tl' }
export type CardKind = 'marker' | 'scene' | 'video'
export const DEFAULT_MARKER_LAYOUT: CardLayout = { x: 0.1, y: 0.3, scale: 1 }
export const DEFAULT_SCENE_LAYOUT: CardLayout = { x: 0.1, y: 0.4, scale: 1, origin: 'tl' }
export const DEFAULT_VIDEO_LAYOUT: CardLayout = { x: 0.1, y: 0.36, scale: 1.4, origin: 'tl' }

// A scene or video card's layout as a top-left. One saved as a centre is moved by half of a usual
// title (a few words, its match line above), the same for every title, so it stays put from card to card.
const OLD_HALF_W = 0.105, OLD_HALF_H = 0.0625
export function sceneTopLeft(L: CardLayout): CardLayout {
  if (L.origin === 'tl') return L
  return { x: Math.max(0.02, L.x - OLD_HALF_W * L.scale), y: Math.max(0.02, L.y - OLD_HALF_H * L.scale), scale: L.scale, origin: 'tl' }
}

export interface ClipOverlayOverride {
  scoreboard?: { hidden?: boolean }
  playerCaption?: { hidden?: boolean; name?: string; line?: string }
  courtMarks?: { hidden?: boolean } // the player's marks on the court (heatmap, landings, flights, cones, charts, the ripple) are left off this clip
  court?: ClipCourtStyle // this clip looks its own way (courtStyle.ts): its own detail, landing effect and marks, whatever the 表示 tab says
}

// A clip's exceptions with only what says something left; none left is none.
export function cleanOverride(next: ClipOverlayOverride): ClipOverlayOverride | undefined {
  const pc = next.playerCaption
  const out: ClipOverlayOverride = {
    ...(next.scoreboard?.hidden ? { scoreboard: { hidden: true } } : {}),
    ...(pc && (pc.hidden || pc.name || pc.line) ? { playerCaption: { ...(pc.hidden ? { hidden: true } : {}), ...(pc.name ? { name: pc.name } : {}), ...(pc.line ? { line: pc.line } : {}) } } : {}),
    ...(next.courtMarks?.hidden ? { courtMarks: { hidden: true } } : {}),
    ...(next.court ? { court: next.court } : {}),
  }
  return Object.keys(out).length ? out : undefined
}

export const THEME_PRESETS: { name: string; theme: OverlayTheme }[] = [
  { name: t('ブラック × レッド'), theme: { base: '#111111', accent: '#C8102E' } },
  { name: t('ネイビー × ゴールド'), theme: { base: '#0B1F3A', accent: '#C9A227' } },
  { name: t('チャコール × ボルドー'), theme: { base: '#222224', accent: '#7A1F2B' } },
  { name: t('ブラック × ブルー'), theme: { base: '#101418', accent: '#1D4ED8' } },
  { name: t('ダークグリーン × ライム'), theme: { base: '#0F1F17', accent: '#65A30D' } },
]

// The colors with the design, for the drawing functions.
export function lookTheme(s: OverlaySettings): LookTheme {
  return { ...s.theme, look: s.look ?? 'slant' }
}

export const DEFAULT_OVERLAY: OverlaySettings = {
  theme: THEME_PRESETS[0].theme,
  scoreboard: { enabled: true, anchor: 'tl', scale: 1, showSets: true, pulse: true, pulseFrom: 20, pulseGap: 2 }, // top left: the headline sits at the top middle
  playerCaption: { enabled: true, anchor: 'bl', scale: 1, showNumber: true, showName: true, showSkill: true, showEvaluation: true, photo: false },
  figures: { enabled: false, anchor: 'ml', scale: 1, stats: true, types: true },
  serveSpeed: { enabled: true, anchor: 'tr', scale: 1 },
  lineup: { enabled: false, anchor: 'br', scale: 1 },
  progress: { enabled: false, anchor: 'bc', scale: 1 },
  winProb: { enabled: false, anchor: 'tr', scale: 1, monitor: false },
  winMonitor: { scale: 1, playPops: false },
  reception: { enabled: false },
  clipCount: { enabled: false, anchor: 'tc', scale: 1 },
  markerName: { enabled: false, anchor: 'bc', scale: 1 },
  titleCard: { enabled: false, sceneCards: true, durationSec: 2, showMarkerName: true, showMatch: true },
  transition: { fade: false, durationSec: 0.3 },
  court: { enabled: false },
  chapters: { enabled: false },
  output: { height: 720 },
}

// What gets saved: any part may be missing, and missing parts fall back to the defaults.
// winMonitor.enabled and pops: from when the monitor had a switch of its own.
export type OverlayPatch = { [K in Exclude<keyof OverlaySettings, 'look' | 'palette'>]?: Partial<OverlaySettings[K]> } & { look?: TelopLook; palette?: 'video'; winMonitor?: { enabled?: boolean; pops?: boolean } }

// How the win probability shows, if at all: one of the two, never both.
export function winForm(o: OverlaySettings): 'plate' | 'monitor' | null {
  return !o.winProb.enabled ? null : o.winProb.monitor ? 'monitor' : 'plate'
}

// Reels saved before M6 have no overlay settings; partial objects keep the defaults underneath.
export function overlaySettings(saved: OverlayPatch | undefined): OverlaySettings {
  const s = saved ?? {}
  return {
    theme: { ...DEFAULT_OVERLAY.theme, ...(s.theme ?? {}) },
    ...(s.look && s.look !== 'slant' ? { look: s.look } : {}),
    ...(s.palette === 'video' ? { palette: 'video' as const } : {}),
    scoreboard: { ...DEFAULT_OVERLAY.scoreboard, ...(s.scoreboard ?? {}) },
    playerCaption: { ...DEFAULT_OVERLAY.playerCaption, ...(s.playerCaption ?? {}) },
    figures: { ...DEFAULT_OVERLAY.figures, ...(s.figures ?? {}) },
    serveSpeed: { ...DEFAULT_OVERLAY.serveSpeed, ...(s.serveSpeed ?? {}) },
    lineup: { ...DEFAULT_OVERLAY.lineup, ...(s.lineup ?? {}) },
    progress: { ...DEFAULT_OVERLAY.progress, ...(s.progress ?? {}) },
    // A monitor turned on by its old switch stays on, also over a plate that was on beside it.
    winProb: { ...DEFAULT_OVERLAY.winProb, ...(s.winProb ?? {}), ...(s.winMonitor?.enabled ? { enabled: true, monitor: true } : {}) },
    winMonitor: {
      scale: s.winMonitor?.scale ?? DEFAULT_OVERLAY.winMonitor.scale,
      playPops: s.winMonitor?.playPops ?? s.winMonitor?.pops ?? DEFAULT_OVERLAY.winMonitor.playPops,
    },
    reception: { ...DEFAULT_OVERLAY.reception, ...(s.reception ?? {}) },
    clipCount: { ...DEFAULT_OVERLAY.clipCount, ...(s.clipCount ?? {}) },
    markerName: { ...DEFAULT_OVERLAY.markerName, ...(s.markerName ?? {}) },
    titleCard: { ...DEFAULT_OVERLAY.titleCard, ...(s.titleCard ?? {}) },
    transition: { ...DEFAULT_OVERLAY.transition, ...(s.transition ?? {}) },
    court: { ...DEFAULT_OVERLAY.court, ...(s.court ?? {}) },
    chapters: { ...DEFAULT_OVERLAY.chapters, ...(s.chapters ?? {}) },
    output: { height: s.output?.height === 1080 ? 1080 : 720 },
  }
}

// The clip's place in its marker group: the n-th (from 1) of total; marker null: the unmarked clips.
export interface ClipCount { n: number; total: number; marker: number | null; name?: string } // name: the marker's name, when it has one

// A point: who took it and the score it brought them to.
export interface BoardPoint { side: 'L' | 'R'; n: number }
export const PROGRESS_POINTS = 10

export interface ScoreboardData {
  left: string; right: string
  ptsL: number; ptsR: number
  setsL: number; setsR: number
  winner: 'L' | 'R' | null // who took this rally
  rot?: { left: number; right: number; serving: 'L' | 'R' } // both rotations at the serve (the DVW's: where the setter stands); missing: the file has none
  colorL?: string; colorR?: string // each team's color (the library's), #RRGGBB: a stripe on its plate
  lineup?: LineupData | null // who is on court (the lineups at the serve); missing: the file has none
  points?: BoardPoint[] // the set's points before this rally, oldest first; missing: the play is in no rally
  burned?: boolean // the video already shows the board (a rally cut made with it): its place is kept, nothing drawn
}

// Both teams' six on court, left and right as in the scoreboard: jerseys P1 to P6 (liberos are not in them).
export interface LineupSide { code: string; jerseys: number[]; color?: string } // color: the team's (library), #RRGGBB
// near: the team by the camera in the video (the grid's 手前, swapped as the teams change ends), drawn
// below the net; missing (no grid fitted): the left team is.
export interface LineupData { left: LineupSide; right: LineupSide; near?: 'left' | 'right' }

// A close score, where the scoreboard is worth a look before the serve: `from` points or more by one
// team (8 fewer in a deciding fifth set, to 15) and no more than `gap` points between them. The score is
// the one before the rally.
export function closeScore(d: Pick<ScoreboardData, 'ptsL' | 'ptsR' | 'setsL' | 'setsR'>, from: number, gap: number): boolean {
  const need = d.setsL + d.setsR >= 4 ? Math.max(1, from - 8) : from
  return Math.max(d.ptsL, d.ptsR) >= need && Math.abs(d.ptsL - d.ptsR) <= gap
}

// The scoreboard's pulse before a serve: it swells and glows PULSE_COUNT times in the PULSE_LEAD_SEC up to the
// contact, to say "the score is this, the serve comes now". Returns 0 to 1 (0: at rest) for video time t.
export const PULSE_LEAD_SEC = 1.2
export const PULSE_COUNT = 4
export function pulseAt(contactSec: number | null | undefined, t: number): number {
  if (contactSec === null || contactSec === undefined) return 0
  const u = (t - (contactSec - PULSE_LEAD_SEC)) / PULSE_LEAD_SEC // 0 to 1 over the lead
  if (u <= 0 || u >= 1) return 0
  return Math.sin(Math.PI * ((u * PULSE_COUNT) % 1)) ** 2
}

// The scoreboard data with the teams' colors on its plates and lineup (by team code; a team without one keeps none).
export function withTeamColors(d: ScoreboardData, colors: Record<string, string>): ScoreboardData {
  const of = (code: string): string | undefined => colors[code.toUpperCase()]
  const cL = of(d.left), cR = of(d.right)
  const l = d.lineup
  const side = (s: LineupSide): LineupSide => (of(s.code) ? { ...s, color: of(s.code) } : s)
  return { ...d, ...(cL ? { colorL: cL } : {}), ...(cR ? { colorR: cR } : {}), ...(l ? { lineup: { ...l, left: side(l.left), right: side(l.right) } } : {}) }
}

// The team colors the telops use: none when the video has its own 配色.
export const telopTeamColors = (s: Pick<OverlaySettings, 'palette'>, colors: Record<string, string>): Record<string, string> => (s.palette === 'video' ? {} : colors)

// The color of the play's team (the library's, by team code), for its caption and serve speed plate; none without one.
export function playTeamColor(dvw: ParsedDVW, play: Play, colors: Record<string, string>): string | undefined {
  const team = dvw.teams[play.side === '*' ? 0 : 1]
  return team ? colors[team.code.toUpperCase()] : undefined
}

// The theme with a team's color as its accent (the number block, the accent rule); the theme's own without one.
export function withAccent<T extends OverlayTheme>(theme: T, color: string | undefined | null): T {
  return color ? { ...theme, accent: color } : theme
}

// A serve's measured speed and when its plate comes up: the reception's touch (a video time).
export interface SpeedData { kmh: number; touchSec: number; color?: string } // color: the serving team's

// photo: the player's photo in a pack (shared/pack.ts captionPhoto), when the caption shows one.
// color: the player's team's (the library's), as the caption's accent.
export interface CaptionData { number: number | null; name: string | null; line: string | null; photo?: { pack: string; photo: string } | null; stats?: CaptionStat[] | null; types?: TypeShare[] | null; color?: string }

// A figure shown beside the caption: what it is, the percentage, and the count it comes from.
export interface CaptionStat { label: string; value: string; count: string } // count '': none shown

// The player's figures for the skill of the play, over the whole match, or over every match in
// `over` (the match report's lines):
// serve ERR% and BP%, attack KILL% and EFF% (EFF without a count: its top is no number of plays),
// reception #+% and #%. Null for other skills, or when the
// player has none of that skill in the match.
const reports = new WeakMap<ParsedDVW, MatchReport>()
export function captionStats(dvw: ParsedDVW, play: Play, over?: ParsedDVW[]): CaptionStat[] | null {
  if (play.skill !== 'S' && play.skill !== 'A' && play.skill !== 'R') return null
  const lines = matchesOfPlayer(dvw, play, over).flatMap(m => {
    let r = reports.get(m.dvw)
    if (!r) { r = matchReport(m.dvw); reports.set(m.dvw, r) }
    return r.teams[m.side === '*' ? 0 : 1].players.filter(m.is)
  })
  const sum = (of: (l: (typeof lines)[number]) => number) => lines.reduce((a, l) => a + of(l), 0)
  const stat = (label: string, n: number, of: number, count = true): CaptionStat => ({ label, value: `${Math.round((n / of) * 100)}%`, count: count ? `${n}/${of}` : '' })
  if (play.skill === 'S') { const tot = sum(l => l.serve.tot); return tot ? [stat('ERR', sum(l => l.serve.err), tot), stat('BP', sum(l => l.serve.brk), tot)] : null }
  if (play.skill === 'A') { const tot = sum(l => l.att.tot); return tot ? [stat('KILL', sum(l => l.att.pts), tot), stat('EFF', sum(l => l.att.pts - l.att.err - l.att.blo), tot, false)] : null }
  const tot = sum(l => l.rec.tot)
  return tot ? [stat('#+', sum(l => l.rec.pos), tot), stat('#', sum(l => l.rec.exc), tot)] : null
}

// The set's points up to a rally, oldest first, read from the score before each of its rallies (as the
// scoreboard shows it), so a point given without a serve is there too. The rally's own point is not.
export function pointsBefore(dvw: ParsedDVW, play: Play): { side: Side; n: number }[] {
  const out: { side: Side; n: number }[] = []
  let was: Play['score'] | null = null, rallyId: number | null = null
  for (const p of dvw.plays) {
    if (p.setNum !== play.setNum || p.rallyId === null || p.rallyId === rallyId || p.rallyId > play.rallyId!) continue
    const won = rallyId !== null ? dvw.rallies[rallyId]?.wonBy : null
    rallyId = p.rallyId
    if (was) for (const side of won === 'a' ? ['a', '*'] as const : ['*', 'a'] as const) {
      const key = side === '*' ? 'home' : 'away'
      for (let n = was[key] + 1; n <= p.score[key]; n++) out.push({ side, n })
    }
    was = p.score
  }
  return out
}

// Our team always on the left (design §3.7); scrimmages and all-home files keep home on the left.
// The score is the one before the rally. fit: the match's court grid, for which team is by the camera.
export function scoreboardData(dvw: ParsedDVW, play: Play, ourCodes: string[], fit?: Pick<CourtFit, 'nearSet1' | 'changeRule' | 'noSet5Change' | 'set5Start' | 'set3Change'> | null): ScoreboardData {
  const side = dvw.allHome ? '*' : ourSide(dvw.teams, ourCodes) ?? '*'
  const homeLeft = side === '*'
  const [home, away] = dvw.teams
  const rally = play.rallyId !== null ? dvw.rallies[play.rallyId] : null
  const won = rally?.wonBy ?? null
  const serve = rally ? dvw.plays.find(p => p.rallyId === rally.id && p.skill === 'S') : undefined
  const isRot = (n: number | null | undefined): n is number => !!n && n >= 1 && n <= 6
  const hr = serve?.homeRot, ar = serve?.awayRot
  return {
    left: (homeLeft ? home : away).code, right: (homeLeft ? away : home).code,
    ptsL: homeLeft ? play.score.home : play.score.away, ptsR: homeLeft ? play.score.away : play.score.home,
    setsL: homeLeft ? play.setsBefore.home : play.setsBefore.away, setsR: homeLeft ? play.setsBefore.away : play.setsBefore.home,
    winner: won === null ? null : (won === '*') === homeLeft ? 'L' : 'R',
    ...(rally ? { points: pointsBefore(dvw, play).map(p => ({ side: (p.side === '*') === homeLeft ? 'L' as const : 'R' as const, n: p.n })) } : {}),
    ...(serve && isRot(hr) && isRot(ar) ? { rot: { left: homeLeft ? hr : ar, right: homeLeft ? ar : hr, serving: (serve.side === '*') === homeLeft ? 'L' as const : 'R' as const } } : {}),
    ...(rally?.court?.home.length === 6 && rally.court.away.length === 6
      ? { lineup: { left: { code: (homeLeft ? home : away).code, jerseys: homeLeft ? rally.court.home : rally.court.away }, right: { code: (homeLeft ? away : home).code, jerseys: homeLeft ? rally.court.away : rally.court.home },
          ...(fit ? { near: (nearSide(fit, play) === '*') === homeLeft ? 'left' as const : 'right' as const } : {}) } }
      : {}),
  }
}

// The figures the video's settings need beyond the caption's own: its standalone statistics, and the
// type shares (by these rules) wherever they are shown.
export interface CaptionWant { stats: boolean; types: TypeRules | null; over?: ParsedDVW[]; typesOver?: ParsedDVW[] } // over, typesOver: the matches the statistics and the type shares count (missing: the play's)
export const captionWant = (o: OverlaySettings, rules: TypeRules, project?: ParsedDVW[]): CaptionWant => ({
  ...(o.figures.scope === 'project' && project ? { over: project } : {}),
  stats: o.figures.enabled && o.figures.stats,
  ...(project ? { typesOver: project } : {}),
  types: o.playerCaption.showTypes || (o.figures.enabled && o.figures.types) ? rules : null,
})

// The name: the clip's own, else the video's name for the player (Video.captionNames), else the one
// set for the player in a pack (every video: shared/pack.ts findCaption), else the DVW's.
export function captionData(dvw: ParsedDVW, play: Play, s: OverlaySettings['playerCaption'], o?: ClipOverlayOverride['playerCaption'], names?: Record<string, string>, packs?: PackInfo[], want?: CaptionWant): CaptionData {
  const parts = [s.showSkill ? skillName(play.skill) : null, s.showEvaluation ? effectName(play.skill, play.effect) : null].filter(Boolean) as string[]
  const autoLine = parts.length ? parts.join(' · ').toUpperCase() : null
  const name = o?.name?.trim() || names?.[play.playerKey]?.trim() || (packs && packCaption(packs, dvw, play)) || displayName(dvw.players, play.side, play.jersey)
  return {
    number: s.showNumber ? play.jersey : null,
    name: s.showName ? name : null,
    line: o?.line !== undefined && o.line.trim() !== '' ? o.line.trim().toUpperCase() : autoLine,
    ...(s.showStats || want?.stats ? { stats: captionStats(dvw, play, want?.over) } : {}),
    ...(want?.types ? { types: typeShares(dvw, play, want.types, want.typesOver) } : {}),
  }
}

// Following the playhead over a match (the left list's plays, no clip on screen): each play's
// scoreboard and caption from just before its contact until the next play's, or for at most holdSec.
// So watching plays in a row, the display moves to each play as it happens. Times are video times.
export interface FollowWindow { from: number; to: number; playId: number }
export const FOLLOW_LEAD_SEC = 0.3 // up this long before the contact
// How long before its contact a play's display comes up: a serve at a close score gets the scoreboard's
// pulse to run (PULSE_LEAD_SEC), the rest the usual lead. And the contact the pulse runs up to (a video time), or null.
export const pulseOn = (play: Play, s: OverlaySettings['scoreboard']): boolean =>
  s.pulse && play.skill === 'S' && closeScore({ ptsL: play.score.home, ptsR: play.score.away, setsL: play.setsBefore.home, setsR: play.setsBefore.away }, s.pulseFrom, s.pulseGap)
export const followLead = (play: Play, s: OverlaySettings['scoreboard']): number => (pulseOn(play, s) ? PULSE_LEAD_SEC : FOLLOW_LEAD_SEC)
export function followWindows(plays: { id: number; time: number }[], offsetSec: number, holdSec: number, lead: (id: number) => number = () => FOLLOW_LEAD_SEC): FollowWindow[] {
  const sorted = [...plays].sort((a, b) => a.time - b.time || a.id - b.id)
  return sorted.map((p, i) => {
    const from = p.time + offsetSec - lead(p.id), next = sorted[i + 1]
    const to = Math.min(p.time + offsetSec + holdSec, next ? next.time + offsetSec - lead(next.id) : Infinity)
    return { from, to, playId: p.id }
  }).filter(w => w.to > w.from)
}

// The window at time t (the last that has begun and not ended), or -1.
export function followAt(ws: FollowWindow[], t: number): number {
  let lo = 0, hi = ws.length - 1, found = -1
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (ws[mid].from <= t) { found = mid; lo = mid + 1 } else hi = mid - 1 }
  return found >= 0 && t <= ws[found].to ? found : -1
}
