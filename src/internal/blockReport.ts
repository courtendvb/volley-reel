// ブロック, a report of the 分析 window (the team's own, for the accounts allowed it: shared/analysis.ts ANALYSIS_REPORTS).
// Pure: BlockView.tsx draws it.
// For each of the team's players: the opponents' attacks played while that player was in the front row
// (the DVW's lineups: Play.front) and could block it (ZONE_ROLES: by where it was hit from), by hitting
// zone and by attack type (a middle attack is Q from Zone 3, Pipe from the back; the others are their combination). Whether they touched the ball does not matter.
import type { ReportMatch } from '../shared/report'
import type { ParsedDVW, Play, PlayerRole } from '../shared/types'
import { addAttack, attackZero, type AttackCount } from '../shared/analysis'
import type { Pin } from '../shared/analysisPick'

export interface BlockerLine { key: string; name: string; jersey: number; attack: AttackCount; plays: Pin } // plays: those attacks, by match (the 分析 window shows them when the number is clicked)
export interface BlockType { code: string; name: string; attack: AttackCount; blockers: BlockerLine[] }
// One section of the report: every attack hit from the zone, then the same by attack type.
export interface BlockSection { all: BlockType; types: BlockType[] }
export type BlockReport = Record<BlockZone, BlockSection>

// The attack combination in the code (columns 7–8), like the attack scout's.
const comboOf = (p: Play) => p.code.slice(6, 8).replace(/~/g, '')
// Who blocks an attack, by where it was hit from: Zone 4 (and 7, 5) meets the setter or the opposite
// across the net, Zone 1 and 2 (and 9) the outside hitter, the middle (3, 8, 6) the middle blocker.
export type BlockZone = 'left' | 'right' | 'mid'
export const BLOCK_ZONES: BlockZone[] = ['right', 'mid', 'left'] // left to right on the screen: the opponents' Zone 2/1, the middle, Zone 4
export const ZONE_ROLES: Record<BlockZone, PlayerRole[]> = { left: ['S', 'OP'], right: ['OH'], mid: ['MB'] }
const ZONE_OF: Record<number, BlockZone> = { 4: 'left', 7: 'left', 5: 'left', 2: 'right', 9: 'right', 1: 'right', 3: 'mid', 8: 'mid', 6: 'mid' }
// The least that makes an outside attack type worth a row group of its own (the middle's Q and Pipe always are).
export const BLOCK_TYPE_MIN = 10

// Kills minus errors and blocked, of the attempts, as a decimal (0.443); '' with no attempts.
export const effRate = (c: AttackCount) => (c.att ? ((c.kill - c.err - c.blo) / c.att).toFixed(3) : '')

type Work = BlockType & { by: Map<string, BlockerLine> }
const mk = (code: string, name: string): Work => ({ code, name, attack: attackZero(), blockers: [], by: new Map() })
const done = ({ by, ...t }: Work): BlockType => ({ ...t, blockers: [...by.values()].sort((a, b) => b.attack.att - a.attack.att) })

export function blockReport(list: ReportMatch[]): BlockReport {
  const all: Record<BlockZone, Work> = { left: mk('', ''), right: mk('', ''), mid: mk('', '') }
  const types: Record<BlockZone, Map<string, Work>> = { left: new Map(), right: new Map(), mid: new Map() }
  const name = (d: ParsedDVW, key: string, side: Play['side']) => {
    const x = Object.values(d.players).find(q => q.key === key && q.side === side)
    return x ? { jersey: x.jersey, name: [x.lastName, x.firstName].filter(Boolean).join(' ') } : { jersey: 0, name: key }
  }
  for (const m of list) {
    const theirs = m.side === '*' ? 'a' : '*'
    const mine = new Map(Object.values(m.d.players).filter(x => x.side === m.side && !x.libero).map(x => [x.key, x.role]))
    for (const p of m.d.plays) {
      const zone = p.startZone === null ? undefined : ZONE_OF[p.startZone]
      if (p.skill !== 'A' || p.side !== theirs || !p.front || !zone || p.code.charAt(4) === 'H') continue // high balls (tempo H) are left out
      const combo = comboOf(p) || '?'
      const [code, label] = zone === 'mid' ? (p.startZone === 3 ? ['Q', 'Q'] : ['Pipe', 'Pipe']) : [combo, m.d.codeNames[combo] ?? combo]
      const type = types[zone].get(code) ?? mk(code, label)
      types[zone].set(code, type)
      for (const target of [all[zone], type]) {
        addAttack(target.attack, p)
        for (const key of p.front) {
          const role = mine.get(key)
          if (!role || !ZONE_ROLES[zone].includes(role)) continue
          let line = target.by.get(key)
          if (!line) { line = { key, ...name(m.d, key, m.side), attack: attackZero(), plays: {} }; target.by.set(key, line) }
          addAttack(line.attack, p)
          if (m.id) (line.plays[m.id] ??= []).push(p.id)
        }
      }
    }
  }
  const section = (zone: BlockZone): BlockSection => {
    const kept = [...types[zone].values()].filter(x => zone === 'mid' || x.attack.att >= BLOCK_TYPE_MIN).sort((a, b) => b.attack.att - a.attack.att)
    return { all: { ...done(all[zone]), name: kept.map(x => x.name).join('+') }, types: kept.map(done) }
  }
  return { left: section('left'), right: section('right'), mid: section('mid') }
}
