// The custom report's tactical tables: who is served at, where the sets go after a failure, late in a set
// and after each reception. A share is set beside the usual one in the same matches, so what the team does
// differently then can be told from what it always does. Pure: no files, no DOM.
import type { ReportMatch } from './report'
import type { Play, PlayerRole } from './types'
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

type Row = { label: string[]; n: number; counts: number[]; routes?: Map<number, Map<string, number>>; setter?: string; hitter?: string }
function bestRoute(routes?: Map<string, number>): string {
  if (!routes) return '–'
  const entries = [...routes].sort((a, b) => b[1] - a[1])
  const [path, count] = entries[0]
  const total = entries.reduce((n, entry) => n + entry[1], 0)
  return path + (entries[1]?.[1] === count ? '*' : '') + ' (' + count + '/' + total + ')'
}
const bump = (row: Row, i: number) => { row.counts[i] = (row.counts[i] ?? 0) + 1 }
// A share or rate is marked where it is this far from the usual (percentage points), over enough plays to tell.
export const APART = { points: 10, plays: 10 }
// A hitter with this much of the usual share is listed even with no play in the situation: being left out is the news.
const MISSED = 0.1
function against(n: number, of: number, usual: number, usualOf: number): string {
  const text = rate(n, of)
  if (of < APART.plays || !usualOf) return text
  const apart = Math.round((100 * n) / of) - Math.round((100 * usual) / usualOf)
  return text + (apart >= APART.points ? ' ▲' : apart <= -APART.points ? ' ▼' : '')
}
// What a setter gave each hitter, or what the team's hitters did, over all the plays counted.
interface Usual { n: number; kills: number; by: Map<string, { label: string[]; n: number; kills: number }> }
const valid = (p: Play) => p.jersey > 0 && !!p.playerKey

// A set click is measured from the team's own end line. A coded set uses its end zone.
function setZone(p: Play) {
  const c = p.startClick
  if (!c) return p.endZone
  const col = c.u < 1 / 3 ? 0 : c.u < 2 / 3 ? 1 : 2
  return (c.v < 1 / 6 ? [5, 6, 1] : c.v < 1 / 3 ? [7, 8, 9] : [4, 3, 2])[col]
}

const MARKS = '▲▼ ' + APART.points + '+ points from usual (' + APART.plays + '+ plays)'
// roleOf: a player's position by their key (the positions set by hand first), else the roster's.
// passes: clutchChoices: only the attacks made straight from a reception so evaluated; none: every attack.
export function tacticTable(type: Tactic, matches: ReportMatch[], top: number, { roleOf = () => null, passes }: { roleOf?: (key: string) => PlayerRole | null; passes?: readonly string[] } = {}): string {
  const rows = new Map<string, Row>()
  const get = (key: string[], label: string[]) => {
    const id = JSON.stringify(key)
    let row = rows.get(id)
    if (!row) { row = { label, n: 0, counts: [] }; rows.set(id, row) }
    return row
  }
  const bySetter = new Map<string, number>()
  const usual = new Map<string, Usual>() // by setter; the whole team under ''
  const addUsual = (whose: string, key: string, label: string[], p: Play) => {
    let u = usual.get(whose)
    if (!u) { u = { n: 0, kills: 0, by: new Map() }; usual.set(whose, u) }
    let one = u.by.get(key)
    if (!one) { one = { label, n: 0, kills: 0 }; u.by.set(key, one) }
    for (const c of [u, one]) { c.n++; if (p.effect === '#') c.kills++ }
  }
  let deuce = 0
  matches.forEach(({ d, side, label }, index) => {
    const other = side === '*' ? 'a' : '*'
    const name = (p: Play) => ('#' + p.jersey + ' ' + (d.players[p.side + p.jersey]?.lastName ?? '')).trim()
    let previous: Play | undefined, lastSetter = '', run = 0, setNum = 0
    const reset = () => { previous = undefined; lastSetter = ''; run = 0 }
    for (const f of rallyFacts(d)) {
      if (setNum !== f.set) { reset(); setNum = f.set }
      if (type === 'serveTargets') {
        // The team as the one served at: which of its players the opponents aim for, and what it costs.
        const receiver = f.rec[side]
        if (f.server === other && receiver && valid(receiver)) {
          const row = get([receiver.playerKey], [name(receiver)])
          row.n++
          if (f.wonBy === other) bump(row, 0)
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
        if (type === 'clutchChoices' && passes?.length && !(p.phase === 'r' && passes.includes(p.recEffect ?? ''))) continue
        if (type === 'clutchChoices') addUsual('', key, [who], p)
        if (type === 'clutchChoices' && p.score) {
          const { home, away } = p.score
          const start = f.set === 5 ? 10 : 20
          if (Math.max(home, away) >= start) {
            const row = get([key], [who])
            row.n++
            row.hitter = key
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
        if (type === 'afterFailure') addUsual(setter.playerKey, key, [name(setter), who], p)
        if (type === 'afterFailure' && previous && ['=', '/'].includes(previous.effect)) {
          const row = get([setter.playerKey, key], [name(setter), who])
          row.n++
          row.setter = setter.playerKey
          row.hitter = key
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
  // The setters alone: a libero or a hitter who sets a broken play is not choosing. Where the scout gives no
  // one who set the setter's position, everyone who set is kept rather than nothing shown.
  let settersOnly = false
  if (type === 'afterFailure') {
    const roster = new Map(matches.flatMap(({ d, side }) => Object.values(d.players).flatMap(p => (p.side === side && p.role ? [[p.key, p.role] as const] : []))))
    const setters = new Set([...usual.keys()].filter(key => (roleOf(key) ?? roster.get(key)) === 'S'))
    settersOnly = setters.size > 0
    if (settersOnly) {
      for (const key of [...usual.keys()]) if (!setters.has(key)) usual.delete(key)
      for (const [id, row] of [...rows]) if (!setters.has(row.setter!)) rows.delete(id)
    }
  }
  // Those usually used, and not once in the situation.
  for (const [whose, u] of usual) {
    if (type === 'afterFailure' ? !bySetter.get(whose) : !rows.size) continue
    for (const [key, one] of u.by) if (one.n / u.n >= MISSED) {
      const row = get(type === 'afterFailure' ? [whose, key] : [key], one.label)
      row.setter = whose
      row.hitter = key
    }
  }
  const all = [...rows.values()], total = all.reduce((s, r) => s + r.n, 0)
  const config: Record<Tactic, [string[], string]> = {
    serveTargets: [['Receiver', 'N', 'BP', 'BP%'], 'Opponents’ serves to this team · Recorded receivers only · BP = the serving opponents won the rally'],
    afterFailure: [['Setter', 'Next hitter', 'N', 'Share', 'Usual', 'Retry', 'Kill%'], (settersOnly ? 'Setters only · ' : '') + 'Next team attack within the set · Retry = same hitter · Share within each setter · Usual = share of all the setter’s sets · ' + MARKS],
    setRuns: [['Setter', 'Hitter', 'Sets', 'Runs', '2+', '3+', 'Longest'], 'Runs restart each set or when setter or hitter changes · 2+ and 3+ count runs'],
    passDirection: [['Pass', 'Set location', 'N', 'Left', 'Middle', 'Right', 'Pipe', 'Dump'], 'Estimated displacement from Z2/3, not a tracked path · R → E → A only'],
    clutchChoices: [['Hitter', 'Att.', 'Share', 'Usual', 'Kill%', 'Usual', 'Deuce', 'Share', 'Kill%'], (passes?.length ? 'First attacks after a ' + passes.join(' ') + ' reception · ' : '') + 'Either team at 20+ (set 5: 10+) · Usual = over all ' + (passes?.length ? 'such ' : '') + 'attacks · Deuce subset: both at 24+ (set 5: 14+) · ' + MARKS],
    courseChanges: [['Match', 'Hitter', 'Att.', 'Set 1', 'Set 2', 'Set 3', 'Set 4', 'Set 5'], 'Most frequent start → end zone (count/known routes) · * tied for first'],
  }
  const [head, note] = config[type]
  const ranked = all.sort((a, b) => b.n - a.n).slice(0, top)
  const body = ranked.map(({ label, n, counts, setter, hitter, routes }) => {
    const c = (i: number) => counts[i] ?? 0
    const team = usual.get(type === 'afterFailure' ? setter! : ''), own = team?.by.get(hitter!), of = bySetter.get(setter!) ?? 0
    const values = type === 'serveTargets' ? [c(0), rate(c(0), n)]
      : type === 'afterFailure' ? [against(n, of, own!.n, team!.n), rate(own!.n, team!.n), c(0), rate(c(1), n)]
      : type === 'setRuns' ? [c(0), c(1), c(2), c(3)]
      : type === 'passDirection' ? SET_TARGETS.map((_, i) => rate(c(i), n))
      : type === 'clutchChoices' ? [against(n, total, own!.n, team!.n), rate(own!.n, team!.n), against(c(0), n, own!.kills, own!.n), rate(own!.kills, own!.n), c(1), rate(c(1), deuce), rate(c(2), c(1))]
      : [1, 2, 3, 4, 5].map(set => bestRoute(routes?.get(set)))
    return '<tr>' + [...label, n, ...values].map(v => '<td>' + esc(String(v)) + '</td>').join('') + '</tr>'
  }).join('')
  // The whole of it in the last row, what each line above is read against.
  const sum = (i: number) => all.reduce((s, r) => s + (r.counts[i] ?? 0), 0), everyone = usual.get('')
  const last = type === 'serveTargets' ? ['All', total, sum(0), rate(sum(0), total)]
    : type === 'clutchChoices' && everyone ? ['Team', total, rate(total, total), '100%', rate(sum(0), total), rate(everyone.kills, everyone.n), deuce, rate(deuce, deuce), rate(sum(2), deuce)]
    : null
  const foot = last ? '<tr class="total">' + last.map(v => '<td>' + esc(String(v)) + '</td>').join('') + '</tr>' : ''
  if (!body) return '<div class="nothing">No plays match these conditions</div>'
  return '<div class="part-scope">' + note + (all.length > top ? ' · Top ' + top + ' / ' + all.length + ' by N' : '') + '</div><table class="rec" style="overflow-wrap:anywhere"><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr>' + body + foot + '</table>'
}
