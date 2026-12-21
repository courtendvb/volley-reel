import type { CustomReportInput } from './customReportHtml'
import type { ReportContent, ReportTemplate } from './customReport'
import type { PlayerRole } from './types'
import type { ReportMatch } from './report'
import { resolvePartScope, type ResolvedPartScope } from './reportPartScope'
import { attackBook } from './attackScout'
import { attackTable } from './attackTable'
import { serveScout } from './serveScout'
import { serveTable } from './serveTable'
import { setCounts } from './setScout'
import { receptionTable } from './receptionTable'
import { sheetPlayers } from './playerSheet'
import { lineupCourt } from './lineupCourt'
import { teamSummary } from './teamSummary'

export type ScopedStats = Pick<CustomReportInput, 'book' | 'players' | 'receivers' | 'attackers' | 'servers' | 'sets' | 'lineup' | 'summary' | 'matches'>
export type PartData = Record<string, ResolvedPartScope & { stats?: ScopedStats }>

export function reportScopedData(template: ReportTemplate, content: ReportContent, matches: ReportMatch[], team: string, roles: Record<string, PlayerRole>, names: Record<string, string>): PartData {
  const cache = new Map<string, ScopedStats>(), parts: PartData = {}
  for (const b of template.pages.flat()) {
    const scope = resolvePartScope(b, content, matches)
    if (!scope) continue
    parts[b.id] = scope
    if (scope.invalid || scope.emptyRallies) continue
    const key = JSON.stringify([scope.ids, b.scope?.rotation ?? null, b.scope?.reception ?? null])
    let stats = cache.get(key)
    if (!stats) {
      const dvws = scope.matches.map(m => m.d)
      const book = attackBook(dvws, team, roles, names), sets = setCounts(dvws, team, roles)
      stats = { book, sets, matches: scope.matches, players: sheetPlayers(serveScout(dvws, team, roles), [...book.hitters.values()].map(h => h.a), sets), receivers: receptionTable(dvws, team, roles), attackers: attackTable(dvws, team), servers: serveTable(dvws, team), lineup: lineupCourt(dvws, team, roles), summary: teamSummary(dvws, team) }
      cache.set(key, stats)
    }
    parts[b.id] = { ...scope, stats }
  }
  return parts
}
