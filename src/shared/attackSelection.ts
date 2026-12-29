import { attackLine } from './attackScout'
import type { PlayRef } from './filter'
import { matchAges } from './matchOrder'
import { addClipsToMarker, MARKERS, parseFingerprint, removeClip, type Clip, type ClipMode, type KeySec, type Marker, type Reel } from './reel'
import type { Match, PlayerRole } from './types'

// Representative attacks: a few of a player's attacks that show where they go and how they come off
// (serveSelection.ts does the same for serves). What was picked from is kept with the marker, so the
// pick can be looked over again, or taken back.

export type Source = Pick<Clip, 'matchId' | 'playId' | 'fingerprint'>
export interface Selection {
  pool: Source[] // every play picked from
  anchors: Record<string, string | null> // where the marker's slides stood before the first pick (slide id → clip id)
  originals: Clip[] // the marker's clips before the first pick
  unmarked: { clip: Clip; index: number }[] // clips the pick took out of 'none'
  archived: Clip[] // every clip the marker has held, so one picked again keeps its edits
  pins: Source[]
  limit: number
  own: string
  far: boolean
  share?: number // the % kept for matches against `own`; missing: made before there was one
  since?: string // the oldest match picked from (its id); missing or empty: every match of the pool
}
export const source = (r: PlayRef): Source => ({ matchId: r.matchId, playId: r.play.id, fingerprint: r.play.fingerprint })
export const key = (r: PlayRef) => JSON.stringify([r.matchId, r.play.id])
const clipKey = (c: Clip) => JSON.stringify([c.matchId, c.playId])

// Whether a marker holds attacks or serves, for the pick it can be given: all its clips of that one
// skill, or (once picked) what it was picked from. null: neither.
export function markerSkill(reel: Reel, m: Marker, skillOf: (c: Clip) => string | undefined): 'A' | 'S' | null {
  const from = reel.attackSelections?.[m]?.pool[0]
  const skills = from ? [parseFingerprint(from.fingerprint)?.code[3]] : [...new Set(reel.groups[m].map(id => skillOf(reel.clips[id])))]
  return skills.length === 1 && (skills[0] === 'A' || skills[0] === 'S') ? skills[0] : null
}

export function resolve(s: Source, refs: Record<string, PlayRef[]>) {
  const all = refs[s.matchId] ?? []
  return all[s.playId]?.play.fingerprint === s.fingerprint ? all[s.playId] : all.find(r => r.play.fingerprint === s.fingerprint)
}

// An attack's score is multiplied by this for each match day older than the newest it is picked with, down to
// the floor: an older match gives a clip where the newer ones have nothing like it.
export const AGE_KEEP = .93
export const AGE_FLOOR = .4

export function attacks(refs: PlayRef[], matches: Record<string, Match>) {
  const ages = matchAges(refs, matches)
  return [...new Map(refs.filter(r => r.play.skill === 'A').map(r => [key(r), r])).values()]
    .sort((a, b) => (matches[b.matchId]?.date ?? '').localeCompare(matches[a.matchId]?.date ?? '') || b.play.id - a.play.id)
    .map(r => {
      const p = r.play, l = attackLine(p) // the clicks, or the zone when a click is missing or on the wrong side of the net
      // Metres to where it landed, then where it was hit and its angle, weighed down.
      const x = l ? [9 * (1 - l.x), 9 + 9 * l.depth, 4 * (1 - l.from), 4 * (1 - l.fromDepth), 2 * Math.atan2(l.from - l.x, l.depth + l.fromDepth)] : null
      const kill = p.effect === '#', error = ['=', '/'].includes(p.effect)
      const dig = !kill && !error && p.after.some(c => c[3] === 'D' && c[0] !== p.side && ['#', '+', '!', '-'].includes(c[5]))
      return { r, x, kill, dig, eff: kill ? 1 : error ? -1 : 0, age: ages[r.matchId] }
    })
}
export type Attack = ReturnType<typeof attacks>[number]
function distance(a: Attack, b: Attack) {
  if (!a.x || !b.x) return a.x !== b.x || a.r.combo !== b.r.combo || a.r.hit !== b.r.hit || a.r.play.effect !== b.r.play.effect ? 3 : 0
  const x = a.x, y = b.x
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2], x[3] - y[3], x[4] - y[4])
}

// The plays (among these) of the matches against `own`, the team to be played next, and how many of `size`
// clips are kept for them: `share` %. Too few of them: the other matches fill the rest.
export const MEETING_SHARE = 70
export function meetings(pool: Attack[], own: string, matches: Record<string, Match>, size: number, share = MEETING_SHARE) {
  const plays = new Set(own ? pool.filter(p => p.r.teamCode !== own && matches[p.r.matchId]?.teams.some(t => t.code === own)) : [])
  return { plays, count: Math.min(plays.size, Math.round(share * size / 100)) }
}

// Greedy marginal coverage, with local efficiency shrunk towards a six-play prior.
export function select(a: Attack[], limit: number, pins: Attack[], matches: Record<string, Match>, own = '', far = true, share = MEETING_SHARE) {
  const chosen = [...new Set(pins.filter(p => a.includes(p)))]
  // For broad searches, cap the density sample, keeping every attack eligible to be picked.
  const sample = Array.from({ length: Math.min(600, a.length) }, (_, i) => Math.floor(i * a.length / Math.min(600, a.length)))
  const weight = sample.map(i => {
    const p = a[i]
    let n = 6, total = 2
    for (const j of sample) {
      const q = a[j]
      if (distance(p, q) < 1.8) { n++; total += .6 * Number(q.kill) + .4 * q.eff }
    }
    return 1 + total / n
  })
  const nearest = a.map(p => Math.min(5, ...chosen.map(q => distance(p, q))))
  // Each additional clip can only reduce marginal gain.
  const upper = a.map(() => Infinity)
  const meeting = meetings(a, own, matches, Math.min(limit, a.length), share)
  let kept = meeting.count - chosen.filter(p => meeting.plays.has(p)).length // places still kept for the direct meetings
  while (chosen.length < limit) {
    let best = 0, pick: Attack | undefined
    for (const [i, p] of a.entries()) {
      if (kept > 0 && !meeting.plays.has(p)) continue
      if (nearest[i] < 1.15 || upper[i] <= best) continue
      let gain = 0
      for (let k = 0; k < sample.length; k++) {
        const j = sample[k]
        gain += weight[k] * Math.max(0, Math.min(2.5, nearest[j]) - distance(a[j], p))
      }
      const score = gain * Math.max(AGE_FLOOR, AGE_KEEP ** p.age) * (1 + .15 * (1 - i / a.length) + .35 * Number(p.dig) + .06 * Number(p.kill)) *
        (far && p.r.dir ? p.r.dir === 'down' ? 1.65 : .76 : 1)
      upper[i] = score
      if (score > best) { best = score; pick = p }
    }
    if (!pick && kept > 0) { kept = 0; continue } // the rest of them are like those chosen
    if (!pick) break
    kept--
    chosen.push(pick)
    for (let j = 0; j < a.length; j++) nearest[j] = Math.min(nearest[j], distance(a[j], pick))
  }
  // Keep the strongest example first, then vary the direction between successive clips.
  const mixed = chosen.splice(0, 1)
  while (chosen.length) {
    const last = mixed[mixed.length - 1]
    let best = 0
    for (let i = 1; i < chosen.length; i++) if (distance(last, chosen[i]) > distance(last, chosen[best])) best = i
    mixed.push(...chosen.splice(best, 1))
  }
  return mixed
}

export const defaults = { normal: 9, high: 4, pipe: 5, percent: 15, combos: 3, mb: 6 }
export function buckets(rows: PlayRef[], role: PlayerRole | undefined, cfg = defaults) {
  const out: { name: string; rows: PlayRef[]; limit: number }[] = []
  const add = (name: string, rows: PlayRef[], limit: number) => { if (rows.length) out.push({ name, rows, limit }) }
  if (role === 'MB') {
    const by = new Map<string, PlayRef[]>()
    for (const r of rows) if (r.combo) { if (!by.has(r.combo)) by.set(r.combo, []); by.get(r.combo)!.push(r) }
    for (const [code, list] of [...by].sort((a, b) => b[1].length - a[1].length).slice(0, cfg.combos)) add(code, list, cfg.mb)
  } else if (role === 'OH' || role === 'OP') {
    for (const z of role === 'OH' ? [4] : [2, 9]) {
      const at = rows.filter(r => r.play.startZone === z)
      const zone = 'Zone ' + (z === 9 ? 1 : z)
      add(zone + ' In System', at.filter(r => r.tempo !== 'H'), cfg.normal)
      add(zone + ' High Ball', at.filter(r => r.tempo === 'H'), cfg.high)
    }
    const pipe = rows.filter(r => r.play.startZone === 8)
    if (role === 'OH' && pipe.length * 100 >= rows.length * cfg.percent) add('Pipe', pipe, cfg.pipe)
  }
  return out
}

// Keep the full source outside playback groups. A clip shared with another marker stays live.
// cut: how a clip made here is cut (one there already keeps its own).
export function applySelection(reel: Reel, m: Marker, pool: Attack[], chosen: Attack[], prefs: Pick<Selection, 'limit' | 'own' | 'far' | 'share' | 'since'>, pins: Attack[], replace: boolean, cut: { mode?: ClipMode; keySec?: KeySec } = { mode: 'keyplay' }) {
  const old = reel.attackSelections?.[m]
  const original = reel.groups[m].map(id => reel.clips[id])
  const archived = new Map((old?.archived ?? []).map(c => [c.id, c]))
  for (const c of original) archived.set(c.id, c)
  const sources = new Map((old?.pool ?? []).map(s => [JSON.stringify([s.matchId, s.fingerprint]), s]))
  for (const { r } of pool) sources.set(JSON.stringify([r.matchId, r.play.fingerprint]), source(r))
  const unmarked = [...(old?.unmarked ?? [])]
  const adding = new Set(chosen.map(p => key(p.r)))
  reel.groups.none.forEach((id, index) => {
    const clip = reel.clips[id]
    if (adding.has(clipKey(clip))) unmarked.push({ clip, index })
  })
  const anchors = old?.anchors ?? Object.fromEntries((reel.slides ?? []).filter(s => s.group === m).map(s => [s.id, s.after]))
  const saved: Selection = { anchors, unmarked, ...prefs, pool: [...sources.values()], pins: [...(!replace && old ? old.pins : []), ...pins.map(p => source(p.r))], originals: old?.originals ?? original, archived: [...archived.values()] }
  let next = reel
  if (replace) {
    for (const c of original) if (!adding.has(clipKey(c)) && !MARKERS.some(k => k !== m && next.groups[k].includes(c.id))) next = removeClip(next, c.id)
    next = { ...next, groups: { ...next.groups, [m]: [] } }
  }
  const live = new Set(Object.values(next.clips).map(clipKey))
  const clips = { ...next.clips }
  for (const { r } of chosen) {
    if (live.has(key(r))) continue
    const c = saved.archived.find(c => c.matchId === r.matchId && c.fingerprint === r.play.fingerprint)
    if (c && !clips[c.id]) clips[c.id] = { ...c, playId: r.play.id }
  }
  next = addClipsToMarker({ ...next, clips }, chosen.map(p => p.r), m, cut.mode, cut.keySec)
  return { ...next, attackSelections: { ...next.attackSelections, [m]: saved }, updatedAt: new Date().toISOString() }
}

export function restoreSelection(reel: Reel, m: Marker, refs: Record<string, PlayRef[]> = {}) {
  const saved = reel.attackSelections?.[m]
  if (!saved) return reel
  let next = reel
  for (const id of reel.groups[m]) if (!MARKERS.some(k => k !== m && next.groups[k].includes(id))) next = removeClip(next, id)
  const clips = { ...next.clips }, attackSelections = { ...next.attackSelections }
  delete attackSelections[m]
  // A play put elsewhere in the scene since keeps the clip it has there.
  const live = new Map(Object.values(next.clips).map(c => [clipKey(c), c.id]))
  const restore = (c: Clip) => {
    if (clips[c.id]) return c.id
    const ref = resolve(c, refs), clip = ref ? { ...c, playId: ref.play.id } : c
    const there = live.get(clipKey(clip))
    if (there) return there
    clips[c.id] = clip
    return c.id
  }
  const back = new Map(saved.originals.map(c => [c.id, restore(c)]))
  const marked = new Set(back.values())
  const none = next.groups.none.filter(id => !marked.has(id))
  for (const { clip, index } of saved.unmarked) {
    if (!clips[clip.id] && restore(clip) === clip.id) none.splice(index, 0, clip.id)
  }
  const slides = next.slides?.map(s => {
    if (s.group !== m || !(s.id in saved.anchors)) return s
    const after = saved.anchors[s.id]
    return { ...s, after: after === null ? null : back.get(after) ?? null }
  })
  return { ...next, ...(slides ? { slides } : {}), clips, attackSelections, groups: { ...next.groups, none, [m]: [...marked] }, updatedAt: new Date().toISOString() }
}
