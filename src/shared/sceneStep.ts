// ↑ ↓ (and D / F) in the scene editor: the clip above or below the open one, in the rows as shown.
import { chronological, groupOf, type Clip, type Group, type Reel } from './reel'

export interface SceneRow { id: string; g: Group }
type When = (c: Clip) => [string, number]

// Where the open clip was opened: its row's group, and the scene as it last had that row. The scene
// stops being updated once the clip leaves the group (marker taken off, dragged away, removed), so
// the rows around it are still known then.
export interface ScenePlace { clipId: string; asked: Group | null; g: Group; reel: Reel }

export function sceneRows(r: Reel, when: When): SceneRow[] {
  return [...r.groupOrder.flatMap(g => r.groups[g].map(id => ({ id, g: g as Group }))),
    ...chronological(r, r.groups.none, when).map(c => ({ id: c.id, g: 'none' as Group }))]
}

// Called with every change of the scene or of the open clip (asked: the group it was opened in).
export function trackPlace(was: ScenePlace | null, reel: Reel | null, clipId: string | null, asked: Group | null): ScenePlace | null {
  if (!reel || !clipId) return null
  if (was && was.reel.id === reel.id && was.clipId === clipId && was.asked === asked) {
    return was.reel !== reel && reel.groups[was.g].includes(clipId) ? { ...was, reel } : was
  }
  const g = asked !== null && reel.groups[asked].includes(clipId) ? asked : groupOf(reel, clipId)
  return g === null ? null : { clipId, asked, g, reel }
}

// The row to open next. A clip that has left its place does not take the keys with it: the step goes
// from where it was, to the nearest row there that is still in the scene.
export function stepScene(reel: Reel, place: ScenePlace | null, down: boolean, when: (r: Reel) => When): SceneRow | undefined {
  const now = sceneRows(reel, when(reel))
  if (!place) return now[0]
  const same = (a: SceneRow) => (b: SceneRow) => a.id === b.id && a.g === b.g
  const at = { id: place.clipId, g: place.g }
  const rows = now.some(same(at)) ? now : sceneRows(place.reel, when(place.reel))
  const i = rows.findIndex(same(at))
  const ahead = down ? rows.slice(i + 1) : rows.slice(0, i).reverse()
  return ahead.find(r => now.some(same(r)))
}
