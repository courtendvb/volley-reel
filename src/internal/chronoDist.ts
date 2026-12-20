// 時系列の配分, a report of the 分析 window (the team's own, for the accounts allowed it: shared/analysis.ts ANALYSIS_REPORTS).
// Every attack of the team in the order it was played: the match and set, the score, the rotation, the
// reception it came from (evaluation and zone), who set it, the setter call, the attack combination, who
// hit it, where from and to, and how it ended. Pure: ChronoDistView.tsx draws it.
import type { ReportMatch } from '../shared/report'
import type { ClickPoint, ParsedDVW, Play } from '../shared/types'
import { attackOfContact, setTarget, setterCall, type SetTarget } from '../shared/setChart'
import type { Pin } from '../shared/analysisPick'

// A place on the team's half: x across (0–1, left to right facing the net), y from the net (0) to the end line (1).
export interface Spot { x: number; y: number }
// A zone's place on a half court (zones 7–9 are the row just behind the front row).
export const ZONE_SPOT: Record<number, Spot> = { 4: { x: 1 / 6, y: 0.14 }, 3: { x: 0.5, y: 0.14 }, 2: { x: 5 / 6, y: 0.14 }, 7: { x: 1 / 6, y: 0.5 }, 8: { x: 0.5, y: 0.5 }, 9: { x: 5 / 6, y: 0.5 }, 5: { x: 1 / 6, y: 0.86 }, 6: { x: 0.5, y: 0.86 }, 1: { x: 5 / 6, y: 0.86 } }
// Where the scout clicked (u across as seen from behind the end line, v from the end line to the net at 0.5), else the zone's middle.
const spotOf = (c: ClickPoint | null | undefined, zone: number | null): Spot | null => {
  if (c && c.v >= -0.1 && c.v <= 0.6) return { x: Math.min(1, Math.max(0, c.u)), y: Math.min(1, Math.max(0, (0.5 - c.v) * 2)) }
  return zone ? ZONE_SPOT[zone] ?? null : null
}

export interface ChronoRow {
  matchId: string; matchLabel: string; set: number
  score: string // the team's points – the other's, before the rally
  rot: number | null // the team's rotation
  phase: 'r' | 't' // reception phase (side-out) or transition
  rec: string // the evaluation of the reception the attack came from (reception phase only)
  recZone: number | null // where that reception was taken
  setterKey: string; setter: string // '#4 Name'; the setter's own attack is a dump (call '')
  call: string // the setter call (K1, KA…); ''
  combo: string // the attack combination (V5, X1…), as coded
  comboName: string // its name from the file's list; '' when none
  hitter: string; hitterJersey: number
  target: SetTarget | null // who the set went to (the coded target attacker F/C/B/P, else where the attack came from); dump for the setter's own
  setFrom: Spot | null; setTo: Spot | null // the set as the scout wrote it: where the setter set from, and where the ball went (the hitter's spot); a dump has no set
  effect: string // how the attack ended: # = / + - !
  plays: Pin // the set and the attack, for the play list
}

const comboOf = (p: Play) => p.code.slice(6, 8).replace(/~/g, '')
const who = (d: ParsedDVW, p: Play) => {
  const x = d.players[`${p.side}${p.jersey}`]
  const name = x ? [x.lastName, x.firstName].filter(Boolean).join(' ') : ''
  return `#${p.jersey}${name ? ' ' + name : ''}`
}

// The team's attacks in the order played (the matches as given).
export function chronoDist(list: ReportMatch[]): ChronoRow[] {
  const out: ChronoRow[] = []
  for (const m of list) {
    const { plays } = m.d
    plays.forEach((p, k) => {
      if (p.side !== m.side || (p.skill !== 'E' && p.skill !== 'A')) return
      const attack = attackOfContact(plays, k)
      if (!attack || attack.phase === null) return
      const own = attack === p // the setter's own attack
      // The reception this rally's attack came from: the team's last reception before it.
      let rec: Play | undefined
      if (attack.phase === 'r') for (let i = k - 1; i >= 0 && plays[i].rallyId === p.rallyId; i--) if (plays[i].skill === 'R' && plays[i].side === m.side) { rec = plays[i]; break }
      const mine = m.side === '*' ? attack.score.home : attack.score.away, theirs = m.side === '*' ? attack.score.away : attack.score.home
      const combo = comboOf(attack)
      out.push({
        matchId: m.id ?? '', matchLabel: m.label, set: attack.setNum,
        score: `${mine}-${theirs}`, rot: m.side === '*' ? attack.homeRot : attack.awayRot, phase: attack.phase,
        rec: rec?.effect ?? attack.recEffect ?? '', recZone: rec?.endZone ?? null,
        setterKey: p.playerKey || `${p.side}${p.jersey}`, setter: who(m.d, p), call: own ? '' : setterCall(p), combo, comboName: m.d.codeNames[combo] ?? '',
        hitter: who(m.d, attack), hitterJersey: attack.jersey, target: setTarget(attack, p.playerKey, own ? null : p), setFrom: own ? null : spotOf(p.startClick, p.endZone), setTo: own ? spotOf(attack.startClick, attack.startZone) : spotOf(p.endClick ?? attack.startClick, attack.startZone), effect: attack.effect,
        plays: m.id ? { [m.id]: own ? [attack.id] : [p.id, attack.id] } : {},
      })
    })
  }
  return out
}

// The calls with where their sets went (by target attacker): one line per call, the most used first; '' is the setter's own attack (no call).
export interface CallLine { call: string; n: number; by: Record<SetTarget, number> }
export function callTable(rows: ChronoRow[]): CallLine[] {
  const m = new Map<string, CallLine>()
  for (const r of rows) {
    if (!r.target) continue
    const l = m.get(r.call) ?? { call: r.call, n: 0, by: { left: 0, middle: 0, right: 0, pipe: 0, dump: 0 } }
    l.n++; l.by[r.target]++; m.set(r.call, l)
  }
  return [...m.values()].sort((a, b) => b.n - a.n)
}
