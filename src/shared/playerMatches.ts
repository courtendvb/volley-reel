// Where to find a play's player in each match counted: by side and number in their own match, and by
// team code and player key in the others, where either may differ.
import type { ParsedDVW, Play, Side } from './types'

export interface PlayerMatch { dvw: ParsedDVW; side: Side; is: (p: { jersey: number; key?: string; playerKey?: string }) => boolean }

// The play's own match first, then every other one of `over` the player's team played.
export function matchesOfPlayer(dvw: ParsedDVW, play: Play, over: ParsedDVW[] = []): PlayerMatch[] {
  const code = (d: ParsedDVW, side: Side) => d.teams[side === '*' ? 0 : 1].code.toUpperCase()
  const own: PlayerMatch = { dvw, side: play.side, is: p => p.jersey === play.jersey }
  return [own, ...over.filter(d => d !== dvw).flatMap((d): PlayerMatch[] => {
    const side = (['*', 'a'] as const).find(s => code(d, s) === code(dvw, play.side))
    return side ? [{ dvw: d, side, is: p => (p.key ?? p.playerKey) === play.playerKey }] : []
  })]
}
