// The player sheet: an A4 portrait page for each chosen player, laid out by their position
// (sheetSlots.ts): charts of their serves (serveScout.ts) and attacks (attackScout.ts), tables of
// their sets after reception (setScout.ts), and the rest of the page left for notes by hand.
// Pure: no files, no DOM.
import { RESULT_COLOR, slotChart, type AttackBook, type Attacker } from './attackScout'
import { ATTACK_CSS, chart, FAN_NOTE, stats } from './attackScoutHtml'
import type { Calls } from './rotationScout'
import type { Server, ServeScout } from './serveScout'
import { card, COURT_LOOK, CSS, dateOf, esc, ROLE_FILL, type CourtLook } from './serveScoutHtml'
import { zeroDist, type SetCounts } from './setScout'
import { SET_TABLE_CSS, setTable } from './setScoutHtml'
import { DEFAULT_LAYOUTS, isAttackSlot, type ChartSlot, type Position, type SheetLayouts, type TableSlot } from './sheetSlots'
import type { Player, PlayerRole } from './types'

export interface SheetPlayer {
  key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null
  serve: Server | null; attack: Attacker | null; set: SetCounts | null
}
export const positionOf = (p: SheetPlayer): Position => p.role ?? 'other'

// Everyone with anything to show, by jersey.
export function sheetPlayers(serve: ServeScout | null, attackers: Attacker[], sets: SetCounts[]): SheetPlayer[] {
  const by = new Map<string, SheetPlayer>()
  const of = (x: { key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null }) => {
    let p = by.get(x.key)
    if (!p) { p = { key: x.key, jersey: x.jersey, name: x.name, role: x.role, player: x.player, serve: null, attack: null, set: null }; by.set(x.key, p) }
    p.role ??= x.role; p.player ??= x.player; p.name ||= x.name
    return p
  }
  for (const s of serve?.servers ?? []) of(s).serve = s
  for (const a of attackers) of(a).attack = a
  for (const s of sets) of(s).set = s
  return [...by.values()].sort((a, b) => a.jersey - b.jersey)
}

const PASS_TABLES = [{ id: '#', label: '# pass', fill: '#DBEAFE' }, { id: '+', label: '+ pass', fill: '#DCFCE7' }, { id: '!', label: '! pass', fill: '#FFEDD5' }]
const CALL_FILLS = ['#4F63C9', '#E11D48', '#7C3AED']

const section = (title: string, right: string, body: string) => `<section class="part"><div class="ptitle"><b>${title}</b>${right}</div>${body}</section>`

interface Looks { look: CourtLook; attackLook: CourtLook; withIdx: boolean }

// A place among the eight: the serves, a kind of attack, or room for notes.
function place(slot: ChartSlot, p: SheetPlayer, book: AttackBook, { look, attackLook, withIdx }: Looks): string {
  if (slot === 'serve') return `<div class="chart serve-chart"><div class="ctitle"><b>Serve</b></div>${p.serve ? card(p.serve, undefined, look, withIdx, true) : '<div class="memo"></div>'}</div>`
  if (slot === 'empty') return chart(null, attackLook)
  return chart(slotChart(book, p.key, slot), attackLook)
}

// The charts, four across; a row with nothing chosen is left out (the notes take its room).
function charts(slots: ChartSlot[], p: SheetPlayer, book: AttackBook, looks: Looks): string {
  const rows = [slots.slice(0, 4), slots.slice(4)].filter(r => r.some(s => s !== 'empty'))
  return rows.map(r => `<section class="arow">${r.map(s => place(s, p, book, looks)).join('')}</section>`).join('')
}

function setPart(tables: TableSlot[], s: SetCounts, calls: Calls): string {
  const rows = tables.map(id => {
    if (id === 'setPass') return `<div class="sub">By reception</div><div class="tables">${PASS_TABLES.map(p => setTable(p.label, { fill: p.fill, color: '#0F172A' }, s.passes[p.id] ?? zeroDist())).join('')}</div>`
    if (id !== 'setCall' || !calls.some(Boolean)) return ''
    const byCall = calls.map((call, i) => (call ? setTable(`CALL ${call}`, { fill: CALL_FILLS[i], color: '#FFFFFF' }, s.calls[call] ?? zeroDist()) : '<div></div>'))
    return `<div class="sub">By setter call</div><div class="tables">${byCall.join('')}</div>`
  }).join('')
  return rows && section('SET', `<div class="astats"><span class="att">${s.total.n} <em>sets after reception</em></span></div>`, rows)
}

export interface PlayerSheetInput {
  team: { name: string; matches: number; dates: string[] }
  players: SheetPlayer[]
  book: AttackBook // the team's attacks over the same matches
  layouts?: SheetLayouts // the project's own; a position not in it has the usual one
  calls: Calls
  photos?: Record<string, string>; logo?: string
  look?: CourtLook; attackLook?: CourtLook // what the serve and the attack courts show
  withIdx?: boolean // the serve index too (the team's own)
}

export function playerSheetHtml({ team, players, book, layouts = {}, calls, photos = {}, logo, look = COURT_LOOK, attackLook = look, withIdx = false }: PlayerSheetInput): string {
  const { dates, matches } = team
  const when = dates.length ? (dates.length === 1 ? dateOf(dates[0]) : `${dateOf(dates[0])} – ${dateOf(dates[dates.length - 1])}`) : ''
  const legend = attackLook.fan ? '' : `<div class="legend"><span><i style="background:${RESULT_COLOR.kill}"></i>Kill</span><span><i style="background:${RESULT_COLOR.out}"></i>Err / Blk</span><span><i style="background:${RESULT_COLOR.play}"></i>In play</span></div>`
  const pages = players.map(p => {
    const layout = layouts[positionOf(p)] ?? DEFAULT_LAYOUTS[positionOf(p)]
    const role = p.role ? `<span class="role" style="background:${ROLE_FILL[p.role]};color:${p.role === 'S' ? '#0F172A' : '#FFFFFF'}">${p.role}</span>` : '<span class="role none">–</span>'
    const attack = layout.charts.some(isAttackSlot) ? p.attack : null
    const sets = p.set ? setPart(layout.tables, p.set, calls) : ''
    const totals = attack ? `<div class="astats"><span class="att">${attack.counts.n} <em>attacks</em></span>${stats(attack.counts)}</div>` : ''
    const footer = [
      attack ? `Eff. = (# − = − /) ÷ attacks · ${attackLook.fan ? FAN_NOTE : 'Cone: each course the attacks bunch along'}` : '',
      sets ? "Sets after the team's reception, by where the attack after them came from; the setter's own attacks count in N only" : '',
      p.serve && layout.charts.includes('serve') ? 'BP% = serves whose rally was won · S= errors · Ace #' : '',
    ].filter(Boolean).join(' · ')
    return `<div class="page"><header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(team.name)}</h1><div class="sub">Player scouting · ${matches} ${matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}</div></div>${attack ? legend : ''}</header>`
      + `<div class="phead head">${photos[p.key] ? `<img class="photo" src="${photos[p.key]}" alt="">` : ''}<div class="id">${role}<b class="no">${p.jersey}</b></div><div class="head-text"><span class="name">${esc(p.name)}</span></div>${totals}</div>`
      + `${charts(layout.charts, p, book, { look, attackLook, withIdx })}${sets}<div class="notes"></div>`
      + `<footer>${footer}</footer></div>`
  })
  return `<!doctype html><html><head><meta charset="utf-8"><title>Player scouting</title><style>${CSS}${ATTACK_CSS}${SET_TABLE_CSS}${PLAYER_CSS}</style></head><body>${pages.join('')}</body></html>`
}

const PLAYER_CSS = `
.phead { align-items: center; padding: 2mm 0; border-bottom: 1px solid #CBD5E1; }
.phead .photo { width: 15mm; height: 19mm; } .phead .name { font-size: 19px; }
.part { padding-top: 2mm; }
.ptitle { display: flex; align-items: baseline; border-bottom: 1.5px solid #0F172A; padding-bottom: 1px; margin-bottom: 1mm; } .ptitle > b { font-size: 12px; letter-spacing: 1px; }
.serve-chart .card { border: 0; padding: 0; }
.serve-chart .note { display: none; } .serve-chart .note.warn { display: block; }
.chart > .memo { min-height: 40mm; }
.tables { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.part .sub { margin: 1mm 0; }
.notes { flex: 1; min-height: 0; margin-top: 2mm; background: repeating-linear-gradient(transparent 0 7mm, #CBD5E1 7mm calc(7mm + 1px)); }
`
