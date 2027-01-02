import type { ReportMatch } from './report'
import type { Play } from './types'
import { rallyFacts } from './analysis'
import { setBefore, setTarget, SET_TARGETS } from './setChart'
import { esc, rate } from './serveScoutHtml'

export const TACTICS = ['serveTargets', 'afterFailure', 'setRuns', 'passDirection', 'clutchChoices', 'courseChanges'] as const
export type Tactic = typeof TACTICS[number]
export const isTactic = (type: string): type is Tactic => TACTICS.some(t => t === type)
export const tacticTitles: Record<Tactic, string> = {
  serveTargets: 'Serve targets · Break points by receiver',
  afterFailure: 'Next set after an attack error or block',
  setRuns: 'Consecutive sets to the same hitter',
  passDirection: 'Reception zone and set location',
  clutchChoices: 'Late-game attack choices',
  courseChanges: 'Attack direction by set',
}

type Row = { label: string[]; n: number; counts: number[]; routes?: Map<number, Map<string, number>>; setter?: string }
function bestRoute(routes?: Map<string, number>): string {
  if (!routes) return '–'
  const entries = [...routes].sort((a, b) => b[1] - a[1])
  const [path, count] = entries[0]
  const total = entries.reduce((n, entry) => n + entry[1], 0)
  return path + (entries[1]?.[1] === count ? '*' : '') + ' (' + count + '/' + total + ')'
}
const bump = (row: Row, i: number) => { row.counts[i] = (row.counts[i] ?? 0) + 1 }
const valid = (p: Play) => p.jersey > 0 && !!p.playerKey

// A set click is measured from the team's own end line. A coded set uses its end zone.
function setZone(p: Play) {
  const c = p.startClick
  if (!c) return p.endZone
  const col = c.u < 1 / 3 ? 0 : c.u < 2 / 3 ? 1 : 2
  return (c.v < 1 / 6 ? [5, 6, 1] : c.v < 1 / 3 ? [7, 8, 9] : [4, 3, 2])[col]
}

export function tacticTable(type: Tactic, matches: ReportMatch[], top: number): string {
  const rows = new Map<string, Row>()
  const get = (key: string[], label: string[]) => {
    const id = JSON.stringify(key)
    let row = rows.get(id)
    if (!row) { row = { label, n: 0, counts: [] }; rows.set(id, row) }
    return row
  }
  const bySetter = new Map<string, number>()
  let deuce = 0
  matches.forEach(({ d, side, label }, index) => {
    const other = side === '*' ? 'a' : '*'
    const opponent = d.teams[side === '*' ? 1 : 0].code
    const name = (p: Play) => ('#' + p.jersey + ' ' + (d.players[p.side + p.jersey]?.lastName ?? '')).trim()
    let previous: Play | undefined, lastSetter = '', run = 0, setNum = 0
    const reset = () => { previous = undefined; lastSetter = ''; run = 0 }
    for (const f of rallyFacts(d)) {
      if (setNum !== f.set) { reset(); setNum = f.set }
      if (type === 'serveTargets') {
        const receiver = f.rec[other]
        if (f.server === side && receiver && valid(receiver)) {
          const row = get([opponent, receiver.playerKey], [opponent, name(receiver)])
          row.n++
          if (f.wonBy === side) bump(row, 0)
        }
        continue
      }
      const own = f.plays.filter(p => p.side === side)
      for (const [i, p] of own.entries()) {
        if (p.skill === 'E' && own[i + 1]?.skill !== 'A') reset()
        if (p.skill !== 'A') continue
        if (!valid(p)) { reset(); continue }
        const who = name(p), key = p.playerKey
        if (type === 'courseChanges' && p.endZone && p.startZone) {
          const row = get([String(index), key], [label, who])
          row.n++
          row.routes ??= new Map()
          const paths = row.routes.get(f.set) ?? new Map<string, number>()
          const path = p.startZone + '→' + p.endZone
          paths.set(path, (paths.get(path) ?? 0) + 1)
          row.routes.set(f.set, paths)
        }
        if (type === 'clutchChoices' && p.score) {
          const { home, away } = p.score
          const start = f.set === 5 ? 10 : 20
          if (Math.max(home, away) >= start) {
            const row = get([key], [who])
            row.n++
            if (p.effect === '#') bump(row, 0)
            if (Math.min(home, away) >= start + 4) {
              deuce++; bump(row, 1)
              if (p.effect === '#') bump(row, 2)
            }
          }
        }
        if (type === 'courseChanges' || type === 'clutchChoices') continue
        const setter = setBefore(own, p)
        if (!setter || !valid(setter)) { reset(); previous = p; continue }
        if (type === 'afterFailure' && previous && ['=', '/'].includes(previous.effect)) {
          const row = get([setter.playerKey, key], [name(setter), who])
          row.n++
          row.setter = setter.playerKey
          bySetter.set(setter.playerKey, (bySetter.get(setter.playerKey) ?? 0) + 1)
          if (previous.playerKey === key) bump(row, 0)
          if (p.effect === '#') bump(row, 1)
        }
        if (type === 'setRuns') {
          run = lastSetter === setter.playerKey && previous?.playerKey === key ? run + 1 : 1
          const row = get([setter.playerKey, key], [name(setter), who])
          row.n++
          if (run <= 3) bump(row, run - 1)
          row.counts[3] = Math.max(row.counts[3] ?? 0, run)
        }
        if (type === 'passDirection' && own[i - 2]?.skill === 'R') {
          const rec = own[i - 2].endZone ?? f.plays.find(q => q.skill === 'S' && q.side === other)?.endZone
          const zone = setZone(setter)
          const target = setTarget(p, setter.playerKey, setter)
          if (rec && zone && target) {
            const direction = ({ 1: 'Back right', 2: 'Right', 3: 'Left', 4: 'Far left', 5: 'Deep left', 6: 'Back left', 7: 'Back left', 8: 'Back left', 9: 'Back right' } as Record<number, string>)[zone]
            const row = get([String(rec), String(zone)], ['Z' + rec, direction + ' · Z' + zone])
            row.n++
            bump(row, SET_TARGETS.indexOf(target))
          }
        }
        previous = p
        lastSetter = setter.playerKey
      }
    }
  })
  const all = [...rows.values()], total = all.reduce((s, r) => s + r.n, 0)
  const config: Record<Tactic, [string[], string]> = {
    serveTargets: [['Opponent', 'Receiver', 'N', 'BP', 'BP%'], 'Recorded receivers only · BP = serving team won the rally'],
    afterFailure: [['Setter', 'Next hitter', 'N', 'Share', 'Retry', 'Kill%'], 'Next team attack within the set · Retry = same hitter · Share within each setter'],
    setRuns: [['Setter', 'Hitter', 'Sets', 'Runs', '2+', '3+', 'Longest'], 'Runs restart each set or when setter or hitter changes · 2+ and 3+ count runs'],
    passDirection: [['Pass', 'Set location', 'N', 'Left', 'Middle', 'Right', 'Pipe', 'Dump'], 'Estimated displacement from Z2/3, not a tracked path · R → E → A only'],
    clutchChoices: [['Hitter', 'Att.', 'Share', 'Kill%', 'Deuce', 'Share', 'Kill%'], 'Either team at 20+ (set 5: 10+) · Deuce subset: both at 24+ (set 5: 14+)'],
    courseChanges: [['Match', 'Hitter', 'Att.', 'Set 1', 'Set 2', 'Set 3', 'Set 4', 'Set 5'], 'Most frequent start → end zone (count/known routes) · * tied for first'],
  }
  const [head, note] = config[type]
  const ranked = all.sort((a, b) => b.n - a.n).slice(0, top)
  const body = ranked.map(({ label, n, counts, setter, routes }) => {
    const c = (i: number) => counts[i] ?? 0
    const values = type === 'serveTargets' ? [c(0), rate(c(0), n)]
      : type === 'afterFailure' ? [rate(n, bySetter.get(setter!) ?? 0), c(0), rate(c(1), n)]
      : type === 'setRuns' ? [c(0), c(1), c(2), c(3)]
      : type === 'passDirection' ? SET_TARGETS.map((_, i) => rate(c(i), n))
      : type === 'clutchChoices' ? [rate(n, total), rate(c(0), n), c(1), rate(c(1), deuce), rate(c(2), c(1))]
      : [1, 2, 3, 4, 5].map(set => bestRoute(routes?.get(set)))
    return '<tr>' + [...label, n, ...values].map(v => '<td>' + esc(String(v)) + '</td>').join('') + '</tr>'
  }).join('')
  if (!body) return '<div class="nothing">No plays match these conditions</div>'
  return '<div class="part-scope">' + note + (all.length > top ? ' · Top ' + top + ' / ' + all.length + ' by N' : '') + '</div><table class="rec" style="overflow-wrap:anywhere"><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr>' + body + '</table>'
}
