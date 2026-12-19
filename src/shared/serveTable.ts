// What each server of a team did: how many were spin serves, aces, errors, the rallies the team then
// won and how often the other team still passed well. Pure: no files, no DOM.
import { serveTypeOf } from './serveScout'
import type { ParsedDVW, Play } from './types'

export interface Serves {
  n: number
  ace: number // #
  half: number // /
  error: number // =
  won: number // rallies the serving team won
  received: number // serves the other team received
  good: number // of those, with a # or + pass
}
export interface Server {
  key: string; jersey: number; name: string
  all: Serves
  spin: number // of them, spin serves
  turns: number // times they went back to serve: a turn lasts while the rallies are won
}

export const serveEfficiency = (s: Serves) => (s.n ? (s.ace - s.error) / s.n : 0)

const zero = (): Serves => ({ n: 0, ace: 0, half: 0, error: 0, won: 0, received: 0, good: 0 })

export function serveTable(dvws: ParsedDVW[], code: string): Server[] {
  const by = new Map<string, Server>()
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    const roster = Object.values(d.players).filter(p => p.side === side)
    const keyOf = (p: Play) => p.playerKey || roster.find(r => r.jersey === p.jersey)?.key || `${side}${p.jersey}`
    const wonBy = new Map(d.rallies.map(r => [`${r.setNum}:${r.id}`, r.wonBy]))
    let going = '' // the set and server whose turn the last rally left open
    d.plays.forEach((p, k) => {
      if (p.skill !== 'S' || p.side !== side) return
      const key = keyOf(p), pl = roster.find(r => r.jersey === p.jersey)
      let s = by.get(key)
      if (!s) {
        s = { key, jersey: p.jersey, name: pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : '', all: zero(), spin: 0, turns: 0 }
        by.set(key, s)
      }
      s.jersey = p.jersey
      // The other team's pass of this serve: the first reception of the rally after it.
      let pass: string | undefined
      for (let j = k + 1; j < d.plays.length; j++) {
        const q = d.plays[j]
        if (q.rallyId !== p.rallyId || q.setNum !== p.setNum) break
        if (q.skill !== 'R' || q.side === side) continue
        pass = q.effect
        break
      }
      const won = wonBy.get(`${p.setNum}:${p.rallyId}`) === side
      if (serveTypeOf(p.code) === 'jump') s.spin++
      const turn = `${p.setNum}:${key}`
      if (going !== turn) s.turns++
      going = won ? turn : ''
      const c = s.all
      c.n++
      if (p.effect === '#') c.ace++
      else if (p.effect === '/') c.half++
      else if (p.effect === '=') c.error++
      if (won) c.won++
      if (pass !== undefined && p.effect !== '=') {
        c.received++
        if (pass === '#' || pass === '+') c.good++
      }
    })
  }
  return [...by.values()].sort((a, b) => b.all.n - a.all.n)
}
