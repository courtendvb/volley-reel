// The player sheet: an A4 portrait page for each chosen player, with the parts chosen for them: their
// serves (serveScout.ts), attacks (attackScout.ts) and sets after reception (setScout.ts), and the
// rest of the page left for notes by hand. Pure: no files, no DOM.
import type { AttackScout, Attacker } from './attackScout'
import { RESULT_COLOR } from './attackScout'
import { ATTACK_CSS, chart, FAN_NOTE, stats } from './attackScoutHtml'
import type { Calls } from './rotationScout'
import type { Server, ServeScout } from './serveScout'
import { card, COURT_LOOK, CSS, dateOf, esc, ROLE_FILL, type CourtLook } from './serveScoutHtml'
import { zeroDist, type SetCounts } from './setScout'
import { SET_TABLE_CSS, setTable } from './setScoutHtml'
import type { Player, PlayerRole } from './types'

export type PartId = 'serve' | 'attack' | 'set'
export const PART_IDS: PartId[] = ['serve', 'attack', 'set']
export type Parts = Record<PartId, boolean>

export interface SheetPlayer {
  key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null
  serve: Server | null; attack: Attacker | null; set: SetCounts | null
}

// Everyone with anything to show, by jersey.
export function sheetPlayers(serve: ServeScout | null, attack: AttackScout | null, sets: SetCounts[]): SheetPlayer[] {
  const by = new Map<string, SheetPlayer>()
  const of = (x: { key: string; jersey: number; name: string; role: PlayerRole | null; player: Player | null }) => {
    let p = by.get(x.key)
    if (!p) { p = { key: x.key, jersey: x.jersey, name: x.name, role: x.role, player: x.player, serve: null, attack: null, set: null }; by.set(x.key, p) }
    p.role ??= x.role; p.player ??= x.player; p.name ||= x.name
    return p
  }
  for (const s of serve?.servers ?? []) of(s).serve = s
  for (const a of attack?.attackers ?? []) of(a).attack = a
  for (const s of sets) of(s).set = s
  return [...by.values()].sort((a, b) => a.jersey - b.jersey)
}

// What a player's page starts with: a setter's serves and sets, anyone else's serves and attacks.
export const defaultParts = (p: SheetPlayer): Parts => {
  const setter = p.role === 'S'
  return { serve: !!p.serve, attack: !setter && !!p.attack, set: setter && !!p.set }
}

const PASS_TABLES = [{ id: '#', label: '# pass', fill: '#DBEAFE' }, { id: '+', label: '+ pass', fill: '#DCFCE7' }, { id: '!', label: '! pass', fill: '#FFEDD5' }]
const CALL_FILLS = ['#4F63C9', '#E11D48', '#7C3AED']

const section = (title: string, right: string, body: string) => `<section class="part"><div class="ptitle"><b>${title}</b>${right}</div>${body}</section>`

function servePart(s: Server, look: CourtLook, withIdx: boolean): string {
  return section('SERVE', '', `<div class="serve-part">${card(s, undefined, look, withIdx, true)}<div class="memo"></div></div>`)
}

function attackPart(a: Attacker, look: CourtLook): string {
  const c = a.counts
  const charts = Array.from({ length: Math.max(1, Math.ceil(a.charts.length / 4)) * 4 }, (_, i) => chart(a.charts[i] ?? null, look))
  return section('ATTACK', `<div class="astats"><span class="att">${c.n} <em>attacks</em></span>${stats(c)}</div>`,
    `<div class="arow">${charts.join('')}</div>`)
}

function setPart(s: SetCounts, calls: Calls): string {
  const passes = PASS_TABLES.map(p => setTable(p.label, { fill: p.fill, color: '#0F172A' }, s.passes[p.id] ?? zeroDist()))
  const byCall = calls.map((call, i) => (call ? setTable(`CALL ${call}`, { fill: CALL_FILLS[i], color: '#FFFFFF' }, s.calls[call] ?? zeroDist()) : '<div></div>'))
  return section('SET', `<div class="astats"><span class="att">${s.total.n} <em>sets after reception</em></span></div>`,
    `<div class="sub">By reception</div><div class="tables">${passes.join('')}</div>`
    + (calls.some(Boolean) ? `<div class="sub">By setter call</div><div class="tables">${byCall.join('')}</div>` : ''))
}

export interface PlayerSheetInput {
  team: { name: string; matches: number; dates: string[] }
  players: { player: SheetPlayer; parts: Parts }[]
  calls: Calls
  photos?: Record<string, string>; logo?: string
  look?: CourtLook; attackLook?: CourtLook // what the serve and the attack courts show
  withIdx?: boolean // the serve index too (the team's own)
}

export function playerSheetHtml({ team, players, calls, photos = {}, logo, look = COURT_LOOK, attackLook = look, withIdx = false }: PlayerSheetInput): string {
  const { dates, matches } = team
  const when = dates.length ? (dates.length === 1 ? dateOf(dates[0]) : `${dateOf(dates[0])} – ${dateOf(dates[dates.length - 1])}`) : ''
  const legend = attackLook.fan ? '' : `<div class="legend"><span><i style="background:${RESULT_COLOR.kill}"></i>Kill</span><span><i style="background:${RESULT_COLOR.out}"></i>Err / Blk</span><span><i style="background:${RESULT_COLOR.play}"></i>In play</span></div>`
  const pages = players.map(({ player: p, parts }) => {
    const role = p.role ? `<span class="role" style="background:${ROLE_FILL[p.role]};color:${p.role === 'S' ? '#0F172A' : '#FFFFFF'}">${p.role}</span>` : '<span class="role none">–</span>'
    const attack = parts.attack ? p.attack : null
    const body = (parts.serve && p.serve ? servePart(p.serve, look, withIdx) : '') + (parts.set && p.set ? setPart(p.set, calls) : '') + (attack ? attackPart(attack, attackLook) : '')
    return `<div class="page"><header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(team.name)}</h1><div class="sub">Player scouting · ${matches} ${matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}</div></div>${attack ? legend : ''}</header>`
      + `<div class="phead head">${photos[p.key] ? `<img class="photo" src="${photos[p.key]}" alt="">` : ''}<div class="id">${role}<b class="no">${p.jersey}</b></div><div class="head-text"><span class="name">${esc(p.name)}</span></div></div>`
      + `${body}<div class="notes"></div>`
      + `<footer>${attack ? `Eff. = (# − = − /) ÷ attacks · ${attackLook.fan ? FAN_NOTE : 'Cone: each course the attacks bunch along'} · ` : ''}${parts.set && p.set ? "Sets after the team's reception, by where the attack after them came from; the setter's own attacks count in N only · " : ''}${parts.serve && p.serve ? 'BP% = serves whose rally was won · S= errors · Ace #' : ''}</footer></div>`
  })
  return `<!doctype html><html><head><meta charset="utf-8"><title>Player scouting</title><style>${CSS}${ATTACK_CSS}${SET_TABLE_CSS}${PLAYER_CSS}</style></head><body>${pages.join('')}</body></html>`
}

const PLAYER_CSS = `
.phead { align-items: center; padding: 2mm 0; border-bottom: 1px solid #CBD5E1; }
.phead .photo { width: 15mm; height: 19mm; } .phead .name { font-size: 19px; }
.part { padding-top: 2mm; }
.ptitle { display: flex; align-items: baseline; border-bottom: 1.5px solid #0F172A; padding-bottom: 1px; margin-bottom: 1mm; } .ptitle > b { font-size: 12px; letter-spacing: 1px; }
.serve-part { display: grid; grid-template-columns: 1fr 3fr; gap: 0 5mm; }
.serve-part .note { display: none; } .serve-part .note.warn { display: block; }
.part .arow { border-bottom: 0; padding: 0; }
.tables { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.part .sub { margin: 1mm 0; }
.notes { flex: 1; min-height: 0; margin-top: 2mm; background: repeating-linear-gradient(transparent 0 7mm, #CBD5E1 7mm calc(7mm + 1px)); }
`
