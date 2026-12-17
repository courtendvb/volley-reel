// A team's usual starting six on the court (the setter in Zone1), and how much each player played over the matches: the
// custom report's court (customReportHtml.ts). Pure: no files, no DOM.
import { seasonReport, type ReportMatch } from './report'
import { setCounts } from './setScout'
import type { ParsedDVW, PlayerRole, Side } from './types'

export interface CourtPlayer {
  key: string; jersey: number; name: string; role: PlayerRole | null; libero: boolean
  zone: number | null // where they start in the usual six (1–6); null: not one of them
  rate: number // share of the team's rallies they were on court for (not a libero's: the lineups leave them out)
  sets: number; setsOf: number // sets played, of the team's
}

// The six turned so that two sets starting in different rotations of one order count as the same.
const order = (six: string[]) => six.map((_, i) => [...six.slice(i), ...six.slice(0, i)].join('|')).sort()[0]

// The keys by zone (1–6) of the order most sets started in (the latest of those level), as it was
// most often turned. null: no set names all six.
function usualSix(starts: string[][]): string[] | null {
  const most = (list: string[][], by: (six: string[]) => string) => {
    const n = new Map<string, number>()
    for (const s of list) n.set(by(s), (n.get(by(s)) ?? 0) + 1)
    return [...list].reverse().reduce<string[] | null>((best, s) => (!best || n.get(by(s))! > n.get(by(best))! ? s : best), null)
  }
  const usual = most(starts, order)
  return usual && most(starts.filter(s => order(s) === order(usual)), s => s.join('|'))
}

export function lineupCourt(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}): CourtPlayer[] {
  const matches: ReportMatch[] = [], starts: string[][] = [], role = new Map<string, PlayerRole>(), name = new Map<string, string>()
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side: Side = i === 0 ? '*' : 'a'
    matches.push({ d, side, label: d.date ?? '' })
    const roster = Object.values(d.players).filter(p => p.side === side)
    for (const p of roster) {
      const r = roles[p.key] ?? p.role
      if (r) role.set(p.key, r)
      name.set(p.key, [p.firstName, p.lastName].filter(Boolean).join(' ')) // the family name last, as the report's other parts have it
    }
    for (const set of [...new Set(d.plays.map(p => p.setNum))].sort((a, b) => a - b)) {
      const six = [1, 2, 3, 4, 5, 6].map(z => roster.find(p => !p.libero && p.sets?.[set - 1] === z)?.key)
      if (six.every(k => k)) starts.push(six as string[])
    }
  }
  const report = seasonReport(matches)
  if (!report) return []
  const usual = usualSix(starts)
  // Turned so the setter is in Zone1: of the six, one whose position says so, else who set the most.
  const sets = new Map(setCounts(dvws, code, roles).map(s => [s.key, s.total.n]))
  const setter = usual && ([...usual].filter(k => role.get(k) === 'S').sort((a, b) => (sets.get(b) ?? 0) - (sets.get(a) ?? 0))[0]
    ?? [...usual].filter(k => sets.get(k)).sort((a, b) => sets.get(b)! - sets.get(a)!)[0])
  const turn = usual && setter ? usual.indexOf(setter) : 0
  const six = usual && [...usual.slice(turn), ...usual.slice(0, turn)]
  return report.teams[0].players.flatMap(p => {
    const { rallies, of, sets, setsOf } = p.played!
    if (!rallies && !sets) return []
    const zone = six ? six.indexOf(p.key) + 1 : 0
    const r = role.get(p.key) ?? (p.key === setter ? 'S' : p.libero ? 'L' : null)
    return [{ key: p.key, jersey: p.jersey, name: name.get(p.key) ?? p.name, role: r, libero: p.libero || r === 'L', zone: zone || null, rate: of ? rallies / of : 0, sets, setsOf }]
  }).sort((a, b) => a.jersey - b.jersey)
}
