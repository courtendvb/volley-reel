// The share of each kind of attack or serve a player hits, beside the caption, with the kind of the
// play on screen marked: "H 70% · P 20% · T 10%", "SPIN 60% · FLOAT 40%". Which codes go under which
// label is each computer's own setting.
import type { ParsedDVW, Play } from './types'
import { matchesOfPlayer } from './playerMatches'

// label: what is shown. codes: the codes counted under it, apart by spaces or commas.
export interface TypeRow { label: string; codes: string }
// Which part of an attack's code is read: how it was hit, its type (tempo), or its combination.
export type AttackBy = 'hit' | 'type' | 'combo'
export interface TypeRules { attackBy: AttackBy; attack: TypeRow[]; serve: TypeRow[] }

export const DEFAULT_TYPE_RULES: TypeRules = {
  attackBy: 'hit',
  attack: [{ label: 'H', codes: 'H' }, { label: 'P', codes: 'P' }, { label: 'T', codes: 'T' }],
  serve: [{ label: 'SPIN', codes: 'SQ' }, { label: 'FLOAT', codes: 'SM' }],
}
export const TYPE_ROWS_MAX = 6

export function cleanTypeRules(x: unknown): TypeRules {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<TypeRules>
  const rows = (v: unknown, usual: TypeRow[]): TypeRow[] => (Array.isArray(v)
    ? v.filter((r): r is TypeRow => typeof r?.label === 'string' && typeof r?.codes === 'string').slice(0, TYPE_ROWS_MAX).map(r => ({ label: r.label, codes: r.codes }))
    : usual)
  return {
    attackBy: o.attackBy === 'type' || o.attackBy === 'combo' ? o.attackBy : 'hit',
    attack: rows(o.attack, DEFAULT_TYPE_RULES.attack),
    serve: rows(o.serve, DEFAULT_TYPE_RULES.serve),
  }
}

export interface TypeShare { label: string; value: string; count: string; on: boolean } // on: the play's own

// The code of the play that the rows are matched against; '' when the scout left it out.
function playCode(p: Play, by: AttackBy): string {
  const at = p.skill === 'S' || by === 'type' ? p.code.charAt(4) : by === 'hit' ? p.code.charAt(12) : p.code.slice(6, 8)
  return at.replace(/~/g, '').toUpperCase()
}

// The row a play falls under: its code, bare or with the skill before it (Q or SQ); -1: none.
function rowOf(rows: TypeRow[], p: Play, by: AttackBy): number {
  const code = playCode(p, by)
  if (!code) return -1
  return rows.findIndex(r => r.codes.toUpperCase().split(/[\s,、]+/).some(c => c === code || c === p.skill + code))
}

// The shares of the play's player over the play's match and every match in `over`, among the plays the
// rows cover. How an attack was hit (H, P, T) is shared among the player's attacks of the play's own
// type (tempo): a quick against the other quicks, a high ball against the other high balls. Null for
// skills other than serve and attack, or when none of the plays counted has a listed code. A row
// without a label is left out.
export function typeShares(dvw: ParsedDVW, play: Play, rules: TypeRules, over?: ParsedDVW[]): TypeShare[] | null {
  if (play.skill !== 'S' && play.skill !== 'A') return null
  const rows = (play.skill === 'S' ? rules.serve : rules.attack).filter(r => r.label.trim() && r.codes.trim())
  const by = rules.attackBy
  const tempo = play.skill === 'A' && by === 'hit' ? playCode(play, 'type') : null // null: every play counts
  const n = rows.map(() => 0)
  for (const m of matchesOfPlayer(dvw, play, over)) for (const p of m.dvw.plays) {
    if (p.skill !== play.skill || p.side !== m.side || !m.is(p)) continue
    if (tempo !== null && playCode(p, 'type') !== tempo) continue
    const i = rowOf(rows, p, by)
    if (i >= 0) n[i]++
  }
  const total = n.reduce((a, b) => a + b, 0)
  if (!total) return null
  const own = rowOf(rows, play, by)
  return rows.map((r, i) => ({ label: r.label.trim(), value: `${Math.round((n[i] / total) * 100)}%`, count: `${n[i]}/${total}`, on: i === own }))
}
