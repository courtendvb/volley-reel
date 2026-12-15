// The figures under a scene or marker card's title: what the attacks, serves or receptions it
// introduces come from. They are counted over every such play of the player in the project's matches
// (or those of the card's clips alone), whatever the clips' evaluation: a scene of kills alone still
// shows the real Kill%.
// Pure, so it is unit-tested.
import type { Reel } from './reel'
import type { ParsedDVW, Play } from './types'
import type { PlanItem, Card } from './video'

export interface CardStatRow { label: string; value: string; count: string } // count '': none shown
export interface CardStats { head: string; rows: CardStatRow[] }
export type StatKind = 'A' | 'S' | 'R' // attack, serve, reception
export interface CountedStats extends CardStats { kind: StatKind }
// What Share counts of the team's attacks: all of the player's, or those of the card's attack code.
export type ShareBy = 'all' | 'combo'

// A card's figures as set in the card editor (Reel.cardStats / markerCardStats); a card without has none.
// edits: what was typed over the counted figures, by statKey ('head' = the line over them). A value
// typed empty leaves its row out. kind: for a card whose clips can't be counted, filled by hand.
// scope: 'clips' counts the matches of the card's clips alone; missing = the project's.
export interface CardStatsSet { scope?: 'clips'; shareBy?: 'combo'; kind?: StatKind; edits?: Record<string, { value?: string; count?: string }> }

// The rows of each kind, as they are named on the card.
const LABELS: Record<StatKind, string[]> = {
  A: ['ATTACKS', 'KILL%', 'ERR+BLO%', 'EFF%', 'POSITIVE%', 'SHARE'],
  S: ['SERVES', 'BP%', 'ACE', 'ERR%'],
  R: ['RECEPTIONS', '#+%', '#%', 'ERR%'],
}
export const statKey = (kind: StatKind, label: string): string => `${kind}:${label}`

export interface StatField extends CardStatRow { key: string; edited: boolean }
// Every row the editor offers, and the line over them: what was typed, else what was counted. Null
// when the clips can't be counted and no kind was picked to fill by hand.
export function statFields(set: CardStatsSet, counted: CountedStats | null): { kind: StatKind; head: StatField; rows: StatField[] } | null {
  const kind = counted?.kind ?? set.kind
  if (!kind) return null
  const field = (key: string, row: CardStatRow): StatField => {
    const e = set.edits?.[key]
    // A value typed over leaves the counted count out: it belongs to the other value.
    return { key, label: row.label, value: e?.value ?? row.value, count: e?.count ?? (e?.value === undefined ? row.count : ''), edited: !!e }
  }
  const rows = counted?.rows ?? LABELS[kind].map(label => ({ label, value: '', count: '' }))
  return { kind, head: field('head', { label: '', value: counted?.head ?? '', count: '' }), rows: rows.map(r => field(statKey(kind, r.label), r)) }
}

// What the card shows; null when nothing is left to show.
export function shownStats(set: CardStatsSet, counted: CountedStats | null): CardStats | null {
  const f = statFields(set, counted)
  if (!f) return null
  const rows = f.rows.filter(r => r.value.trim()).map(r => ({ label: r.label, value: r.value.trim(), count: r.count.trim() }))
  return rows.length ? { head: f.head.value.trim(), rows } : null
}

// The set with one field typed over (patch), or back to what is counted (null).
export function editStat(set: CardStatsSet, key: string, patch: { value?: string; count?: string } | null): CardStatsSet {
  const edits = { ...set.edits }
  if (patch) edits[key] = { ...edits[key], ...patch }
  else delete edits[key]
  return { ...set, edits: Object.keys(edits).length ? edits : undefined }
}

type ClipRef = { matchId: string; playId: number }

// The clips a scene or marker card introduces: the marker's, or all the scene plays.
export function cardClips(scene: Reel, marker: number | null): ClipRef[] {
  const ids = marker !== null
    ? scene.groups[marker as keyof Reel['groups']] ?? []
    : [...scene.groupOrder.filter(m => !scene.markerOff?.[m]).flatMap(m => scene.groups[m]), ...(scene.scope === 'all' ? scene.groups.none : [])]
  return ids.map(id => scene.clips[id]).filter(Boolean)
}

// The attack code of a play ("X5"), or ''.
const comboOf = (p: Play): string => {
  const c = p.code.slice(6, 8).toUpperCase()
  return /^[A-Z0-9]{2}$/.test(c) ? c : ''
}
const teamOf = (d: ParsedDVW, p: Play): string => d.teams[p.side === '*' ? 0 : 1].code.toUpperCase()
const only = (s: Set<string>): string | null => (s.size === 1 ? [...s][0] : null)

// Null when there is nothing one set of figures can be about: clips of different skills, of both
// teams, of a skill without figures, or of a match that is not loaded. Clips of several players of
// one team give the team's figures (without Share).
export function cardStats(clips: ClipRef[], dvws: Record<string, ParsedDVW>, shareBy: ShareBy = 'all', project: ParsedDVW[] = []): CountedStats | null {
  const own: { d: ParsedDVW; play: Play }[] = []
  for (const c of clips) {
    const d = dvws[c.matchId], play = d?.plays[c.playId]
    if (!d || !play) return null
    own.push({ d, play })
  }
  const skill = only(new Set(own.map(o => o.play.skill)))
  const team = only(new Set(own.map(o => teamOf(o.d, o.play))))
  if (!team || (skill !== 'A' && skill !== 'S' && skill !== 'R')) return null
  const player = only(new Set(own.map(o => o.play.playerKey)))
  const combo = skill === 'A' && shareBy === 'combo' ? only(new Set(own.map(o => comboOf(o.play)))) || null : null

  const matches = new Set([...clips.map(c => dvws[c.matchId]), ...project])
  const list: Play[] = []
  let teamTotal = 0, won = 0, played = 0 // played: the matches the player (or the team) is in
  for (const d of matches) {
    const winner = new Map(d.rallies.map(r => [r.id, r.wonBy]))
    if (d.plays.some(p => teamOf(d, p) === team && (!player || p.playerKey === player))) played++
    for (const p of d.plays) {
      if (p.skill !== skill || teamOf(d, p) !== team) continue
      teamTotal++
      if ((player && p.playerKey !== player) || (combo && comboOf(p) !== combo)) continue
      list.push(p)
      if (p.rallyId !== null && winner.get(p.rallyId) === p.side) won++
    }
  }
  const n = list.length
  if (!n) return null

  const of = (effects: string) => list.filter(p => effects.includes(p.effect)).length
  const pct = (a: number, b = n) => `${Math.round((a / b) * 100)}%`
  const share = (label: string, a: number): CardStatRow => ({ label, value: pct(a), count: String(a) })
  const total = (label: string): CardStatRow => ({ label, value: String(n), count: '' })
  // Like the other words burnt into the video, always English.
  const rows: CardStatRow[] = skill === 'A' ? [
    total('ATTACKS'), share('KILL%', of('#')), share('ERR+BLO%', of('=/')),
    { label: 'EFF%', value: pct(of('#') - of('=/')), count: '' }, share('POSITIVE%', of('+')),
    ...(player ? [{ label: 'SHARE', value: pct(n, teamTotal), count: `${n}/${teamTotal}` }] : []),
  ] : skill === 'S' ? [
    total('SERVES'), share('BP%', won), { label: 'ACE', value: String(of('#')), count: '' }, share('ERR%', of('=')),
  ] : [
    total('RECEPTIONS'), share('#+%', of('#+')), share('#%', of('#')), share('ERR%', of('=')),
  ]
  const head = `${played} ${played === 1 ? 'MATCH' : 'MATCHES'}${combo ? ` · ${combo}` : ''}`
  return { kind: skill, head, rows }
}

// The cards of a plan with their figures; statsFor gives a card's (null: none).
export function fillPlanStats(plan: PlanItem[], statsFor: (card: Card) => CardStats | null): PlanItem[] {
  return plan.map(it => {
    if (it.kind !== 'card' || it.card.slide || it.card.video) return it
    const stats = statsFor(it.card)
    return stats ? { ...it, card: { ...it.card, stats } } : it
  })
}
