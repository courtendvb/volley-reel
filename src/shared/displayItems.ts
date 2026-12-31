// 表示タブ: the things drawn on the court for the selected play, one by one, and where a change to one
// goes (every clip, the marker's clips, or the clip alone). The list, 追加 and the rows all read this.
import { DEFAULT_CHART } from './chart'
import {
  clipCourtStyle, markSkill, markerCourtStyle, marksBySkill, pinClipStyle, pinMarkerStyle, splitClipStyle, splitMarkerStyle,
  type ClipCourtStyle, type GridStyle, type MarkSkill, type MarkerCourtStyle, type PlayerMarkStyle,
} from './courtStyle'
import { DEFAULT_SET_CHART, DEFAULT_SET_COURT } from './setChart'

export const PLAY_ITEMS = ['playZones', 'ripple', 'zoom', 'setBall', 'setSpot', 'touchGrade'] as const // the selected play's own
export const MARK_ITEMS = ['heat', 'serveFlights', 'landings', 'cones', 'chart', 'setChart', 'setCourt'] as const // its player's other plays, per kind of play
export const GRADE_ITEMS = ['dots', 'gradeZones'] as const // the same for a reception or dig, by evaluation
export type MarkItem = typeof MARK_ITEMS[number]
export type CourtItem = typeof PLAY_ITEMS[number] | MarkItem | typeof GRADE_ITEMS[number] | 'grid'

const isMark = (id: CourtItem): id is MarkItem => (MARK_ITEMS as readonly string[]).includes(id)
const isGrade = (id: CourtItem): boolean => (GRADE_ITEMS as readonly string[]).includes(id)

const MARK_FITS: Record<MarkItem, MarkSkill[]> = {
  heat: ['S', 'A'], serveFlights: ['S'], landings: ['S', 'A'], cones: ['A'], chart: ['S', 'A'], setChart: ['A', 'E'], setCourt: ['A', 'E'],
}
export const markFits = (id: MarkItem, k: MarkSkill): boolean => MARK_FITS[id].includes(k)

// Whether an item can show for a play of this skill. With no play selected, the play's own items are all
// offered; the player's need a play to say whose they are.
export function itemFits(id: CourtItem, skill: string | null): boolean {
  if (isMark(id)) { const k = markSkill(skill); return !!k && markFits(id, k) }
  if (isGrade(id)) return skill === 'R' || skill === 'D'
  if (!skill) return true
  switch (id) {
    case 'ripple': return skill === 'S' || skill === 'A'
    case 'setBall': return skill === 'E' || skill === 'A'
    case 'setSpot': return skill === 'A'
    case 'touchGrade': return skill === 'R' || skill === 'D'
    default: return true
  }
}

// What a clip or a marker can have its own way (ClipCourtStyle): the rest is the whole video's.
export const itemPins = (id: CourtItem): boolean => id === 'ripple' || isMark(id)

export const marksOf = (s: GridStyle, k: MarkSkill): PlayerMarkStyle => marksBySkill(s).bySkill?.[k] ?? {}
export function withMarks(s: GridStyle, k: MarkSkill, marks: PlayerMarkStyle): GridStyle {
  const base = marksBySkill(s)
  return { ...base, bySkill: { ...base.bySkill, [k]: marks } }
}

export function itemOn(id: CourtItem, s: GridStyle, skill: string | null): boolean {
  if (isMark(id)) { const k = markSkill(skill); return !!k && !!marksOf(s, k)[id] }
  if (id === 'dots') return !!s.grades?.dots
  if (id === 'gradeZones') return !!s.grades?.zones
  return !!s[id as 'grid']
}

const without = <T extends object>(o: T, key: string): T => { const { [key]: _old, ...rest } = o as Record<string, unknown>; return rest as T }

export function turnItem(id: CourtItem, on: boolean, s: GridStyle, skill: string | null): GridStyle {
  if (itemOn(id, s, skill) === on) return s
  if (isMark(id)) {
    const k = markSkill(skill)
    if (!k) return s
    const m = marksOf(s, k)
    const start = id === 'chart' ? DEFAULT_CHART : id === 'setChart' ? DEFAULT_SET_CHART : id === 'setCourt' ? DEFAULT_SET_COURT : true
    return withMarks(s, k, on ? { ...m, [id]: start } : without(m, id))
  }
  if (id === 'dots' || id === 'gradeZones') {
    const key = id === 'dots' ? 'dots' : 'zones', g = s.grades ?? {}
    const next = on ? { ...g, [key]: key === 'dots' ? true : 'end' } : without(g, key)
    return next.dots || next.zones ? { ...s, grades: next } : without(s, 'grades')
  }
  if (id === 'grid' || id === 'playZones') return { ...s, [id]: on }
  return on ? { ...s, [id]: true } : without(s, id)
}

// まとめて外す: everything drawn from the player's other plays, for this kind of play. Which plays they are made
// from (対象, トスの対象) stays for the next time one is put on.
export function clearPlayerItems(s: GridStyle, skill: string | null): GridStyle {
  return [...MARK_ITEMS, ...GRADE_ITEMS].reduce((out, id) => (itemFits(id, skill) ? turnItem(id, false, out, skill) : out), s)
}

// An item put back to how it is in another style (the clip's, back to the video's).
export function copyItem(id: CourtItem, from: GridStyle, s: GridStyle, skill: string | null): GridStyle {
  const k = markSkill(skill)
  if (isMark(id) && k) {
    const v = marksOf(from, k)[id], rest = without(marksOf(s, k), id)
    return withMarks(s, k, v ? { ...rest, [id]: v } : rest)
  }
  if (id === 'playZones') return { ...s, detail: from.detail } // on or off is the whole video's
  if (id !== 'ripple') return s
  const out: Record<string, unknown> = { ...s }
  for (const key of ['ripple', 'rippleKind', 'rippleLead', 'rippleColor'] as const) { if (from[key] === undefined) delete out[key]; else out[key] = from[key] }
  return out as unknown as GridStyle
}

// The same whatever order the keys were written in; a key with no value is no key.
const flat = (x: unknown): unknown => (Array.isArray(x) ? x.map(flat) : x && typeof x === 'object'
  ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, flat(v)])) : x)
export const sameLook = (a: unknown, b: unknown): boolean => JSON.stringify(flat(a)) === JSON.stringify(flat(b))

// Whether an item looks different in the two styles (on in one only, or set another way).
export function itemDiffers(id: CourtItem, a: GridStyle, b: GridStyle, skill: string | null): boolean {
  const k = markSkill(skill)
  if (id === 'playZones') return a.detail !== b.detail
  if (id === 'ripple') return !sameLook(pinClipStyle(a, null).effect, pinClipStyle(b, null).effect)
  return isMark(id) && !!k && !sameLook(marksOf(a, k)[id], marksOf(b, k)[id])
}

// ---- where a change goes ----------------------------------------------------------------------------
export type DisplayScope = 'all' | 'marker' | 'clip'
export interface CourtLayers { tab: GridStyle; marker?: MarkerCourtStyle; clip?: ClipCourtStyle }

export const sharedLook = (l: CourtLayers): GridStyle => markerCourtStyle(l.tab, l.marker) // the clip's look before its own
export const clipLook = (l: CourtLayers, skill: string | null): GridStyle => clipCourtStyle(sharedLook(l), skill, l.clip)

// Only what differs from the layer under it is kept, so the rest goes on following that layer.
function pruneClip(pin: ClipCourtStyle, under: GridStyle, skill: string | null): ClipCourtStyle | undefined {
  const base = pinClipStyle(under, skill)
  const out: ClipCourtStyle = {
    ...(pin.detail && pin.detail !== base.detail ? { detail: pin.detail } : {}),
    ...(pin.effect && !sameLook(pin.effect, base.effect) ? { effect: pin.effect } : {}),
    ...(pin.marks && !sameLook(pin.marks, base.marks) ? { marks: pin.marks } : {}),
  }
  return Object.keys(out).length ? out : undefined
}
function pruneMarker(pin: MarkerCourtStyle, under: GridStyle): MarkerCourtStyle | undefined {
  const { detail, effect } = pruneClip({ detail: pin.detail, effect: pin.effect }, under, null) ?? {}
  const by = Object.fromEntries((['S', 'A', 'E'] as const).filter(k => pin.bySkill?.[k] && !sameLook(pin.bySkill[k], marksOf(under, k))).map(k => [k, pin.bySkill![k]]))
  const out: MarkerCourtStyle = { ...(detail ? { detail } : {}), ...(effect ? { effect } : {}), ...(Object.keys(by).length ? { bySkill: by } : {}) }
  return Object.keys(out).length ? out : undefined
}

// A change made on the tab. It is made in the layer of its scope and in the ones over it, so it shows on the
// clip on screen, and a clip or marker that then looks as the layer under it does has nothing of its own left.
export function changeCourt(l: CourtLayers, skill: string | null, scope: DisplayScope, change: (s: GridStyle) => GridStyle): CourtLayers {
  const shared = sharedLook(l), own = clipLook(l, skill)
  let { tab, marker } = l
  let clip = l.clip
  if (scope === 'clip') {
    const split = splitClipStyle(change(own), shared, skill)
    tab = splitClipStyle(split.tab, l.tab, null).tab
    clip = pruneClip(split.pin, sharedLook({ tab, marker }), skill)
  } else {
    if (scope === 'marker') {
      const split = splitMarkerStyle(change(shared), l.tab)
      tab = split.tab
      marker = pruneMarker(split.pin, tab)
    } else {
      tab = change(l.tab)
      if (marker) marker = pruneMarker(pinMarkerStyle(change(shared)), tab)
    }
    if (clip) clip = pruneClip(pinClipStyle(change(own), skill), sharedLook({ tab, marker }), skill)
  }
  return { tab, ...(marker ? { marker } : {}), ...(clip ? { clip } : {}) }
}

// Where a change to one thing goes, chosen after it was made: the thing as it now looks goes to that scope,
// and the layers under it go back to how they were before (`before`: the layers when it was picked).
export function rescope(now: CourtLayers, before: CourtLayers | null, skill: string | null, id: CourtItem, to: DisplayScope): CourtLayers {
  const want = clipLook(now, skill)
  // Only this thing goes back: a clip's or marker's layer has nothing else changed since, the video's may have.
  const base = to === 'all' || !before ? now
    : { tab: copyItem(id, before.tab, now.tab, skill), ...(before.marker ? { marker: before.marker } : {}), ...(before.clip ? { clip: before.clip } : {}) }
  return changeCourt(base, skill, to, s => copyItem(id, want, s, skill))
}
