// "ほかのカードにも反映": what was done on one scene or marker card put on others, once. The video's
// opening card takes no part: nothing is copied from it or onto it. Pure: the card editor writes
// what these return.
import type { Annotation } from './annotation'
import type { CardKind, CardLayout, OverlaySettings } from './overlay'

export type TitleCardSettings = OverlaySettings['titleCard']
export type ReflectKind = Exclude<CardKind, 'video'>
export type ReflectTo = 'same' | 'both' // the card's own kind, or scene and marker cards

// A title's letters at 100% (px on a 720 high frame): scene cards 36, marker cards 3 × 28
// (overlayDraw.ts). The same look on the other kind is therefore another percentage.
const LETTERS: Record<ReflectKind, number> = { scene: 36, marker: 84 }
export const convertScale = (scale: number, from: ReflectKind, to: ReflectKind): number => (scale * LETTERS[from]) / LETTERS[to]

export const reflectKinds = (from: ReflectKind, to: ReflectTo): ReflectKind[] => (to === 'both' ? ['scene', 'marker'] : [from])

// The title's place and size (layout: the card's as shown, a top-left) made the shared one of the
// kinds chosen, looking the same on each.
export function reflectTitle(tc: TitleCardSettings, from: ReflectKind, layout: CardLayout, to: ReflectTo): TitleCardSettings {
  const out: TitleCardSettings = { ...tc }
  for (const k of reflectKinds(from, to)) {
    const l = { x: layout.x, y: layout.y, scale: convertScale(layout.scale, from, k) }
    if (k === 'scene') out.sceneLayout = { ...l, origin: 'tl' }
    else out.markerLayout = l
  }
  return out
}

// An object put on every scene card and every marker card: itself on the cards of its kind, a copy
// on the other's. Doing it again replaces that copy.
export function shareOnBoth(objects: TitleCardSettings['objects'], a: Annotation, from: ReflectKind): TitleCardSettings['objects'] {
  const other: ReflectKind = from === 'scene' ? 'marker' : 'scene'
  const base = a.id.replace(/~(scene|marker)$/, ''), copyId = a.id === base ? `${base}~${other}` : base
  const copy: Annotation = { ...a, id: copyId, ...(a.groupId ? { groupId: `${a.groupId.replace(/~(scene|marker)$/, '')}~${other}` } : {}) }
  const put = (list: Annotation[] = [], x: Annotation) => (list.some(o => o.id === x.id) ? list.map(o => (o.id === x.id ? x : o)) : [...list, x])
  return { ...objects, [from]: put(objects?.[from], a), [other]: put(objects?.[other], copy) }
}
