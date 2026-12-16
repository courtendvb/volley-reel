// Attack code tables: how this computer names the attack combinations and setter calls of the scout
// files it reads. Teams code differently, and name the same code differently from file to file, so the
// user keeps named tables (a season's, say) and each project picks one. A table starts from a .dvw or
// .vsm file's own table and is edited by hand. Pure: no files, no DOM.

import { cleanSeasonHeights, type StrikeHeights } from './court'
import { cleanTypeRules, type TypeRules } from './typeShare'
import { cleanSeasonColors, isColor, type SeasonColors } from './seasonColors'

export interface AttackCodeRow {
  code: string // the code's columns 7–8 (PA)
  name: string // how it is shown; empty: the scout file's own name
  ballType: string // Q, M, H, T, U, N or O, as the files write it
  target: string // the attacker aimed at: F, C, B, P or S
  zone: string // where it is hit from, 1–9
  sub: string // A–D
  color?: string // #RRGGBB: its cones on the rotation sheet and slide; missing: the place's colour
}
export interface SetterCallRow { code: string; name: string; area: string } // area: where it is set from, "3B" (several with commas)
export interface CodeRows { attacks: AttackCodeRow[]; calls: SetterCallRow[] }
export interface CodeTable extends CodeRows { id: string; name: string; colors?: SeasonColors; typeRules?: TypeRules; heights?: StrikeHeights }

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '')
const obj = (v: unknown) => (v && typeof v === 'object' ? v as Record<string, unknown> : {})
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : [])

const attackRow = (r: Record<string, unknown>): AttackCodeRow => ({ code: str(r.code), name: str(r.name), ballType: str(r.ballType), target: str(r.target), zone: str(r.zone), sub: str(r.sub), ...(isColor(r.color) ? { color: r.color } : {}) })
const callRow = (r: Record<string, unknown>): SetterCallRow => ({ code: str(r.code), name: str(r.name), area: str(r.area) })

// The tables as read back from disk or from the window: anything else in them is dropped.
export function cleanCodeTables(v: unknown): CodeTable[] {
  return list(v).filter(tb => str(tb.id)).map(tb => {
    const colors = cleanSeasonColors(tb.colors)
    return { id: str(tb.id), name: str(tb.name), attacks: list(tb.attacks).map(attackRow), calls: list(tb.calls).map(callRow), ...(colors ? { colors } : {}), ...(tb.typeRules ? { typeRules: cleanTypeRules(tb.typeRules) } : {}), ...(cleanSeasonHeights(tb.heights) ? { heights: cleanSeasonHeights(tb.heights) } : {}) }
  })
}

// The tables a .dvw file carries ([3ATTACKCOMBINATION], [3SETTERCALL]). It has no sub-zones.
function dvwCodes(text: string): CodeRows {
  const out: CodeRows = { attacks: [], calls: [] }
  let section = ''
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim()
    if (l.startsWith('[')) { section = l; continue }
    const c = l.split(';'), code = str(c[0])
    if (!code) continue
    if (section === '[3ATTACKCOMBINATION]') out.attacks.push({ code, name: str(c[4]), ballType: str(c[3]), target: str(c[8]), zone: str(c[1]), sub: '' })
    else if (section === '[3SETTERCALL]') out.calls.push({ code, name: str(c[2]), area: '' })
  }
  return out
}

// A .vsm's (VolleyStation, JSON) the same, with the sub-zones and set areas where it has them.
function vsmCodes(text: string): CodeRows {
  const v = obj(JSON.parse(text))
  const zone = (z: unknown) => `${str(obj(z).zone)}${str(obj(z).subZone)}`
  return {
    attacks: list(v.attackCombinations).map(a => attackRow({ code: a.code, name: a.name, ballType: a.hitType, target: a.targetAttacker, zone: obj(a.start).zone, sub: obj(a.start).subZone })).filter(a => a.code),
    calls: list(v.setterCalls).map(c => callRow({ code: c.code, name: c.name, area: list(c.area).map(zone).filter(Boolean).join(',') })).filter(c => c.code),
  }
}

export const codesOf = (text: string): CodeRows => (text.trimStart().startsWith('{') ? vsmCodes(text) : dvwCodes(text))

function merge<T extends { code: string }>(own: T[], found: T[]): T[] {
  const out = own.map(r => ({ ...r }))
  const at = new Map(out.map(r => [r.code.toUpperCase(), r] as const))
  for (const f of found) {
    const r = at.get(f.code.toUpperCase())
    if (!r) { const n = { ...f }; out.push(n); at.set(f.code.toUpperCase(), n); continue }
    for (const k of Object.keys(f) as (keyof T)[]) if (!r[k]) r[k] = f[k]
  }
  return out
}
// A file's codes taken into a table: new codes are added, empty fields filled, and what is there is kept.
export const addCodes = <T extends CodeRows>(table: T, found: CodeRows): T => ({ ...table, attacks: merge(table.attacks, found.attacks), calls: merge(table.calls, found.calls) })

// The names a table gives its attack codes, by code in capitals.
export function attackNames(table: CodeTable | undefined): Record<string, string> {
  return Object.fromEntries((table?.attacks ?? []).filter(a => a.code && a.name).map(a => [a.code.toUpperCase(), a.name]))
}
