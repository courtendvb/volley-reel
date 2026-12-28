// 分析 › 勝率の推移, the table under the lines: how much each of the team's players moved the chance of winning
// the rally, added up over the project's matches and given per set played. In points: 1 is a whole rally, from
// certainly lost to certainly won. The rally's chance and not the set's, as a close set's last touches weigh many
// times an early one's and would drown the rest.
// It says where a player earned points, not who is better: it grows with how often they touch the ball (over 79
// matches the two went together at 0.86 within a position, tosses aside), nearly everyone is above nought as a ball nobody dug is
// hardly charged, and a set counts only when it is missed. So the players go by position, with their touches,
// and are never ranked by it.
import { playerName, rallyFacts } from './analysis'
import type { Pin } from './analysisPick'
import { teamOdds, winLine, type ContactModel } from './winProb'
import { ROLES } from './roles'
import type { ReportMatch } from './report'
import type { PlayerRole } from './types'

// The columns: a skill each, sets and freeballs together, so that they add up to the total.
export const WIN_PARTS = ['S', 'R', 'A', 'B', 'D', 'EF'] as const
export type WinPart = (typeof WIN_PARTS)[number]
export interface WinPartTotal { points: number; n: number; pin: Pin } // n: the touches; pin: them, by match
export interface WinPlayer { key: string; name: string; role: PlayerRole | null; sets: number; all: WinPartTotal; parts: Record<WinPart, WinPartTotal> }

const zero = (): WinPartTotal => ({ points: 0, n: 0, pin: {} })

// roles: the project's positions set by hand, before the DVW's roster. Players with the most touches first.
export function winTotals(list: ReportMatch[], model: ContactModel, roles?: Record<string, PlayerRole>): WinPlayer[] {
  const players = new Map<string, WinPlayer>(), played = new Map<string, number>(), odds = teamOdds(list, model.serverWins)
  for (const m of list) {
    if (m.d.allHome) continue
    const sets = winLine(m, model, odds), on = new Map<string, Set<number>>() // the sets each player was in: touched the ball, or the roster says so
    const be = (key: string, set: number) => on.set(key, (on.get(key) ?? new Set()).add(set))
    // A set that didn't end the rally moves nothing, so the line has no point for it: still a touch.
    const seen = new Set(sets.flatMap(s => s.points.map(p => p.play)))
    const still = rallyFacts(m.d).flatMap(f => f.plays.filter(p => p.skill === 'E' && !seen.has(p)).map(play => ({ set: f.set, play, moved: 0 })))
    const touches = [...sets.flatMap(s => s.points.flatMap(({ play, moved }) => (play ? [{ set: s.set, play, moved }] : []))), ...still]
    for (const { set, play: p, moved } of touches) {
      if (p.side !== m.side) continue
      const who = m.d.players[`${p.side}${p.jersey}`]
      const x = players.get(p.playerKey) ?? { key: p.playerKey, name: playerName(m.d, p), role: roles?.[p.playerKey] ?? null, sets: 0, all: zero(), parts: Object.fromEntries(WIN_PARTS.map(k => [k, zero()])) as Record<WinPart, WinPartTotal> }
      x.role ??= who?.role ?? null
      players.set(p.playerKey, x)
      be(p.playerKey, set)
      for (const c of [x.all, x.parts[WIN_PARTS.find(k => k.includes(p.skill)) ?? 'EF']]) {
        c.points += moved; c.n++
        if (m.id) (c.pin[m.id] ??= []).push(p.id)
      }
    }
    for (const p of Object.values(m.d.players)) if (p.side === m.side) for (const s of sets) if ((p.sets?.[s.set - 1] ?? null) !== null) be(p.key, s.set)
    for (const [key, v] of on) played.set(key, (played.get(key) ?? 0) + v.size)
  }
  return [...players.values()].map(x => ({ ...x, sets: played.get(x.key)! })).sort((a, b) => b.all.n - a.all.n)
}

// The players by position, those without one last.
export const byPosition = (players: WinPlayer[]): { role: PlayerRole | null; players: WinPlayer[] }[] =>
  [...ROLES, null].map(role => ({ role, players: players.filter(x => x.role === role) })).filter(g => g.players.length)
