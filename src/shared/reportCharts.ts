// The custom report's graphs (customReport.ts): the team's numbers match by match as lines, and how its
// attacks are shared out as a ring. Drawn as SVG for the A4 pages and their PDF. Pure: no DOM.
import { percent, sideOutReport } from './analysis'
import type { ReportMatch } from './report'
import { setTarget, SET_COLORS } from './setChart'
import { inkOn, placeColor } from './seasonColors'
import type { Play, PlayerRole } from './types'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Told apart in print and by most colour-blind readers; in order of use.
export const CHART_COLORS = ['#2563EB', '#DC2626', '#059669', '#D97706', '#7C3AED', '#0891B2', '#DB2777', '#64748B']

// ---- the team match by match ---------------------------------------------------------------------
// so: side-out; bp: break point; fbso: first-ball side-out of the receptions; kill: attack kill rate;
// recGood: receptions # and +; ace and serveErr: of the serves.
export const TREND_LINES = ['so', 'bp', 'fbso', 'kill', 'recGood', 'ace', 'serveErr'] as const
export type TrendLine = typeof TREND_LINES[number]
export const DEFAULT_LINES: TrendLine[] = ['so', 'bp']
export const TREND_NAMES: Record<TrendLine, string> = { so: 'SO%', bp: 'BP%', fbso: 'FBSO%', kill: 'Kill%', recGood: 'Rec. #+%', ace: 'Ace%', serveErr: 'Serve err.%' }
export interface TrendPoint { label: string; date: string; vs: string; values: Record<TrendLine, number | null> }

// The other team as short as it reads: its code, or the first word of its name when the code is a number.
const vsName = (t: { code?: string; name?: string } | undefined) => (t?.code && /[A-Za-z]/.test(t.code) ? t.code : t?.name?.split(/\s+/)[0] || t?.code || '')
const share = (n: number, of: number) => (of ? (n / of) * 100 : null)
// Each match, oldest first: the team's share of each, null where there was nothing to count.
export function trendPoints(list: ReportMatch[]): TrendPoint[] {
  const so = sideOutReport(list).team.rows
  return list.map((m, i) => {
    const own = m.d.plays.filter(p => p.side === m.side), of = (skill: string, ...effects: string[]) => {
      const ps = own.filter(p => p.skill === skill)
      return [ps.filter(p => effects.includes(p.effect)).length, ps.length] as const
    }
    const x = so[i], [kill, att] = of('A', '#'), [good, rec] = of('R', '#', '+'), [ace, serves] = of('S', '#'), [err] = of('S', '=')
    const vs = m.d.teams[m.side === '*' ? 1 : 0]
    return {
      label: m.label, date: m.d.date ?? '', vs: vsName(vs),
      values: { so: share(x.soWon, x.oppServe), bp: share(x.bpWon, x.serve), fbso: share(x.firstKill, x.rec), kill: share(kill, att), recGood: share(good, rec), ace: share(ace, serves), serveErr: share(err, serves) },
    }
  })
}

// The lines across the matches on a 0–100% scale, each named at its right end with its last value.
// Wide: a part across the page (more room for the matches' names). One match or none: the numbers alone.
export function trendSvg(points: TrendPoint[], lines: TrendLine[], wide: boolean): string {
  const shown = lines.length ? lines : DEFAULT_LINES
  if (points.length < 2) {
    const p = points[0]
    return `<div class="trend-one">${shown.map((l, i) => `<span><i style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></i>${TREND_NAMES[l]} <b>${p?.values[l] === null || !p ? '–' : `${Math.round(p.values[l]!)}%`}</b></span>`).join('')}</div>`
  }
  const W = wide ? 720 : 340, H = 190, L = 30, R = 58, T = 10, B = 34
  const x = (i: number) => L + ((W - L - R) * i) / (points.length - 1), y = (v: number) => T + ((H - T - B) * (100 - v)) / 100
  const grid = [0, 25, 50, 75, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#94A3B8' : '#E2E8F0'}" stroke-width="${v === 0 ? 1 : 0.8}"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end" font-size="8.5" fill="#64748B">${v}%</text>`).join('')
  // Every match's name when they fit; else every second or third, the last always.
  const step = Math.max(1, Math.ceil(points.length / Math.floor((W - L - R) / (wide ? 46 : 40))))
  const day = (d: string) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(d); return m ? `${m[1]}/${m[2]}` : d.slice(0, 5) }
  const names = points.map((p, i) => (i % step && i !== points.length - 1 ? '' : `<text x="${x(i)}" y="${H - B + 13}" text-anchor="middle" font-size="8.5" fill="#334155">${esc(day(p.date))}</text><text x="${x(i)}" y="${H - B + 24}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0F172A">${esc(p.vs.slice(0, 10))}</text>`)).join('')
  // The end labels kept apart so they never sit on each other.
  const ends = shown.map((l, k) => { const last = [...points].reverse().find(p => p.values[l] !== null); return { l, k, v: last?.values[l] ?? null } }).filter(e => e.v !== null)
  const placed = [...ends].sort((a, b) => y(a.v!) - y(b.v!)).reduce<{ k: number; at: number }[]>((out, e) => [...out, { k: e.k, at: Math.max(y(e.v!), (out[out.length - 1]?.at ?? -Infinity) + 11) }], [])
  const paths = shown.map((l, k) => {
    const c = CHART_COLORS[k % CHART_COLORS.length], pts = points.map((p, i) => (p.values[l] === null ? null : [x(i), y(p.values[l]!)] as const))
    const runs: string[] = []; let run = ''
    for (const p of pts) { if (!p) { if (run) runs.push(run); run = ''; continue } run += `${run ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}` }
    if (run) runs.push(run)
    const e = ends.find(x => x.k === k), at = placed.find(p => p.k === k)?.at
    return runs.map(d => `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`).join('')
      + pts.map(p => (p ? `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="#FFFFFF" stroke="${c}" stroke-width="1.6"/>` : '')).join('')
      + (e && at !== undefined ? `<text x="${W - R + 6}" y="${at + 3}" font-size="9" font-weight="700" fill="${c}">${TREND_NAMES[l]} ${Math.round(e.v!)}%</text>` : '')
  }).join('')
  return `<svg class="graph" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${grid}${names}${paths}</svg>`
}

// ---- how the attacks are shared out --------------------------------------------------------------
// player: by attacker; position: by the attacker's position; place: where they were set (Zone4, Quick,
// Zone2/1, Pipe; the setter's own attacks apart). phase: all the attacks, those in the reception phase,
// or the transition ones.
export const PIE_SPLITS = ['player', 'position', 'place'] as const
export type PieSplit = typeof PIE_SPLITS[number]
export const PIE_PHASES = ['all', 'rec', 'trans'] as const
export type PiePhase = typeof PIE_PHASES[number]
export interface Slice { label: string; n: number; color?: string } // color: the slice's own (a set place's, the season's), else the chart's palette
const POSITION_NAMES: Partial<Record<PlayerRole, string>> = { OH: 'Outside', OP: 'Opposite', MB: 'Middle', S: 'Setter' }
const PLACE_NAMES = { left: 'Zone4', middle: 'Quick', right: 'Zone2/1', pipe: 'Pipe', dump: 'Setter', other: 'Other' } as const
const PLACE_ORDER = ['left', 'middle', 'right', 'pipe', 'dump', 'other'] as const
const POSITION_ORDER = ['Outside', 'Opposite', 'Middle', 'Setter', 'Other']

// roleOf: a player's position by their key (the positions set by hand first). names: the players as the
// sheet's tables write them, by key. A player is one slice under their key, however each scout spells them.
export function pieSlices(list: ReportMatch[], split: PieSplit, phase: PiePhase, roleOf: (key: string) => PlayerRole | null = () => null, names: Map<string, string> = new Map()): Slice[] {
  const by = new Map<string, number>(), named = new Map<string, string>()
  const add = (label: string) => by.set(label, (by.get(label) ?? 0) + 1)
  for (const m of list) {
    m.d.plays.forEach((p, i) => {
      if (p.skill !== 'A' || p.side !== m.side) return
      if (phase === 'rec' && p.phase !== 'r') return
      if (phase === 'trans' && p.phase === 'r') return
      if (split === 'player') {
        const x = m.d.players[`${p.side}${p.jersey}`], key = p.playerKey || x?.key || `${p.side}${p.jersey}`
        named.set(key, names.get(key) ?? `${p.jersey} ${x?.lastName || x?.firstName || ''}`.trim())
        add(key)
      } else if (split === 'position') add(POSITION_NAMES[roleOf(p.playerKey) ?? 'L'] ?? 'Other')
      else add(PLACE_NAMES[placeOf(m.d.plays, i) ?? 'other'])
    })
  }
  const order = (s: Slice) => (split === 'place' ? PLACE_ORDER.findIndex(k => PLACE_NAMES[k] === s.label) : split === 'position' ? POSITION_ORDER.indexOf(s.label) : 0)
  const colorOf = (label: string) => { const k = PLACE_ORDER.find(x => PLACE_NAMES[x] === label); return split === 'place' && k && k !== 'other' ? placeColor(k, SET_COLORS[k]) : undefined }
  const out = [...by].map(([label, n]) => ({ label: named.get(label) ?? label, n, ...(colorOf(label) ? { color: colorOf(label) } : {}) }))
  return split === 'player' ? out.sort((a, b) => b.n - a.n) : out.sort((a, b) => order(a) - order(b))
}
// Where an attack was set: by the set before it in the rally (its code, or where it was hit from).
function placeOf(plays: Play[], i: number) {
  const a = plays[i], set = plays.slice(0, i).reverse().find(q => q.rallyId === a.rallyId && q.side === a.side && q.skill !== 'A')
  return setTarget(a, set?.skill === 'E' ? set.playerKey : '', set?.skill === 'E' ? set : null)
}

// A ring: the attacks' shares round it, the number of them in the middle, and what each colour is
// beside it (wide) or under it. More than MOST slices: the smallest go together as Others.
const MOST = 8
export function pieSvg(slices: Slice[], wide: boolean): string {
  const all = slices.reduce((t, s) => t + s.n, 0)
  if (!all) return '<div class="trend-one"><span>No attacks</span></div>'
  const kept = slices.length > MOST ? [...slices.slice(0, MOST - 1), { label: 'Others', n: slices.slice(MOST - 1).reduce((t, s) => t + s.n, 0) }] : slices
  const R = 62, r = 36, cx = 70, cy = 70
  let a0 = -Math.PI / 2
  const arcs = kept.map((s, i) => {
    const c = s.color ?? CHART_COLORS[i % CHART_COLORS.length], a1 = a0 + (2 * Math.PI * s.n) / all, big = a1 - a0 > Math.PI ? 1 : 0
    const p = (rad: number, ang: number) => `${(cx + rad * Math.cos(ang)).toFixed(2)} ${(cy + rad * Math.sin(ang)).toFixed(2)}`
    const d = s.n === all ? `M${cx - R} ${cy}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0ZM${cx - r} ${cy}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`
      : `M${p(R, a0)}A${R} ${R} 0 ${big} 1 ${p(R, a1)}L${p(r, a1)}A${r} ${r} 0 ${big} 0 ${p(r, a0)}Z`
    const mid = (a0 + a1) / 2, pc = Math.round((s.n / all) * 100)
    const label = pc >= 7 ? `<text x="${(cx + ((R + r) / 2) * Math.cos(mid)).toFixed(1)}" y="${(cy + ((R + r) / 2) * Math.sin(mid) + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="${inkOn(c)}">${pc}%</text>` : ''
    a0 = a1
    return `<path d="${d}" fill="${c}" fill-rule="evenodd" stroke="#FFFFFF" stroke-width="1.2"/>${label}`
  }).join('')
  const ring = `<svg class="ring" viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">${arcs}<text x="${cx}" y="${cy + 2}" text-anchor="middle" font-size="17" font-weight="800" fill="#0F172A">${all}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="8.5" fill="#64748B">attacks</text></svg>`
  const key = `<table class="ring-key">${kept.map((s, i) => `<tr><td><i style="background:${s.color ?? CHART_COLORS[i % CHART_COLORS.length]}"></i>${esc(s.label)}</td><td>${s.n}</td><td><b>${percent(s.n, all)}</b></td></tr>`).join('')}</table>`
  return `<div class="pie${wide ? ' wide' : ''}">${ring}${key}</div>`
}
