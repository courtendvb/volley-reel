// A team's basic numbers over the chosen matches: the latest results and the rates the custom report
// puts beside its court (customReportHtml.ts). Pure: no files, no DOM.
import { matchResult } from './matchResult'
import { matchReport } from './report'
import type { ParsedDVW } from './types'

export const RECENT = 5

export interface MatchLine { date: string | null; opponent: string; won: number; lost: number; sets: string } // sets: "25-18 23-25", the team's points first
export interface TeamSummary {
  recent: MatchLine[] // the latest first
  so: { n: number; of: number } // rallies won when the other team served, its errors included
  bp: { n: number; of: number } // and when the team served
  attack: { n: number; of: number } // kills of attacks
  ace: { n: number; of: number }; error: { n: number; of: number } // of serves
  blocks: number; sets: number
}

export function teamSummary(dvws: ParsedDVW[], code: string): TeamSummary {
  const out: TeamSummary = { recent: [], so: { n: 0, of: 0 }, bp: { n: 0, of: 0 }, attack: { n: 0, of: 0 }, ace: { n: 0, of: 0 }, error: { n: 0, of: 0 }, blocks: 0, sets: 0 }
  const add = (x: { n: number; of: number }, n: number, of: number) => { x.n += n; x.of += of }
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const report = matchReport(d), mine = report.teams[i], them = report.teams[1 - i]
    add(out.so, mine.so.points, them.total.serve.tot)
    add(out.bp, mine.bp.points, mine.total.serve.tot)
    add(out.attack, mine.total.att.pts, mine.total.att.tot)
    add(out.ace, mine.total.serve.pts, mine.total.serve.tot)
    add(out.error, mine.total.serve.err, mine.total.serve.tot)
    out.blocks += mine.total.blk
    const result = matchResult(d)
    out.sets += result?.sets.length ?? Math.max(0, ...d.plays.map(p => p.setNum))
    if (result) {
      out.recent.push({
        date: d.date, opponent: d.teams[1 - i].name || d.teams[1 - i].code,
        won: result.won[i], lost: result.won[1 - i], sets: result.sets.map(s => `${s[i]}-${s[1 - i]}`).join(' '),
      })
    }
  }
  out.recent = out.recent.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, RECENT)
  return out
}
