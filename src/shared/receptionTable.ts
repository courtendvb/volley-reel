// How each receiver of a team passed, by the kind of serve, and what their first attack did when they
// had received the serve and when someone else had. Pure: no files, no DOM.
import { serveTypeOf, type ServeType } from './serveScout'
import type { ParsedDVW, Play, PlayerRole } from './types'

export interface PassCount { n: number; good: number; bad: number } // good: # +; bad: / =
export interface FirstAttack { n: number; kill: number; lost: number } // lost: errors and blocked
// The evaluations of a reception, best first, and what each is worth when nothing else is set.
export const GRADES = ['#', '+', '!', '-', '/', '='] as const
export type Grade = typeof GRADES[number]
export const GRADE_POINTS: Record<Grade, number> = { '#': 4, '+': 3, '!': 2, '-': 1, '/': 0.5, '=': 0 }

export interface Receiver {
  key: string; jersey: number; name: string; role: PlayerRole | null
  n: number; by: Record<ServeType, PassCount>
  own: FirstAttack // their first attacks after their own reception
  other: FirstAttack // and after someone else's
  grades: Record<Grade, number> // their receptions by evaluation
  so: number // their receptions whose rally the team won
  fbso: number // their receptions whose first attack was a kill
}

export const attackRate = (a: FirstAttack) => (a.n ? (a.kill - a.lost) / a.n : 0)

const zeroAttack = (): FirstAttack => ({ n: 0, kill: 0, lost: 0 })
const zeroGrades = (): Record<Grade, number> => ({ '#': 0, '+': 0, '!': 0, '-': 0, '/': 0, '=': 0 })
// The average points of the receptions that carry an evaluation, or null with none.
export function receptionScore(r: Receiver, points: Partial<Record<Grade, number>> = {}): number | null {
  const n = GRADES.reduce((s, g) => s + r.grades[g], 0)
  return n ? GRADES.reduce((s, g) => s + r.grades[g] * (points[g] ?? GRADE_POINTS[g]), 0) / n : null
}

const zeroPass = (): PassCount => ({ n: 0, good: 0, bad: 0 })

export function receptionTable(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}): Receiver[] {
  const by = new Map<string, Receiver>()
  const first: { receiver: string; attacker: string; effect: string }[] = []
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    const roster = Object.values(d.players).filter(p => p.side === side)
    const wonBy = new Map(d.rallies.map(r => [`${r.setNum}:${r.id}`, r.wonBy]))
    const keyOf = (p: Play) => p.playerKey || roster.find(r => r.jersey === p.jersey)?.key || `${side}${p.jersey}`
    d.plays.forEach((p, k) => {
      if (p.skill !== 'R' || p.side !== side) return
      const key = keyOf(p), pl = roster.find(r => r.jersey === p.jersey)
      let r = by.get(key)
      if (!r) {
        r = { key, jersey: p.jersey, name: pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : '', role: null, n: 0, by: { float: zeroPass(), jump: zeroPass() }, own: zeroAttack(), other: zeroAttack(), grades: zeroGrades(), so: 0, fbso: 0 }
        by.set(key, r)
      }
      r.jersey = p.jersey
      r.role = roles[key] ?? pl?.role ?? r.role
      r.n++
      if ((GRADES as readonly string[]).includes(p.effect)) r.grades[p.effect as Grade]++
      if (wonBy.get(`${p.setNum}:${p.rallyId}`) === side) r.so++
      const type = serveTypeOf(p.code)
      if (type) {
        const c = r.by[type]
        c.n++
        if (p.effect === '#' || p.effect === '+') c.good++
        else if (p.effect === '/' || p.effect === '=') c.bad++
      }
      // The team's first attack of the rally: its contacts after this one, before the ball went over.
      for (let j = k + 1; j < d.plays.length; j++) {
        const q = d.plays[j]
        if (q.rallyId !== p.rallyId || q.setNum !== p.setNum || q.side !== side) break
        if (q.skill !== 'A') continue
        first.push({ receiver: key, attacker: keyOf(q), effect: q.effect })
        if (q.effect === '#') r.fbso++
        break
      }
    })
  }
  // Only those who receive are listed: their attacks, split by whether the reception was theirs.
  for (const { receiver, attacker, effect } of first) {
    const r = by.get(attacker)
    if (!r) continue
    const a = attacker === receiver ? r.own : r.other
    a.n++
    if (effect === '#') a.kill++
    else if (effect === '=' || effect === '/') a.lost++
  }
  return [...by.values()].sort((a, b) => b.n - a.n)
}
