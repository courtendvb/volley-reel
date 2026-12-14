// ブロック位置 (チーム専用): where along the net the blockers are, at two moments of an attack the scout gave
// two or three blockers: at the set, the three at the net; at the block, those who jumped. The places are
// read from the video (blockDetect.ts); this file has what both sides of the app share: the attacks to
// look at, the types of what is found, and x as the defending side sees it.
import { nearSide, type CourtFit } from '../shared/courtGeometry.ts'
import type { ParsedDVW, PlayerRole, Side } from '../shared/types'

export const NET = 9 // metres
export type BlockRole = Exclude<PlayerRole, 'L'>

export interface Blocker { jersey: number; role: BlockRole; unsure: boolean }

export interface BlockTarget {
  fp: string // the attack's Play.fingerprint
  playId: number
  setNum: number
  score: { home: number; away: number }
  time: number // the scout's time of the attack in the video, seconds
  hit: string // DataVolley's kind of attack: H, M, Q, T, U, O
  blockers: 2 | 3
  side: Side // the attacking side
  attacker: number // jersey
  combo: string
  near: boolean // the defending side is on the near side (its back to the camera)
  front: Blocker[] | null // the defending front row from its own left; null unless there is one of each position
}

export interface BlockPlayer {
  box: [number, number, number, number] // x0, y0, x1, y1 over the picture, 0..1
  across: number // metres along the net from the camera's left sideline
  jersey?: number // a guess from the positions, only with all three
  role?: BlockRole
  unsure?: boolean
}

export interface BlockRow extends BlockTarget {
  setTime: number
  blockTime: number
  set: BlockPlayer[] // from the camera's left
  block: BlockPlayer[]
}

export interface BlockData {
  rows: BlockRow[]
  excluded: string[] // fingerprints the user marked as wrong
}

export interface BlockState extends BlockData {
  running: { matchId: string; done: number; total: number } | null // any match's run
}

export type BlockEvent =
  | { kind: 'row'; matchId: string; done: number; total: number; row: BlockRow }
  | { kind: 'end'; matchId: string; error?: string }

// Where each position blocks, from the defending side's left.
const SLOT: Record<BlockRole, number> = { OH: 0, MB: 1, OP: 2, S: 2 }

export function blockTargets(dvw: ParsedDVW, court: CourtFit, offsetSec: number, roles: Record<string, PlayerRole> = {}): BlockTarget[] {
  const byKey = new Map(Object.values(dvw.players).map(p => [`${p.side}|${p.key}`, p]))
  return dvw.plays.flatMap((p): BlockTarget[] => {
    // The code's 13th column is the number of blockers; 4 there is a hole block, not a count.
    const blockers = Number(p.code[13])
    if (p.skill !== 'A' || (blockers !== 2 && blockers !== 3)) return []
    const defend: Side = p.side === '*' ? 'a' : '*'
    // Play.front: home P2, P3, P4, then away's. From the defending side's left that is P4, P3, P2.
    const keys = p.front?.length === 6 ? p.front.slice(defend === '*' ? 0 : 3, defend === '*' ? 3 : 6).reverse() : []
    const unsure = (defend === '*' ? p.homeRot : p.awayRot) === 1 // with the setter at P1 the ends don't always change places
    const row = keys.flatMap((k): Blocker[] => {
      const x = byKey.get(`${defend}|${k}`), role = x ? roles[k] ?? x.role : undefined
      return x && role && role !== 'L' ? [{ jersey: x.jersey, role, unsure: false }] : []
    }).sort((i, j) => SLOT[i.role] - SLOT[j.role])
    const front = row.length === 3 && row.every((r, n) => SLOT[r.role] === n) ? row.map((r, n) => ({ ...r, unsure: unsure && n !== 1 })) : null
    return [{
      fp: p.fingerprint, playId: p.id, setNum: p.setNum, score: p.score, time: p.time + offsetSec, hit: p.code[4] ?? 'O',
      blockers, side: p.side, attacker: p.jersey, combo: /^[^~]{2}$/.test(p.code.slice(6, 8)) ? p.code.slice(6, 8) : '',
      near: nearSide(court, p) === defend, front,
    }]
  })
}

// x as the defending side sees it: metres from its own left sideline.
export const defenderX = (row: Pick<BlockRow, 'near'>, p: Pick<BlockPlayer, 'across'>) => (row.near ? p.across : NET - p.across)

// What the stored results hang on: moving the court or the video's offset makes them another match's.
export const blockStamp = (court: CourtFit, offsetSec: number) => JSON.stringify([court.corners, court.nearSet1, court.changeRule ?? null, court.set5Start ?? null, court.noSet5Change ?? null, offsetSec])
