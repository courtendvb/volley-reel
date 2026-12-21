// A serve scouting sheet: one team's servers over the chosen matches, a card each with where their
// serves went (drawn on the receiving court), their efficiency, error and ace rates, the kinds of
// serve they used and where they aimed. Laid out like the staff's hand-made sheets: setters and
// opposites in the first row, outside hitters in the second, middles in the third, the rest after.
// Pure: no files, no DOM. serveScoutHtml draws it as one A4 landscape page for the screen and the PDF.
import { seasonMarks } from './seasonColors'
import { serveZoneMarker } from './presets'
import { SERVE_WEIGHTS } from './report'
import type { ParsedDVW, Play, Player, PlayerRole } from './types'

export type ServeType = 'jump' | 'float'
export const SERVE_TYPES: ServeType[] = ['jump', 'float']
// The serve's type from its code (the fifth character), as the team's scouts code them: Q jump,
// M float (SM, jump float), H float (SH, standing float).
export const serveTypeOf = (code: string): ServeType | null => {
  const c = code.charAt(4)
  return c === 'Q' ? 'jump' : c === 'M' || c === 'H' ? 'float' : null
}
export const TYPE_NAMES: Record<ServeType, string> = { jump: 'Jump', float: 'Float' }

export type Course = 1 | 2 | 3 | 4 // Zone1, Zone6, Zone5, short (presets.ts serveZoneMarker)
export const COURSES: Course[] = [1, 2, 3, 4]
export const COURSE_NAMES: Record<Course, string> = { 1: 'Zone1', 2: 'Zone6', 3: 'Zone5', 4: 'Short' }

// A serve on the receiving court as the receivers see it from behind their own end line: x across
// (0 their left, 1 their right), depth from the net (0) to their end line (1). from: where the
// server stood, on the same x; fromDepth: how far from the net on the server's side (1 their end line,
// more: behind it). short: it went short (zones 2 3 4 and the near half of 7 8 9).
// color: drawn in this colour rather than its type's (an attack's line, by its result).
export interface ServeLine { from: number; fromDepth: number; x: number; depth: number; type: ServeType | null; ace: boolean; short: boolean; color?: string; dot?: string } // dot: the landing point's colour, where it differs

export interface ServeCounts { n: number; err: number; ace: number; pos: number; idx: number; brk: number } // pos: # / + (the pass broken); idx: every serve's SERVE_WEIGHTS added up; brk: serves whose rally the team won
export interface Server {
  key: string; jersey: number; name: string; role: PlayerRole | null
  player: Player | null // the roster's entry (the latest match's), for finding their photo
  counts: ServeCounts
  types: Partial<Record<ServeType, number>> // serves of each type
  courses: Partial<Record<Course, number>> // in-play serves by where they went
  lines: ServeLine[] // the in-play serves with a known landing place
  serves: { play: Play; won: boolean }[] // every serve counted above, for counting some of them alone (serverOf)
}
export interface ServeScout { code: string; name: string; matches: number; dates: string[]; total: ServeCounts; servers: Server[] }

// Efficiency: the serves that broke the pass or scored (# / +) minus the errors, of all serves.
export const eff = (c: ServeCounts) => (c.n ? (c.ace + c.pos - c.err) / c.n : 0)

// The serve index (weights ÷ serves) as the staff write it, '.523' (1.000 for a perfect one); '–' with no serves.
export const serveIdx = (c: ServeCounts) => (c.n ? (c.idx / c.n).toFixed(3).replace(/^0\./, '.') : '–')

// An ace rate of this much or more is shown in red.
export const ACE_HOT = 0.07
export const aceHot = (c: ServeCounts) => c.n > 0 && Math.round((c.ace / c.n) * 100) >= ACE_HOT * 100 // by the rounded percent shown

// Zone centres, as the receivers see their court: x across, depth from the net. Where the server
// stood (their own zones 1, 9, 6, 7, 5) across, seen from the receivers' end.
export const LAND: Record<number, [number, number]> = {
  4: [1 / 6, 1 / 6], 3: [0.5, 1 / 6], 2: [5 / 6, 1 / 6], 7: [1 / 6, 0.5], 8: [0.5, 0.5], 9: [5 / 6, 0.5], 5: [1 / 6, 5 / 6], 6: [0.5, 5 / 6], 1: [5 / 6, 5 / 6],
}
const STAND: Record<number, number> = { 1: 0.15, 9: 0.33, 6: 0.5, 7: 0.67, 5: 0.85 }
// A small spread for serves placed by their zone only, so they don't all sit on one point.
export const spread = (id: number, k: number) => (((id * 2654435761 + k * 40503) >>> 0) % 1000 / 1000 - 0.5) * 0.18
// The quarters of a zone on the far court, as the line's x and depth see them (codeEdit.ts zoneAt).
const QUARTER: Record<string, [number, number]> = { A: [1, 1], B: [1, -1], C: [-1, -1], D: [-1, 1] }
// Where a ball coded by zone alone is drawn: in the zone, or in its quarter when the sub-zone is coded.
export function zoneLanding(p: { id: number; endZone: number | null; endSub: string | null }): [number, number] | null {
  const c = p.endZone ? LAND[p.endZone] : undefined
  if (!c) return null
  const q = p.endSub ? QUARTER[p.endSub] : undefined, k = q ? 0.5 : 1
  return [c[0] + (q ? q[0] / 12 : 0) + spread(p.id, 1) * k, c[1] + (q ? q[1] / 12 : 0) + spread(p.id, 2) * k]
}
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// A serve's line: from the scout's clicks when it has them (seen from the server's side: turned), else
// from its zones. null: where it landed is not known, or it was an error.
export function serveLine(p: Play): ServeLine | null {
  if (p.effect === '=') return null
  const type = serveTypeOf(p.code), ace = p.effect === '#'
  let x: number, depth: number
  if (p.endClick && p.endClick.v > 0.45) { x = 1 - p.endClick.u; depth = (p.endClick.v - 0.5) * 2 }
  else if (zoneLanding(p)) [x, depth] = zoneLanding(p)!
  else return null
  const clicked = p.startClick && p.startClick.v < 0.2 ? p.startClick : null
  const from = clicked ? 1 - clicked.u : p.startZone && STAND[p.startZone] !== undefined ? STAND[p.startZone] : 0.5
  // The server's side as the server sees it: their end line at v 0, the net at 0.5, behind the line below 0.
  const fromDepth = clicked ? 1 - clicked.v * 2 : 1.12
  return { from: clamp(from, -0.1, 1.1), fromDepth: clamp(fromDepth, 0.6, 1.4), x: clamp(x, -0.05, 1.05), depth: clamp(depth, 0, 1.05), type, ace, short: serveZoneMarker(p) === 4, ...seasonMarks('S', p.effect) }
}

const zero = (): ServeCounts => ({ n: 0, err: 0, ace: 0, pos: 0, idx: 0, brk: 0 })
type Tally = Pick<Server, 'counts' | 'types' | 'courses' | 'lines' | 'serves'>
const noServes = (): Tally => ({ counts: zero(), types: {}, courses: {}, lines: [], serves: [] })
const count = (c: ServeCounts, p: Play, won: boolean) => { c.n++; if (won) c.brk++; c.idx += SERVE_WEIGHTS[p.effect] ?? 0; if (p.effect === '=') c.err++; else if (p.effect === '#') c.ace++; else if (p.effect === '/' || p.effect === '+') c.pos++ }

function addServe(s: Tally, p: Play, won: boolean): void {
  s.serves.push({ play: p, won })
  count(s.counts, p, won)
  const type = serveTypeOf(p.code)
  if (type) s.types[type] = (s.types[type] ?? 0) + 1
  const course = serveZoneMarker(p) as Course | null
  if (course) s.courses[course] = (s.courses[course] ?? 0) + 1
  const line = serveLine(p)
  if (line) s.lines.push(line)
}
// The server with only some of their serves counted.
export function serverOf(s: Server, keep: (p: Play) => boolean): Server {
  const some: Server = { ...s, ...noServes() }
  for (const x of s.serves) if (keep(x.play)) addServe(some, x.play, x.won)
  return some
}

// Where servers stand, from their own right to their left, and the kinds of serve the codes tell apart.
export const START_ZONES = [1, 9, 6, 7, 5] as const
export type StartZone = typeof START_ZONES[number]
export const SERVE_KINDS = ['jump', 'jumpFloat', 'standFloat'] as const
export type ServeKind = typeof SERVE_KINDS[number]
export const serveKindOf = (code: string): ServeKind | null => ({ Q: 'jump', M: 'jumpFloat', H: 'standFloat' } as const)[code.charAt(4)] ?? null
// The start zone as coded; not coded, the one nearest the scout's click behind the end line.
export function startZoneOf(p: Play): StartZone | null {
  if (p.startZone) return START_ZONES.find(z => z === p.startZone) ?? null
  if (!p.startClick || p.startClick.v >= 0.2) return null
  const from = 1 - p.startClick.u
  return [...START_ZONES].sort((a, b) => Math.abs(STAND[a] - from) - Math.abs(STAND[b] - from))[0]
}

// The team's servers over these matches (the team by its code). roles: positions set by hand in
// the project, by player key, over the rosters'.
export function serveScout(dvws: ParsedDVW[], code: string, roles: Record<string, PlayerRole> = {}): ServeScout | null {
  const by = new Map<string, Server>(), total = zero(), dates = new Set<string>()
  let name = '', matches = 0
  for (const d of dvws) {
    const i = d.teams.findIndex(t => t.code.toUpperCase() === code.toUpperCase())
    if (i < 0) continue
    const side = i === 0 ? '*' : 'a'
    matches++; name ||= d.teams[i].name || d.teams[i].code
    if (d.date) dates.add(d.date)
    const roster = Object.values(d.players).filter(p => p.side === side)
    const winner = new Map((d.rallies ?? []).map(r => [r.id, r.wonBy]))
    for (const p of d.plays) {
      if (p.skill !== 'S' || p.side !== side) continue
      const pl = roster.find(r => r.jersey === p.jersey)
      const key = p.playerKey || pl?.key || `${side}${p.jersey}`
      let s = by.get(key)
      if (!s) {
        s = { key, jersey: p.jersey, name: pl ? [pl.firstName, pl.lastName].filter(Boolean).join(' ') : '', role: null, player: pl ?? null, ...noServes() }
        by.set(key, s)
      }
      s.jersey = p.jersey // the latest match's number
      if (pl) s.player = pl
      s.role = roles[key] ?? pl?.role ?? s.role
      const won = p.rallyId !== null && winner.get(p.rallyId) === side
      addServe(s, p, won); count(total, p, won)
    }
  }
  if (!matches) return null
  return { code: code.toUpperCase(), name, matches, dates: [...dates].sort(), total, servers: [...by.values()].filter(s => s.role !== 'L') }
}

// The sheet's pages: rows of four places (null: left empty). The first page is fixed: the two setters
// and the two opposites who served the most, the four outside hitters who served the most, then three
// middles and, in the last place, whichever served more of the fourth middle and the fifth outside
// hitter. Everyone else goes on the next pages, four to a row and three rows to a page, by position
// (S, OP, OH, MB, the rest) and the most serves first.
export const PER_ROW = 4, ROWS_PER_PAGE = 3
const ROLE_ORDER: (PlayerRole | null)[] = ['S', 'OP', 'OH', 'MB']
export function sheetPages(servers: Server[]): (Server | null)[][][] {
  const most = (role: PlayerRole) => servers.filter(s => s.role === role).sort((a, b) => b.counts.n - a.counts.n)
  const [st, op, oh, mb] = [most('S'), most('OP'), most('OH'), most('MB')]
  const slot = (list: Server[], i: number) => list[i] ?? null
  const fourthMb = slot(mb, 3), fifthOh = slot(oh, 4)
  const last = fourthMb && fifthOh ? (fifthOh.counts.n > fourthMb.counts.n ? fifthOh : fourthMb) : fourthMb ?? fifthOh
  const first: (Server | null)[][] = [
    [slot(st, 0), slot(st, 1), slot(op, 0), slot(op, 1)],
    [slot(oh, 0), slot(oh, 1), slot(oh, 2), slot(oh, 3)],
    [slot(mb, 0), slot(mb, 1), slot(mb, 2), last],
  ]
  // Whoever has no position (the DVW's roster and 設定 say none) fills the places left empty, most serves first.
  const unplaced = servers.filter(s => !s.role).sort((a, b) => b.counts.n - a.counts.n)
  for (const row of first) for (let i = 0; i < row.length && unplaced.length; i++) if (!row[i]) row[i] = unplaced.shift()!
  const placed = new Set(first.flat().filter(Boolean))
  const rank = (s: Server) => { const i = ROLE_ORDER.indexOf(s.role); return i < 0 ? ROLE_ORDER.length : i }
  const rest = servers.filter(s => !placed.has(s)).sort((a, b) => rank(a) - rank(b) || b.counts.n - a.counts.n)
  const pages: (Server | null)[][][] = [first]
  for (let i = 0; i < rest.length; i += PER_ROW * ROWS_PER_PAGE) {
    const chunk = rest.slice(i, i + PER_ROW * ROWS_PER_PAGE), rows: (Server | null)[][] = []
    for (let k = 0; k < chunk.length; k += PER_ROW) rows.push(chunk.slice(k, k + PER_ROW))
    pages.push(rows)
  }
  return pages
}

// What the sheet writes under a card, as the staff did by hand: the kinds of serve (each with its
// share when they used more than one), the main course, and short serves.
export interface CardNotes { types: { type: ServeType; share: number }[]; main: string | null; short: 'many' | 'some' | null; one: boolean }
export function cardNotes(s: Server): CardNotes {
  const typed = SERVE_TYPES.reduce((a, t) => a + (s.types[t] ?? 0), 0)
  const types = SERVE_TYPES.filter(t => s.types[t]).map(t => ({ type: t, share: s.types[t]! / typed })).filter(x => x.share >= 0.05).sort((a, b) => b.share - a.share)
  const placed = COURSES.reduce((a, c) => a + (s.courses[c] ?? 0), 0)
  const share = (c: Course) => (placed ? (s.courses[c] ?? 0) / placed : 0)
  const deep = ([1, 2, 3] as Course[]).filter(c => share(c) >= 0.45)
  const main = placed < 3 ? null : deep.length ? `${COURSE_NAMES[deep[0]]} Main` : ([1, 2, 3] as Course[]).every(c => share(c) >= 0.15) ? 'All Court' : null
  const sh = share(4)
  return { types, main, short: placed < 3 ? null : sh >= 0.35 ? 'many' : sh >= 0.2 ? 'some' : null, one: s.counts.n === 1 }
}
