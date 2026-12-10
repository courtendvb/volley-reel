// The ローテーション window: a team's rallies by the rotation it was in (the DVW's number, where its
// setter stands), as side-out (the other team served) and break (the team served), each counted as
// all, won and lost. Pure; the window draws it (RotationDialog.tsx) and a number's plays come from
// the same rallies (picks), so a click shows what was counted.
import { other, rallyFacts, type RallyFact } from './analysis'
import { rallyPick, type Pick, type Who } from './analysisPick'
import type { ReportMatch } from './report'
import type { Side } from './types'

// The order a team is read down the table: P1, P6, P5, P4, P3, P2.
export const TABLE_ROTATIONS = [1, 6, 5, 4, 3, 2]

export type Phase = 'sideOut' | 'break'
export const PHASES: Phase[] = ['sideOut', 'break']

export interface Tally { n: number; won: number; lost: number }
export interface RotationTableRow { rot: number | null; sideOut: Tally; break: Tally } // rot: null is the total
const zero = (): Tally => ({ n: 0, won: 0, lost: 0 })

// Whether the rally is the team's (side s) in this phase: the other team serving is a side-out, its own serve a break.
const inPhase = (f: RallyFact, s: Side, phase: Phase) => (phase === 'sideOut' ? f.server === other(s) : f.server === s)

const sideOf = (m: ReportMatch, who: Who): Side => (who === 'team' ? m.side : other(m.side))

// A row per rotation (TABLE_ROTATIONS) and a total. A rally whose rotation or server isn't in the file is left out.
export function rotationTable(list: ReportMatch[], who: Who): RotationTableRow[] {
  const rows: RotationTableRow[] = [...TABLE_ROTATIONS, null].map(rot => ({ rot, sideOut: zero(), break: zero() }))
  const total = rows[rows.length - 1]
  for (const m of list) {
    const s = sideOf(m, who)
    for (const f of rallyFacts(m.d)) {
      const rot = f.rot[s]
      if (!f.server || rot === null || !TABLE_ROTATIONS.includes(rot)) continue
      const phase: Phase = inPhase(f, s, 'sideOut') ? 'sideOut' : 'break'
      for (const row of [rows.find(r => r.rot === rot)!, total]) {
        const c = row[phase]
        c.n++
        if (f.wonBy === s) c.won++; else c.lost++
      }
    }
  }
  return rows
}

// The cells of a row, in order: 全本数, 勝ち, 負け. The serve of each rally counted (rot null: any of the six): a jump
// shows the serves, one a rally.
export function rotationTablePicks(list: ReportMatch[], who: Who, rot: number | null, phase: Phase): Pick[] {
  const inRot = (f: RallyFact, s: Side) => (rot === null ? f.rot[s] !== null && TABLE_ROTATIONS.includes(f.rot[s]!) : f.rot[s] === rot)
  const p = (keep: (f: RallyFact, s: Side) => boolean) => rallyPick(list, who, (f, s) => !!f.server && inRot(f, s) && inPhase(f, s, phase) && keep(f, s) && f.plays.filter(x => x.skill === 'S').slice(0, 1))
  return [p(() => true), p((f, s) => f.wonBy === s), p((f, s) => f.wonBy !== s)]
}
