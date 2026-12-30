import { applySelection, key, MEETING_SHARE, meetings, type Attack } from './attackSelection'
import type { PlayRef } from './filter'
import { matchAges } from './matchOrder'
import { MARKERS, newReel, type Marker, type Reel } from './reel'
import { playerLabel, ROTATION_ORDER } from './rotationSplit'
import { serveLine } from './serveScout'
import type { Match, ParsedDVW, PlayerRole } from './types'

export const MAX_CLIPS = 30 // the most one marker can be given, serves or attacks
export const MAX_ACES = 2
export const RESERVE_SERVES = 3
// What a serve loses for each match day older than the newest it is picked with (one grade is worth 1), and the
// most it can lose. The share of each course still comes first.
export const AGE_LOSS = .5
export const AGE_MOST = 3

export const serverKey = (r: PlayRef) => JSON.stringify([r.teamCode, r.personKey])
export const aceCount = (list: Attack[]) => list.filter(x => x.kill).length
export function serves(rows: PlayRef[], matches: Record<string, Match>): Attack[] {
  const ages = matchAges(rows, matches)
  const unique = new Map(rows.filter(r => r.play.skill === 'S' && r.play.effect !== '=').map(r => [key(r), r]))
  return [...unique.values()].sort((a, b) => (matches[b.matchId]?.date ?? '').localeCompare(matches[a.matchId]?.date ?? '') || b.play.id - a.play.id).map(r => {
    const l = serveLine(r.play)
    const x = l ? [9 * (1 - l.x), 9 + 9 * l.depth, 4 * (1 - l.from), 4 * (1 - l.fromDepth), 0] : null
    return { r, x, kill: r.play.effect === '#', dig: false, eff: 0, age: ages[r.matchId] }
  })
}

const type = (p: Attack) => p.r.tempo ?? p.r.play.code[4]
function frequencies(pool: Attack[]) {
  const counts = new Map<string, number>()
  for (const p of pool) counts.set(type(p), (counts.get(type(p)) ?? 0) + 1)
  return counts
}
export function serveLimit(pool: Attack[]) {
  const frequent = [...frequencies(pool).values()].filter(n => n >= Math.max(2, pool.length * .15))
  return Math.min(7, Math.max(5, 4 + frequent.length))
}
function column(u: number | undefined, z: number | null) {
  if (u !== undefined) return Math.max(0, Math.min(2, Math.floor(3 * u)))
  return !z ? 3 : [4, 7, 5].includes(z) ? 0 : [3, 8, 6].includes(z) ? 1 : 2
}
function route({ r: { play: p } }: Attack) {
  return column(p.startClick?.u, p.startZone) * 4 + column(p.endClick ? 1 - p.endClick.u : undefined, p.endZone)
}

// The most serves a pick can hold: every one but the aces over their cap.
export const mostServes = (pool: Attack[]) => pool.length - Math.max(0, aceCount(pool) - MAX_ACES)

// Largest remainders preserve the observed start/end column pairs. Replacements
// for surplus aces use the same route first, then any remaining legal route.
export function pickServes(pool: Attack[], limit: number, pins: Attack[], far: boolean, own = '', matches: Record<string, Match> = {}, share = MEETING_SHARE) {
  const size = Math.min(limit, mostServes(pool))
  const chosen: Attack[] = []
  const groups = new Map<number, Attack[]>()
  const types = frequencies(pool), used = new Map<string, number>()
  const index = new Map(pool.map((p, i) => [p, i]))
  for (const p of pool) {
    const k = route(p)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(p)
  }
  function add(p: Attack) {
    chosen.push(p)
    used.set(type(p), (used.get(type(p)) ?? 0) + 1)
  }
  for (const p of new Set(pins)) if (index.has(p) && chosen.length < size && (!p.kill || aceCount(chosen) < MAX_ACES)) add(p)
  const quotas = [...groups.values()].map(rows => {
    const share = size * rows.length / pool.length
    return { rows, count: Math.floor(share), fraction: share % 1 }
  }).sort((a, b) => b.fraction - a.fraction || b.rows.length - a.rows.length)
  for (const q of quotas.slice(0, size - quotas.reduce((s, g) => s + g.count, 0))) q.count++
  quotas.sort((a, b) => b.rows.length - a.rows.length)
  const score = (p: Attack) => {
    const direction = far && p.r.dir ? (p.r.dir === 'down' ? 2 : -2) : 0
    const mix = Math.min(2, types.get(type(p))! * size / pool.length - (used.get(type(p)) ?? 0))
    return (p.kill ? 5 : '-!+/'.indexOf(p.r.play.effect)) + direction + mix - Math.min(AGE_MOST, AGE_LOSS * p.age) - .2 * index.get(p)! / pool.length
  }
  const meeting = meetings(pool, own, matches, size, share)
  while (chosen.length < size) {
    const kept = chosen.filter(p => meeting.plays.has(p)).length < meeting.count && [...meeting.plays].some(p => !chosen.includes(p))
    let best: Attack | undefined, priority = -Infinity
    for (const q of quotas) {
      const need = q.count - chosen.filter(p => route(p) === route(q.rows[0])).length
      for (const p of q.rows) {
        if (chosen.includes(p) || (kept && !meeting.plays.has(p))) continue
        const value = need * 50 + score(p)
        if (value > priority) { best = p; priority = value }
      }
    }
    if (!best) break
    add(best)
  }
  while (aceCount(chosen) > MAX_ACES) {
    const tight = chosen.filter(p => meeting.plays.has(p)).length <= meeting.count // none of the direct meetings' to spare
    let change: { i: number, p: Attack, value: number } | undefined
    chosen.forEach((old, i) => {
      if (!old.kill || pins.includes(old)) return
      for (const p of pool) {
        if (p.kill || chosen.includes(p)) continue
        const value = (tight && meeting.plays.has(old) && !meeting.plays.has(p) ? -200 : 0) + (route(p) === route(old) ? 100 : 0) + (type(p) === type(old) ? 10 : 0) + score(p) - score(old)
        if (!change || value > change.value) change = { i, p, value }
      }
    })
    if (!change) break
    chosen[change.i] = change.p
  }
  const mixed: Attack[] = []
  while (chosen.length) {
    const last = mixed.at(-1)
    const freq = (q: Attack) => chosen.filter(p => route(p) === route(q)).length
    chosen.sort((a, b) => freq(b) - freq(a))
    const i = chosen.findIndex(q => !last || route(q) !== route(last))
    mixed.push(...chosen.splice(Math.max(0, i), 1))
  }
  return mixed
}

export interface Server {
  id: string
  name: string
  role?: PlayerRole
  rallies: number
  rows: PlayRef[]
  rot: number[]
  pool: Attack[]
}
export function servers(rows: PlayRef[], dvws: Record<string, ParsedDVW>, matches: Record<string, Match>, role: (r: PlayRef) => PlayerRole | undefined) {
  const list = new Map<string, Server>(), sides = new Map<string, PlayRef>()
  for (const r of rows) {
    if (r.play.skill !== 'S') continue
    const id = serverKey(r)
    sides.set(r.matchId + '|' + r.play.side, r)
    if (!list.has(id)) list.set(id, { id, name: playerLabel(r), role: role(r), rallies: 0, rows: [], rot: Array(7).fill(0), pool: [] })
    const s = list.get(id)!
    s.role ??= role(r)
    s.rows.push(r)
    const rot = r.play.side === '*' ? r.play.homeRot : r.play.awayRot
    if (rot) s.rot[rot]++
  }
  for (const { matchId, play, teamCode } of sides.values()) {
    const d = dvws[matchId]
    if (!d) continue
    for (const rally of d.rallies) {
      const jerseys = play.side === '*' ? rally.court?.home : rally.court?.away
      for (const j of new Set(jerseys)) {
        const id = d.players[play.side + j]?.key ?? play.side + j
        const s = list.get(JSON.stringify([teamCode, id]))
        if (s) s.rallies++
      }
    }
  }
  for (const s of list.values()) s.pool = serves(s.rows, matches)
  return [...list.values()].sort((a, b) => b.rows.length - a.rows.length)
}

export const rotation = ROTATION_ORDER as Marker[]
// A six-bit assignment keeps each player and rotation unique, even with missing roles.
export function lineup(players: Server[]) {
  const eligible = players.filter(s => s.pool.length).sort((a, b) => b.rallies - a.rallies)
  const ranked = eligible.filter(s => s.rallies)
  const preferred = new Set(['S', 'OH', 'MB', 'OP'].flatMap(role => ranked.filter(s => s.role === role).slice(0, role === 'OH' || role === 'MB' ? 2 : 1)))
  const bonus = 1 + eligible.reduce((n, s) => n + s.rows.length, 0)
  const states = new Map<number, { score: number, rallies: number, slots: (Server | undefined)[] }>([[0, { score: 0, rallies: 0, slots: Array(6).fill(undefined) }]])
  for (const s of eligible) for (const [mask, state] of [...states]) for (const [i, r] of rotation.entries()) {
    if (mask & (1 << i)) continue
    const next = mask | (1 << i), score = state.score + s.rot[r] + (preferred.has(s) ? bonus : 0) + 1
    const existing = states.get(next), rallies = state.rallies + s.rallies
    if (!existing || score > existing.score || (score === existing.score && rallies > existing.rallies)) {
      const slots = state.slots.slice()
      slots[i] = s
      states.set(next, { score, rallies, slots })
    }
  }
  return [...states.values()].sort((a, b) => b.score - a.score)[0].slots
}
// count: how many serves of a player, when set by hand.
export function serveScenes(main: (Server | undefined)[], reserves: Server[], far: boolean, count: Record<string, number> = {}, own = '', matches: Record<string, Match> = {}, share = MEETING_SHARE) {
  const scenes: Reel[] = []
  function create(name: string, list: (Server | undefined)[], order: Marker[], reserve: boolean) {
    let reel = newReel(name)
    reel.groupOrder = order.slice()
    list.forEach((s, i) => {
      if (!s?.pool.length) return
      const m = order[i], limit = count[s.id] ?? (reserve ? RESERVE_SERVES : serveLimit(s.pool))
      reel.markerNames[m] = (reserve ? '' : 'S' + m + '  ') + s.name
      reel = applySelection(reel, m, s.pool, pickServes(s.pool, limit, [], far, own, matches, share), { limit, own, far, share }, [], false)
    })
    if (Object.keys(reel.clips).length) scenes.push(reel)
  }
  create('Starting Lineup', main, rotation, false)
  for (let i = 0; i < reserves.length; i += 6) create('Substitutes' + (i ? ' ' + (i / 6 + 1) : ''), reserves.slice(i, i + 6), MARKERS, true)
  return scenes
}
