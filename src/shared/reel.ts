// Reel = the blueprint of one highlight video (design §3.4). Pure functions returning new reels,
// so the UI can treat a reel as immutable state and every change is unit-testable.
import type { Selection } from './attackSelection'
import type { CardStatsSet } from './cardStats'
import { hasTiming, type ClipTiming } from './timing'
import { cleanVolume, type ClipSound, type Narration } from './narration'
import { roundCoords, type Annotation } from './annotation'
import type { BoardMade, PlacedChart } from './board'
import type { DirectionChart } from './chart'
import type { PlacedSetChart, SlideCones, SlideFlights, SlideHeat, SlideZones } from './court'
import type { CardLayout, ClipOverlayOverride, OverlayPatch } from './overlay'
import type { ClipCourtStyle, MarkerCourtStyle } from './courtStyle'
import type { ParsedDVW, Play } from './types'

export type Marker = 1 | 2 | 3 | 4 | 5 | 6
export type Group = Marker | 'none'
export const MARKERS: Marker[] = [1, 2, 3, 4, 5, 6]
export const MARKER_COLORS: Record<Marker, string> = { 1: '#2563EB', 2: '#DC2626', 3: '#16A34A', 4: '#D97706', 5: '#9333EA', 6: '#0891B2' }

export interface Clip {
  id: string
  matchId: string
  playId: number
  fingerprint: string // re-links the clip when the DVW is edited and ids shift
  inSec: number | null // video time; null = default rule (rally start)
  outSec: number | null
  annotations: Annotation[] // design §3.6; times are absolute video times
  overlayOverride?: ClipOverlayOverride // design §3.7: hide an auto element or rewrite the caption
  mode?: ClipMode // how it was cut when added from the search; missing = the scene's default
  tag?: string // a short note ("1", "A") to sort a group's clips by hand; never played or exported
  timing?: ClipTiming // slow stretches and holds (shared/timing.ts); video times like inSec / outSec
  narration?: Narration // the voice-over recorded on this clip (shared/narration.ts)
  sound?: ClipSound // the match video's own sound on this clip; missing: off
  speedKmh?: number // a serve's speed through the air, estimated by hand: how fast its flight goes
  setSpan?: SetSpan // on an attack: when the set distribution (chart and court) shows; missing: the whole clip
  skillSec?: number // when the play really happens, moved by hand from the DVW's whole second (the red line); starts the ball's flight
  keySec?: KeySec // seconds around the key play, from the settings' for its skill when the search picked that skill alone; missing: the scene's
}

// Video times like inSec / outSec; a missing end is the clip's edge.
export interface SetSpan { from?: number; to?: number }

// "keyplay": key play ± seconds. "toEnd": from just before the key play to the end of its rally.
export type ClipMode = 'keyplay' | 'toEnd'

export interface Reel {
  id: string
  name: string
  markerNames: Record<Marker, string>
  groupOrder: Marker[]
  groups: Record<Group, string[]> // array order = clip order inside the group ('none' is shown chronologically)
  clips: Record<string, Clip>
  scope: 'marked' | 'all'
  noneByTag?: boolean // ungrouped clips by their tag, not in time order
  rangeDefaults?: RangeDefaults // added in M4; read through rangeDefaults()
  markerCards?: Partial<Record<Marker, boolean>> // title card per marker; missing = the video's setting
  sceneCard?: boolean // this scene's title card; missing = the video's setting
  markerOff?: Partial<Record<Marker, boolean>> // a marker group switched off: kept, but not played or exported
  annotations?: Annotation[] // objects shown on every clip of the scene (表示範囲: シーン全体)
  markerAnnotations?: Partial<Record<Marker, Annotation[]>> // objects on every clip of a marker group (表示範囲: マーカー全体)
  cardAnnotations?: Annotation[] // objects on the scene's title card
  markerCardAnnotations?: Partial<Record<Marker, Annotation[]>> // objects on each marker's title card
  cardHidden?: string[] // objects of every scene card (titleCard.objects) not shown on this scene's
  markerCardHidden?: Partial<Record<Marker, string[]>> // the same for each marker's card
  cardTitle?: string // the scene card's text when it differs from the name (may have line breaks: one line each)
  markerCardTitles?: Partial<Record<Marker, string>> // the same for each marker's card
  cardLayout?: CardLayout // the scene card's own title place and size; missing = the video's for scene cards
  markerCardLayouts?: Partial<Record<Marker, CardLayout>> // the same for each marker's card
  cardStats?: CardStatsSet // the figures on the scene card (cardStats.ts); missing = none
  markerCardStats?: Partial<Record<Marker, CardStatsSet>> // the same for each marker's card
  markerCourts?: Partial<Record<Marker, MarkerCourtStyle>> // a marker's own court look over the 表示 tab (courtStyle.ts)
  slides?: Slide[] // still pages between clips; see Slide
  attackSelections?: Partial<Record<Marker, Selection>> // markers filled by a pick of representative clips (attackSelection.ts)
  overlay?: OverlayPatch // M6 only: moved to the video in v3 (kept so old files still read)
  updatedAt: string
}

// A slide: a still page shown between clips (blank, a picture, a PDF page or a frame of a match),
// with objects on it like a title card. It sits in one group right after a clip (`after`; null =
// the group's head) and follows that clip when the clip moves. Slides after the same clip play in
// their order in Reel.slides. A slide of group 'head' belongs to no marker: it leads the scene,
// right after the scene's card and before every marker group, and always plays (after: null).
export type SlideGroup = Group | 'head'
export interface Slide {
  id: string
  group: SlideGroup
  after: string | null
  durationSec: number
  bg: SlideBg
  annotations: Annotation[]
  flights?: SlideFlights // balls flying over the picture, all at once (a search's serves)
  heat?: SlideHeat // a heatmap on the floor of the picture (where a search's shots landed)
  landings?: SlideHeat // where a player's shots landed, as points
  cones?: SlideCones // where a player's attacks went, as cones
  chart?: DirectionChart // a player's direction chart, fixed when it was put on
  charts?: PlacedChart[] // the charts of a slide comparing players (shared/board.ts)
  setCharts?: PlacedSetChart[] // a rotation slide's set chart (shared/rotationBoard.ts)
  board?: BoardMade // how that slide was made
  zones?: SlideZones // a play's zones or clicks
  name?: string // its own name in the scene's list, in place of the kind it is
  hidden?: boolean // switched off: kept in the scene, but not played or exported
}

// blank: the title card's background color. image: a picture in assets/. source: the file it was
// read from (page: a PDF's page, 1-based), so it can be read again when that file changes.
export type SlideBg = { kind: 'blank'; color?: string } | { kind: 'image'; assetId: string; source?: SlideSource }
interface SlideSource { path: string; name: string; page: number | null; pages?: number; mtimeMs: number } // pages: the PDF's page count
const DEFAULT_SLIDE_SEC = 3

const uid = () => globalThis.crypto.randomUUID()

// range: the project's seconds (ProjectSettings.range), for a scene made after they were set with none open.
export function newReel(name: string, range?: Partial<RangeDefaults>): Reel {
  return {
    id: uid(), name,
    markerNames: { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '' },
    groupOrder: [...MARKERS],
    groups: { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], none: [] },
    clips: {}, scope: 'marked', rangeDefaults: { ...DEFAULT_RANGE, ...cleanRange(range) }, updatedAt: new Date().toISOString(),
  }
}

// A scene saved when there were fewer markers (there were five before six): the new ones come in empty,
// at the end of the play order. Returns the scene itself when nothing was missing.
export function withAllMarkers(reel: Reel): Reel {
  const lacking = MARKERS.filter(m => !reel.groups?.[m] || reel.markerNames?.[m] === undefined || !reel.groupOrder?.includes(m))
  if (!lacking.length) return reel
  return {
    ...reel,
    markerNames: { ...Object.fromEntries(MARKERS.map(m => [m, ''])), ...reel.markerNames } as Record<Marker, string>,
    groups: { ...Object.fromEntries(MARKERS.map(m => [m, []])), ...reel.groups } as Record<Group, string[]>,
    groupOrder: [...(reel.groupOrder ?? []).filter(m => MARKERS.includes(m)), ...MARKERS.filter(m => !reel.groupOrder?.includes(m))],
  }
}

const touch = (r: Reel): Reel => ({ ...r, updatedAt: new Date().toISOString() })

// A clip can carry several markers (it is then in each of those groups, and plays once per group);
// a clip with none is in 'none'. groupOf gives the first one, for single-group displays.
// Reels replace their group arrays on edits. Build membership once per group object, so looking
// up every clip's marker badges does not scan all the marker lists once per clip.
const groupIndexes = new WeakMap<Reel['groups'], { markers: Map<string, Marker[]>; none: Set<string> }>()
function groupIndex(reel: Reel) {
  const hit = groupIndexes.get(reel.groups)
  if (hit) return hit
  const markers = new Map<string, Marker[]>()
  for (const m of MARKERS) for (const id of reel.groups[m]) {
    const list = markers.get(id) ?? []
    if (list.at(-1) !== m) list.push(m)
    markers.set(id, list)
  }
  const index = { markers, none: new Set(reel.groups.none) }
  groupIndexes.set(reel.groups, index)
  return index
}

export function groupOf(reel: Reel, clipId: string): Group | null {
  const index = groupIndex(reel)
  return index.markers.get(clipId)?.[0] ?? (index.none.has(clipId) ? 'none' : null)
}

export function markersOf(reel: Reel, clipId: string): Marker[] {
  return groupIndex(reel).markers.get(clipId)?.slice() ?? []
}

export function findClip(reel: Reel, matchId: string, playId: number): Clip | undefined {
  return Object.values(reel.clips).find(c => c.matchId === matchId && c.playId === playId)
}

// Adds plays not already in the reel; returns the ids of the clips (new or existing) in input order.
export function addClips(reel: Reel, items: { matchId: string; play: Play }[], group: Group = 'none', mode?: ClipMode, keySec?: KeySec): { reel: Reel; ids: string[] } {
  const clips = { ...reel.clips }
  const groups = { ...reel.groups, [group]: [...reel.groups[group]] }
  const ids: string[] = []
  const byPlay = new Map<string, Map<number, Clip>>()
  for (const c of Object.values(clips)) {
    const match = byPlay.get(c.matchId) ?? new Map<number, Clip>()
    if (!match.has(c.playId)) match.set(c.playId, c)
    byPlay.set(c.matchId, match)
  }
  for (const { matchId, play } of items) {
    const match = byPlay.get(matchId) ?? new Map<number, Clip>()
    const existing = match.get(play.id)
    if (existing) { ids.push(existing.id); continue }
    const c: Clip = { id: uid(), matchId, playId: play.id, fingerprint: play.fingerprint, inSec: null, outSec: null, annotations: [], ...(mode ? { mode } : {}), ...(keySec ? { keySec } : {}) }
    clips[c.id] = c
    match.set(play.id, c); byPlay.set(matchId, match)
    groups[group].push(c.id)
    ids.push(c.id)
  }
  return { reel: touch({ ...reel, clips, groups }), ids }
}

// Moves a clip from one of its groups (`from`, by default its first) to another, appending by
// default; its other markers stay. Moving into its own group with no index is a no-op. Moving to
// 'none' takes every marker off.
export function moveClip(reel: Reel, clipId: string, to: Group, index?: number, from: Group | null = groupOf(reel, clipId)): Reel {
  if (!from || (from === to && index === undefined)) return reel
  const groups = { ...reel.groups }
  const leave: Group[] = to === 'none' ? [...MARKERS, 'none'] : [from, to]
  for (const g of leave) groups[g] = groups[g].filter(id => id !== clipId)
  if (to !== 'none') groups.none = groups.none.filter(id => id !== clipId)
  const target = [...groups[to]]
  target.splice(index === undefined ? target.length : Math.max(0, Math.min(index, target.length)), 0, clipId)
  groups[to] = target
  return keepSlides(reel, touch({ ...reel, groups }))
}

// Title card before a marker group: the scene's choice for that marker, else the video's setting.
export function markerCardOn(reel: Reel, m: Marker, videoDefault: boolean): boolean {
  return reel.markerCards?.[m] ?? videoDefault
}

// A title typed in the look before an export names the scene (or its marker) too, so the scene list, the
// chapters and the card agree. A title of several lines stays on the card, and the name is it on one line.
// An empty one only takes the card's own title off: the card shows the name again.
export function nameByCard(reel: Reel, marker: Marker | undefined, title: string): Reel {
  const lines = title.split('\n').map(l => l.trim()).filter(Boolean), name = lines.join(' ')
  const own = lines.length > 1 ? lines.join('\n') : undefined
  return marker === undefined ? { ...reel, name: name || reel.name, cardTitle: own }
    : { ...reel, markerNames: { ...reel.markerNames, [marker]: name || reel.markerNames[marker] }, markerCardTitles: { ...reel.markerCardTitles, [marker]: own } }
}

// Give existing clips the chosen marker as well, without removing their other markers.
export function addClipsToMarker(reel: Reel, items: Parameters<typeof addClips>[1], marker: Marker, mode?: ClipMode, keySec?: KeySec): Reel {
  const { reel: next, ids } = addClips(reel, items, marker, mode, keySec)
  const present = new Set(reel.groups[marker])
  const added = [...new Set(ids)].filter(id => !present.has(id))
  if (!added.length) return reel
  const marked = new Set(added)
  const groups = {
    ...next.groups,
    [marker]: [...reel.groups[marker], ...added],
    none: next.groups.none.filter(id => !marked.has(id)),
  }
  return keepSlides(reel, { ...next, groups })
}

// Number keys and the list's 1–6: adds that marker (keeping any others), or takes it off when the
// clip has it; null (0) takes every marker off. With `when` (a clip's [match date, video time]) the
// clip goes into the group in time order — before the first clip that comes later — so a group
// stays chronological unless it was reordered by hand; without it, at the end.
export function toggleMarker(reel: Reel, clipId: string, m: Marker | null, when?: (c: Clip) => [string, number]): Reel {
  if (!reel.clips[clipId]) return reel
  if (m === null) return moveClip(reel, clipId, 'none')
  const groups = { ...reel.groups }
  if (groups[m].includes(clipId)) {
    groups[m] = groups[m].filter(id => id !== clipId)
    if (!MARKERS.some(x => groups[x].includes(clipId))) groups.none = [...groups.none, clipId]
  } else {
    const list = [...groups[m]]
    let at = list.length
    if (when) {
      const [d, t] = when(reel.clips[clipId])
      const later = list.findIndex(id => { const [d2, t2] = when(reel.clips[id]); return d2.localeCompare(d) > 0 || (d2 === d && t2 > t) })
      if (later >= 0) at = later
    }
    list.splice(at, 0, clipId)
    groups[m] = list
    groups.none = groups.none.filter(id => id !== clipId)
  }
  return keepSlides(reel, touch({ ...reel, groups }))
}

// Tags are a few characters at most; an empty one takes the tag off.
export const TAG_MAX = 4

// What was done to a clip by hand, for the marks on its row in the scene list: its headline, how many
// other objects are drawn on it, slow / hold, and the auto overlays hidden or rewritten.
export interface ClipEdits { headline: string | null; objects: number; timing: boolean; overlay: boolean }
export function clipEdits(c: Clip): ClipEdits {
  const quick = c.annotations.find(a => a.kind === 'text' && a.quick)
  const o = c.overlayOverride
  return {
    headline: quick && quick.kind === 'text' ? quick.text : null,
    objects: c.annotations.filter(a => a !== quick).length,
    timing: hasTiming(c.timing),
    overlay: !!(o?.scoreboard?.hidden || o?.playerCaption?.hidden || o?.playerCaption?.name || o?.playerCaption?.line || o?.court),
  }
}

export function setTag(reel: Reel, clipId: string, tag: string | null): Reel {
  const c = reel.clips[clipId]
  if (!c) return reel
  const t = (tag ?? '').trim().slice(0, TAG_MAX)
  if ((c.tag ?? '') === t) return reel
  const { tag: _, ...rest } = c
  return touch({ ...reel, clips: { ...reel.clips, [clipId]: t ? { ...rest, tag: t } : rest } })
}

// Tags in order: numbers by size ("2" before "10"), then letters; no tag last.
function byTag(a: string | undefined, b: string | undefined): number {
  if (!a || !b) return Number(!a) - Number(!b)
  return a.localeCompare(b, 'ja', { numeric: true })
}

// A marker group's clips by tag, the order among equal tags kept. Slides stay after the clip they follow.
export function sortByTag(reel: Reel, m: Marker): Reel {
  const ids = reel.groups[m]
  const tagOf = (id: string) => reel.clips[id]?.tag
  const sorted = [...ids].sort((a, b) => byTag(tagOf(a), tagOf(b)))
  if (sorted.every((id, i) => id === ids[i])) return reel
  return touch({ ...reel, groups: { ...reel.groups, [m]: sorted } })
}

export function placeGroup(reel: Reel, m: Marker, before: Marker | null): Reel {
  const order = reel.groupOrder.filter(x => x !== m)
  order.splice(before === null ? order.length : order.indexOf(before), 0, m)
  return touch({ ...reel, groupOrder: order })
}

// A clip put into another scene with what was done to it (its length, objects, slow and hold, note),
// in the marker groups `markers` (none: unmarked), each in time order with `when`. When that scene
// already has the play, its own clip keeps its edits and only gets the markers it lacks.
export function copyClipTo(clip: Clip, to: Reel, markers: Marker[], when?: (c: Clip) => [string, number]): { reel: Reel; existed: boolean } {
  const had = findClip(to, clip.matchId, clip.playId)
  if (had) {
    let r = to
    for (const m of markers) if (!r.groups[m].includes(had.id)) r = toggleMarker(r, had.id, m, when)
    return { reel: r, existed: true }
  }
  const c: Clip = { ...structuredClone(clip), id: uid() }
  let r: Reel = touch({ ...to, clips: { ...to.clips, [c.id]: c }, groups: { ...to.groups, none: [...to.groups.none, c.id] } })
  for (const m of markers) r = toggleMarker(r, c.id, m, when)
  return { reel: r, existed: false }
}

export function removeClip(reel: Reel, clipId: string): Reel {
  const clips = { ...reel.clips }
  delete clips[clipId]
  const groups = Object.fromEntries(Object.entries(reel.groups).map(([g, ids]) => [g, ids.filter(id => id !== clipId)])) as Reel['groups']
  return keepSlides(reel, touch({ ...reel, clips, groups }))
}

// ---- slides ---------------------------------------------------------------------------------
export type Row = { kind: 'clip'; id: string } | { kind: 'slide'; slide: Slide }
// Where slides go: after a clip of the group (null = its head), at this index among the slides there.
export interface SlideSpot { group: SlideGroup; after: string | null; index: number }

export function newSlide(bg: SlideBg, durationSec = DEFAULT_SLIDE_SEC): Slide {
  return { id: uid(), group: 'none', after: null, durationSec, bg, annotations: [] }
}

// A scene of slides alone: no clips, and its slides all at its head (they play with no clip to follow).
// The 動画の構成 tab lists it as a slide among the scenes, so a slide can stand between them.
export function slidesOnly(r: Reel): boolean {
  return !!r.slides?.length && r.slides.every(s => s.group === 'head') && Object.values(r.groups).every(ids => !ids.length)
}

// A new scene of one slide, its title card off (the slide stands in the video by itself).
export function newSlideScene(name: string, slide: Slide, range?: Partial<RangeDefaults>): Reel {
  return { ...newReel(name, range), sceneCard: false, slides: [{ ...slide, group: 'head', after: null }] }
}

// How long a scene's slides play (the switched-off ones left out).
export const slidesSec = (r: Reel): number => (r.slides ?? []).reduce((t, s) => t + (s.hidden ? 0 : s.durationSec), 0)

// A group as it is listed and played: its head slides, then each clip followed by its slides.
// clipIds: the group's clips in display order ('none' is shown chronologically). 'head' has slides only.
export function groupRows(reel: Reel, g: SlideGroup, clipIds: string[] = g === 'head' ? [] : reel.groups[g]): Row[] {
  const mine = (reel.slides ?? []).filter(s => s.group === g)
  const byAfter = new Map<string | null, Row[]>()
  for (const slide of mine) {
    const rows = byAfter.get(slide.after) ?? []
    rows.push({ kind: 'slide', slide }); byAfter.set(slide.after, rows)
  }
  const at = (after: string | null): Row[] => byAfter.get(after) ?? []
  const rows: Row[] = [...at(null)]
  for (const id of clipIds) rows.push({ kind: 'clip', id }, ...at(id))
  // A slide whose clip isn't listed (keepSlides prevents it; a hand-edited file might not): at the end.
  const listed = new Set(clipIds)
  for (const s of mine) if (s.after !== null && !listed.has(s.after)) rows.push({ kind: 'slide', slide: s })
  return rows
}

// The spot for something put at row k (0 = before the first row) of a group's rows.
export function spotAt(rows: Row[], g: SlideGroup, k: number): SlideSpot {
  let after: string | null = null, index = 0
  for (const r of rows.slice(0, k)) {
    if (r.kind === 'clip') { after = r.id; index = 0 } else index++
  }
  return { group: g, after, index }
}

// Puts slides (new ones, or ones already in the scene: they move) at a spot, in the given order.
export function putSlides(reel: Reel, list: Slide[], at: SlideSpot): Reel {
  const ids = new Set(list.map(s => s.id))
  const rest = (reel.slides ?? []).filter(s => !ids.has(s.id))
  const here = (s: Slide) => s.group === at.group && s.after === at.after
  const there = rest.filter(here)
  there.splice(Math.max(0, Math.min(at.index, there.length)), 0, ...list.map(s => ({ ...s, group: at.group, after: at.after })))
  return touch({ ...reel, slides: [...rest.filter(s => !here(s)), ...there] })
}

export function setSlide(reel: Reel, slide: Slide): Reel {
  return touch({ ...reel, slides: (reel.slides ?? []).map(s => (s.id === slide.id ? slide : s)) })
}

// A copy of a slide put into another scene (to move it, the caller also takes it out of `from`). It
// keeps its group. Behind a clip, it goes behind the same play in `to` when that play is in the
// group there (after the slides already behind it); else at the end of the group. At a group's top,
// it stays at the top (after the slides already there). `when` orders the unmarked clips as listed.
export function copySlideTo(slide: Slide, from: Reel, to: Reel, when: (c: Clip) => [string, number]): Reel {
  const g = slide.group
  const ids = g === 'head' ? [] : g === 'none' ? chronological(to, to.groups.none, when).map(c => c.id) : to.groups[g]
  const rows = groupRows(to, g, ids)
  const slidesFrom = (i: number) => { let k = i; while (k < rows.length && rows[k].kind === 'slide') k++; return k }
  let k = rows.length
  if (slide.after === null) k = slidesFrom(0)
  else {
    const src = from.clips[slide.after], same = src && findClip(to, src.matchId, src.playId)
    const i = same ? rows.findIndex(r => r.kind === 'clip' && r.id === same.id) : -1
    if (i >= 0) k = slidesFrom(i + 1)
  }
  return putSlides(to, [{ ...structuredClone(slide), id: uid() }], spotAt(rows, g, k))
}

// Names a slide (blank: back to the label of its kind).
export function renameSlide(reel: Reel, id: string, name: string): Reel {
  const v = name.trim()
  return touch({ ...reel, slides: (reel.slides ?? []).map(s => (s.id !== id ? s : v ? { ...s, name: v } : (({ name: _, ...rest }) => rest)(s))) })
}

// Switches slides off (kept, not played or exported) or back on.
export function setSlidesHidden(reel: Reel, ids: string[], hidden: boolean): Reel {
  const set = new Set(ids)
  return touch({ ...reel, slides: (reel.slides ?? []).map(s => (!set.has(s.id) ? s : hidden ? { ...s, hidden: true } : (({ hidden: _, ...rest }) => rest)(s))) })
}

export function removeSlide(reel: Reel, id: string): Reel {
  return touch({ ...reel, slides: (reel.slides ?? []).filter(s => s.id !== id) })
}

// After clips move or leave: a slide whose clip is no longer in its group goes after the clip that
// was before that one (still in the group), after that clip's own slides; else to the group's head.
function keepSlides(old: Reel, next: Reel): Reel {
  if (!next.slides?.length) return next
  const kept: Slide[] = [], moved: Slide[] = []
  for (const s of next.slides) {
    if (s.after === null || s.group === 'head') { kept.push(s); continue }
    const ids = next.groups[s.group]
    if (ids.includes(s.after)) { kept.push(s); continue }
    const before = old.groups[s.group].slice(0, Math.max(0, old.groups[s.group].indexOf(s.after)))
    moved.push({ ...s, after: before.reverse().find(id => ids.includes(id)) ?? null })
  }
  return moved.length ? { ...next, slides: [...kept, ...moved] } : next
}

export function renameMarker(reel: Reel, m: Marker, name: string): Reel {
  return touch({ ...reel, markerNames: { ...reel.markerNames, [m]: name } })
}

// Playback / export order: marker groups in groupOrder, then (scope 'all') unmarked clips by
// match date and time. `when` gives a clip's [match date, video time].
export function playOrder(reel: Reel, when: (c: Clip) => [string, number], scope = reel.scope): Clip[] {
  const marked = reel.groupOrder.filter(m => !reel.markerOff?.[m]).flatMap(m => reel.groups[m].map(id => reel.clips[id]))
  if (scope === 'marked') return marked
  return [...marked, ...chronological(reel, reel.groups.none, when)]
}

// Ungrouped clips as they are shown and played: in time order, unless the scene sorts them by tag.
export function chronological(reel: Reel, ids: string[], when: (c: Clip) => [string, number]): Clip[] {
  return ids.map(id => { const clip = reel.clips[id]; return { clip, key: when(clip) } }).sort((a, b) => {
    const [da, ta] = a.key, [db, tb] = b.key
    return (reel.noneByTag ? byTag(a.clip.tag, b.clip.tag) : 0) || da.localeCompare(db) || ta - tb
  }).map(x => x.clip)
}

// After a DVW is re-read: find each clip's play again and report those that can't be found
// (never drop them silently). Matching goes from strict to loose, because fixing the scout shifts
// later fingerprints — a missed point added early changes every later score, a nudged timestamp
// changes the time. Loose matches must be unambiguous, or the clip is reported instead of guessed.
// Last, a play whose code was corrected (evaluation, jersey, combination, zones) is found by what
// such a fix leaves alone: set, team, skill and moment.
type RelinkHow = 'id' | 'fingerprint' | 'code+time' | 'code+near-time' | 'skill+time'

export function relink(reel: Reel, dvws: Record<string, ParsedDVW>): { reel: Reel; missing: Set<string>; changed: boolean; how: Map<string, RelinkHow> } {
  const missing = new Set<string>()
  const how = new Map<string, RelinkHow>()
  let changed = false
  const clips = { ...reel.clips }
  const lost: Clip[] = []
  const taken = new Map<string, number>() // plays found so far, by how many clips
  const keyOf = (c: Clip, playId: number) => `${c.matchId}|${playId}`
  const take = (key: string) => taken.set(key, (taken.get(key) ?? 0) + 1)
  for (const c of Object.values(reel.clips)) {
    const d = dvws[c.matchId]
    if (!d) { missing.add(c.id); continue }
    if (d.plays[c.playId]?.fingerprint === c.fingerprint) { how.set(c.id, 'id'); take(keyOf(c, c.playId)); continue }
    const found = findPlay(d, c.fingerprint)
    if (!found) { lost.push(c); continue }
    take(keyOf(c, found.play.id))
    clips[c.id] = { ...c, playId: found.play.id, fingerprint: found.play.fingerprint }
    how.set(c.id, found.how)
    changed = true
  }
  // Only after every stricter match: a play another clip already has, or that two lost clips would
  // both get, is not this clip's.
  const corrected = lost.map(c => ({ c, play: findCorrected(dvws[c.matchId], c.fingerprint) }))
  for (const { c, play } of corrected) if (play) take(keyOf(c, play.id))
  for (const { c, play } of corrected) {
    if (!play || taken.get(keyOf(c, play.id)) !== 1) { missing.add(c.id); continue }
    clips[c.id] = { ...c, playId: play.id, fingerprint: play.fingerprint }
    how.set(c.id, 'skill+time')
    changed = true
  }
  return { reel: changed ? { ...reel, clips } : reel, missing, changed, how }
}

// What relink did to one match's clips, over all scenes: found as they were, found again at
// another play (the scout was fixed), or not found. For the note after a scout file is replaced.
export interface RelinkCount { kept: number; moved: number; missing: number }

export function relinkCount(results: ReturnType<typeof relink>[], matchId: string): RelinkCount {
  const n: RelinkCount = { kept: 0, moved: 0, missing: 0 }
  for (const r of results) {
    for (const c of Object.values(r.reel.clips)) {
      if (c.matchId !== matchId) continue
      if (r.missing.has(c.id)) n.missing++
      else if (r.how.get(c.id) === 'id') n.kept++
      else n.moved++
    }
  }
  return n
}

const NEAR_TIME_SEC = 2
// Tighter without the code to go by: scouts are timed in whole seconds, so this is the same key press.
const CORRECTED_TIME_SEC = 1

type TimedPlay = { play: Play; time: number }
type PlayIndex = { exact: Map<string, Play | null>; groups: Map<string, TimedPlay[]>; skills: Map<string, TimedPlay[]> }
// A parsed scout's plays are immutable. A new reading gets a new array, so old indexes can be
// garbage-collected. Build lazily: clips whose ID still matches need no index at all.
const playIndexes = new WeakMap<Play[], PlayIndex>()
function playIndex(plays: Play[]): PlayIndex {
  const cached = playIndexes.get(plays)
  if (cached) return cached
  const exact = new Map<string, Play | null>(), groups = new Map<string, TimedPlay[]>(), skills = new Map<string, TimedPlay[]>()
  for (const play of plays) {
    // An exact fingerprint is not unique if two rows have the same score, code and second.
    exact.set(play.fingerprint, exact.has(play.fingerprint) ? null : play)
    const time = parseFingerprint(play.fingerprint)?.time ?? play.time
    if (!Number.isFinite(time)) continue
    const key = JSON.stringify([play.setNum, play.code])
    const group = groups.get(key) ?? []
    group.push({ play, time }); groups.set(key, group)
    const skillKey = `${play.setNum}|${play.side}|${play.skill}`, same = skills.get(skillKey) ?? []
    same.push({ play, time }); skills.set(skillKey, same)
  }
  for (const group of groups.values()) group.sort((a, b) => a.time - b.time)
  const index = { exact, groups, skills }
  playIndexes.set(plays, index)
  return index
}

function findPlay(d: ParsedDVW, fingerprint: string): { play: Play; how: RelinkHow } | null {
  const index = playIndex(d.plays)
  if (index.exact.has(fingerprint)) {
    const play = index.exact.get(fingerprint)
    return play ? { play, how: 'fingerprint' } : null
  }
  const f = parseFingerprint(fingerprint)
  if (!f) return null
  // The fingerprint has the file's time, not the timestamp corrected by the skill shift.
  const group = index.groups.get(JSON.stringify([f.setNum, f.code])) ?? []
  let lo = 0, hi = group.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (group[mid].time < f.time - NEAR_TIME_SEC) lo = mid + 1
    else hi = mid
  }
  let best: Play | null = null, delta = Infinity
  for (let i = lo; i < group.length && group[i].time <= f.time + NEAR_TIME_SEC; i++) {
    const dt = Math.abs(group[i].time - f.time)
    if (dt < delta) { best = group[i].play; delta = dt }
    else if (dt === delta) best = null // equal candidates: never guess
  }
  return best ? { play: best, how: delta === 0 ? 'code+time' : 'code+near-time' } : null
}

// The only play of the same set, team and skill at that moment; null when there are more, or none.
function findCorrected(d: ParsedDVW, fingerprint: string): Play | null {
  const f = parseFingerprint(fingerprint)
  if (!f || !/^[*a]\d\d[A-Z]/.test(f.code)) return null // a play put in by hand has no file code
  const near = (playIndex(d.plays).skills.get(`${f.setNum}|${f.code[0]}|${f.code[3]}`) ?? [])
    .filter(x => Math.abs(x.time - f.time) <= CORRECTED_TIME_SEC)
  return near.length === 1 ? near[0].play : null
}

// `${setNum}|${home}-${away}|${code}|${time}` (see Play.fingerprint).
export function parseFingerprint(fp: string): { setNum: number; code: string; time: number } | null {
  const parts = fp.split('|')
  if (parts.length < 4) return null
  const setNum = Number(parts[0]), time = Number(parts[parts.length - 1])
  const code = parts.slice(2, -1).join('|')
  return isFinite(setNum) && isFinite(time) && code ? { setNum, code, time } : null
}

// ---- clip ranges (design §3.5) -----------------------------------------------------------
// All times are video times. "rally": first serve - lead → last contact + tail (the point line is
// logged ~10s after the last contact, M0 finding, so it is not used). "keyplay": key play ± seconds.
export interface RangeDefaults {
  mode: 'rally' | 'keyplay'
  rallyLead: number
  rallyTail: number
  keyBefore: number
  keyAfter: number
}

export const DEFAULT_RANGE: RangeDefaults = { mode: 'rally', rallyLead: 1.5, rallyTail: 2.5, keyBefore: 3, keyAfter: 4 }
export const MIN_CLIP_SEC = 0.5

// Seconds as saved or sent: only the known fields, numbers from 0 to 30.
export function cleanRange(x: unknown): Partial<RangeDefaults> {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out: Partial<RangeDefaults> = {}
  if (o.mode === 'rally' || o.mode === 'keyplay') out.mode = o.mode
  for (const k of ['rallyLead', 'rallyTail', 'keyBefore', 'keyAfter'] as const) {
    const n = o[k]
    if (typeof n === 'number' && isFinite(n) && n >= 0 && n <= 30) out[k] = n
  }
  return out
}

// Seconds before and after the key play for one skill, set in the settings: used when the search
// picks that skill alone, in place of the scene's.
export interface KeySec { before: number; after: number }
export type SkillSec = Partial<Record<string, KeySec>>

const okSec = (n: unknown): n is number => typeof n === 'number' && isFinite(n) && n >= 0 && n <= 30
export function cleanSkillSec(x: unknown, skills: readonly string[]): SkillSec {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out: SkillSec = {}
  for (const k of skills) {
    const v = o[k] as Record<string, unknown> | undefined
    if (v && okSec(v.before) && okSec(v.after)) out[k] = { before: v.before, after: v.after }
  }
  return out
}

// The skill whose own seconds apply: the search's one skill, when it has a setting.
export function soleSkillSec(skills: readonly string[], sec: SkillSec): KeySec | undefined {
  return skills.length === 1 ? sec[skills[0]] : undefined
}

// The scene's seconds with a clip's (or the search's) own around the key play.
export function withKeySec(d: RangeDefaults, k: KeySec | undefined): RangeDefaults {
  return k ? { ...d, keyBefore: k.before, keyAfter: k.after } : d
}

// Reels saved before M4 have no rangeDefaults.
export function rangeDefaults(r: Reel): RangeDefaults {
  return { ...DEFAULT_RANGE, ...(r.rangeDefaults ?? {}) }
}

export function defaultRange(dvw: ParsedDVW, play: Play, offsetSec: number, d: RangeDefaults = DEFAULT_RANGE, mode?: ClipMode): { in: number; out: number } {
  const r = play.rallyId !== null ? dvw.rallies[play.rallyId] : null
  const m = mode ?? d.mode
  const [a, b] = m === 'rally' && r ? [r.serveTime - d.rallyLead, r.lastActionTime + d.rallyTail]
    : m === 'toEnd' && r ? [play.time - d.keyBefore, Math.max(play.time + d.keyAfter, r.lastActionTime + d.rallyTail)]
    : [play.time - d.keyBefore, play.time + d.keyAfter]
  return { in: Math.max(0, a + offsetSec), out: b + offsetSec }
}

export function clipRange(c: Clip, dvw: ParsedDVW, offsetSec: number, d: RangeDefaults = DEFAULT_RANGE): { in: number; out: number } | null {
  const play = dvw.plays[c.playId]
  if (!play) return null
  const def = defaultRange(dvw, play, offsetSec, withKeySec(d, c.keySec), c.mode)
  return { in: c.inSec ?? def.in, out: c.outSec ?? def.out }
}

// Sets IN or OUT (null = back to the default) while keeping the clip at least MIN_CLIP_SEC long:
// an IN past the OUT pushes nothing — it is clamped instead, so a stray key press can't flip the clip.
export function trimClip(reel: Reel, clipId: string, edge: 'in' | 'out', t: number | null,
  current: { in: number; out: number }, def: { in: number; out: number }, durationSec = Infinity): Reel {
  const c = reel.clips[clipId]
  if (!c) return reel
  let next: Clip
  if (t === null) next = edge === 'in' ? { ...c, inSec: null } : { ...c, outSec: null }
  else if (edge === 'in') next = { ...c, inSec: round(Math.max(0, Math.min(t, current.out - MIN_CLIP_SEC))) }
  else next = { ...c, outSec: round(Math.min(durationSec, Math.max(t, current.in + MIN_CLIP_SEC))) }
  // A value equal to the default is stored as "default" so later changes to the defaults apply.
  if (next.inSec !== null && Math.abs(next.inSec - def.in) < 0.001) next.inSec = null
  if (next.outSec !== null && Math.abs(next.outSec - def.out) < 0.001) next.outSec = null
  return touch({ ...reel, clips: { ...reel.clips, [clipId]: next } })
}

const round = (t: number) => Math.round(t * 1000) / 1000

// Clips of the same match whose ranges overlap (e.g. two plays of one rally). Warned, never merged.
export function findOverlaps(items: { id: string; matchId: string; in: number; out: number }[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const sorted = [...items].sort((a, b) => a.matchId.localeCompare(b.matchId) || a.in - b.in)
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && sorted[j].matchId === sorted[i].matchId && sorted[j].in < sorted[i].out; j++) {
      out.set(sorted[i].id, [...(out.get(sorted[i].id) ?? []), sorted[j].id])
      out.set(sorted[j].id, [...(out.get(sorted[j].id) ?? []), sorted[i].id])
    }
  }
  return out
}

const patchClip = (reel: Reel, clipId: string, patch: (c: Clip) => Clip): Reel => {
  const c = reel.clips[clipId]
  return c ? touch({ ...reel, clips: { ...reel.clips, [clipId]: patch(c) } }) : reel
}

export function setAnnotations(reel: Reel, clipId: string, annotations: Annotation[]): Reel {
  return patchClip(reel, clipId, c => ({ ...c, annotations: annotations.map(roundCoords) }))
}

export function setTiming(reel: Reel, clipId: string, timing: ClipTiming): Reel {
  return patchClip(reel, clipId, ({ timing: _old, ...rest }) => (hasTiming(timing) ? { ...rest, timing } : rest))
}

// The clip's voice-over, or null to take it off (the audio file stays in the project folder).
export function setNarration(reel: Reel, clipId: string, narration: Narration | null): Reel {
  return patchClip(reel, clipId, ({ narration: _old, ...rest }) => (narration ? { ...rest, narration } : rest))
}

// The clip's own sound on (at a volume) or off (null).
export function setSound(reel: Reel, clipId: string, sound: ClipSound | null): Reel {
  return patchClip(reel, clipId, ({ sound: _old, ...rest }) => (sound ? { ...rest, sound: { volume: cleanVolume(sound.volume) } } : rest))
}

// Where the red line of a clip is: a video time, or null back on the DVW's time.
export function setSkillTime(reel: Reel, clipId: string, sec: number | null): Reel {
  return patchClip(reel, clipId, ({ skillSec: _old, ...rest }) => (sec === null ? rest : { ...rest, skillSec: sec }))
}

// When an attack's set distribution comes and goes; null for an end puts it back on the clip's edge,
// and an end that would cross the other is not taken.
export function setSetSpan(reel: Reel, clipId: string, span: { from?: number | null; to?: number | null }): Reel {
  return patchClip(reel, clipId, c => {
    const { setSpan: old, ...rest } = c
    const from = span.from === undefined ? old?.from : span.from ?? undefined
    const to = span.to === undefined ? old?.to : span.to ?? undefined
    if (from !== undefined && to !== undefined && to <= from) return c
    return from === undefined && to === undefined ? rest : { ...rest, setSpan: { ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) } }
  })
}

// A serve's speed for its flight, or null back on the default.
export function setServeSpeed(reel: Reel, clipId: string, kmh: number | null): Reel {
  return patchClip(reel, clipId, ({ speedKmh: _old, ...rest }) => (kmh === null ? rest : { ...rest, speedKmh: kmh }))
}

export function setOverlayOverride(reel: Reel, clipId: string, o: ClipOverlayOverride | undefined): Reel {
  return patchClip(reel, clipId, c => ({ ...c, overlayOverride: o }))
}

// A marker's own court look, none for ungrouped clips; and the scene with it set or taken off.
export function markerCourt(reel: Reel | null | undefined, group: Group | null): MarkerCourtStyle | undefined {
  return group === null || group === 'none' ? undefined : reel?.markerCourts?.[group]
}

export function setMarkerCourt(reel: Reel, marker: Marker, court: MarkerCourtStyle | undefined): Reel {
  const { markerCourts, ...rest } = reel
  const { [marker]: _old, ...others } = markerCourts ?? {}
  const next: Reel['markerCourts'] = court ? { ...others, [marker]: court } : others
  return { ...rest, ...(Object.keys(next).length ? { markerCourts: next } : {}), updatedAt: new Date().toISOString() }
}

// A clip's own court look (what it pins of the 表示 tab), or none back on the tab's. The clip's other
// per-clip exceptions stay, and a clip left with none has no override at all.
export function setClipCourt(reel: Reel, clipId: string, court: ClipCourtStyle | undefined): Reel {
  return patchClip(reel, clipId, c => {
    const { court: _old, ...rest } = c.overlayOverride ?? {}
    const next: ClipOverlayOverride = court ? { ...rest, court } : rest
    const { overlayOverride: _o, ...clip } = c
    return Object.keys(next).length ? { ...clip, overlayOverride: next } : clip
  })
}
