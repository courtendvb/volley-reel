// 分析 › 勝率の推移: the target team's chance of winning the set, after every contact.
//
// Two pieces, as in the volleyball literature:
// - From the score: with the chance of winning a rally on one's own serve (break point) and on the
//   other's (side-out), the chance of winning the set from any score is exact (a Markov chain on the
//   score; deuce solved in closed form). See Ferrante & Fonseca, JQAS.
// - Within a rally: the chance the serving team wins the rally after each contact, counted from every
//   contact of the project's matches by its state (who touched it, serving or receiving side, the skill
//   and its evaluation). Powers, Stancil & Consiglio (JQAS 2025) do the same over whole possessions; the
//   project has far fewer contacts, so the state is only the last contact, and a rare state leans on a
//   coarser one (the skill alone, then the whole).
// The set chance after a contact = p × (set chance if the team wins the rally) + (1 − p) × (if it loses),
// so the line moves on every touch, and the most at the end of a close set. A set (toss) is the exception:
// its evaluation alone would forget how good the pass was, so the chance holds until the attack.
// An attack the other team digs is another: its evaluation already tells it was dug, which would leave the
// dig nothing to gain. Until the dig it (and a block touch between) stands at the usual chance of the attacks
// a digger got to, dug or not, so the dig moves the line by how good it was. Kills and failed digs keep
// their own evaluation, so the changes of digs don't add up to a fair total for a player.
// A blocked attack and its kill block share the point: the attack stands halfway from the usual chance of the
// attacks the block touched to its own, and the block takes the other half (a choice, not a count). A block touch on a kill moves nothing: the rally is already lost.
// A serve and its reception share what came of it the same way: the serve's evaluation already tells how good
// the reception was (an ace too), so the serve stands part of the way from the usual chance once a serve of its
// type is in to the chance after the reception, and the reception takes the rest: half, or of an ace the smaller
// part (ACE_SHARE). By type, as a jump serve is missed more and must not look worse than it is for that.
import { rallyFacts, serveType, type RallyFact } from './analysis'
import type { ReportMatch } from './report'
import type { Play, Side } from './types'
import { playClicks } from './court'
import { nearSide, shownAbove, type CourtFit, type Pt } from './courtGeometry'

export interface RallyOdds { serve: number; receive: number } // the chance of winning a rally on one's own serve, on the other's

// The points a set is played to: 25, the fifth 15; won by two.
export const setTarget = (setNum: number) => (setNum >= 5 ? 15 : 25)

// The chance that team A wins the set from a–b with `aServes`, A's rally odds `a` and B's `b`.
// A wins a rally on its serve with a.serve, on B's with 1 − b.serve.
export function setWinProb(score: [number, number], aServes: boolean, a: RallyOdds, b: RallyOdds, target = 25): number {
  return setChances(a, b, target)(score, aServes)
}

// setWinProb for many scores of the same two teams: what one score worked out serves the next.
export function setChances(a: RallyOdds, b: RallyOdds, target = 25): (score: [number, number], aServes: boolean) => number {
  const pServe = a.serve, pRecv = 1 - b.serve // A wins the rally: A serving, B serving
  // Tied at target − 1 or more: x with A serving, y with B serving.
  //   x = ps·(ps + (1−ps)·y) + (1−ps)·pr·x,  y = pr·(ps + (1−ps)·y) + (1−pr)·pr·x
  const ps = pServe, pr = pRecv
  const a11 = 1 - (1 - ps) * pr, a12 = -ps * (1 - ps), b1 = ps * ps
  const a21 = -(1 - pr) * pr, a22 = 1 - pr * (1 - ps), b2 = pr * ps
  const det = a11 * a22 - a12 * a21
  const deuce = det ? { x: (b1 * a22 - a12 * b2) / det, y: (a11 * b2 - a21 * b1) / det } : { x: 0.5, y: 0.5 }
  const memo = new Map<string, number>()
  const w = (s: number, t: number, aSrv: boolean): number => {
    if (s >= target && s - t >= 2) return 1
    if (t >= target && t - s >= 2) return 0
    if (s === t && s >= target - 1) return aSrv ? deuce.x : deuce.y
    const k = `${s}|${t}|${aSrv ? 1 : 0}`, hit = memo.get(k)
    if (hit !== undefined) return hit
    const p = aSrv ? pServe : pRecv
    const v = p * w(s + 1, t, true) + (1 - p) * w(s, t + 1, false)
    memo.set(k, v)
    return v
  }
  return (score, aServes) => w(score[0], score[1], aServes)
}

// ---- the chance of winning the rally after a contact ------------------------------------------
// A contact's state: 'S' or 'R' (the serving or the receiving team touched it), the skill and its evaluation.
const roleOf = (p: Play, server: Side) => (p.side === server ? 'S' : 'R')
export const contactKey = (p: Play, server: Side) => `${roleOf(p, server)}${p.skill}${p.effect}`
const skillKey = (p: Play, server: Side) => `${roleOf(p, server)}${p.skill}`

export interface ContactModel {
  serverWins: number // the share of rallies the serving team won
  at: (p: Play, server: Side) => number // the chance the serving team wins the rally right after this contact
  reached: (attack: Play, server: Side, touched: boolean) => number // the same after an attack a digger gets to, before the dig is known; touched: after a block touch
  blocked: (attack: Play, server: Side) => number // the same after a blocked attack, its half of the point counted and the kill block's not yet
  served: (serve: Play, reception: Play, server: Side) => number // the same after a serve that was received (or aced), its half counted and the reception's not yet
}
// The serve's part of what came of it. An ace is mostly the server's; much above 0.7, being aced would cost the
// receiver less than a reception straight back over (R/).
const ACE_SHARE = 0.7
const serveShare = (r: Play) => (r.effect === '=' ? ACE_SHARE : 0.5)
// An ace, a kill and a kill block win the rally: nothing to count or to lean on, or in a project of a few
// matches part of the point would go to whoever touched the ball last.
const wins = (p: Play) => p.effect === '#' && (p.skill === 'S' || p.skill === 'A' || p.skill === 'B')
const SHRINK = 10 // a state with few contacts leans on its coarser state as if it had this many more

// The other team's dig of the attack at i, and its block touches on the way. null: no digger got to it.
function digOf(cs: Play[], i: number): { dig: Play; touches: Play[] } | null {
  if (cs[i].skill !== 'A') return null
  const touches = touchesOf(cs, i), n = cs[i + 1 + touches.length]
  return n?.skill === 'D' && n.side !== cs[i].side ? { dig: n, touches } : null
}

// The other team's block touches right after the attack at i.
function touchesOf(cs: Play[], i: number): Play[] {
  let j = i + 1
  while (cs[j]?.skill === 'B' && cs[j].side !== cs[i].side) j++
  return cs[i].skill === 'A' ? cs.slice(i + 1, j) : []
}

// The reception of the serve at i, a failed one too. null: none was scouted right after it.
function receptionOf(cs: Play[], i: number): Play | null {
  const s = cs[i], n = cs[i + 1]
  return s.skill === 'S' && n?.skill === 'R' && n.side !== s.side ? n : null
}

// Counted from the rallies of every match (both teams), the matches the project has.
export function contactModel(list: ReportMatch[]): ContactModel {
  const full = new Map<string, [number, number]>(), coarse = new Map<string, [number, number]>()
  const reach = new Map<string, [number, number]>() // attacks a digger got to: by the attacker's role, and those touched by the block (T); B: every attack the block touched; in, in + type: serves with a reception, by the reception's part, so that receptions even out at nought
  let n = 0, won = 0
  const add = (m: Map<string, [number, number]>, k: string, w: boolean, by = 1) => { const c = m.get(k) ?? [0, 0]; c[0] += by; if (w) c[1] += by; m.set(k, c) }
  for (const m of list) {
    if (m.d.allHome) continue
    for (const f of rallyFacts(m.d)) {
      if (!f.server) continue
      const w = f.wonBy === f.server
      n++; if (w) won++
      const cs = contacts(f)
      const late = new Set(cs.flatMap((p, i) => (p.effect === '#' ? touchesOf(cs, i) : []))) // touches on a kill say nothing of those in play
      cs.forEach((p, i) => {
        if (!late.has(p)) { add(full, contactKey(p, f.server!), w); add(coarse, skillKey(p, f.server!), w) }
        const r = receptionOf(cs, i)
        if (r) for (const k of ['in', `in${serveType(p)}`]) add(reach, k, w, 1 - serveShare(r))
        if (touchesOf(cs, i).length) add(reach, `${roleOf(p, f.server!)}B`, w)
        const d = digOf(cs, i)
        if (!d) return
        add(reach, roleOf(p, f.server!), w)
        if (d.touches.length) add(reach, `${roleOf(p, f.server!)}T`, w)
      })
    }
  }
  const serverWins = n ? won / n : 0.4
  const lean = (c: [number, number] | undefined, prior: number) => (c ? (c[1] + SHRINK * prior) / (c[0] + SHRINK) : prior)
  const bySkill = (p: Play, server: Side) => lean(coarse.get(skillKey(p, server)), serverWins)
  const at = (p: Play, server: Side) => wins(p) ? (p.side === server ? 1 : 0) : lean(full.get(contactKey(p, server)), bySkill(p, server))
  return {
    serverWins,
    at,
    reached: (a, server, touched) => {
      const role = roleOf(a, server), any = lean(reach.get(role), bySkill(a, server))
      return touched ? lean(reach.get(`${role}T`), any) : any
    },
    blocked: (a, server) => (lean(reach.get(`${roleOf(a, server)}B`), bySkill(a, server)) + (a.side === server ? 0 : 1)) / 2,
    // A failed reception ends the rally: its own chance is the ace's.
    served: (s, r, server) => {
      const usual = lean(reach.get(`in${serveType(s)}`), lean(reach.get('in'), serverWins)), part = serveShare(r)
      return (1 - part) * usual + part * at(r.effect === '=' ? s : r, server)
    },
  }
}

// The rally's ball contacts in order (the point line and other non-contacts left out).
const SKILLS = new Set(['S', 'R', 'E', 'A', 'B', 'D', 'F'])
const contacts = (f: RallyFact) => f.plays.filter(p => SKILLS.has(p.skill))

// ---- the team's rally odds over the project --------------------------------------------------
// Its break point and side-out over all the project's matches, leaned toward the project's usual
// (as if PRIOR more rallies were played at it), so a few matches don't make a team look certain.
const PRIOR = 50
export function teamOdds(list: ReportMatch[], serverWins: number): { team: RallyOdds; opp: RallyOdds } {
  const c = { ts: 0, tsw: 0, os: 0, osw: 0 }
  for (const m of list) {
    if (m.d.allHome) continue
    for (const f of rallyFacts(m.d)) {
      if (!f.server) continue
      if (f.server === m.side) { c.ts++; if (f.wonBy === m.side) c.tsw++ } else { c.os++; if (f.wonBy !== m.side) c.osw++ }
    }
  }
  const lean = (w: number, n: number) => (w + PRIOR * serverWins) / (n + PRIOR)
  return { team: { serve: lean(c.tsw, c.ts), receive: 1 - lean(c.osw, c.os) }, opp: { serve: lean(c.osw, c.os), receive: 1 - lean(c.tsw, c.ts) } }
}

// ---- the line of one set -----------------------------------------------------------------------
export interface WinPoint {
  p: number // the team's chance of winning the set
  rally: number // the team's chance of winning the rally (1 or 0 once it is over)
  score: [number, number] // the team's, the opponent's: before the rally, or after it on its last point
  play?: Play // the contact this point comes right after (none: the start of the rally)
  end?: boolean // the rally is over: the score has moved
  delta: number // the change in p from the point before (the first point of a set: 0)
  moved: number // the change in rally from the contact before, or from the rally's start (a point with no contact: 0)
}
export interface WinSet { set: number; won: boolean | null; points: WinPoint[] }

const logit = (p: number) => Math.log(p / (1 - p))
const unlogit = (x: number) => 1 / (1 + Math.exp(-x))
const clamp = (p: number) => Math.min(0.995, Math.max(0.005, p))

// One match's sets, as the team (m.side) sees them. The contact model is the project's, shifted by
// how much better or worse than usual this team (and its opponent) wins rallies on serve.
export function winLine(m: ReportMatch, model: ContactModel, odds: { team: RallyOdds; opp: RallyOdds }): WinSet[] {
  const us = m.side
  const chances = new Map<number, ReturnType<typeof setChances>>() // by the points a set is played to
  const sets = new Map<number, RallyFact[]>()
  for (const f of rallyFacts(m.d)) sets.set(f.set, [...(sets.get(f.set) ?? []), f])
  return [...sets.entries()].sort((a, b) => a[0] - b[0]).map(([set, facts]): WinSet => {
    const target = setTarget(set)
    const setP = chances.get(target) ?? setChances(odds.team, odds.opp, target)
    chances.set(target, setP)
    // The set chance given the team's chance of winning this rally.
    const blend = (s: [number, number], rally: number) => rally * setP([s[0] + 1, s[1]], true) + (1 - rally) * setP([s[0], s[1] + 1], false)
    const points: WinPoint[] = []
    let from = 0 // the rally chance the next contact moves
    const push = (pt: Omit<WinPoint, 'delta' | 'moved'>) => {
      points.push({ ...pt, delta: points.length ? pt.p - points[points.length - 1].p : 0, moved: pt.play ? pt.rally - from : 0 })
      from = pt.rally
    }
    let score: [number, number] = [0, 0]
    for (const f of facts) {
      const weServe = f.server === us
      const base = f.server ? (weServe ? odds.team.serve : 1 - odds.opp.serve) : 0.5 // the team's chance before the serve
      // The project's usual chance for the serving side, before the serve: the team's own is this shifted.
      const shift = f.server ? logit(clamp(weServe ? base : 1 - base)) - logit(clamp(model.serverWins)) : 0
      if (!points.length) push({ p: setP(score, weServe), rally: base, score }) // the set's start (later rallies start where the last ended)
      from = base
      const cs = contacts(f)
      // Serves that were received, attacks that were dug or blocked, and the block touches on the way: the chance before that is known.
      const open = new Map<Play, number>()
      if (f.server) for (const [i, a] of cs.entries()) {
        const r = receptionOf(cs, i)
        if (r) { open.set(a, model.served(a, r, f.server)); continue }
        const touches = touchesOf(cs, i)
        if (a.skill === 'A' && a.effect === '#') { for (const b of touches) open.set(b, model.at(a, f.server)); continue }
        if (a.skill === 'A' && a.effect === '/' && touches[0]?.effect === '#') { open.set(a, model.blocked(a, f.server)); continue }
        const d = digOf(cs, i)
        if (!d || d.dig.effect === '=') continue
        open.set(a, model.reached(a, f.server, false))
        for (const b of d.touches) open.set(b, model.reached(a, f.server, true))
      }
      cs.forEach((p, i) => {
        if (i === cs.length - 1 || !f.server) return // the last contact ends the rally: its point is the end below
        if (p.skill === 'E') return // a set moves nothing until the attack (one that ends the rally is the end below)
        const srv = unlogit(logit(clamp(open.get(p) ?? model.at(p, f.server))) + shift)
        const rally = weServe ? srv : 1 - srv
        push({ p: blend(score, rally), rally, score, play: p })
      })
      const won = f.wonBy === us
      score = won ? [score[0] + 1, score[1]] : [score[0], score[1] + 1]
      const over = (score[0] >= target || score[1] >= target) && Math.abs(score[0] - score[1]) >= 2
      push({ p: over ? (won ? 1 : 0) : setP(score, won), rally: won ? 1 : 0, score, play: cs[cs.length - 1], end: true })
    }
    const last = points[points.length - 1]
    return { set, won: last && (last.p === 1 || last.p === 0) ? last.p === 1 : null, points }
  })
}

// The contacts that moved the set chance the most, either way (the start of each rally left out).
export function bigSwings(sets: WinSet[], n = 5): { set: number; point: WinPoint }[] {
  return sets.flatMap(s => s.points.filter(p => p.play).map(point => ({ set: s.set, point })))
    .sort((a, b) => Math.abs(b.point.delta) - Math.abs(a.point.delta)).slice(0, n)
}

// ---- on the video --------------------------------------------------------------------------------
// The matches on the video as each team sees them: a book that gives a match's sets (computed once).
// side: the team whose chances are drawn (the target team when it plays, else the home team).
// counted: the target team's matches that 分析 counts (a match and its rallies-only cut once), so the video
// shows the same figures as 勝率の推移. A match without that team leans on them, and on every match for its own odds
// when they have none of its team.
export function winBook(all: ReportMatch[], counted: ReportMatch[] = []): (id: string) => { sets: WinSet[]; side: ReportMatch['side'] } | null {
  const base = counted.length ? counted : all, model = contactModel(base)
  const code = (m: ReportMatch) => (m.d.teams[m.side === '*' ? 0 : 1]?.code ?? '').toUpperCase()
  // A team's matches, from its own side in each.
  const played = (list: ReportMatch[], team: string) => list.flatMap(x => {
    const i = x.d.teams.findIndex(t => t.code.toUpperCase() === team)
    return i < 0 ? [] : [{ ...x, side: i === 0 ? '*' as const : 'a' as const }]
  })
  const teams = new Map<string, { team: RallyOdds; opp: RallyOdds }>()
  const oddsOf = (team: string) => {
    const hit = teams.get(team)
    if (hit) return hit
    const own = counted.some(x => code(x) === team) ? counted : played(base, team)
    const v = teamOdds(own.length ? own : played(all, team), model.serverWins)
    teams.set(team, v)
    return v
  }
  const cache = new Map<string, { sets: WinSet[]; side: ReportMatch['side'] } | null>()
  return id => {
    if (cache.has(id)) return cache.get(id)!
    const m = all.find(x => x.id === id)
    const odds = m && !m.d.allHome ? oddsOf(code(m)) : null
    const v = m && odds ? { sets: winLine(m, model, odds), side: m.side } : null
    cache.set(id, v)
    return v
  }
}

// A rally's part of its set's line: the set so far before the rally (past), the points within it, each
// after its contact (the first is the rally's start), and the rest of the set after it (rest). null: the play has no rally in the line.
export interface WinRally { set: number; past: number[]; steps: { play: Play | undefined; p: number }[]; rest: number[] }
export function winRally(sets: WinSet[], play: Play): WinRally | null {
  if (play.rallyId === null) return null
  for (const s of sets) {
    const i = s.points.findIndex(p => p.play?.rallyId === play.rallyId)
    if (i < 0) continue
    let j = i
    while (j < s.points.length && s.points[j].play?.rallyId === play.rallyId) j++
    // The point before the rally's first contact is where it starts (the last rally's end, or the set's start).
    return { set: s.set, past: s.points.slice(0, i - 1).map(p => p.p), steps: s.points.slice(i - 1, j).map(p => ({ play: p.play, p: p.p })), rest: s.points.slice(j).map(p => p.p) }
  }
  return null
}

// What the video shows: the team's code and colour, the set, its line, and the rally's points by video time.
// steps[k].at: the video time its contact happens (the first, the rally's start, at −Infinity), never before
// the contact ahead of it (scouted times can be out of order);
// spot: where in the picture (0..1) the change pops up, above the player who touched it.
// opp: that player is on the other team, so the pop shows the change as their own chance sees it.
export interface WinOverlay { team: string; color?: string; set: number; past: number[]; steps: { at: number; p: number; spot?: Pt; opp?: boolean }[]; rest: number[] }
export function winOverlay(r: WinRally, team: string, side: Side, offsetSec: number, color?: string, spotOf?: (p: Play) => Pt | null): WinOverlay {
  let at = -Infinity
  return { team, ...(color ? { color } : {}), set: r.set, past: r.past, rest: r.rest, steps: r.steps.map((s, k) => {
    const spot = k && s.play ? spotOf?.(s.play) ?? null : null
    if (k && s.play) at = Math.max(at, s.play.time + offsetSec)
    return { at, p: s.p, ...(spot ? { spot, ...(s.play!.side !== side ? { opp: true } : {}) } : {}) }
  }) }
}

// Where a contact was made, a little above the player's head (picture 0..1), on a fitted court:
// a reception's, dig's or freeball's own click (its start is where the ball came from), else where the
// play started; zones stand in for missing clicks. w × h: the picture in pixels.
const HEAD = 2.1 // metres above the floor
export function contactSpot(play: Play, fit: CourtFit, w: number, h: number): Pt | null {
  const c = playClicks(play)
  const click = (play.skill === 'R' || play.skill === 'D' || play.skill === 'F' ? c.end ?? c.start : c.start ?? c.end) ?? null
  if (!click) return null
  const near = nearSide(fit, play) === play.side
  const u = near ? click.u : 1 - click.u, v = near ? 1 - click.v : click.v
  if (u < -0.3 || u > 1.3 || v < -0.3 || v > 1.3) return null
  const p = shownAbove(fit.corners, w, h, u, v, HEAD)
  return p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? p : null
}

// ---- the monitor and the pops, as they stand at a moment ---------------------------------------
// The monitor shows the whole set's line; its marker moves on to the newest touch in GLIDE_STEPS steps over
// GLIDE_SEC. The touch's change pops up at the play (and under the number) for POP_SEC in POP_STEPS steps. The preview and the export
// both draw these steps, so they look the same.
export const GLIDE_SEC = 0.45, GLIDE_STEPS = 5, POP_SEC = 1.4, POP_STEPS = 7
// values: the whole set; pos: where the marker is among them (between two while it moves); p: the chance now.
export interface WinFrame { team: string; set: number; values: number[]; pos: number; p: number; delta: number | null }
export interface WinPop { at: Pt; delta: number; age: number } // age 0..1 through POP_SEC
const stepOf = (x: number, n: number) => Math.min(1, Math.floor(Math.max(0, x) * n) / n)
const changeOf = (w: WinOverlay, k: number) => w.steps[k].p - w.steps[k - 1].p
// A pop's room in the picture, in 720ths of its height at 100%: its text and how far it rises (drawWinPops).
export const POP_LINE = 36, POP_WIDE = 95, POP_RISE = 26
// Where each touch's change pops up. One that would cover an earlier one still showing (a blocked attack and
// its kill block, at the same net) moves a line away from it: below, as the earlier one is rising, or above
// if they come at the same moment and its player stands higher. Set from the whole rally, so none moves
// when another goes. size: the pops' size (1: 100%); aspect: the picture's width over its height.
export function popSpots(w: WinOverlay, size = 1, aspect = 16 / 9): (Pt | null)[] {
  const line = (POP_LINE / 720) * size, wide = ((POP_WIDE / 720) * size) / aspect, rise = (POP_RISE / 720) * size
  const out: (Pt | null)[] = []
  w.steps.forEach((s, j) => {
    if (!j || !s.spot || !Number.isFinite(s.at) || !Math.round(changeOf(w, j) * 100)) { out.push(null); return }
    let y = s.spot.y, up: boolean | null = null
    const x = s.spot.x
    for (let tries = 0; tries < j; tries++) {
      const i = out.findIndex((o, k) => {
        const ago = s.at - w.steps[k].at
        return !!o && ago < POP_SEC && Math.abs(o.x - x) < wide && y - o.y < line - 1e-9 && o.y - y < line + rise * (ago / POP_SEC) - 1e-9
      })
      if (i < 0) break
      const o = out[i]!
      up ??= w.steps[i].at === s.at && s.spot.y < w.steps[i].spot!.y && o.y - line > 0.03
      y = up ? o.y - line - rise * ((s.at - w.steps[i].at) / POP_SEC) : o.y + line
    }
    out.push({ x, y })
  })
  return out
}
export function winFrameAt(w: WinOverlay, t: number, size = 1, aspect = 16 / 9): { frame: WinFrame; pops: WinPop[] } {
  const n = winShownAt(w, t), k = n - 1, at = w.steps[k].at
  const fresh = k >= 1 && Number.isFinite(at)
  // From the last touch before this moment (touches scouted at the same time move the marker together).
  const from = fresh ? w.steps.findIndex(s => s.at === at) - 1 : k
  const pos = w.past.length + from + (k - from) * (fresh ? stepOf((t - at) / GLIDE_SEC, GLIDE_STEPS) : 1)
  const delta = fresh && t - at < POP_SEC ? changeOf(w, k) : null
  const spots = popSpots(w, size, aspect)
  const pops = w.steps.flatMap((s, j): WinPop[] => {
    const at = spots[j]
    if (!at || t < s.at || t - s.at >= POP_SEC) return []
    // By the player's own team: what lowers the drawn team's chance raises the other's by as much.
    const d = s.opp ? -changeOf(w, j) : changeOf(w, j)
    return [{ at, delta: d, age: stepOf((t - s.at) / POP_SEC, POP_STEPS) }]
  })
  return { frame: { team: w.team, set: w.set, values: [...winLineOf(w, w.steps.length), ...w.rest], pos, p: w.steps[k].p, delta }, pops }
}
// A key that changes exactly when the drawing does (the preview redraws on it).
export const winFrameKey = (w: WinOverlay, t: number) => { const f = winFrameAt(w, t); return `${w.set}|${winShownAt(w, t)}|${f.frame.pos}|${f.frame.delta !== null}|${f.pops.map(p => p.age).join(',')}` }
// The moments in [from, to) where the drawing changes: each touch and, with the monitor, its marker's steps
// and its pop's steps (moments closer than MERGE_SEC fold into the first, so the export needs fewer layers).
const MERGE_SEC = 0.03
export function winBreaks(w: WinOverlay, from: number, to: number, monitor = true): number[] {
  const out = new Set<number>([from])
  for (const s of w.steps) {
    if (!Number.isFinite(s.at)) continue
    out.add(s.at)
    if (!monitor) continue
    for (let i = 0; i <= GLIDE_STEPS; i++) out.add(s.at + (GLIDE_SEC * i) / GLIDE_STEPS)
    for (let i = 0; i <= POP_STEPS; i++) out.add(s.at + (POP_SEC * i) / POP_STEPS)
  }
  const sorted = [...out].filter(x => x >= from && x < to).sort((a, b) => a - b)
  return sorted.filter((x, i) => !i || x - sorted[i - 1] >= MERGE_SEC)
}
// How many of the rally's points are on screen at video time t (at least its start).
export const winShownAt = (w: WinOverlay, t: number) => Math.max(1, w.steps.filter(s => s.at <= t).length)
// The line drawn with n of the rally's points.
export const winLineOf = (w: WinOverlay, n: number) => [...w.past, ...w.steps.slice(0, n).map(s => s.p)]
