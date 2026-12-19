// What each attacker of a team did: in all, after reception (the team's first attack of the rally)
// and in transition (every other attack), and after a good pass and a poor one. Pure: no files, no DOM.
import type { ParsedDVW, Play } from './types'

export interface Attacks { n: number; kill: number; error: number; blocked: number }
export interface Attacker {
  key: string; jersey: number; name: string
  all: Attacks
  rec: Attacks
  trans: Attacks
  good: Attacks // after a # or + pass
  poor: Attacks // after a ! - or / pass
}

export const killRate = (a: Attacks) => (a.n ? a.kill / a.n : 0)
export const efficiency = (a: Attacks) => (a.n ? (a.kill - a.error - a.blocked) / a.n : 0)

const zero = (): Attacks => ({ n: 0, kill: 0, error: 0, blocked: 0 })
function count(a: Attacks, effect: string) {
  a.n++
  if (effect === '#') a.kill++
  else if (effect === '=') a.error++
  else if (effect === '/') a.blocked++
}

export function attackTable(dvws: ParsedDVW[], code: string): Attacker[] {
  const by = new Map<string, Attacker>()
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    const roster = Object.values(d.players).filter(p => p.side === side)
    const keyOf = (p: Play) => p.playerKey || roster.find(r => r.jersey === p.jersey)?.key || `${side}${p.jersey}`
    // The attacks that are the first after a reception, with that pass's evaluation.
    const first = new Map<number, string>()
    d.plays.forEach((p, k) => {
      if (p.skill !== 'R' || p.side !== side) return
      for (let j = k + 1; j < d.plays.length; j++) {
        const q = d.plays[j]
        if (q.rallyId !== p.rallyId || q.setNum !== p.setNum || q.side !== side) break
        if (q.skill !== 'A') continue
        first.set(j, p.effect)
        break
      }
    })
    d.plays.forEach((p, k) => {
      if (p.skill !== 'A' || p.side !== side) return
      const key = keyOf(p), pl = roster.find(r => r.jersey === p.jersey)
      let a = by.get(key)
      if (!a) {
        a = { key, jersey: p.jersey, name: pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : '', all: zero(), rec: zero(), trans: zero(), good: zero(), poor: zero() }
        by.set(key, a)
      }
      a.jersey = p.jersey
      count(a.all, p.effect)
      const pass = first.get(k)
      count(pass === undefined ? a.trans : a.rec, p.effect)
      if (pass === '#' || pass === '+') count(a.good, p.effect)
      else if (pass === '!' || pass === '-' || pass === '/') count(a.poor, p.effect)
    })
  }
  return [...by.values()].sort((a, b) => b.all.n - a.all.n)
}
