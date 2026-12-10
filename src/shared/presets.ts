// Video presets: patterns a whole video is made from in one go (the search's "プリセットから作る").
// Each gathers one kind of play for a team and lays it out as scenes, each with marker groups
// named for what they hold. Pure, so it is unit-tested.
import { EMPTY_FILTER, applyFilter, type PlayFilter, type PlayRef } from './filter'
import type { PlayDir } from './court'
import {
  ROTATION_ORDER, byCount, byRotation, marked, personOf, playerLabel, playerMarkers, rankedMarkers, rotationOf, sideOutFilter,
  type Marked, type WonBy,
} from './rotationSplit'
import { MARKERS, addClips, newReel, type ClipMode, type Marker, type Reel } from './reel'
import { displayName } from './dvw'
import { roleName } from './roles'
import { SET_TARGETS, setBefore, setTarget, setTargetName, setterCall } from './setChart'
import type { ParsedDVW, Play, Player, PlayerRole, Side } from './types'
import { inLang, t } from './i18n'

export type PresetKind = 'sideout' | 'serve' | 'block' | 'attack'
// How each preset lays the scenes out:
//  sideout  the side-out attacks after the receptions picked (sideoutRec): 'one' one scene with a
//           marker per rotation (marker n: rotation n), played in the order a team rotates;
//           'rotation' a scene per rotation in that order, marked as sideoutMarks says
//  serve    a scene per server: 'rotation' in the order of the rotation each serves in most, 'count'
//           the most serves first, 'jersey' by jersey number; marked as serveMarks says. 'lineup'
//           one scene with the likely starting lineup as markers (lineupMarkers)
//  block    'middle' a scene per middle blocker with every attack of the other team while that
//           middle was in the front row (touched or not), the most first, marked 1 after the
//           attacking team's good reception, 2 after its poor one, 3 in transition (blockMarks
//           'phase'), or only the attacks after its good reception (# + !), marked 1 with its setter
//           in the back row (S1 S6 S5) and 2 in the front row (S4 S3 S2) (blockMarks 'setter');
//           'rotation' one scene with the blocks, a marker per rotation as side-out has
//  attack   'count' a scene per attacker, the most attacks first; 'position' a scene per
//           position (outside, opposite, middle, setter, the rest) with a marker per player;
//           'combo' a scene per attacker (the most first) with a marker per attack code
export interface PresetHow {
  sideoutRec: RecMark[] // the receptions side-out attacks come after; all of them: every side-out attack
  sideout: 'one' | 'rotation'
  sideoutMarks: SideoutMarks // inside each rotation's scene
  serve: 'rotation' | 'count' | 'jersey' | 'lineup'
  serveMarks: ServeMarks // inside each server's scene
  block: 'middle' | 'rotation'
  blockMarks: 'phase' | 'setter' // inside each middle's scene
  attack: 'count' | 'position' | 'combo'
  order: 'old' | 'new' // every preset: the plays of the oldest matches first, or of the newest
}
// A reception's evaluation, as a side-out video picks them (an error (=) has no attack after it).
export type RecMark = '#' | '+' | '!' | '-' | '/'
export const REC_MARKS: RecMark[] = ['#', '+', '!', '-', '/']
export const DEFAULT_HOW: PresetHow = { sideoutRec: [...REC_MARKS], sideout: 'one', sideoutMarks: 'reception', serve: 'rotation', serveMarks: 'reception', block: 'middle', blockMarks: 'phase', attack: 'count', order: 'old' }
// A server's serves in markers: 'reception' by the reception they drew (serveMarker), 'zone' by where
// they landed (serveZoneMarker), 'time' all in one marker as they came.
export type ServeMarks = 'reception' | 'zone' | 'time'
// A rotation's side-out attacks in markers: 'reception' 1 after a good reception (# +), 2 after a poor
// one (! - /); 'target' by the set's target attacker (targetMarker); 'match' a marker per match in
// the order they play (the seventh on: unmarked); 'call' a marker per setter call, the most first.
export type SideoutMarks = 'reception' | 'target' | 'match' | 'call'

// order: the markers in the order they play (else 1 to 6).
export interface SceneSpec extends Marked { title: string; order?: Marker[] }

// A middle blocker facing an attack: the player key and how scenes name them.
export interface Facing { key: string; label: string }

export interface PresetLookups {
  wonBy: WonBy
  roleOf: (r: PlayRef) => PlayerRole | undefined // the project's position for the player, else the DVW roster's
  middlesFacing: (r: PlayRef) => Facing[] // an attack: the other team's middle blockers in the front row
  matchIndex?: (matchId: string) => number // the match's place, oldest first; without it, as the plays come
  timeoutBy?: (r: PlayRef) => Side | null // the team whose timeout came right before the play's rally
  setOf?: (r: PlayRef) => Play | null // an attack: the same team's set right before it
  matchLabel?: (r: PlayRef) => string // the play's match as a marker names it (the date and the other team)
  callName?: (r: PlayRef, call: string) => string // a setter call's name in the play's match ('' when none)
}

// An attack by where it came from: the attacking team's reception phase after a good or a poor
// reception, or transition.
export function phaseMarker(attack: Play): Marker | null {
  if (attack.phase === 't') return 3
  const e = attack.phase === 'r' ? attack.recEffect : undefined
  return e === '#' || e === '+' ? 1 : e === '-' || e === '!' || e === '/' ? 2 : null
}
const PHASE_NAMES = (): Partial<Record<Marker, string>> => ({ 1: t('良いレセプション'), 2: t('悪いレセプション'), 3: t('トランジション') })

// An attack after the attacking team's good reception (# + !) by where its setter was: 1 in the back
// row (rotations 1, 6, 5), 2 in the front row (4, 3, 2). Any other attack has none.
export function setterMarker(r: PlayRef): Marker | null {
  const e = r.play.phase === 'r' ? r.play.recEffect : undefined
  if (e !== '#' && e !== '+' && e !== '!') return null
  const rot = rotationOf(r)
  return rot === 1 || rot === 6 || rot === 5 ? 1 : rot === 4 || rot === 3 || rot === 2 ? 2 : null
}
const SETTER_NAMES = (): Partial<Record<Marker, string>> => ({ 1: t('相手セッター後衛'), 2: t('相手セッター前衛') })

// The plays with their matches oldest or newest first; inside a match they stay in the order played.
export function orderByMatch(refs: PlayRef[], order: 'old' | 'new', matchIndex?: (matchId: string) => number): PlayRef[] {
  const seen = new Map<string, number>()
  const rank = (id: string) => { const i = matchIndex?.(id); if (i !== undefined && i >= 0) return i; if (!seen.has(id)) seen.set(id, 1e6 + seen.size); return seen.get(id)! }
  for (const r of refs) rank(r.matchId) // fixes the fallback places in the order the plays come
  const sign = order === 'new' ? -1 : 1
  return [...refs].sort((a, b) => sign * (rank(a.matchId) - rank(b.matchId)))
}

// A serve by its result: an ace, an out-of-system pass (+ /), an in-system pass (! -), an error.
export function serveMarker(serve: Play): Marker | null {
  const e = serve.effect
  return e === '#' ? 1 : e === '+' || e === '/' ? 2 : e === '!' || e === '-' ? 3 : e === '=' ? 4 : null
}
const SERVE_NAMES = (): Partial<Record<Marker, string>> => ({ 1: t('サービスエース'), 2: t('CDパス'), 3: t('ABパス'), 4: t('サーブミス') })

// A serve by where it landed: Zone1, Zone6 and Zone5 (with the deep half of 9, 8 and 7 in front of
// them), and short: zones 2, 3 and 4 and the near half of 7, 8 and 9 (7B 7C 8B 8C 9B 9C). An error,
// or a serve with no zone, has none.
export function serveZoneMarker(serve: Play): Marker | null {
  const z = serve.endZone, sub = serve.endSub?.toUpperCase()
  if (serve.effect === '=' || z === null) return null
  if (z === 2 || z === 3 || z === 4) return 4
  if ((z === 7 || z === 8 || z === 9) && (sub === 'B' || sub === 'C')) return 4
  return z === 1 || z === 9 ? 1 : z === 6 || z === 8 ? 2 : z === 5 || z === 7 ? 3 : null
}
const ZONE_NAMES = (): Partial<Record<Marker, string>> => ({ 1: 'Zone1', 2: 'Zone6', 3: 'Zone5', 4: t('ショート') })
const serveMarks = (refs: PlayRef[], by: ServeMarks): Marked =>
  by === 'zone' ? marked(refs, r => serveZoneMarker(r.play), ZONE_NAMES())
    : by === 'time' ? marked(refs, () => 1, { 1: t('時系列') })
      : marked(refs, r => serveMarker(r.play), SERVE_NAMES())

// A side-out attack after a good reception (# +) or a poor one (! - /).
export function receptionMarker(attack: Play): Marker | null {
  const e = attack.phase === 'r' ? attack.recEffect : undefined
  return e === '#' || e === '+' ? 1 : e === '-' || e === '!' || e === '/' ? 2 : null
}
const RECEPTION_NAMES = (): Partial<Record<Marker, string>> => ({ 1: t('良いレセプションから'), 2: t('悪いレセプションから') })

// An attack by the set's target attacker (Zone4, the middle, Zone2/1, the pipe, the setter's own
// attack: markers 1 to 5), placed as the set distribution places it (setChart.ts setTarget). With no
// set before it: none.
export function targetMarker(attack: Play, set: Play | null | undefined): Marker | null {
  if (!set) return null
  const k = setTarget(attack, set.playerKey, set)
  return k ? ((SET_TARGETS.indexOf(k) + 1) as Marker) : null
}
const TARGET_NAMES = (): Partial<Record<Marker, string>> => Object.fromEntries(SET_TARGETS.map((k, i) => [i + 1, setTargetName(k)]))

function sideoutMarks(refs: PlayRef[], by: SideoutMarks, look: PresetLookups): Marked {
  if (by === 'target') return marked(refs, r => targetMarker(r.play, look.setOf?.(r)), TARGET_NAMES())
  if (by === 'call') {
    const call = (r: PlayRef) => { const s = look.setOf?.(r); return s ? setterCall(s) || null : null }
    return rankedMarkers(refs, call, r => { const c = call(r)!, name = look.callName?.(r, c); return name ? `${c} ${name}` : c })
  }
  if (by === 'match') {
    // The plays are already in the match order picked, so the first seen is the first played.
    const ids = [...new Set(refs.map(r => r.matchId))].slice(0, MARKERS.length)
    const names: Partial<Record<Marker, string>> = {}
    ids.forEach((id, i) => { names[MARKERS[i]] = look.matchLabel?.(refs.find(r => r.matchId === id)!) ?? id })
    return marked(refs, r => { const i = ids.indexOf(r.matchId); return i < 0 ? null : MARKERS[i] }, names)
  }
  return marked(refs, r => receptionMarker(r.play), RECEPTION_NAMES())
}

// The starting lineup a team likely has, as markers in the order it serves: marker 1 the player who
// serves most in rotation 1 (the setter, in zone 1), then rotations 6, 5, 4, 3 and 2. A player is in
// one marker only (the first rotation they serve most in); each marker holds all that player's
// serves, and serves by anyone else stay unmarked. Marker names: the position, then the player.
export function lineupMarkers(refs: PlayRef[], roleOf: PresetLookups['roleOf']): Marked {
  const taken = new Map<string, Marker>()
  const names: Partial<Record<Marker, string>> = {}
  ROTATION_ORDER.forEach((rot, i) => {
    const top = byCount(refs.filter(r => rotationOf(r) === rot), personOf).find(p => !taken.has(p.key))
    if (!top) return
    taken.set(top.key, MARKERS[i])
    names[MARKERS[i]] = [roleOf(top.refs[0]), playerLabel(top.refs[0])].filter(Boolean).join(' ')
  })
  return marked(refs, r => taken.get(personOf(r)) ?? null, names)
}

const SKILL: Record<Exclude<PresetKind, 'sideout'>, string> = { serve: 'S', block: 'B', attack: 'A' }
const otherTeam = { our: 'opp', opp: 'our', all: 'all' } as const

// A block video by middle gathers the other team's attacks; the rest gather their own skill.
export function presetFilter(kind: PresetKind, how: PresetHow, team: 'all' | 'our' | 'opp'): PlayFilter {
  if (kind === 'sideout') {
    const all = REC_MARKS.every(m => how.sideoutRec.includes(m))
    return { ...sideOutFilter(team), recEffects: all ? [] : how.sideoutRec }
  }
  if (kind === 'block' && how.block === 'middle') return { ...EMPTY_FILTER, team: otherTeam[team], skills: ['A'] }
  return { ...EMPTY_FILTER, team, skills: [SKILL[kind]] }
}

export const presetName = (kind: PresetKind): string =>
  ({ sideout: t('サイドアウト'), serve: t('サーブ'), block: t('ブロック'), attack: t('アタック') })[kind]

// Whether a preset's layout needs players' positions.
export const usesRoles = (kind: PresetKind, how: PresetHow): boolean => (kind === 'block' && how.block === 'middle') || (kind === 'attack' && how.attack === 'position')

const ROLE_ORDER: PlayerRole[] = ['OH', 'OP', 'MB', 'S']

// The most common of a player's rotations, as its place in the order a team rotates.
function mainRotation(refs: PlayRef[]): number {
  const top = byCount(refs, rotationOf)[0]
  return top ? ROTATION_ORDER.indexOf(top.key) : ROTATION_ORDER.length
}

// The plays a preset gathers: from every play of the matches searched for a team, or narrowed
// from the search's results ('results').
// `dir`: only plays going that way on screen (filter.ts), which needs the match's court fitted.
export function presetRefs(kind: PresetKind, how: PresetHow, source: 'our' | 'opp' | 'results', scope: PlayRef[], results: PlayRef[], dir: 'all' | PlayDir = 'all'): PlayRef[] {
  if (kind === 'sideout' && !how.sideoutRec.length) return [] // no reception picked
  const f = { ...presetFilter(kind, how, source === 'results' ? 'all' : source), dir }
  return applyFilter(source === 'results' ? results : scope, f, scope)
}

// An attack code as a marker names it: the code, and its name from the DVW's table when there is one.
const comboLabel = (r: PlayRef): string => (r.comboName ? `${r.combo} ${r.comboName}` : r.combo ?? '')

// A preset video's scene titles, marker names and name are made in English whatever the interface's
// language is (they are what the video itself shows, its title cards too).
export const buildPreset = (kind: PresetKind, how: PresetHow, plays: PlayRef[], look: PresetLookups): { scenes: SceneSpec[]; skipped: number } =>
  inLang('en', () => buildPresetScenes(kind, how, plays, look))

function buildPresetScenes(kind: PresetKind, how: PresetHow, plays: PlayRef[], look: PresetLookups): { scenes: SceneSpec[]; skipped: number } {
  const refs = orderByMatch(plays, how.order, look.matchIndex)
  if (kind === 'sideout' && how.sideout === 'rotation') {
    const known = refs.filter(r => { const rot = rotationOf(r); return rot !== null && rot >= 1 && rot <= 6 })
    const scenes = ROTATION_ORDER.map(rot => ({ rot, refs: known.filter(r => rotationOf(r) === rot) })).filter(g => g.refs.length)
      .map(g => ({ title: t('ローテ {0}', g.rot), ...sideoutMarks(g.refs, how.sideoutMarks, look) }))
    return { scenes, skipped: refs.length - known.length }
  }
  if (kind === 'sideout' || (kind === 'block' && how.block === 'rotation')) {
    const { skipped, ...g } = byRotation(refs)
    return { scenes: g.items.length ? [{ title: t('ローテーション別'), ...g }] : [], skipped }
  }
  if (kind === 'block') {
    // An attack goes in the scene of each middle facing it (usually one).
    const byMiddle = new Map<string, { label: string; refs: PlayRef[] }>()
    const bySetter = how.blockMarks === 'setter'
    for (const r of refs) for (const m of bySetter && setterMarker(r) === null ? [] : look.middlesFacing(r)) {
      const g = byMiddle.get(m.key) ?? { label: m.label, refs: [] }
      g.refs.push(r)
      byMiddle.set(m.key, g)
    }
    const scenes = [...byMiddle.values()].sort((a, b) => b.refs.length - a.refs.length)
      .map(g => ({ title: g.label, ...(bySetter ? marked(g.refs, setterMarker, SETTER_NAMES()) : marked(g.refs, r => phaseMarker(r.play), PHASE_NAMES())) }))
    return { scenes, skipped: 0 }
  }
  const people = byCount(refs, personOf)
  if (kind === 'serve') {
    if (how.serve === 'lineup') return { scenes: refs.length ? [{ title: t('スタメン'), ...lineupMarkers(refs, look.roleOf) }] : [], skipped: 0 }
    const order = how.serve === 'count' ? people
      : how.serve === 'jersey' ? [...people].sort((a, b) => a.refs[0].play.jersey - b.refs[0].play.jersey)
      : [...people].sort((a, b) => mainRotation(a.refs) - mainRotation(b.refs))
    return { scenes: order.map(p => ({ title: playerLabel(p.refs[0]), ...serveMarks(p.refs, how.serveMarks) })), skipped: 0 }
  }
  if (how.attack === 'count') return { scenes: people.map(p => ({ title: playerLabel(p.refs[0]), ...marked(p.refs) })), skipped: 0 }
  if (how.attack === 'combo') return { scenes: people.map(p => ({ title: playerLabel(p.refs[0]), ...rankedMarkers(p.refs, r => r.combo, comboLabel) })), skipped: 0 }
  const byRole = new Map<PlayerRole | null, PlayRef[]>()
  for (const r of refs) {
    const role = look.roleOf(r) ?? null
    const k = role && ROLE_ORDER.includes(role) ? role : null
    byRole.set(k, [...(byRole.get(k) ?? []), r])
  }
  const scenes = [...ROLE_ORDER, null].filter(k => byRole.has(k)).map(k => ({ title: roleName(k), ...playerMarkers(byRole.get(k)!) }))
  return { scenes, skipped: 0 }
}

export type PresetSource = 'our' | 'opp' | 'results'
export const PRESET_KINDS: PresetKind[] = ['sideout', 'serve', 'block', 'attack']

// The choices each one-of setting has (side-out's receptions are picked as a set instead).
type OneOf = Exclude<keyof PresetHow, 'sideoutRec'>
export const HOW_OPTIONS = (): { [K in OneOf]: [PresetHow[K], string][] } => ({
  sideout: [['one', t('ローテをマーカーに')], ['rotation', t('ローテごとのシーン')]],
  sideoutMarks: [['reception', t('レセプション別')], ['target', t('ターゲットアタッカー別')], ['match', t('試合別')], ['call', t('セッターコール別')]],
  serve: [['rotation', t('ローテ順')], ['count', t('打数順')], ['jersey', t('背番号順')], ['lineup', t('スタメン')]],
  serveMarks: [['reception', t('レセプション評価別')], ['zone', t('ゾーン別')], ['time', t('時系列')]],
  block: [['middle', t('ミドル別')], ['rotation', t('ローテ別')]],
  blockMarks: [['phase', t('レセプション別')], ['setter', t('相手セッター位置別')]],
  attack: [['count', t('打数順')], ['position', t('ポジション別')], ['combo', t('アタックコード別')]],
  order: [['old', t('古い試合から')], ['new', t('新しい試合から')]],
})

// The receptions picked, as the video's name says them ("レセプション # +").
const recLabel = (marks: RecMark[]): string => `${t('レセプション')} ${REC_MARKS.filter(m => marks.includes(m)).join(' ')}`

// What a video was made from, kept on the video (Video.preset) so it can be made again, for
// example after matches are added.
export interface VideoPreset {
  kind: PresetKind
  how: PresetHow
  source: PresetSource
  dir: 'all' | PlayDir
  mode: ClipMode
}

// The video's name, and what goes before each scene's name so the scene list tells this video's
// scenes from others' ("HTH ブロック #15 …"); `team` is the project's target team code.
export const presetLabels = (p: VideoPreset, team: string): { name: string; prefix: string } => inLang('en', () => presetLabelsIn(p, team))

function presetLabelsIn(p: VideoPreset, team: string): { name: string; prefix: string } {
  const who = p.source === 'our' ? team || t('対象チーム') : p.source === 'opp' ? t('相手') : null
  const k = p.kind
  const how = k === 'sideout' ? t('ローテーション別') : (HOW_OPTIONS()[k] as [string, string][]).find(([v]) => v === p.how[k])?.[1] ?? ''
  const dir = p.dir === 'up' ? '↑' : p.dir === 'down' ? '↓' : ''
  const rec = p.kind === 'sideout' && p.how.sideoutRec.length < REC_MARKS.length ? recLabel(p.how.sideoutRec) : ''
  const marks = p.kind === 'serve' ? (p.how.serve === 'lineup' ? '' : HOW_OPTIONS().serveMarks.find(([v]) => v === p.how.serveMarks)?.[1] ?? '')
    : p.kind === 'sideout' && p.how.sideout === 'rotation' ? [HOW_OPTIONS().sideoutMarks.find(([v]) => v === p.how.sideoutMarks)?.[1], rec].filter(Boolean).join(' ')
    : p.kind === 'block' && p.how.block === 'middle' && p.how.blockMarks === 'setter' ? HOW_OPTIONS().blockMarks.find(([v]) => v === 'setter')?.[1] ?? ''
      : rec
  const name = [who, presetName(p.kind), how, marks, dir].filter(Boolean).join(' ')
  return { name, prefix: [who, presetName(p.kind)].filter(Boolean).join(' ') }
}

export function makePreset(p: VideoPreset, scope: PlayRef[], results: PlayRef[], look: PresetLookups): { scenes: SceneSpec[]; skipped: number } {
  return buildPreset(p.kind, p.how, presetRefs(p.kind, p.how, p.source, scope, results, p.dir), look)
}

// A video's preset read back from its file: null when it isn't one (or not one this version knows).
export function cleanPreset(v: unknown): VideoPreset | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Partial<VideoPreset>
  if (!PRESET_KINDS.includes(o.kind as PresetKind)) return null
  const how = { ...DEFAULT_HOW }
  const opts = HOW_OPTIONS()
  const saved = o.how as Record<string, unknown> | undefined
  for (const k of Object.keys(opts) as OneOf[]) {
    const x = saved?.[k]
    if ((opts[k] as [string, string][]).some(([val]) => val === x)) (how as Record<string, unknown>)[k] = x
  }
  // Made before receptions were picked (split inside by other ways then): every reception.
  if (Array.isArray(saved?.sideoutRec)) how.sideoutRec = REC_MARKS.filter(m => (saved.sideoutRec as unknown[]).includes(m))
  return {
    kind: o.kind as PresetKind, how,
    source: o.source === 'opp' || o.source === 'results' ? o.source : 'our',
    dir: o.dir === 'up' || o.dir === 'down' ? o.dir : 'all',
    mode: o.mode === 'toEnd' ? 'toEnd' : 'keyplay',
  }
}

// What the presets look up in the matches: who won a play's rally, a player's position (the
// project's, else the DVW roster's) and the other team's middle blockers in the front row.
// `matchIds`: the project's matches, oldest first.
export function presetLookups(dvws: Record<string, ParsedDVW>, roles: Record<string, PlayerRole> | undefined, matchIds?: string[]): PresetLookups {
  const role = (p: Player) => roles?.[p.key] ?? p.role
  const index = new Map(matchIds?.map((id, i) => [id, i]))
  return {
    ...(matchIds ? { matchIndex: (id: string) => index.get(id) ?? -1 } : {}),
    setOf: r => {
      const d = dvws[r.matchId]
      return d ? setBefore(d.plays, d.plays.includes(r.play) ? r.play : d.plays.find(p => p.id === r.play.id) ?? r.play) : null
    },
    matchLabel: r => {
      const d = dvws[r.matchId]
      if (!d) return r.matchId
      const other = d.teams[r.play.side === '*' ? 1 : 0]
      const date = d.date ? `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8, 10))}` : ''
      return [date, `vs ${other.code || other.name}`].filter(Boolean).join(' ')
    },
    callName: (r, c) => dvws[r.matchId]?.codeNames[c] ?? '',
    wonBy: r => (r.play.rallyId === null ? null : dvws[r.matchId]?.rallies[r.play.rallyId]?.wonBy ?? null),
    timeoutBy: r => (r.play.rallyId === null ? null : dvws[r.matchId]?.rallies[r.play.rallyId]?.timeout ?? null),
    roleOf: r => roles?.[r.personKey] ?? dvws[r.matchId]?.players[`${r.play.side}${r.play.jersey}`]?.role,
    middlesFacing: r => {
      const d = dvws[r.matchId], front = r.play.front
      if (!d || !front) return []
      return Object.values(d.players).filter(p => p.side !== r.play.side && front.includes(p.key) && role(p) === 'MB')
        .map(p => ({ key: p.key, label: `#${p.jersey} ${displayName(d.players, p.side, p.jersey)}` }))
    },
  }
}

// The scenes a preset makes: each with its title (the card itself follows the video's setting, so it can be turned off), its markers named, its clips in them, every
// clip played (scope 'all'). The name has the prefix so the scene list tells videos' scenes apart;
// the title card keeps the short title.
export const presetReels = (specs: SceneSpec[], prefix: string, mode: ClipMode): Reel[] => specs.map(g => {
  let r: Reel = { ...newReel(prefix ? `${prefix} ${g.title}` : g.title), scope: 'all', ...(prefix ? { cardTitle: g.title } : {}) }
  r = { ...r, markerNames: { ...r.markerNames, ...g.names }, ...(g.order ? { groupOrder: [...g.order] } : {}) }
  for (const m of [...(g.order ?? MARKERS), null]) {
    const items = g.items.filter(i => i.marker === m).map(i => ({ matchId: i.ref.matchId, play: i.ref.play }))
    if (items.length) r = addClips(r, items, m ?? 'none', mode).reel
  }
  return r
})

// A block video by middle goes by who is in the front row at each attack: the attacks from a DVW
// that doesn't record the lineups can't go in (counted, to say so).
export const lineupsMissing = (kind: PresetKind, how: PresetHow, refs: PlayRef[]): number =>
  kind === 'block' && how.block === 'middle' ? refs.filter(r => !r.play.front).length : 0

// The dialog's last choices, kept on this computer and read back with care (anything unknown: the default).
export interface PresetDialogState { kind: PresetKind; how: PresetHow; source: PresetSource; dir: 'all' | PlayDir; modes: Record<PresetKind, ClipMode> }
export function cleanDialogState(v: unknown, modes: Record<PresetKind, ClipMode>): PresetDialogState {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<PresetDialogState>
  const p = cleanPreset({ ...o, mode: 'keyplay' }) ?? { kind: 'sideout' as const, how: DEFAULT_HOW, source: 'our' as const, dir: 'all' as const }
  const m = { ...modes }
  for (const k of PRESET_KINDS) { const x = (o.modes as Record<string, unknown> | undefined)?.[k]; if (x === 'toEnd' || x === 'keyplay') m[k] = x }
  return { kind: p.kind, how: p.how, source: p.source, dir: p.dir, modes: m }
}
