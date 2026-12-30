// セット配分, a report of the 分析 window: every set of the team that led to an attack and its setters'
// dumps, with where the set was given from (the scout's click, or without one the zone in the code);
// tables by where the sets went (of the ones picked on the court), by hitter, and by the pass.
// Pure: SetDistView.tsx draws it.
import type { ReportMatch } from './report'
import type { ClickPoint, Play, Player, PlayerRole } from './types'
import type { Pin } from './analysisPick'
import { attackOfContact, setPlayKept, setTarget, setterCall, type SetFilter } from './setChart'
import { SET_PLACES, type SetPlace } from './setterBoard'

// A place on the team's half: x across (0 the left sideline, 1 the right, facing the net), y from the
// net (0) to the end line (1).
export interface Spot { x: number; y: number }
// Who was on the court for a set, by their position: ours in the front row (the OH hits from Z4, the MB
// from Z3, the setter or opposite from Z2) and in the back row, and the other team's front row. The
// lineups don't have liberos, and a player with no position known is in none of these.
export const SLOTS = ['fOH', 'fMB', 'fS', 'bOH', 'bS', 'oOH', 'oMB', 'oS'] as const
export type Slot = (typeof SLOTS)[number]
export interface OnCourt { key: string; name: string; team: string } // team: its code
export interface SetRow {
  matchId: string
  setterKey: string; setter: string // '#4 Name'
  hitterKey: string; hitter: string
  set: Play; attack: Play // a dump: the same play
  place: SetPlace
  rot: number | null // the setter's zone, 1–6
  points: number; diff: number // the team's points before the rally, and how far ahead (under 0: behind)
  on: Partial<Record<Slot, OnCourt[]>>
  at: Spot | null // where the set was given from; null: the scout didn't click it
  rec: Spot | null // where the reception the set came from was taken (reception phase only)
  atZone: number | null; recZone: number | null // the same two as zones 1–9: as coded, else from the click
}

// The scout's click (u across as seen from behind the end line, v from the end line to the net at 0.5).
export const spotOf = (c: ClickPoint | null | undefined): Spot | null =>
  c && c.v >= -0.1 && c.v <= 0.6 ? { x: c.u, y: (0.5 - c.v) * 2 } : null

// The nine zones of the half, as rows from the net and left to right.
export const ZONES = [[4, 3, 2], [7, 8, 9], [5, 6, 1]]
const third = (n: number) => Math.min(2, Math.max(0, Math.floor(n * 3)))
export const zoneOfSpot = (s: Spot): number => ZONES[third(s.y)][third(s.x)]
export function zoneCentre(zone: number): Spot | null {
  const row = ZONES.findIndex(r => r.includes(zone))
  return row < 0 ? null : { x: (ZONES[row].indexOf(zone) + 0.5) / 3, y: (row + 0.5) / 3 }
}
const zoneFrom = (coded: number | null | undefined, spot: Spot | null) => (coded && zoneCentre(coded) ? coded : spot ? zoneOfSpot(spot) : null)

// Every row of the team over the matches. A setter's own attack counts (a dump) for the players who
// play setter: by position (roles: set by hand, by player key), or with none known, whoever set most.
export function setRows(list: ReportMatch[], roles: Record<string, PlayerRole> = {}): SetRow[] {
  const out: SetRow[] = []
  for (const m of list) {
    const { plays } = m.d
    const roster = Object.values(m.d.players).filter(p => p.side === m.side)
    const nameOf = (p: Play) => {
      const pl = roster.find(r => r.jersey === p.jersey)
      return `#${p.jersey} ${pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : ''}`.trim()
    }
    const count = new Map<string, number>()
    for (const p of plays) if (p.side === m.side && p.skill === 'E') count.set(p.playerKey, (count.get(p.playerKey) ?? 0) + 1)
    const byRole = roster.filter(p => (roles[p.key] ?? p.role) === 'S').map(p => p.key)
    const most = [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
    const setters = new Set(byRole.length ? byRole : most ? [most] : [])
    const everyone = new Map(Object.values(m.d.players).map(p => [p.key, p]))
    const groupOf = (p: Player) => { const r = roles[p.key] ?? p.role; return r === 'OH' || r === 'MB' ? r : r === 'S' || r === 'OP' ? 'S' : null }
    const onCourt = (p: Play) => {
      const on: SetRow['on'] = {}
      for (const [row, keys] of [['f', p.front], ['b', p.back]] as const) for (const key of keys ?? []) {
        const pl = everyone.get(key)
        const group = pl && groupOf(pl)
        if (!pl || !group) continue
        const ours = pl.side === m.side
        if (!ours && row === 'b') continue
        const slot = `${ours ? row : 'o'}${group}` as Slot
        if (!SLOTS.includes(slot)) continue
        const name = `#${pl.jersey} ${[pl.firstName, pl.lastName].filter(Boolean).join(' ')}`.trim()
        ;(on[slot] ??= []).push({ key, name, team: m.d.teams?.[pl.side === '*' ? 0 : 1]?.code ?? '' })
      }
      return on
    }
    plays.forEach((p, i) => {
      if (p.side !== m.side || (p.skill !== 'E' && !(p.skill === 'A' && setters.has(p.playerKey)))) return
      const attack = attackOfContact(plays, i)
      const place = attack && setTarget(attack, p.playerKey, p)
      if (!attack || !place) return
      let rec: Play | undefined
      if (p.phase === 'r') for (let k = i - 1; !rec && k >= 0 && plays[k].rallyId === p.rallyId; k--) if (plays[k].skill === 'R' && plays[k].side === m.side) rec = plays[k]
      const own = p.side === '*' ? p.score.home : p.score.away, their = p.side === '*' ? p.score.away : p.score.home
      const at = spotOf(p.skill === 'E' ? p.startClick : p.startClick ?? p.endClick)
      const recAt = spotOf(rec?.endClick) // where the serve came down (dvw.ts gives it to the reception)
      out.push({
        rot: (p.side === '*' ? p.homeRot : p.awayRot) ?? null, points: own, diff: own - their, on: onCourt(p),
        matchId: m.id ?? '', setterKey: p.playerKey, setter: nameOf(p), hitterKey: attack.playerKey, hitter: nameOf(attack),
        set: p, attack, place, at, rec: recAt,
        atZone: zoneFrom(p.skill === 'E' ? p.endZone : p.startZone, at), // a set's coded zone is where it was given from
        recZone: zoneFrom(rec?.endZone, recAt),
      })
    })
  }
  return out
}

// What the rows are kept to: a setter, matches, set numbers, and the set chart's own filter (rotations,
// phase, reception, setter calls), the score (points and difference, both ends included) and who was on
// the court (player keys). Missing or empty: all.
export interface SetCond {
  setter?: string; matches?: string[]; sets?: number[]; filter?: SetFilter
  points?: [number, number] | null; diff?: [number, number] | null; who?: Partial<Record<Slot, string>>
}
const within = (n: number, range: [number, number] | null | undefined) => !range || (n >= range[0] && n <= range[1])
export function keptRows(rows: SetRow[], list: ReportMatch[], { setter, matches, sets, filter = {}, points, diff, who = {} }: SetCond): SetRow[] {
  const plays = new Map(list.map(m => [m.id ?? '', m.d.plays]))
  return rows.filter(r => (!setter || r.setterKey === setter) && (!matches?.length || matches.includes(r.matchId))
    && (!sets?.length || sets.includes(r.set.setNum)) && setPlayKept(r.set, plays.get(r.matchId) ?? [], filter)
    && within(r.points, points) && within(r.diff, diff)
    && SLOTS.every(s => !who[s] || !!r.on[s]?.some(p => p.key === who[s])))
}

// The players the rows had in each position, the most sets first; a name carries its team's code when
// the position has players of several teams (the other team's, over several matches).
export function playersOn(rows: SetRow[]): Record<Slot, { key: string; name: string }[]> {
  return Object.fromEntries(SLOTS.map(s => {
    const seen = new Map<string, { player: OnCourt; n: number }>()
    for (const r of rows) for (const p of r.on[s] ?? []) seen.set(p.key, { player: p, n: (seen.get(p.key)?.n ?? 0) + 1 })
    const several = new Set([...seen.values()].map(x => x.player.team)).size > 1
    return [s, [...seen.values()].sort((a, b) => b.n - a.n).map(({ player: p }) => ({ key: p.key, name: several ? `${p.name}（${p.team}）` : p.name }))]
  })) as Record<Slot, { key: string; name: string }[]>
}

// What a court shows: where the set was given from (at) or where its reception was taken (rec).
export type CourtOf = 'at' | 'rec'
export const zoneOf = (r: SetRow, of: CourtOf) => (of === 'at' ? r.atZone : r.recZone)

// Whether a court goes by zones rather than dots: fewer than half of its places were clicked.
export function byZones(rows: SetRow[], of: CourtOf): boolean {
  const all = of === 'at' ? rows : rows.filter(r => r.set.phase === 'r')
  return all.filter(r => r[of]).length * 2 < all.length
}

// The zone a set was hit from: where it went. A dump went nowhere.
export const toZone = (r: SetRow): number | null => (r.place === 'dump' ? null : r.attack.startZone ?? null)

// Whether a share of these rows is notably over (1) or under (-1) the usual one: two standard errors away,
// so that a handful of sets says nothing.
export const MIN_COMPARED = 10
export function standsOut(n: number, of: number, usual: number): 1 | -1 | 0 {
  if (of < MIN_COMPARED) return 0
  const diff = n / of - usual, error = Math.sqrt((usual * (1 - usual)) / of)
  return Math.abs(diff) <= 2 * error ? 0 : diff > 0 ? 1 : -1
}

// What is picked on a court: a box dragged on the dots, or zones clicked.
export type Area = { box: [Spot, Spot] } | { zones: number[] }
export const inArea = (rows: SetRow[], area: Area, of: CourtOf): SetRow[] =>
  'box' in area ? inBox(rows, area.box[0], area.box[1], of) : rows.filter(r => area.zones.includes(zoneOf(r, of) ?? 0))

// The rows inside a box dragged on a court (the corners in either order). A row with a zone and no click
// counts as at the middle of its zone.
export function inBox(rows: SetRow[], a: Spot, b: Spot, of: CourtOf = 'at'): SetRow[] {
  const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)], [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)]
  return rows.filter(r => { const s = r[of] ?? zoneCentre(zoneOf(r, of) ?? 0); return !!s && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1 })
}

export const playsOf = (rows: SetRow[]): Pin => {
  const out: Pin = {}
  for (const r of rows) if (r.matchId) (out[r.matchId] ??= []).push(...(r.set === r.attack ? [r.attack.id] : [r.set.id, r.attack.id]))
  return out
}

// Kills, the hitter's errors, blocked, attempts.
export interface Tally { k: SetRow[]; e: SetRow[]; b: SetRow[]; all: SetRow[] }
export const tally = (rows: SetRow[]): Tally => ({
  k: rows.filter(r => r.attack.effect === '#'), e: rows.filter(r => r.attack.effect === '='), b: rows.filter(r => r.attack.effect === '/'), all: rows,
})
export const efficiencyOf = (t: Tally): number | null => (t.all.length ? (t.k.length - t.e.length - t.b.length) / t.all.length : null)

// By where the sets went; only the places that got any.
export const byPlace = (rows: SetRow[]): { place: SetPlace; tally: Tally }[] =>
  SET_PLACES.map(place => ({ place, tally: tally(rows.filter(r => r.place === place)) })).filter(x => x.tally.all.length)
// By where the sets went and who hit them, the most sets first within a place.
export function byHitter(rows: SetRow[]): { place: SetPlace; key: string; hitter: string; tally: Tally }[] {
  return byPlace(rows).flatMap(({ place, tally: t }) =>
    [...new Set(t.all.map(r => r.hitterKey))]
      .map(key => { const of = t.all.filter(r => r.hitterKey === key); return { place, key, hitter: of[0].hitter, tally: tally(of) } })
      .sort((a, b) => b.tally.all.length - a.tally.all.length))
}

// By the setter's call, the most called first; the sets with none (and the dumps) last, as ''.
export function byCall(rows: SetRow[]): { call: string; rows: SetRow[] }[] {
  const by = new Map<string, SetRow[]>()
  for (const r of rows) { const c = r.set === r.attack ? '' : setterCall(r.set); by.set(c, [...(by.get(c) ?? []), r]) }
  return [...by].map(([call, of]) => ({ call, rows: of })).sort((a, b) => +!a.call - +!b.call || b.rows.length - a.rows.length)
}

// The distribution after each pass (#, +, and ! as the middling one), whatever is picked on the court.
export const PASS_GRADES = [{ id: '#', label: '# pass' }, { id: '+', label: '+ pass' }, { id: '!', label: 'M.pass' }] as const
export function byPass(rows: SetRow[]) {
  return PASS_GRADES.map(g => {
    const all = rows.filter(r => r.set.phase === 'r' && r.set.recEffect === g.id)
    return { ...g, all, places: Object.fromEntries(SET_PLACES.map(p => [p, all.filter(r => r.place === p)])) as Record<SetPlace, SetRow[]> }
  })
}
