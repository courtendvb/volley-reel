// What a block says at a glance: how far each who jumped came along the net from the set, and where two who
// jumped side by side left it open. Measured between the middles of their bodies, along the net.
import type { BlockRow, BlockTrack, Followed } from './blockSpots.ts'

export const GAP = 1.4 // metres: of 490 pairs both seen at the block, about one in three stands this far apart
const GAP_MOST = 3 // further apart they went up for different attackers, or one was taken for another
export const MOVED = 0.5 // metres: less is how far a reading may be off

export interface BlockMove { who: number; from: number; to: number; metres: number } // who: of the three; from, to: metres from the camera's left
export interface BlockGap { from: number; to: number; metres: number }
export interface BlockPlay { setTime: number; blockTime: number; moves: BlockMove[]; gaps: BlockGap[] }

// Where one was at a moment, the middle of that frame and the two beside it; null when seen in fewer than two
// of them: a place guessed from before and after is no ground for a number.
function placeAt(x: Followed, track: Pick<BlockTrack, 'from' | 'step'>, time: number): number | null {
  const f = Math.round((time - track.from) / track.step)
  const seen = x.path.slice(Math.max(0, f - 1), Math.max(0, f + 2)).filter(p => p.seen).map(p => p.across).sort((p, q) => p - q)
  return seen.length < 2 ? null : seen.length === 3 ? seen[1] : (seen[0] + seen[1]) / 2
}

const AIRBORNE = [-0.1, 0, 0.1, 0.2] // seconds round the block: two may still close up in the air
const INSIDE = 0.4 // metres from both of the two that someone between them is a third person

// atNet: the defending side's people at the net, frame by frame (blockSpots.ts defendersAtNet). Only for those seen to
// come up: one counted in for the scout's number alone may be someone else.
// Whether one's box was above where it stood about the set, at the block itself.
const LIFTED = 22 / 720 // of the picture's height
function lifted(x: Followed, track: Pick<BlockTrack, 'from' | 'step'>, row: Pick<BlockRow, 'setTime' | 'blockTime'>): boolean {
  const at = (time: number) => Math.round((time - track.from) / track.step), set = at(row.setTime), block = at(row.blockTime)
  const tops = (from: number, to: number) => x.path.slice(Math.max(0, from), Math.max(0, to + 1)).map(p => p.top).sort((p, q) => p - q)
  const stood = tops(set - 3, set + 3), up = tops(block - 1, block)
  return stood.length > 0 && up.length > 0 && stood[stood.length >> 1] - up[0] >= LIFTED
}

export function blockPlay(three: Followed[], track: Pick<BlockTrack, 'from' | 'step'>, row: Pick<BlockRow, 'setTime' | 'blockTime'>, atNet: number[][]): BlockPlay {
  const up = three.flatMap((x, who) => (x.jumped && x.rose && lifted(x, track, row) ? [{ who, start: placeAt(x, track, row.setTime), end: placeAt(x, track, row.blockTime) }] : []))
  const moves = up.flatMap(({ who, start, end }) =>
    start !== null && end !== null && Math.abs(end - start) >= MOVED ? [{ who, from: start, to: end, metres: Math.abs(end - start) }] : [])
  // One counted as a blocker but not seen up was taken for someone else, and the real one may be in between.
  const whole = up.length === three.filter(x => x.jumped).length
  const gaps = !whole ? [] : up.slice(1).flatMap((q, i) => {
    const p = up[i]
    // Next to each other among the three: one who stayed down between them is not a hole in the block.
    if (q.who !== p.who + 1 || p.end === null || q.end === null) return []
    // As close as they came while up; not where a team-mate is between them.
    let from = p.end, to = q.end
    for (const after of AIRBORNE) {
      const a = placeAt(three[p.who], track, row.blockTime + after), b = placeAt(three[q.who], track, row.blockTime + after)
      if (a === null || b === null) continue
      if (atNet[Math.round((row.blockTime + after - track.from) / track.step)]?.some(x => x > a + INSIDE && x < b - INSIDE)) return []
      if (b - a < to - from) { from = a; to = b }
    }
    const metres = to - from
    return metres >= GAP && metres <= GAP_MOST ? [{ from, to, metres }] : []
  })
  return { setTime: row.setTime, blockTime: row.blockTime, moves, gaps }
}

const AFTER = 1.3, IN = 0.15, OUT = 0.3 // seconds they stay after the block; how long they come and go

// How strongly the open part is lit at a moment (0: not), and how far the arrows have come (null: not shown).
export function gapLight(p: BlockPlay, time: number): number {
  const since = time - (p.blockTime - IN)
  return since <= 0 ? 0 : Math.max(0, Math.min(1, since / IN, (p.blockTime + AFTER - time) / OUT))
}
export function movedAt(p: BlockPlay, time: number): { done: number; alpha: number } | null {
  if (time <= p.setTime || time >= p.blockTime + AFTER) return null
  return { done: Math.min(1, (time - p.setTime) / Math.max(0.1, p.blockTime - p.setTime)), alpha: Math.min(1, (p.blockTime + AFTER - time) / OUT) }
}
