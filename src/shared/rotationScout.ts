// A rotation scouting sheet: one team's side-out in each of its six rotations (P1–P6, the setter's
// position) over the chosen matches. A rally counts when the team received its serve; its rotation is
// the one at the reception. Each rotation has its side-out and first-ball side-out, a court chart
// (rotationScoutHtml draws one of four) and eight small tables, chosen from the ones below.
// Pure: no files, no DOM.
import { setterCall } from './setChart'
import { attackLine, mainCourse, rotationFormation, rotationLineup, rotationSideOut, type FormationSpot, type SideOutRate, type TeamPt } from './rotationBoard'
import { ROTATION_ORDER } from './rotationSplit'
import { serveTypeName } from './board'
import type { ParsedDVW, Play, PlayerRole } from './types'

export const TABLE_IDS = ['rec#', 'rec+', 'rec!', 'rec-', 'rec#+', 'rec!-', 'call1', 'call2', 'call3', 'trans', 'distK', 'attackers', 'combos', 'passers', 'grades', 'serves', 'late', 'points'] as const
export type TableId = typeof TABLE_IDS[number]
// The setter calls the three call tables count: the team's three most used to begin with (topCalls);
// the choices are those the matches have.
export type Calls = [string, string, string]
// The tables' names on the sheet; a call table goes by its call.
export const TABLE_TITLES: Record<TableId, string> = {
  'rec#': '# REC', 'rec+': '+ REC', 'rec!': '! REC', 'rec-': '- REC', 'rec#+': '#+ REC', 'rec!-': '!- REC', call1: 'CALL 1', call2: 'CALL 2', call3: 'CALL 3', trans: 'TRANSITION',
  distK: 'SET% / KILL%', attackers: 'ATTACKERS', combos: 'COMBINATIONS', passers: 'PASSERS', grades: 'BY RECEPTION', serves: 'BY SERVE', late: '20+ POINTS', points: 'WON / LOST',
}
// The places, down the left column and then the right: four a column, or three (taller tables).
export type PresetId = 'overall' | 'distribution' | 'attackers' | 'serving'
export const PRESETS: Record<PresetId, TableId[]> = {
  distribution: ['rec#', 'rec+', 'rec!', 'call1', 'call2', 'call3'],
  attackers: ['attackers', 'combos', 'distK', 'trans', 'rec#', 'rec+', 'rec!', 'rec-'],
  serving: ['passers', 'serves', 'grades', 'points', 'call1', 'call2', 'rec!', 'rec-'],
  overall: ['rec#+', 'rec!-', 'call1', 'call2', 'attackers', 'passers', 'grades', 'trans'],
}

// A small table: a 3 × 2 court or a few rows under their headings. n: how many it counts (in its
// heading). The court is drawn with the net at the bottom and zone 4 on the right (zones 1 6 5 over 2 3 4); a hidden place
// is one the rotation doesn't count.
export interface GridCell { zone: string; place: Place; value: string; sub?: string; hot?: boolean; hidden?: boolean }
export type TableData = { id: TableId; title: string; n: number } & ({ kind: 'grid'; cells: GridCell[]; foot?: string } | { kind: 'list'; head: string[]; rows: string[][] })

// Where an attack was hit from, across: for the colours and who the usual spiker there is.
export type Place = 'left' | 'middle' | 'right' | 'pipe'
export const PLACES: Place[] = ['left', 'middle', 'right', 'pipe']
// The court table's cell of a start zone: 4 3 2 at the net, then 7/5 8/6 9/1 behind it.
const CELL: Record<number, number> = { 4: 0, 3: 1, 2: 2, 7: 3, 5: 3, 8: 4, 6: 4, 9: 5, 1: 5 }
const PLACE_OF_CELL: Place[] = ['left', 'middle', 'right', 'left', 'pipe', 'right']
const ZONE_OF_CELL = ['Z4', 'Z3', 'Z2', 'Z5', 'Pipe', 'Z1']
const DRAWN = [5, 4, 3, 2, 1, 0] // the back row on top, the net at the bottom, zone 4 on the right (as on the chart)
// The places a rotation's distribution leaves out (not shown, not counted): zone 5 always; zone 1 with
// the setter in the back row (P1, P6, P5), zone 2 with the setter at the net (P4, P3, P2).
export const leftOut = (rot: number, cell: number) => cell === 3 || cell === ([1, 6, 5].includes(rot) ? 5 : 2)
const cellOf = (a: { play: Play }): number | undefined => (a.play.startZone === null ? undefined : CELL[a.play.startZone])

// An attack of the team in a rally it received.
export interface RotAttack { play: Play; jersey: number; first: boolean; rec: string; call: string; dump: boolean; role: PlayerRole | null; score: number; line: { from: TeamPt; to: TeamPt } | null; combo: string }
// Where a player usually attacks from in the reception phase, how often, and where they run in from.
export interface Spiker { jersey: number; place: Place; code?: string; n: number; hit: TeamPt; start: TeamPt | null; course: ReturnType<typeof mainCourse> }
export interface Rotation {
  rot: number; rate: SideOutRate
  formation: FormationSpot[]
  attacks: RotAttack[]
  recent: RotAttack[] // those of the latest RECENT matches (the chart with every course)
  spikers: Spiker[] // the usual one of each place (two attacks or more)
  shares: Partial<Record<Place, number>> // of the sets after reception (those after shareRec), 0–1
  shareN: number // how many sets the shares count
  tables: TableData[] // in the places' order
}
export const RECENT = 5
// The receptions the chart's shares count: all, or those with these evaluations.
export const SHARE_RECS = ['all', '#', '+', '!', '#+', '#+!'] as const
export type ShareRec = typeof SHARE_RECS[number]
export interface RotationScout { code: string; name: string; shareRec: ShareRec; matches: number; recent: number; dates: string[]; rotations: Rotation[] }

// A rally the team received.
interface Received { match: number; rot: number; won: boolean; grade: string; passer: number; passerKey: string; serve: string; attacks: RotAttack[]; recErr: boolean; blockPoint: boolean }

const pc = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '–')
const eff = (list: RotAttack[]) => {
  if (!list.length) return '–'
  const v = list.reduce((s, a) => s + (a.play.effect === '#' ? 1 : a.play.effect === '=' || a.play.effect === '/' ? -1 : 0), 0) / list.length
  return `${v < 0 ? '-' : ''}${Math.abs(v).toFixed(3).replace(/^0/, '')}`
}
const kills = (list: RotAttack[]) => list.filter(a => a.play.effect === '#').length
// Grouped by a key, the largest group first (ties: the key's order).
function grouped<T>(list: T[], key: (x: T) => string | number): [string, T[]][] {
  const by = new Map<string, T[]>()
  for (const x of list) { const k = String(key(x)); by.set(k, [...(by.get(k) ?? []), x]) }
  return [...by].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'en', { numeric: true }))
}

// Where the team's setter stands in the lineup at the rally: P(rotation), by player key.
function setterAt(d: ParsedDVW, side: '*' | 'a', p: Play, rot: number): string | null {
  const court = p.rallyId !== null ? d.rallies[p.rallyId]?.court : undefined
  const jersey = court ? (side === '*' ? court.home : court.away)[rot - 1] : undefined
  return jersey === undefined ? null : d.players[`${side}${jersey}`]?.key ?? `${side}${jersey}`
}

function received(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole>): Received[] {
  const out: Received[] = []
  for (const [match, d] of dvws.entries()) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    const rallies = new Map<number, Play[]>()
    for (const p of d.plays) if (p.rallyId !== null) { const l = rallies.get(p.rallyId); if (l) l.push(p); else rallies.set(p.rallyId, [p]) }
    for (const [id, plays] of rallies) {
      const rec = plays.find(p => p.side === side && p.skill === 'R')
      if (!rec) continue
      const rot = (side === '*' ? rec.homeRot : rec.awayRot) ?? 0
      if (!ROTATION_ORDER.includes(rot)) continue
      const setter = setterAt(d, side, rec, rot)
      const serve = plays.find(p => p.skill === 'S' && p.side !== side)
      const attacks: RotAttack[] = []
      plays.forEach((p, k) => {
        if (p.side !== side || p.skill !== 'A') return
        // The set before it: the team's, with the ball not over in between.
        let set: Play | null = null
        for (let j = k - 1; j >= 0 && plays[j].side === side && !'ASR'.includes(plays[j].skill); j--) if (plays[j].skill === 'E') { set = plays[j]; break }
        attacks.push({
          play: p, jersey: p.jersey, first: p.phase === 'r', rec: rec.effect, call: set ? setterCall(set) : '', dump: setter !== null && p.playerKey === setter,
          role: roles[p.playerKey] ?? d.players[`${side}${p.jersey}`]?.role ?? null,
          score: side === '*' ? p.score.home : p.score.away, line: attackLine(p), combo: p.code.slice(6, 8).replace(/~/g, ''),
        })
      })
      out.push({
        match, rot, won: d.rallies[id]?.wonBy === side, grade: rec.effect, passer: rec.jersey, passerKey: rec.playerKey, serve: serve ? serve.code.charAt(4) : '', attacks,
        recErr: plays.some(p => p.side === side && p.skill === 'R' && p.effect === '='), blockPoint: plays.some(p => p.side === side && p.skill === 'B' && p.effect === '#'),
      })
    }
  }
  return out
}

// Where the sets went on the court table (dumps are not in it: they are counted under it).
// under: the small number under each share: the kill % there, or the efficiency.
function grid(id: TableId, title: string, rot: number, attacks: RotAttack[], under?: 'kills' | 'eff', foot?: string): TableData {
  const cells: RotAttack[][] = [[], [], [], [], [], []]
  let dumps = 0
  for (const a of attacks) {
    if (a.dump) { dumps++; continue }
    const c = cellOf(a)
    if (c !== undefined && !leftOut(rot, c)) cells[c].push(a)
  }
  const n = cells.reduce((s, l) => s + l.length, 0), top = Math.max(...cells.map(l => l.length))
  const note = [foot, dumps ? `dump ${dumps}` : ''].filter(Boolean).join(' · ')
  return {
    id, title, n, kind: 'grid', ...(note ? { foot: note } : {}),
    cells: DRAWN.map(i => {
      const l = cells[i], at = { zone: ZONE_OF_CELL[i], place: PLACE_OF_CELL[i] }
      if (leftOut(rot, i)) return { ...at, value: '', hidden: true }
      return { ...at, value: n ? pc(l.length, n) : '', ...(under && l.length ? { sub: under === 'kills' ? `K ${pc(kills(l), l.length)}` : eff(l) } : {}), ...(l.length && l.length === top ? { hot: true } : {}) }
    }),
  }
}

const GRADE_ROWS = ['#', '+', '!', '-'] // the receptions the team passed in play

// The attacks player by player (the same person across matches, whatever number they wore), most
// first, each under the number they wore last.
export const byPlayer = (list: RotAttack[]): [number, RotAttack[]][] => grouped(list, a => a.play.playerKey).map(([, l]) => [l[l.length - 1].jersey, l])

function table(id: TableId, rot: number, rallies: Received[], calls: Calls, withEff = false): TableData {
  const under = withEff ? 'eff' : undefined
  const all = rallies.flatMap(r => r.attacks), first = all.filter(a => a.first)
  const list = (head: string[], rows: string[][], n: number): TableData => ({ id, title: TABLE_TITLES[id], n, kind: 'list', head, rows })
  switch (id) {
    case 'rec#': case 'rec+': case 'rec!': case 'rec-': case 'rec#+': case 'rec!-': {
      const grades = id.slice(3)
      return grid(id, TABLE_TITLES[id], rot, first.filter(a => grades.includes(a.rec)), under)
    }
    case 'call1': case 'call2': case 'call3': {
      const call = calls[Number(id.slice(4)) - 1]
      return grid(id, call, rot, first.filter(a => a.call === call), under)
    }
    case 'trans': return grid(id, TABLE_TITLES[id], rot, all.filter(a => !a.first), under)
    case 'distK': return grid(id, TABLE_TITLES[id], rot, first, 'kills')
    case 'late': {
      const late = all.filter(a => a.score >= 20)
      return grid(id, TABLE_TITLES[id], rot, late, under, byPlayer(late).slice(0, 2).map(([j, l]) => `#${j} ${pc(l.length, late.length)}`).join(' '))
    }
    case 'attackers': return list(['#', 'Att', 'K%', 'Eff'], byPlayer(all).slice(0, 4).map(([j, l]) => [String(j), String(l.length), pc(kills(l), l.length), eff(l)]), all.length)
    case 'combos': {
      const coded = all.filter(a => a.combo)
      return list(['Combo', 'Att', 'K%', 'Eff'], grouped(coded, a => a.combo).slice(0, 4).map(([c, l]) => [c, String(l.length), pc(kills(l), l.length), eff(l)]), coded.length)
    }
    case 'passers': return list(['#', 'Rec', '#+%', 'SO%'], grouped(rallies, r => r.passerKey).slice(0, 4).map(([, l]) =>
      [String(l[l.length - 1].passer), String(l.length), pc(l.filter(r => r.grade === '#' || r.grade === '+').length, l.length), pc(l.filter(r => r.won).length, l.length)]), rallies.length)
    case 'grades': return list(['Rec', 'N', 'SO', 'FBSO'], GRADE_ROWS.map(g => {
      const l = rallies.filter(r => r.grade === g)
      return [g, String(l.length), pc(l.filter(r => r.won).length, l.length), pc(l.filter(r => r.attacks.find(a => a.first)?.play.effect === '#').length, l.length)]
    }), rallies.filter(r => GRADE_ROWS.includes(r.grade)).length)
    case 'serves': {
      const typed = rallies.filter(r => r.serve)
      return list(['Serve', 'N', '#+%', 'SO'], grouped(typed, r => serveTypeName(r.serve)).slice(0, 4).map(([name, l]) =>
        [name, String(l.length), pc(l.filter(r => r.grade === '#' || r.grade === '+').length, l.length), pc(l.filter(r => r.won).length, l.length)]), typed.length)
    }
    case 'points': {
      const won = rallies.filter(r => r.won), lost = rallies.filter(r => !r.won)
      const killed = won.filter(r => r.attacks.some(a => a.play.effect === '#')).length, blocked = won.filter(r => r.blockPoint && !r.attacks.some(a => a.play.effect === '#')).length
      const recErr = lost.filter(r => r.recErr).length, atkErr = lost.filter(r => !r.recErr && r.attacks.some(a => a.play.effect === '=')).length
      const stuffed = lost.filter(r => !r.recErr && !r.attacks.some(a => a.play.effect === '=') && r.attacks.some(a => a.play.effect === '/')).length
      return list(['Won', '', 'Lost', ''], [
        ['Kill', String(killed), 'Rec err', String(recErr)],
        ['Block', String(blocked), 'Att err', String(atkErr)],
        ['Other', String(won.length - killed - blocked), 'Blocked', String(stuffed)],
        ['Total', String(won.length), 'Other', String(lost.length - recErr - atkErr - stuffed)],
      ], rallies.length)
    }
  }
}

const mean = (ps: TeamPt[]): TeamPt => ({ u: ps.reduce((s, p) => s + p.u, 0) / ps.length, v: ps.reduce((s, p) => s + p.v, 0) / ps.length })
const placeOf = (a: RotAttack): Place | null => { const c = cellOf(a); return c === undefined || a.dump ? null : PLACE_OF_CELL[c] }

function spikers(attacks: RotAttack[], formation: FormationSpot[]): Spiker[] {
  const out: Spiker[] = [], used = new Set<number>()
  const byPlace = PLACES.map(place => ({ place, list: attacks.filter(a => a.first && placeOf(a) === place) })).sort((a, b) => b.list.length - a.list.length)
  for (const { place, list } of byPlace) {
    const top = grouped(list, a => a.jersey).find(([j, l]) => l.length >= 2 && !used.has(+j))
    if (!top) continue
    const jersey = +top[0], lines = top[1].flatMap(a => (a.line ? [a.line] : []))
    if (!lines.length) continue
    used.add(jersey)
    const code = grouped(top[1].filter(a => a.combo), a => a.combo)[0]?.[0] // the attack code they hit most from here
    out.push({ jersey, place, ...(code ? { code } : {}), n: top[1].length, hit: mean(lines.map(l => l.from)), start: formation.find(s => s.jersey === jersey)?.at ?? null, course: mainCourse(lines) })
  }
  return out.sort((a, b) => PLACES.indexOf(a.place) - PLACES.indexOf(b.place))
}

// The setter calls in these matches' attacks of the team (after a reception), the most used first, to
// choose the call tables' from.
export function teamCalls(dvws: ParsedDVW[], code: string): { call: string; n: number }[] {
  const first = received(dvws.filter(d => d.teams.some(t => t.code.toUpperCase() === code.toUpperCase())), code, {})
    .flatMap(r => r.attacks.filter(a => a.first && a.call))
  return grouped(first, a => a.call).map(([call, l]) => ({ call, n: l.length }))
}
// The three most used of them ('' for a place the team has no call for).
export const topCalls = (choices: { call: string }[]): Calls => [0, 1, 2].map(i => choices[i]?.call ?? '') as Calls

// The team's rotations over these matches (the team by its code), each with the tables in these places.
// roles: positions set by hand, by player key, over the rosters'.
export function rotationScout(dvws: ParsedDVW[], code: string, tables: TableId[] = PRESETS.overall, o: { roles?: Record<string, PlayerRole>; calls?: Calls; shareRec?: ShareRec; eff?: boolean } = {}): RotationScout | null {
  const mine = dvws.filter(d => d.teams.some(t => t.code.toUpperCase() === code.toUpperCase()))
  if (!mine.length) return null
  const team = mine[0].teams.find(t => t.code.toUpperCase() === code.toUpperCase())!
  const rallies = received(mine, code, o.roles ?? {}), rates = rotationSideOut(mine, code)
  const latest = new Set(mine.map((d, i) => ({ i, date: d.date ?? '' })).sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT).map(x => x.i))
  const shareRec = o.shareRec ?? 'all'
  const calls = o.calls ?? topCalls(grouped(rallies.flatMap(r => r.attacks.filter(a => a.first && a.call)), a => a.call).map(([call]) => ({ call })))
  const rotations = ROTATION_ORDER.map((rot): Rotation => {
    const here = rallies.filter(r => r.rot === rot), attacks = here.flatMap(r => r.attacks)
    const lineup = rotationLineup(mine, code, rot)
    const formation = rotationFormation(mine, code, rot, lineup, lineup?.players[rot - 1]?.key ?? '')
    const sets = attacks.filter(a => a.first && placeOf(a) !== null && !leftOut(rot, cellOf(a)!) && (shareRec === 'all' || (a.rec !== '' && shareRec.includes(a.rec))))
    const shares = Object.fromEntries(PLACES.map(p => [p, sets.length ? sets.filter(a => placeOf(a) === p).length / sets.length : 0]))
    const recent = here.filter(r => latest.has(r.match)).flatMap(r => r.attacks)
    return { rot, rate: rates[rot], formation, attacks, recent, spikers: spikers(attacks, formation), shares, shareN: sets.length, tables: tables.map(id => table(id, rot, here, calls, o.eff)) }
  })
  return { code: code.toUpperCase(), name: team.name || team.code, shareRec, matches: mine.length, recent: latest.size, dates: [...new Set(mine.flatMap(d => (d.date ? [d.date] : [])))].sort(), rotations }
}
