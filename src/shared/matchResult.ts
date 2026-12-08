// A match's result for the library's rows: "Team A 3–0 (25-18,25-20,25-21) Team B". Worked out once from
// the scout file and kept on the match (library.ts), so the list never reads every file to show it.
import type { ParsedDVW } from './types'

export interface MatchResult {
  sets: [number, number][] // each set's home–away points, in order; the last may be a set not finished
  won: [number, number] // sets won by home and away, counting finished sets only
}

// A set is over at 25 (15 in the fifth) with a two-point lead.
export const setOver = ([h, a]: [number, number], index: number): boolean =>
  Math.max(h, a) >= (index === 4 ? 15 : 25) && Math.abs(h - a) >= 2

// The file's [3SET] header when every set there has a final score (the whole match, even when the scout
// stops early); else the scores the point lines reach. null: no set has a point.
export function matchResult(d: Pick<ParsedDVW, 'info' | 'setScores'>): MatchResult | null {
  const header = (d.info?.sets ?? []).map(s => s.score.match(/^(\d{1,2})-(\d{1,2})$/))
  const sets: [number, number][] = header.length && header.every(m => m)
    ? header.map(m => [+m![1], +m![2]])
    : [...(d.setScores ?? [])]
  while (sets.length && sets[sets.length - 1][0] + sets[sets.length - 1][1] === 0) sets.pop()
  if (!sets.length) return null
  const won: [number, number] = [0, 0]
  sets.forEach((s, i) => { if (setOver(s, i)) won[s[0] > s[1] ? 0 : 1]++ })
  return { sets, won }
}

export const sameResult = (a?: MatchResult | null, b?: MatchResult | null): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

// "25-18,25-20,25-21": the sets' points, for the row to put after the sets won.
export const setsText = (r: MatchResult): string => r.sets.map(s => `${s[0]}-${s[1]}`).join(',')
