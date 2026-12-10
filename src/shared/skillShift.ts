import type { ParsedDVW } from './types'

// The scouter's habit: a skill logged a little before or after it really happens. Seconds added to
// that skill's DVW time (negative: earlier), set on this computer. Plays put in by hand from the video
// are left as they are.
export type SkillShift = Partial<Record<string, number>>
export const SKILL_SHIFT_MAX = 5

export function cleanSkillShift(x: unknown, skills: readonly string[]): SkillShift {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out: SkillShift = {}
  for (const k of skills) {
    const n = o[k]
    if (typeof n === 'number' && isFinite(n) && n !== 0 && Math.abs(n) <= SKILL_SHIFT_MAX) out[k] = n
  }
  return out
}

// One match's own correction, laid over the computer's: a skill it names (even at 0) takes that value there,
// the others keep the computer's. Zeros are kept, since "this match: none" differs from "as usual".
export function cleanMatchShift(x: unknown, skills: readonly string[]): SkillShift {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out: SkillShift = {}
  for (const k of skills) {
    const n = o[k]
    if (typeof n === 'number' && isFinite(n) && Math.abs(n) <= SKILL_SHIFT_MAX) out[k] = Math.round(n * 10) / 10
  }
  return out
}
export const mergeSkillShift = (base: SkillShift, own: SkillShift | undefined): SkillShift => (own && Object.keys(own).length ? { ...base, ...own } : base)

// The match with each play at its skill's corrected time, and the rallies' serve and last contact
// following them. The fingerprints keep the file's time, so clips and marks still find their plays.
export function shiftPlays(d: ParsedDVW, shift: SkillShift): ParsedDVW {
  if (!Object.keys(shift).length) return d
  const plays = d.plays.map(p => {
    const s = shift[p.skill]
    return s && !p.inserted ? { ...p, time: Math.round((p.time + s) * 1000) / 1000 } : p
  })
  const rallies = d.rallies.map(r => {
    const own = plays.filter(p => p.rallyId === r.id)
    if (!own.length) return r
    const serve = own.find(p => p.skill === 'S')
    const serveTime = serve ? serve.time : r.serveTime
    return { ...r, serveTime, lastActionTime: Math.max(serveTime, ...own.map(p => p.time)) }
  })
  return { ...d, plays, rallies }
}
