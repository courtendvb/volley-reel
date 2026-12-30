import { source, type Source } from './attackSelection'
import type { PlayRef } from './filter'
import { addClips, findClip, MARKERS, markersOf, MIN_CLIP_SEC, newReel, setTag, toggleMarker, type Clip, type ClipMode, type KeySec, type Marker, type Reel } from './reel'

// What the shortcut keys did to plays while a marker's clips are being picked: IN / OUT, a memo and other
// markers. Kept aside with the pick (so it is undone or cancelled with it) and put on the clips once applied.

export interface Note {
  r: PlayRef
  in?: number // video time
  out?: number
  tag?: string // '': taken off
  marks?: Marker[] // markers turned over: on when the clip did not have it, off when it did
}
export type Notes = Record<string, Note> // by the play's key
type Cut = { mode?: ClipMode; keySec?: KeySec }

// The clip a play has in the scene, the one it had while the marker was picked before, or the one it would get.
export function clipFor(reel: Reel | null, m: Marker, r: PlayRef, cut: Cut = { mode: 'keyplay' }): Clip {
  const live = reel && findClip(reel, r.matchId, r.play.id)
  if (live) return live
  const s: Source = source(r), old = reel?.attackSelections?.[m]?.archived.find(c => c.matchId === s.matchId && c.fingerprint === s.fingerprint)
  if (old) return { ...old, playId: s.playId }
  const { reel: made, ids } = addClips(newReel(''), [{ matchId: r.matchId, play: r.play }], 'none', cut.mode, cut.keySec)
  return made.clips[ids[0]]
}

// The markers a play is to have besides the one being picked for.
export function marksOf(reel: Reel | null, clip: Clip, m: Marker, note?: Note): Marker[] {
  const now = reel ? markersOf(reel, clip.id) : []
  return MARKERS.filter(k => k !== m && now.includes(k) !== !!note?.marks?.includes(k))
}
export const turned = (note: Note, m: Marker): Note => ({ ...note, marks: note.marks?.includes(m) ? note.marks.filter(k => k !== m) : [...(note.marks ?? []), m] })

// IN or OUT at a time, the clip kept at least MIN_CLIP_SEC long (as trimClip does).
export function trimmed(note: Note, edge: 'in' | 'out', t: number, range: { in: number; out: number }): Note {
  const from = note.in ?? range.in, to = note.out ?? range.out
  const at = edge === 'in' ? Math.max(0, Math.min(t, to - MIN_CLIP_SEC)) : Math.max(t, from + MIN_CLIP_SEC)
  return { ...note, [edge]: Math.round(at * 1000) / 1000 }
}

// Around `pick`, which applies the selection: the other markers go first, so that a clip leaving this marker
// for another is not dropped with its edits; the rest after it, on the clips that are there.
export function withNotes(reel: Reel, m: Marker, notes: Notes, pick: (r: Reel) => Reel, cut?: Cut, whenIn?: (r: Reel) => (c: Clip) => [string, number]): Reel {
  let next = reel
  for (const n of Object.values(notes)) for (const k of n.marks ?? []) {
    if (k === m) continue
    const c = clipFor(next, m, n.r, cut)
    if (!next.clips[c.id]) next = { ...next, clips: { ...next.clips, [c.id]: c }, groups: { ...next.groups, none: [...next.groups.none, c.id] } }
    next = toggleMarker(next, c.id, k, whenIn?.(next))
  }
  next = pick(next)
  for (const n of Object.values(notes)) {
    const c = findClip(next, n.r.matchId, n.r.play.id)
    if (!c) continue
    if (n.tag !== undefined) next = setTag(next, c.id, n.tag)
    if (n.in !== undefined || n.out !== undefined) next = { ...next, clips: { ...next.clips, [c.id]: { ...next.clips[c.id], inSec: n.in ?? c.inSec, outSec: n.out ?? c.outSec } } }
  }
  return next
}
