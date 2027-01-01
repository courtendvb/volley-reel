// More of the custom report's parts (customReportHtml.ts draws them in its cells): the attack by
// combination, the team's habits (insights), the setter's places by rotation, the team against its
// opponents, the points won and lost, the score through each set, the late game, a player's card, a
// QR code and a video button. Each is worked out from the team's side in the matches (ReportMatch)
// and drawn as HTML or SVG. Pure: no files, no DOM.
import { attackDetailReport, countAttacks, efficiency as attackEff, other, percent, rallyFacts, type RallyFact } from './analysis'
import { better, compareRows, skillCounts, type SkillCounts } from './compare'
import { buildRefs } from './filter'
import { findInsights, type Insight } from './insights'
import { foldBack, setChart, setPlaceName, SET_COLORS, SET_TARGETS, type SetChart, type SetFilter } from './setChart'
import { apartFrom, placeColor } from './seasonColors'
import { killRate, efficiency, type Attacker } from './attackTable'
import type { Receiver } from './receptionTable'
import type { Server } from './serveTable'
import type { SheetPlayer } from './playerSheet'
import { setterOf, type SetCounts } from './setScout'
import type { ReportMatch } from './report'
import type { Play, ProjectSettings, Side } from './types'
import { esc, pc, rate } from './serveScoutHtml'
import { qrSvg } from './qr'

const family = (name: string) => name.split(' ').slice(-1)[0]
const dash = (s: string) => s || '–'
// The number and family name of a name the analysis gives as "7 FAMILY Given".
const shortName = (name: string) => name.split(' ').slice(0, 2).join(' ')
// Worked out once for a list of matches, however often the sheet is drawn again with it.
const once = <T>(make: (list: ReportMatch[]) => T) => {
  const kept = new WeakMap<ReportMatch[], T>()
  return (list: ReportMatch[]): T => { if (!kept.has(list)) kept.set(list, make(list)); return kept.get(list)! }
}

// ---- attack by combination ----------------------------------------------------------------------
export interface ComboLine { code: string; name: string; att: number; kill: number; err: number; blo: number; hitters: { key: string; name: string; n: number }[] }
// The team's attacks by the combination coded (the code's 7th and 8th characters), most used first;
// those coded with none are one line ('').
export const comboLines = once((list: ReportMatch[]): ComboLine[] => {
  const by = new Map<string, { name: string; refs: Play[]; hitters: Map<string, { name: string; n: number }> }>()
  for (const p of attackDetailReport(list)) for (const c of p.combos) {
    const x = by.get(c.code) ?? { name: c.name, refs: [], hitters: new Map<string, { name: string; n: number }>() }
    if (!x.name && c.name) x.name = c.name
    x.refs.push(...c.refs.map(r => r.p))
    x.hitters.set(p.key, { name: shortName(p.name), n: (x.hitters.get(p.key)?.n ?? 0) + c.refs.length })
    by.set(c.code, x)
  }
  return [...by].map(([code, x]) => {
    const n = countAttacks(x.refs.map(p => ({ m: undefined, p })))
    return { code, name: x.name, att: n.att, kill: n.kill, err: n.err, blo: n.blo, hitters: [...x.hitters].map(([key, h]) => ({ key, ...h })).sort((a, b) => b.n - a.n) }
  }).sort((a, b) => b.att - a.att || (a.code ? (b.code ? a.code.localeCompare(b.code) : -1) : 1))
})
// names: the players as the sheet's other tables call them, by key.
export function comboTable(list: ReportMatch[], top: number, names: ReadonlyMap<string, string> = new Map()): string {
  const lines = comboLines(list), all = lines.reduce((s, l) => s + l.att, 0)
  const row = (l: ComboLine) => `<tr><td class="name">${esc(l.code || '–')}</td><td class="left">${esc(l.name)}</td><td>${l.att}</td><td>${rate(l.att, all)}</td><td>${dash(percent(l.kill, l.att))}</td>`
    + `<td>${dash(attackEff({ att: l.att, kill: l.kill, err: l.err, blo: l.blo, pos: 0 }))}</td><td class="bad">${dash(percent(l.err, l.att))}</td><td class="bad">${dash(percent(l.blo, l.att))}</td>`
    + `<td class="left">${l.hitters.slice(0, 2).map(h => `${esc(names.get(h.key) ?? h.name)} <small>${h.n}</small>`).join(', ')}</td></tr>`
  return '<table class="rec"><tr><th>Code</th><th>Name</th><th>Att.</th><th>Share</th><th>Kill%</th><th>Eff.</th><th>=%</th><th>/%</th><th>Most by</th></tr>'
    + lines.slice(0, top).map(row).join('') + '</table>'
}

// ---- the team's habits (insights.ts) ------------------------------------------------------------
// The matches as the search reads them, the team as "ours": each match by its place in the list.
const teamCode = (m: ReportMatch) => m.d.teams[m.side === '*' ? 0 : 1].code
export const teamInsights = once((list: ReportMatch[]): Insight[] => {
  const refs = list.flatMap((m, i) => buildRefs(String(i), m.d, { ourTeamCodes: [teamCode(m)] } as unknown as ProjectSettings))
  const rally = (r: { matchId: string; play: Play }) => (r.play.rallyId === null ? undefined : list[Number(r.matchId)]?.d.rallies[r.play.rallyId])
  return findInsights(refs, 'our', { wonBy: r => rally(r)?.wonBy ?? null, matchIndex: id => Number(id), timeoutBy: r => rally(r)?.timeout ?? null }, 30)
})
export function insightList(list: ReportMatch[], top: number): string {
  const found = teamInsights(list).slice(0, top)
  if (!found.length) return '<div class="memo"></div>'
  return `<ol class="insights">${found.map(i => `<li><b>${esc(i.headline)}</b><span>${esc(i.detail)}</span></li>`).join('')}</ol>`
}

// ---- the setter's places by rotation (setChart.ts) ----------------------------------------------
// One setter's sets after reception in each rotation, P1 P6 P5 over P4 P3 P2: the chosen one's (by player
// key), else the team's main setter's.
const ROTATIONS = [1, 6, 5, 4, 3, 2]
export function setterCharts(list: ReportMatch[], sets: SetCounts[], passes?: string[], chosen?: string): { setter: SetCounts | null; charts: (SetChart | null)[] } {
  const setter = setterOf(sets, chosen)
  if (!setter) return { setter, charts: ROTATIONS.map(() => null) }
  const plays = list.flatMap(m => m.d.plays)
  const rotOf = (p: Play) => (p.side === '*' ? p.homeRot : p.awayRot)
  return {
    setter,
    charts: ROTATIONS.map(r => {
      const one = plays.find(p => p.playerKey === setter.key && p.skill === 'E' && p.phase === 'r' && rotOf(p) === r)
      return one ? setChart(one, plays, () => '', { rot: [r], phases: ['r'], ...(passes?.length ? { recs: passes } : {}) } satisfies SetFilter) : null
    }),
  }
}
// One rotation: where the sets were given from, plotted on the setter's half court as the video draws
// them (the end line at the top, the net at the bottom): a disc a set, in the colour of the place the
// attack came from, filled for a kill, white for the ball staying in play, with a dark mark for a point lost.
// Under it, each place's share of the sets.
function setCourt(saved: SetChart | null, rot: number): string {
  const head = `<div class="sp-head"><b>P${rot}</b>${saved ? ` <span>${saved.total} sets</span>` : ''}</div>`
  if (!saved || !saved.total) return `<div class="sp">${head}<div class="memo"></div></div>`
  const c = foldBack(saved), X0 = 5, Y0 = 5, S = 90, r = 1.7
  const ps = c.dots.flatMap(d => (d.at ? [{ x: X0 + d.at.x * S, y: Y0 + d.at.y * S, d }] : []))
  // Discs that would cover each other are moved apart, kept on the court.
  for (let pass = 0; pass < 12; pass++) for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), min = r * 1.9
    if (dist >= min) continue
    const [ux, uy] = dist > 1e-6 ? [dx / dist, dy / dist] : [Math.cos(j * 2.4), Math.sin(j * 2.4)], push = (min - dist) / 2
    a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push
    for (const q of [a, b]) { q.x = Math.min(X0 + S - r, Math.max(X0 + r, q.x)); q.y = Math.min(Y0 + S - r, Math.max(Y0 + r, q.y)) }
  }
  const discs = ps.map(({ x, y, d }) => {
    const col = placeColor(d.target, SET_COLORS[d.target]), kill = d.result === 'kill'
    const mark = d.result === 'lost' ? `<circle cx="${(x + r * 0.75).toFixed(1)}" cy="${(y - r * 0.75).toFixed(1)}" r="0.9" fill="${apartFrom('#0F172A', col, '#DC2626')}"/>` : ''
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${kill ? col : '#FFFFFF'}" stroke="${col}" stroke-width="0.7"/>${mark}`
  }).join('')
  const court = `<svg class="sp-court" viewBox="0 0 100 100"><rect x="${X0}" y="${Y0}" width="${S}" height="${S}" fill="#FDE7C8" stroke="#94A3B8" stroke-width="0.6"/>`
    + `<path d="M${X0} ${Y0 + S * 2 / 3}H${X0 + S}" stroke="#CBD5E1" stroke-width="0.6"/><path d="M${X0 - 3} ${Y0 + S}H${X0 + S + 3}" stroke="#0F172A" stroke-width="2.2"/>${discs}</svg>`
  const shares = SET_TARGETS.filter(k => c.by[k].n).map(k => `<span><i style="background:${placeColor(k, SET_COLORS[k])}"></i>${esc(setPlaceName(c, k))} <b>${Math.round((c.by[k].n / c.total) * 100)}%</b></span>`).join('')
  return `<div class="sp">${head}${court}<div class="sp-shares">${shares}</div></div>`
}
export function setPlaces(list: ReportMatch[], sets: SetCounts[], passes?: string[], chosen?: string): { head: string; body: string } {
  const { setter, charts } = setterCharts(list, sets, passes, chosen)
  const mark = (fill: string, extra = '') => `<svg class="sp-mark" viewBox="0 0 10 10"><circle cx="5" cy="5" r="3.6" fill="${fill}" stroke="#475569" stroke-width="1"/>${extra}</svg>`
  const key = `<span>${mark('#475569')}Kill</span><span>${mark('#FFFFFF')}In play</span><span>${mark('#FFFFFF', '<circle cx="8" cy="2" r="1.6" fill="#0F172A"/>')}Lost</span><span>Colour: where the attack came from</span>`
  return {
    head: setter ? ` · #${setter.jersey} ${esc(family(setter.name))} · ${passes?.length ? `${passes.join(' ')} pass` : 'after reception'}` : '',
    body: `<div class="sp-grid">${charts.map((c, i) => setCourt(c, ROTATIONS[i])).join('')}</div><div class="sp-key">${key}</div>`,
  }
}

// ---- the team against its opponents (compare.ts) ------------------------------------------------
export const versusCounts = once((list: ReportMatch[]): { team: SkillCounts; opp: SkillCounts } => ({
  team: skillCounts(list), opp: skillCounts(list.map(m => ({ ...m, side: other(m.side) }))),
}))
export function versusTable(list: ReportMatch[], teamName: string): string {
  const { team, opp } = versusCounts(list)
  const rows = compareRows().map(r => {
    const a = r.value(team), b = r.value(opp), win = better(r, team, opp)
    return `<tr><td class="${win === 'a' ? 'win' : ''}">${a === null ? '–' : r.format(a)}</td><th>${esc(r.label)}</th><td class="${win === 'b' ? 'win' : ''}">${b === null ? '–' : r.format(b)}</td></tr>`
  }).join('')
  return `<table class="vs-table"><tr><td class="side">${esc(teamName)}</td><th></th><td class="side">Opponents</td></tr>${rows}</table>`
}

// ---- points won and lost ------------------------------------------------------------------------
export const POINT_KINDS = ['attack', 'block', 'serve', 'error'] as const
export type PointKind = typeof POINT_KINDS[number]
export type PointCounts = Record<PointKind, number> & { total: number }
const POINT_COLORS: Record<PointKind, string> = { attack: '#1D4ED8', block: '#16A34A', serve: '#F59E0B', error: '#94A3B8' }
// How a rally was won: the winner's kill, block or ace, else the loser's error (or fault).
export function pointKind(f: RallyFact, winner: Side): PointKind {
  const last = [...f.plays].reverse().find(p => p.side === winner && p.effect === '#' && (p.skill === 'A' || p.skill === 'B' || p.skill === 'S'))
  return !last ? 'error' : last.skill === 'A' ? 'attack' : last.skill === 'B' ? 'block' : 'serve'
}
export const pointCounts = once((list: ReportMatch[]): { won: PointCounts; lost: PointCounts } => {
  const zero = (): PointCounts => ({ attack: 0, block: 0, serve: 0, error: 0, total: 0 })
  const won = zero(), lost = zero()
  for (const m of list) for (const f of rallyFacts(m.d)) {
    const to = f.wonBy === m.side ? won : lost
    to[pointKind(f, f.wonBy)]++; to.total++
  }
  return { won, lost }
})
export function pointBars(list: ReportMatch[]): string {
  const { won, lost } = pointCounts(list)
  const names: Record<PointKind, [string, string]> = { attack: ['Attack', 'Their attack'], block: ['Block', 'Their block'], serve: ['Ace', 'Their ace'], error: ['Their errors', 'Our errors'] }
  const bar = (label: string, c: PointCounts, lostSide: boolean) => `<div class="pts-row"><div class="pts-label"><b>${label}</b> ${c.total}</div><div class="pts-bar">`
    + POINT_KINDS.filter(k => c[k]).map(k => `<span style="flex:${c[k]};background:${POINT_COLORS[k]}" title="${names[k][lostSide ? 1 : 0]}">${c[k] / c.total >= 0.08 ? pc(c[k] / c.total) : ''}</span>`).join('')
    + `</div><div class="pts-key">${POINT_KINDS.map(k => `<span><i style="background:${POINT_COLORS[k]}"></i>${names[k][lostSide ? 1 : 0]} <b>${c[k]}</b></span>`).join('')}</div></div>`
  return bar('Points won', won, false) + bar('Points lost', lost, true)
}

// ---- the score through each set ---------------------------------------------------------------
export const matchKey = (m: ReportMatch) => m.id ?? m.label
// The match picked for this opponent, else the latest.
export const pickedMatch = (list: ReportMatch[], key: string | undefined) => list.find(m => matchKey(m) === key) ?? list[list.length - 1] ?? null
// Older custom reports stored the visible label. Resolve it only when unambiguous.
export function pickedReportMatch(list: ReportMatch[], key: string | undefined): ReportMatch | null {
  if (!key) return list[list.length - 1] ?? null
  const exact = list.find(m => m.id === key)
  if (exact) return exact
  const legacy = list.filter(m => m.label === key)
  return legacy.length === 1 ? legacy[0] : null
}
export interface SetFlow { set: number; diffs: number[]; ours: number[]; theirs: number[]; us: number; them: number } // ours, theirs: each team's score after every rally (from 0)
export function setFlows(m: ReportMatch): SetFlow[] {
  const by = new Map<number, SetFlow>()
  for (const f of rallyFacts(m.d)) {
    const s = by.get(f.set) ?? { set: f.set, diffs: [0], ours: [0], theirs: [0], us: 0, them: 0 }
    if (f.wonBy === m.side) s.us++; else s.them++
    s.diffs.push(s.us - s.them); s.ours.push(s.us); s.theirs.push(s.them)
    by.set(f.set, s)
  }
  return [...by.values()].sort((a, b) => a.set - b.set)
}
// Each set as two lines, the team's score and the other team's, both climbing to the top right as the rallies go by.
export function scoreFlow(m: ReportMatch | null, uid = ''): string {
  if (!m) return '<div class="memo"></div>'
  const sets = setFlows(m)
  const one = (s: SetFlow) => {
    const W = 100, H = 70, L = 7, R = 3, T = 4, B = 4, last = Math.max(1, s.ours.length - 1), top = Math.max(5, Math.ceil(Math.max(s.us, s.them) / 5) * 5)
    const x = (i: number) => L + (i / last) * (W - L - R), y = (v: number) => H - B - (v / top) * (H - T - B)
    const line = (v: number[]) => v.map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`).join(' ')
    const grid = Array.from({ length: top / 5 + 1 }, (_, i) => i * 5).map(v => `<path d="M${L} ${y(v).toFixed(1)}H${W - R}" stroke="#E2E8F0" stroke-width="0.4"/><text x="${L - 1.5}" y="${(y(v) + 1.6).toFixed(1)}" class="fl-axis">${v}</text>`).join('')
    return `<div class="flow"><div class="flow-head"><b>Set ${s.set}</b> <span class="${s.us > s.them ? 'win' : 'loss'}">${s.us}-${s.them}</span></div>`
      + `<svg viewBox="0 0 ${W} ${H}" id="fl${esc(uid)}${s.set}">${grid}<path d="M${L} ${H - B}H${W - R}M${L} ${T}V${H - B}" stroke="#94A3B8" stroke-width="0.6"/>`
      + `<polyline points="${line(s.theirs)}" fill="none" stroke="#DC2626" stroke-width="1.1" stroke-linejoin="round"/><polyline points="${line(s.ours)}" fill="none" stroke="#2563EB" stroke-width="1.1" stroke-linejoin="round"/></svg></div>`
  }
  return `<div class="graph-what">${esc(m.label)} · <span class="fl-us">━ Team</span> <span class="fl-them">━ Opponent</span> · points after each rally</div><div class="flows">${sets.map(one).join('')}</div>`
}

// ---- the late game ------------------------------------------------------------------------------
// A rally of the late game: one team on 20 or more before it (the fifth set: 10).
export const isLate = (f: RallyFact) => { const s = f.plays[0]?.score, at = f.set >= 5 ? 10 : 20; return !!s && Math.max(s.home, s.away) >= at }
interface Phase { so: number; soWon: number; bp: number; bpWon: number; att: number; kill: number; attErr: number; blo: number; serve: number; serveErr: number; rec: number; recGood: number; won: number; lost: number }
export const lateCounts = once((list: ReportMatch[]): { early: Phase; late: Phase } => {
  const zero = (): Phase => ({ so: 0, soWon: 0, bp: 0, bpWon: 0, att: 0, kill: 0, attErr: 0, blo: 0, serve: 0, serveErr: 0, rec: 0, recGood: 0, won: 0, lost: 0 })
  const early = zero(), late = zero()
  for (const m of list) for (const f of rallyFacts(m.d)) {
    const c = isLate(f) ? late : early, won = f.wonBy === m.side
    if (won) c.won++; else c.lost++
    if (f.server === m.side) { c.bp++; if (won) c.bpWon++ } else if (f.server) { c.so++; if (won) c.soWon++ }
    for (const p of f.plays) {
      if (p.side !== m.side) continue
      if (p.skill === 'A') { c.att++; if (p.effect === '#') c.kill++; if (p.effect === '=') c.attErr++; if (p.effect === '/') c.blo++ }
      if (p.skill === 'S') { c.serve++; if (p.effect === '=') c.serveErr++ }
      if (p.skill === 'R') { c.rec++; if (p.effect === '#' || p.effect === '+') c.recGood++ }
    }
  }
  return { early, late }
})
export function lateTable(list: ReportMatch[]): string {
  const { early, late } = lateCounts(list)
  const rows: [string, (c: Phase) => string, (c: Phase) => number][] = [
    ['Side-out', c => rate(c.soWon, c.so), c => c.so],
    ['Break', c => rate(c.bpWon, c.bp), c => c.bp],
    ['Attack kill', c => rate(c.kill, c.att), c => c.att],
    ['Attack eff.', c => (c.att ? pc((c.kill - c.attErr - c.blo) / c.att) : '–'), c => c.att],
    ['Serve error', c => rate(c.serveErr, c.serve), c => c.serve],
    ['Reception #+', c => rate(c.recGood, c.rec), c => c.rec],
  ]
  const two = (c: Phase, f: (c: Phase) => string, n: (c: Phase) => number) => `<td>${f(c)}<small> ${n(c) || ''}</small></td>`
  return '<table class="rec"><tr><th></th><th>0–19</th><th>20–</th></tr>'
    + rows.map(([label, f, n]) => `<tr><td class="name">${label}</td>${two(early, f, n)}${two(late, f, n)}</tr>`).join('')
    + `<tr class="total"><td class="name">Points</td><td>${early.won}-${early.lost}</td><td>${late.won}-${late.lost}</td></tr></table>`
}

// ---- a player's card ----------------------------------------------------------------------------
export function playerCard(p: SheetPlayer | undefined, x: { attackers: Attacker[]; servers: Server[]; receivers: Receiver[]; face?: string; chart?: string }): string {
  if (!p) return '<div class="pcard none"></div>'
  const a = x.attackers.find(y => y.key === p.key), s = x.servers.find(y => y.key === p.key), r = x.receivers.find(y => y.key === p.key)
  const tile = (label: string, value: string, sub = '') => `<div class="tile"><span>${label}</span><b>${value}</b>${sub ? `<em>${sub}</em>` : ''}</div>`
  const tiles = [
    a?.all.n ? tile('Attack kill', pc(killRate(a.all)), `${a.all.n} attacks`) : '',
    a?.all.n ? tile('Attack eff.', pc(efficiency(a.all))) : '',
    s?.all.n ? tile('Serve ace', rate(s.all.ace, s.all.n), `${s.all.n} serves`) : '',
    r?.n ? tile('Reception #+', rate(r.grades['#'] + r.grades['+'], r.n), `${r.n} receptions`) : '',
    p.set?.total.n ? tile('Sets', String(p.set.total.n), 'after reception') : '',
  ].filter(Boolean).slice(0, 4)
  const pic = x.face ? `<img src="${x.face}" alt="">` : `<b>${p.jersey}</b>`
  return `<div class="pcard"><div class="pcard-face">${pic}</div><div class="pcard-body"><div class="pcard-name"><span>#${p.jersey}</span> ${esc(p.name)}${p.role ? ` <em>${p.role}</em>` : ''}</div>`
    + `<div class="tiles">${tiles.join('')}</div></div></div>${x.chart ?? ''}`
}

// ---- links: a QR code, a video button -----------------------------------------------------------
// A link as typed: kept only when it is a web address.
export const webLink = (s: string | undefined): string | null => {
  const v = (s ?? '').trim()
  return /^https?:\/\/[^\s"<>]+$/i.test(v) ? v : null
}
const hostName = (url: string) => {
  const h = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase().replace(/^www\.|^m\./, '')
  return h === 'youtu.be' || h.endsWith('youtube.com') ? 'YouTube' : h
}
export function qrPart(url: string | null): string {
  if (!url) return '<div class="qr-box none">QR</div>'
  return `<div class="qr-box">${qrSvg(url)}</div><div class="qr-url">${esc(url)}</div>`
}
export function videoPart(url: string | null, label: string, withQr: boolean): string {
  const play = '<svg class="play" viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#DC2626"/><path d="M16 12.5v15l12-7.5z" fill="#FFFFFF"/></svg>'
  const words = `<div class="video-words"><b>${esc(label)}</b><span>${url ? esc(hostName(url)) : 'URL'}</span></div>`
  const button = url ? `<a class="video-btn" href="${esc(url)}" target="_blank" rel="noopener">${play}${words}</a>` : `<div class="video-btn none">${play}${words}</div>`
  return `<div class="video">${button}${withQr && url ? `<div class="video-qr">${qrSvg(url)}</div>` : ''}</div>`
}

export const PARTS_CSS = `
.rec td.left { text-align: left; }
.insights { margin: 1mm 0 0; padding-left: 5mm; font-size: 10px; line-height: 1.35; }
.insights li { margin-bottom: 1.2mm; } .insights li span { display: block; font-size: 8.5px; color: #475569; }
.sp-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2mm 4mm; margin-top: 1mm; }
.sp-head { font-size: 10px; } .sp-head span { color: #64748B; font-size: 8.5px; }
.sp-court { display: block; width: 100%; max-width: 52mm; margin: 0 auto; } .sp-shares { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 2.5mm; font-size: 8px; color: #475569; } .sp-shares b { color: #0F172A; } .sp-shares i { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 2px; } .sp-mark { width: 8px; height: 8px; vertical-align: -1px; margin-right: 1px; }
.sp-key { display: flex; flex-wrap: wrap; gap: 1mm 4mm; font-size: 8px; color: #475569; margin-top: 1mm; } .sp-key i, .pts-key i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 2px; }
.vs-table { width: 100%; border-collapse: collapse; font-size: 10px; text-align: center; }
.vs-table th { font-size: 8.5px; color: #FFFFFF; background: #1E293B; padding: 1.5px 4px; border-bottom: 1px solid #FFFFFF; white-space: nowrap; }
.vs-table td { padding: 1.5px 4px; border-bottom: 1px solid #E2E8F0; width: 35%; } .vs-table td.win { background: #E0F2FE; color: #DC2626; font-weight: 800; }
.vs-table td.side { font-weight: 800; font-size: 10px; border-bottom: 2px solid #0F172A; }
.pts-row { margin-top: 1.5mm; } .pts-label { font-size: 10px; } .pts-label b { margin-right: 1mm; }
.pts-bar { display: flex; height: 6mm; border-radius: 2px; overflow: hidden; margin-top: 0.5mm; }
.pts-bar span { color: #FFFFFF; font-size: 8.5px; font-weight: 700; display: flex; align-items: center; justify-content: center; min-width: 0; overflow: hidden; }
.pts-key { display: flex; flex-wrap: wrap; gap: 0 3mm; font-size: 8px; color: #475569; margin-top: 0.5mm; } .pts-key b { color: #0F172A; }
.flows { display: flex; gap: 3mm; } .flow { flex: 1; min-width: 0; } .flow svg { display: block; width: 100%; height: auto; background: #F8FAFC; } .fl-axis { font-size: 3.6px; fill: #64748B; text-anchor: end; } .fl-us { color: #2563EB; font-weight: 700; } .fl-them { color: #DC2626; font-weight: 700; }
.flow-head { font-size: 9px; } .flow-head .win { color: #15803D; font-weight: 700; } .flow-head .loss { color: #DC2626; font-weight: 700; }
.pcard { display: grid; grid-template-columns: 24mm minmax(0, 1fr); gap: 3mm; align-items: start; }
.pcard.none { display: block; min-height: 30mm; border: 1px dashed #CBD5E1; border-radius: 2mm; }
.pcard-face { aspect-ratio: 3 / 4; border-radius: 2mm; overflow: hidden; background: #F1F5F9; display: flex; align-items: center; justify-content: center; }
.pcard-face img { width: 100%; height: 100%; object-fit: cover; object-position: center top; } .pcard-face b { font-size: 22px; color: #1E293B; }
.pcard-name { font-size: 13px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pcard-name span { color: #DC2626; } .pcard-name em { font-style: normal; font-size: 9px; color: #64748B; }
.pcard .tiles { grid-template-columns: repeat(2, 1fr); } .pcard .tile em { display: block; font-style: normal; font-size: 6.5px; color: #64748B; }
.qr-box { width: 100%; max-width: 32mm; margin: 0 auto; } .qr-box .qr, .video-qr .qr { display: block; width: 100%; height: auto; }
.qr-box.none { aspect-ratio: 1; border: 1px dashed #CBD5E1; display: flex; align-items: center; justify-content: center; color: #94A3B8; font-size: 10px; }
.qr-url { font-size: 7px; color: #64748B; text-align: center; overflow-wrap: anywhere; margin-top: 0.5mm; }
.video { display: flex; align-items: center; gap: 3mm; }
.video-btn { flex: 1; min-width: 0; display: flex; align-items: center; gap: 2.5mm; padding: 2mm 3mm; border: 1.5px solid #E2E8F0; border-radius: 3mm; color: #0F172A; text-decoration: none; background: #FFFFFF; }
.video-btn.none { border-style: dashed; } .video-btn .play { flex: none; width: 11mm; height: 11mm; }
.video-words { min-width: 0; } .video-words b { display: block; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .video-words span { font-size: 8.5px; color: #64748B; }
.video-qr { flex: none; width: 20mm; }
`
