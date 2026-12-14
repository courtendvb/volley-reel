// Positions for a scout file whose players have none, from what each did in the match: where they
// attacked from, how much they set and received. A guess, only for レセプション位置 (チーム専用) to tell
// the outsides and the opposite apart; the positions in the file or set by hand always come first.
import type { ParsedDVW, PlayerRole } from '../shared/types'

const SETS = 10 // at least this many sets, and twice as many as attacks, is a setter
const ATTACKS = 3 // fewer say nothing of where one attacks from
const RECEPTIONS = 3 // an outside takes serves; a wing attacker who doesn't is not taken for one

// The start zones of the left side and the pipe, the middle, and the right side (front and back).
const LEFT = [4, 7, 8, 5], MIDDLE = [3], RIGHT = [2, 9, 1]

export function guessRoles(dvw: ParsedDVW): Record<string, PlayerRole> {
  const out: Record<string, PlayerRole> = {}
  for (const p of Object.values(dvw.players)) {
    if (p.libero) continue
    let sets = 0, receptions = 0
    const zones: number[] = []
    for (const q of dvw.plays) {
      if (q.side !== p.side || q.jersey !== p.jersey) continue
      if (q.skill === 'E') sets++
      else if (q.skill === 'R') receptions++
      else if (q.skill === 'A' && q.startZone) zones.push(q.startZone)
    }
    const share = (from: number[]) => zones.filter(z => from.includes(z)).length / zones.length
    if (sets >= SETS && sets >= 2 * zones.length) out[p.key] = 'S'
    else if (zones.length < ATTACKS) continue
    else if (share(MIDDLE) >= 0.5) out[p.key] = 'MB'
    else if (share(LEFT) > 0.5 && receptions >= RECEPTIONS) out[p.key] = 'OH'
    // Few receptions alone don't make an opposite: a substitute outside has few too (checked against
    // 62 matches with positions, where saying so got more wrong).
    else if (share(RIGHT) > 0.5) out[p.key] = 'OP'
  }
  return out
}
