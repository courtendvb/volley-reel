// The rosters as the person fixes them (kept in the library, roster-edits.json): a player's name
// written otherwise than the scout file has it, a player the files don't list (a jersey that played
// with no name, or one missing altogether), and a player taken off the rosters. Applied to each match
// as it is read (Library.parse), after the players are put under one key (players.ts). Pure.
import type { ParsedDVW, Player, Side } from './types'
import type { PlayerIndex } from './players'

export interface RosterName { lastName: string; firstName: string }

export interface RosterEdits {
  names?: Record<string, RosterName> // by player key: the name to show instead of the file's
  added?: Record<string, RosterName> // by `${TEAM}#${jersey}`: a player no roster lists
  removed?: string[] // player keys taken off the rosters (their plays stay, by jersey)
}

export const rosterSlot = (team: string, jersey: number) => `${team.trim().toUpperCase()}#${jersey}`
// The key an added player goes under: their slot, which no DataVolley ID looks like.
export const addedKey = rosterSlot

const text = (v: unknown, max = 60) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const nameOf = (v: unknown): RosterName | null => {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>, n = { lastName: text(o.lastName), firstName: text(o.firstName) }
  return n.lastName || n.firstName ? n : null
}

// roster-edits.json read back: only names with something in them, slots that say a team and a jersey.
export function cleanRosterEdits(v: unknown): RosterEdits {
  if (!v || typeof v !== 'object') return {}
  const o = v as Record<string, unknown>, out: RosterEdits = {}
  const names: Record<string, RosterName> = {}
  for (const [k, n] of Object.entries((o.names ?? {}) as Record<string, unknown>)) { const x = nameOf(n); if (k && x) names[k] = x }
  const added: Record<string, RosterName> = {}
  for (const [k, n] of Object.entries((o.added ?? {}) as Record<string, unknown>)) {
    const m = /^([A-Z0-9]{1,8})#(\d{1,3})$/.exec(k), x = nameOf(n)
    if (m && x) added[rosterSlot(m[1], Number(m[2]))] = x
  }
  const removed = Array.isArray(o.removed) ? [...new Set(o.removed.filter((k): k is string => typeof k === 'string' && !!k))] : []
  if (Object.keys(names).length) out.names = names
  if (Object.keys(added).length) out.added = added
  if (removed.length) out.removed = removed
  return out
}

// The library's players with the added ones in the slots no file fills, so a jersey that played in any
// match takes their name (unifyPlayers). A new index; the one given is not changed.
export function withAdded(index: PlayerIndex, edits: RosterEdits): PlayerIndex {
  if (!edits.added) return index
  const out: PlayerIndex = new Map(index)
  for (const [slot, n] of Object.entries(edits.added)) {
    if (out.has(slot)) continue // a file lists them now: the file's player
    const [team, jersey] = slot.split('#')
    out.set(slot, { key: addedKey(team, Number(jersey)), side: '*', jersey: Number(jersey), ...n })
  }
  return out
}

// A match (already unified with withAdded's index) with the edits put on its roster: names replaced,
// added players listed for their team even when they did not play, removed ones gone. A new object
// when anything changes.
export function applyRosterEdits(d: ParsedDVW, edits: RosterEdits): ParsedDVW {
  const { names, added, removed } = edits
  if (!names && !added && !removed) return d
  const gone = new Set(removed ?? [])
  const players: Record<string, Player> = {}
  for (const [at, p] of Object.entries(d.players)) {
    if (gone.has(p.key)) continue
    const n = names?.[p.key]
    players[at] = n ? { ...p, ...n } : p
  }
  for (const [slot, n] of Object.entries(added ?? {})) {
    const [team, j] = slot.split('#'), jersey = Number(j)
    const i = d.teams.findIndex(x => x.code.trim().toUpperCase() === team)
    if (i < 0) continue
    const side: Side = i === 0 ? '*' : 'a', key = addedKey(team, jersey)
    if (players[`${side}${jersey}`] || gone.has(key)) continue
    players[`${side}${jersey}`] = { key, side, jersey, ...(names?.[key] ?? n) }
  }
  return { ...d, players }
}

// A roster line to write: the side, the jersey and the name; id, a DataVolley ID for a player put in.
export interface RosterLine { side: Side; jersey: number; lastName: string; firstName: string; id?: string }

// What a match's roster changes when its scout file is written out, so the file says what the app shows.
// file: the match read straight from its file (its plays with the corrections in); shown: as the app
// shows it (parse: names from other matches and the roster edits). A player taken off who played in the
// match stays in the file (kept), as the file's plays name them by jersey.
export interface RosterOut { names: RosterLine[]; added: RosterLine[]; removed: { side: Side; jersey: number }[]; kept: number }

export function rosterOut(file: ParsedDVW, shown: ParsedDVW): RosterOut {
  const out: RosterOut = { names: [], added: [], removed: [], kept: 0 }
  for (const [at, p] of Object.entries(file.players)) {
    const now = shown.players[at]
    if (!now) {
      const played = p.sets?.some(s => s !== null) || file.plays.some(pl => pl.side === p.side && pl.jersey === p.jersey)
      if (played) out.kept++
      else out.removed.push({ side: p.side, jersey: p.jersey })
    } else if (now.lastName !== p.lastName || now.firstName !== p.firstName) {
      out.names.push({ side: p.side, jersey: p.jersey, lastName: now.lastName, firstName: now.firstName })
    }
  }
  for (const [at, p] of Object.entries(shown.players)) {
    if (file.players[at] || (!p.lastName && !p.firstName)) continue
    // The library's key is a DataVolley ID unless it was made from a name or a slot.
    const id = /[|#]/.test(p.key) ? undefined : p.key
    out.added.push({ side: p.side, jersey: p.jersey, lastName: p.lastName, firstName: p.firstName, ...(id ? { id } : {}) })
  }
  out.added.sort((a, b) => a.side.localeCompare(b.side) || a.jersey - b.jersey)
  return out
}

export const rosterOutCount = (r: RosterOut) => r.names.length + r.added.length + r.removed.length

// A name as a DVW field: no separator or line break in it.
const field = (s: string) => s.replace(/[;\r\n]+/g, ' ').trim()

// The DVW text with the roster changes in its [3PLAYERS-H] / [3PLAYERS-V]: names replaced, players taken
// off, players put in at the end of their team's list. Every other line is as it was.
export function dvwWithRoster(text: string, r: RosterOut): string {
  if (!rosterOutCount(r)) return text
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const out: string[] = []
  let side: Side | null = null, last = 0
  const flush = () => {
    if (!side) return
    const s = side, i = s === '*' ? 0 : 1
    let at = out.length
    while (at > 0 && !out[at - 1].trim()) at-- // before the section's trailing blank lines
    out.splice(at, 0, ...r.added.filter(x => x.side === s)
      .map(a => `${i};${a.jersey};${++last};;;;;;${a.id ?? ''};${field(a.lastName)};${field(a.firstName)};;;;False;`))
    side = null
  }
  for (const line of lines) {
    if (line.startsWith('[')) {
      flush()
      if (line.startsWith('[3PLAYERS-H]')) { side = '*'; last = 0 }
      else if (line.startsWith('[3PLAYERS-V]')) { side = 'a'; last = 0 }
      out.push(line)
      continue
    }
    if (side) {
      const c = line.split(';'), jersey = parseInt(c[1])
      if (!isNaN(jersey)) {
        last = Math.max(last, parseInt(c[2]) || 0)
        if (r.removed.some(x => x.side === side && x.jersey === jersey)) continue
        const n = r.names.find(x => x.side === side && x.jersey === jersey)
        if (n) { c[9] = field(n.lastName); c[10] = field(n.firstName); out.push(c.join(';')); continue }
      }
    }
    out.push(line)
  }
  flush()
  return out.join(eol)
}

export interface SheetPlayer {
  key: string
  team: string
  jersey: number
  lastName: string // as the files have it
  firstName: string
  name: RosterName | null // the person's own, when set
  removed: boolean
  added: boolean // not in any file: added here
  plays: number // their plays in the library's matches
}

export interface RosterSheet {
  teams: { code: string; name: string }[]
  players: SheetPlayer[]
  unnamed: { team: string; jersey: number; plays: number }[] // jerseys that played under no name and are not added
  edits: RosterEdits // as saved
}

// What the roster editor lists: the matches read with every player under one key but without the
// edits, and the edits themselves.
export function rosterSheet(dvws: ParsedDVW[], edits: RosterEdits): RosterSheet {
  const teams = new Map<string, string>()
  const players = new Map<string, SheetPlayer>()
  const unnamed = new Map<string, { team: string; jersey: number; plays: number }>()
  const gone = new Set(edits.removed ?? [])
  const count = new Map<string, number>() // plays by player key
  for (const d of dvws) {
    for (const pl of d.plays) if (pl.playerKey) count.set(pl.playerKey, (count.get(pl.playerKey) ?? 0) + 1)
  }
  for (const d of dvws) {
    d.teams.forEach(x => { const c = x.code.trim().toUpperCase(); if (c && !teams.has(c)) teams.set(c, x.name) })
    const teamOf = (side: Side) => d.teams[side === '*' ? 0 : 1].code.trim().toUpperCase()
    for (const p of Object.values(d.players)) {
      const team = teamOf(p.side)
      if (!team || !p.key) continue
      // A later match's team and jersey win, as the newest; a name the file leaves empty is not kept.
      const had = players.get(p.key)
      players.set(p.key, { key: p.key, team, jersey: p.jersey, lastName: p.lastName.trim() || had?.lastName || '', firstName: p.firstName.trim() || had?.firstName || '',
        name: edits.names?.[p.key] ?? null, removed: gone.has(p.key), added: false, plays: count.get(p.key) ?? 0 })
    }
    if (d.allHome) continue // the side does not say the team
    for (const pl of d.plays) {
      if (!pl.jersey || d.players[`${pl.side}${pl.jersey}`]) continue
      const team = teamOf(pl.side), slot = rosterSlot(team, pl.jersey)
      if (!team) continue
      const had = unnamed.get(slot) ?? { team, jersey: pl.jersey, plays: 0 }
      unnamed.set(slot, { ...had, plays: had.plays + 1 })
    }
  }
  const held = new Set([...players.values()].map(p => rosterSlot(p.team, p.jersey)))
  for (const [slot, n] of Object.entries(edits.added ?? {})) {
    if (held.has(slot)) continue
    const [team, j] = slot.split('#'), key = addedKey(team, Number(j))
    players.set(key, { key, team, jersey: Number(j), lastName: n.lastName, firstName: n.firstName, name: null, removed: gone.has(key), added: true, plays: unnamed.get(slot)?.plays ?? 0 })
    if (!teams.has(team)) teams.set(team, team)
  }
  return {
    teams: [...teams.entries()].map(([code, name]) => ({ code, name })).sort((a, b) => a.code.localeCompare(b.code)),
    players: [...players.values()].sort((a, b) => a.team.localeCompare(b.team) || a.jersey - b.jersey || a.key.localeCompare(b.key)),
    unnamed: [...unnamed.entries()].filter(([s]) => !held.has(s) && !edits.added?.[s]).map(([, u]) => u)
      .sort((a, b) => a.team.localeCompare(b.team) || a.jersey - b.jersey),
    edits,
  }
}
