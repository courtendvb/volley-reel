import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { GLIDE_SEC, POP_LINE, POP_SEC, bigSwings, contactModel, contactSpot, popSpots, setWinProb, teamOdds, winBook, winBreaks, winFrameAt, winLine, winLineOf, winOverlay, winRally, winShownAt, type RallyOdds } from './winProb'
import { DEFAULT_CORNERS } from './courtGeometry'
import { DEFAULT_OVERLAY, overlaySettings, winForm } from './overlay'

const even: RallyOdds = { serve: 0.4, receive: 0.6 }

// Plays a set out at random from a–b, for checking the exact chance.
function simulate(score: [number, number], aServes: boolean, a: RallyOdds, b: RallyOdds, target: number, runs: number, seed = 1): number {
  let x = seed, wins = 0
  const rand = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296 } // xorshift32
  for (let r = 0; r < runs; r++) {
    let [s, t] = score, srv = aServes
    while (!((s >= target || t >= target) && Math.abs(s - t) >= 2)) {
      const aWins = rand() < (srv ? a.serve : 1 - b.serve)
      if (aWins) s++; else t++
      srv = aWins
    }
    if (s > t) wins++
  }
  return wins / runs
}

describe('the chance of winning a set from the score', () => {
  it('is even for even teams at 0–0, whoever serves first only a little apart', () => {
    const serving = setWinProb([0, 0], true, even, even), receiving = setWinProb([0, 0], false, even, even)
    expect(serving + receiving).toBeCloseTo(1, 10) // the same teams: A serving is B receiving
    expect(Math.abs(serving - 0.5)).toBeLessThan(0.03)
  })
  it('is nearly certain far ahead, and over at the end', () => {
    expect(setWinProb([24, 10], true, even, even)).toBeGreaterThan(0.999)
    expect(setWinProb([26, 24], true, even, even)).toBe(1)
    expect(setWinProb([13, 15], true, even, even, 15)).toBe(0)
  })
  it('agrees with playing it out, deuce included', () => {
    const a = { serve: 0.45, receive: 0.62 }, b = { serve: 0.38, receive: 0.55 }
    for (const [s, srv] of [[[0, 0], true], [[20, 22], false], [[24, 24], true], [[25, 24], false]] as [[number, number], boolean][]) {
      expect(setWinProb(s, srv, a, b)).toBeCloseTo(simulate(s, srv, a, b, 25, 40000), 1)
    }
  })
  it('goes up with a better side-out', () => {
    expect(setWinProb([0, 0], false, { serve: 0.4, receive: 0.7 }, { serve: 0.3, receive: 0.6 })).toBeGreaterThan(0.6)
  })
})

// A DVW of rallies: contact codes (serve first) and who won; 'set' between sets.
type R = { codes: string[]; won: '*' | 'a' } | 'set'
function dvwOf(rallies: R[]): string {
  let h = 0, a = 0, t = 100, set = 0
  const lines: string[] = []
  for (const r of rallies) {
    if (r === 'set') { lines.push(`**${++set}set;;;;;;;;;;;;${t++};;`); h = a = 0; continue }
    for (const c of r.codes) lines.push(`${c};;;;;;;;1;1;1;1;${t++};;`)
    if (r.won === '*') h++; else a++
    lines.push(`${r.won}p${String(h).padStart(2, '0')}:${String(a).padStart(2, '0')};;;;;;;;1;1;1;1;${t++};;`)
  }
  return `[3MATCH]
01/11/2026;11.00.43;;;;;;;;;;;;;;
[3TEAMS]
HTH;HOME;1;;;;;;;
OPP;AWAY;0;;;;;;;
[3PLAYERS-H]
0;1;1;5;;;;;H-ONE;ONE;Home;;;2;False;
0;5;5;1;;;;;H-FIVE;FIVE;Home;;;2;False;
[3PLAYERS-V]
1;9;3;1;;;;;A-NINE;NINE;Away;;;4;False;
[3SCOUT]
${lines.join('\n')}
`
}

describe('the line of a set, contact by contact', () => {
  // Perfect receptions mostly side out, poor ones mostly don't.
  const good = { codes: ['a09SQ+', '*01RQ#', '*05AQ#'], won: '*' as const }
  const poor = { codes: ['a09SQ+', '*01RQ-', '*05AQ-', 'a09DQ+', 'a09AQ#'], won: 'a' as const }
  const d = parseDVW(dvwOf([good, poor, good, poor, good, good, poor, good]))
  const list = [{ d, side: '*' as const, label: 'm' }]
  const model = contactModel(list)
  const lines = winLine(list[0], model, teamOdds(list, model.serverWins))

  it('learns that a perfect reception favours the receiving side more than a poor one', () => {
    const [rGood, rPoor] = [d.plays.find(p => p.code.startsWith('*01RQ#'))!, d.plays.find(p => p.code.startsWith('*01RQ-'))!]
    expect(model.at(rGood, 'a')).toBeLessThan(model.at(rPoor, 'a')) // the chance of the server
  })
  it('has a point per contact and one at the start, and the score moves at each rally end', () => {
    const pts = lines[0].points
    const contacts = d.plays.filter(p => 'SREABDF'.includes(p.skill) && p.skill.length === 1).length
    expect(pts.length).toBe(contacts + 1)
    const ends = pts.filter(p => p.end)
    expect(ends.length).toBe(8)
    expect(ends[ends.length - 1].score).toEqual([5, 3])
    expect(pts.every(p => p.p > 0 && p.p < 1)).toBe(true) // the set is not over at 5–3
  })
  it('moves up on a perfect reception by the team and down on a poor one', () => {
    const after = (code: string) => lines[0].points.find(p => p.play?.code.startsWith(code))!
    expect(after('*01RQ#').delta).toBeGreaterThan(0)
    expect(after('*01RQ-').delta).toBeLessThan(0)
  })
  it('holds the chance over a set, until the attack', () => {
    const set = { codes: ['a09SQ+', '*01RQ#', '*05EQ+', '*01AQ+', 'a09DQ#', 'a09AQ#'], won: 'a' as const }
    const miss = { codes: ['a09SQ+', '*01RQ#', '*05EQ='], won: 'a' as const } // a set that loses the rally still moves it
    const d3 = parseDVW(dvwOf([set, miss]))
    const l3 = [{ d: d3, side: '*' as const, label: 'm' }]
    const pts = winLine(l3[0], model, teamOdds(l3, model.serverWins))[0].points
    expect(pts.filter(p => p.play?.skill === 'E').map(p => [p.play!.effect, p.end])).toEqual([['=', true]])
    const attack = pts.findIndex(p => p.play?.code.startsWith('*01AQ+'))
    expect(pts[attack - 1].play?.code.startsWith('*01RQ#')).toBe(true)
  })
  it('leaves what a dig is worth to the dig, also after a block touch', () => {
    const dug = (dig: string, block: string[] = []) => ({ codes: ['*05SQ+', 'a09RQ#', 'a09AQ-', ...block, `*01DQ${dig}`, '*05AQ='], won: 'a' as const })
    const held = (block: string[] = []) => ({ codes: ['*05SQ+', 'a09RQ#', 'a09AQ-', ...block, '*01DQ#', '*05AQ#'], won: '*' as const })
    const lost = (block: string[] = []) => ({ codes: ['*05SQ+', 'a09RQ#', 'a09AQ#', ...block, '*01DQ='], won: 'a' as const })
    const touch = ['*05BQ+']
    const rallies = [...Array(12).fill([held(), held(touch), lost(), lost(touch), dug('/')]).flat(), dug('#'), dug('#', touch)]
    const dd = parseDVW(dvwOf(rallies)), l = [{ d: dd, side: '*' as const, label: 'm' }], mod = contactModel(l)
    const pts = winLine(l[0], mod, teamOdds(l, mod.serverWins))[0].points
    const deltas = (code: string) => pts.flatMap((p, i) => (p.play?.code.startsWith(code) && !p.end ? [p.rally - pts[i - 1].rally] : [])) // the rally's: the score runs past the set's end here
    expect(deltas('*01DQ#').length).toBe(26)
    expect(deltas('*01DQ#').every(x => x > 0)).toBe(true) // also in the rallies lost by the attack after it
    expect(deltas('*01DQ/').every(x => x < 0)).toBe(true)
    // The attack and the touch stand at the usual chance of the attacks a digger got to; the kill at its own.
    const a = dd.plays.find(p => p.code.startsWith('a09AQ-'))!, kill = dd.plays.find(p => p.code.startsWith('a09AQ#'))!
    const after = (p: typeof a) => pts.find(x => x.play === p)!.rally
    const same = (p: typeof a) => pts.filter(x => x.play?.code === p.code).map(x => x.rally)
    expect(new Set(same(a).map(x => x.toFixed(8))).size).toBe(1)
    expect(mod.reached(a, '*', false)).toBeGreaterThan(mod.at(kill, '*'))
    expect(mod.reached(a, '*', false)).toBeLessThan(mod.at(a, '*'))
    expect(after(kill)).toBeLessThan(after(a))
  })
  it('shares a kill block between the attack and the block, and gives nothing to a block touch on a kill', () => {
    const start = ['*05SQ+', 'a09RQ#']
    const roof = { codes: [...start, 'a09AQ/', '*05BQ#'], won: '*' as const }
    const out = { codes: [...start, 'a09AQ#', '*05BQ='], won: 'a' as const }
    const net = { codes: [...start, 'a09AQ#', '*05BQ/', '*01DQ='], won: 'a' as const } // the ball is down already
    const play = { codes: [...start, 'a09AQ+', '*05BQ/', 'a09DQ+', 'a09AQ='], won: '*' as const } // the rally goes on
    const dd = parseDVW(dvwOf(Array(5).fill([roof, out, net, play]).flat())), l = [{ d: dd, side: '*' as const, label: 'm' }], mod = contactModel(l)
    const pts = winLine(l[0], mod, teamOdds(l, mod.serverWins))[0].points
    const moves = (code: string, from: string) => pts.flatMap((p, i) => (p.play?.code.startsWith(code) && pts[i - 1].play?.code.startsWith(from) ? [p.rally - pts[i - 1].rally] : []))
    expect(moves('*05BQ#', 'a09AQ/')).toHaveLength(5)
    expect(moves('*05BQ#', 'a09AQ/').every(x => x > 0.1)).toBe(true)
    const roofed = dd.plays.find(p => p.code.startsWith('a09AQ/'))!, all = dd.plays.filter(p => p.skill === 'A' && p.side === 'a')
    expect(all).toHaveLength(25) // 20 touched by the block (half of them lost), 5 not
    const usual = (10 + 10 * ((15 + 10 * mod.serverWins) / 35)) / 30 // the attacks the block touched, leaning on all attacks
    expect(mod.blocked(roofed, '*')).toBeCloseTo((usual + 1) / 2, 10) // the block has won the rally
    expect(moves('*05BQ/', 'a09AQ#')).toHaveLength(5)
    for (const x of moves('*05BQ/', 'a09AQ#')) expect(x).toBeCloseTo(0, 10)
    // The touches on a kill don't lower the ones the rally goes on after.
    const inPlay = dd.plays.filter(p => p.code.startsWith('*05BQ/'))[1]
    expect(mod.at(inPlay, '*')).toBeGreaterThan(0.8)
  })
  it('shares what came of a serve between the serve and the reception', () => {
    const pass = { codes: ['*05SQ-', 'a09RQ#', 'a09AQ#'], won: 'a' as const }
    const bad = { codes: ['*05SQ+', 'a09RQ-', 'a09AQ-', '*01DQ#', '*05AQ#'], won: '*' as const }
    const ace = { codes: ['*05SQ#', 'a09RQ='], won: '*' as const }
    const fault = { codes: ['*05SQ='], won: 'a' as const }
    const dd = parseDVW(dvwOf([pass, pass, pass, bad, ace, fault, pass, bad])), l = [{ d: dd, side: '*' as const, label: 'm' }], mod = contactModel(l)
    const pts = winLine(l[0], mod, teamOdds(l, mod.serverWins))[0].points
    const at = (code: string) => pts.findIndex(p => p.play?.code.startsWith(code))
    const move = (code: string) => pts[at(code)].rally - pts[at(code) - 1].rally // the serving team's
    expect(move('a09RQ#')).toBeLessThan(0) // a gain for the receiver
    expect(move('a09RQ-')).toBeGreaterThan(0)
    expect(move('a09RQ=')).toBeGreaterThan(move('a09RQ-')) // aced costs the receiver the most
    const play = (code: string) => dd.plays.find(p => p.code.startsWith(code))!
    // 7 serves in, 3 won: 6 count for the reception's half, the ace for its 0.3. All of one type, leaning on all types.
    const usualOf = (prior: number) => (1.3 + 10 * prior) / 13.3, usual = usualOf(usualOf(mod.serverWins))
    expect(mod.served(play('*05SQ-'), play('a09RQ#'), '*')).toBeCloseTo((usual + mod.at(play('a09RQ#'), '*')) / 2, 10)
    expect(mod.served(play('*05SQ#'), play('a09RQ='), '*')).toBeCloseTo(0.3 * usual + 0.7, 10) // an ace wins the rally
    expect(pts[at('*05SQ#')].rally).toBeGreaterThan(pts[at('*05SQ-')].rally) // the serve keeps its own half
  })
  it('measures a serve against the serves of its own type', () => {
    const jump = [{ codes: ['*05SQ-', 'a09RQ#', '*01FH+', '*05AQ#'], won: '*' as const }, { codes: ['*05SQ='], won: 'a' as const }]
    const float = [{ codes: ['*05SM-', 'a09RM#', 'a09AQ#'], won: 'a' as const }, { codes: ['*05SM-', 'a09RM#', 'a09AQ#'], won: 'a' as const }]
    const dd = parseDVW(dvwOf(Array(5).fill([...jump, ...float]).flat())), mod = contactModel([{ d: dd, side: '*' as const, label: 'm' }])
    const served = (code: string) => { const i = dd.plays.findIndex(p => p.code.startsWith(code)); return mod.served(dd.plays[i], dd.plays[i + 1], '*') }
    expect(served('*05SQ-')).toBeGreaterThan(served('*05SM-')) // the same reception, but jump serves win more once in
  })
  it('knows a won point from a single rally: nothing is left for the last to touch the ball', () => {
    const kill = { codes: ['*05SQ-', 'a09RQ#', 'a09AQ#', '*01DQ='], won: 'a' as const }
    const ace = { codes: ['*05SQ#', 'a09RQ='], won: '*' as const }
    const dd = parseDVW(dvwOf([kill, ace])), l = [{ d: dd, side: '*' as const, label: 'm' }], mod = contactModel(l)
    const play = (code: string) => dd.plays.find(p => p.code.startsWith(code))!
    expect(mod.at(play('a09AQ#'), '*')).toBe(0)
    expect(mod.at(play('*05SQ#'), '*')).toBe(1)
    const pts = winLine(l[0], mod, teamOdds(l, mod.serverWins))[0].points
    const i = pts.findIndex(p => p.play?.code.startsWith('*01DQ='))
    expect(Math.abs(pts[i].rally - pts[i - 1].rally)).toBeLessThan(0.02)
  })
  it('lists the biggest swings first', () => {
    const s = bigSwings(lines, 3)
    expect(s).toHaveLength(3)
    expect(Math.abs(s[0].point.delta)).toBeGreaterThanOrEqual(Math.abs(s[2].point.delta))
  })
  it('ends a finished set at 1 or 0', () => {
    const won = Array.from({ length: 25 }, () => good)
    const d2 = parseDVW(dvwOf(won))
    const l2 = [{ d: d2, side: '*' as const, label: 'm' }]
    const set = winLine(l2[0], model, teamOdds(l2, model.serverWins))[0]
    expect(set.won).toBe(true)
    expect(set.points[set.points.length - 1].p).toBe(1)
  })
})

describe('the win probability on the video', () => {
  const good = { codes: ['a09SQ+', '*01RQ#', '*05AQ#'], won: '*' as const }
  const poor = { codes: ['a09SQ+', '*01RQ-', '*05AQ-', 'a09DQ+', 'a09AQ#'], won: 'a' as const }
  const d = parseDVW(dvwOf([good, poor, good]))
  const book = winBook([{ id: 'm', d, side: '*', label: '' }])
  const sets = book('m')!.sets
  const second = d.plays.filter(p => p.rallyId === d.plays.find(x => x.code.startsWith('*01RQ-'))!.rallyId && 'SREABDF'.includes(p.skill))

  it('cuts a rally out of its set: the set so far, then its start and a point per contact', () => {
    const r = winRally(sets, second[2])! // any play of the rally gives the same
    expect(r).toEqual(winRally(sets, second[0]))
    expect(r.past).toHaveLength(3) // the set's start and the first rally's first two contacts (its last contact's point is this rally's start)
    expect(r.steps).toHaveLength(1 + second.length) // the first rally's end (this one's start), then each contact
    expect(r.steps.slice(1).map(s => s.play)).toEqual(second)
    expect([...r.past, ...r.steps.map(s => s.p)]).toEqual(sets[0].points.slice(0, r.past.length + r.steps.length).map(p => p.p))
  })
  it('grows with the video: the rally start from the clip beginning, each contact at its time', () => {
    const w = winOverlay(winRally(sets, second[0])!, 'HTH', '*', 10)
    const first = second[0].time + 10, last = second[second.length - 1].time + 10
    expect(winShownAt(w, -1e9)).toBe(1)
    expect(winShownAt(w, first)).toBe(2)
    expect(winShownAt(w, last)).toBe(w.steps.length)
    expect(winLineOf(w, 1)).toEqual([...w.past, w.steps[0].p])
  })
  it('is off by default and kept when saved', () => {
    expect(DEFAULT_OVERLAY.winProb.enabled).toBe(false)
    expect(overlaySettings({}).winProb).toEqual(DEFAULT_OVERLAY.winProb)
    expect(overlaySettings({ winProb: { enabled: true } }).winProb).toEqual({ ...DEFAULT_OVERLAY.winProb, enabled: true })
  })
  it('keeps the old monitor and its pop setting, preferring an explicit new setting', () => {
    const legacy = { enabled: true, scale: 1.2, pops: true }
    const restored = overlaySettings({ winMonitor: legacy })
    expect(restored.winProb).toMatchObject({ enabled: true, monitor: true })
    expect(restored.winMonitor).toEqual({ scale: 1.2, playPops: true })
    expect(overlaySettings({ winMonitor: { ...legacy, playPops: false } }).winMonitor.playPops).toBe(false)
  })
  it('has nothing for a match coded all as home', () => {
    expect(winBook([{ id: 'h', d: { ...d, allHome: true }, side: '*', label: '' }])('h')).toBeNull()
  })
})

describe('the matches the video counts', () => {
  const good = { codes: ['a09SQ+', '*01RQ#', '*05AQ#'], won: '*' as const }
  const poor = { codes: ['a09SQ+', '*01RQ-', '*05AQ-', 'a09DQ+', 'a09AQ#'], won: 'a' as const }
  const of = (id: string, rallies: Parameters<typeof dvwOf>[0]) => ({ id, d: parseDVW(dvwOf(rallies)), side: '*' as const, label: '' })
  const m1 = of('1', [good, poor, good]), m2 = of('2', [poor, poor, good]), cut = { ...m1, id: 'cut' }
  // Two other teams, only in a scene.
  const other = of('x', [poor, poor, poor, poor])
  other.d.teams = other.d.teams.map((t, i) => ({ ...t, code: `X${i}` })) as typeof other.d.teams
  const counted = [m1, m2], model = contactModel(counted), odds = teamOdds(counted, model.serverWins)

  it('are those of 分析: neither a cut beside its match nor a match of others moves the figures', () => {
    const book = winBook([m1, m2, cut, other], counted)
    expect(book('1')!.sets).toEqual(winLine(m1, model, odds))
    expect(book('2')!.sets).toEqual(winLine(m2, model, odds))
    expect(winBook([m1, m2, cut, other])('1')!.sets).not.toEqual(book('1')!.sets)
  })
  it('still draw a match that is not counted', () => {
    const book = winBook([m1, m2, cut, other], counted)
    expect(book('cut')!.sets).toEqual(book('1')!.sets)
    expect(book('x')!.sets).toEqual(winLine(other, model, teamOdds([other], model.serverWins)))
    expect(winBook([other], [])('x')).not.toBeNull()
  })
})

describe('the win probability monitor', () => {
  const good = { codes: ['a09SQ+', '*01RQ#', '*05AQ#'], won: '*' as const }
  const poor = { codes: ['a09SQ+', '*01RQ-', '*05AQ-', 'a09DQ+', 'a09AQ#'], won: 'a' as const }
  const d = parseDVW(dvwOf([good, poor, good, poor, good]))
  const sets = winBook([{ id: 'm', d, side: '*', label: '' }])('m')!.sets
  const rally = d.plays.filter(p => p.rallyId === d.plays.find(x => x.code.startsWith('*01RQ-'))!.rallyId && 'SREABDF'.includes(p.skill))
  const spot = { x: 0.5, y: 0.4 }
  const w = winOverlay(winRally(sets, rally[0])!, 'HTH', '*', 0, undefined, () => spot)
  const at = w.steps[2].at

  it('shows the whole set all along, its marker moving on to each touch', () => {
    const whole = sets[0].points.map(p => p.p), start = w.past.length
    const before = winFrameAt(w, -1e9).frame, last = w.steps[w.steps.length - 1]
    const now = winFrameAt(w, last.at).frame, mid = winFrameAt(w, last.at + GLIDE_SEC / 2).frame, later = winFrameAt(w, last.at + GLIDE_SEC + 0.01).frame
    for (const f of [before, now, mid, later]) expect(f.values).toEqual(whole)
    expect(w.rest.length).toBeGreaterThan(0) // the rallies after this one
    expect(before.pos).toBe(start)
    expect(now.pos).toBeLessThan(mid.pos)
    expect(mid.pos).toBeLessThan(later.pos)
    expect(later.pos).toBe(start + w.steps.length - 1)
    expect(later.p).toBe(whole[later.pos])
  })
  it('keeps the touches in order when their scouted times are not', () => {
    const r = winRally(sets, rally[0])!
    const times = [5, 7, 6, 9, 9]
    const x = winOverlay({ ...r, steps: r.steps.map((s, k) => (k && s.play ? { ...s, play: { ...s.play, time: times[k - 1] } } : s)) }, 'HTH', '*', 0)
    expect(x.steps.map(s => s.at)).toEqual([-Infinity, 5, 7, 7, 9, 9])
    const pos = [0, 5, 6, 7, 7.5, 9, 9.5, 20].map(t => winFrameAt(x, t).frame.pos)
    expect([...pos].sort((a, b) => a - b)).toEqual(pos)
  })
  it('pops the change at the play while it is fresh, then lets it go', () => {
    const fresh = winFrameAt(w, at + 0.05)
    const change = w.steps[2].p - w.steps[1].p
    expect(fresh.frame.delta).toBeCloseTo(change)
    if (Math.round(change * 100)) expect(fresh.pops).toContainEqual({ at: popSpots(w)[2], delta: w.steps[2].opp ? -change : change, age: 0 })
    const after = winFrameAt(w, at + POP_SEC + 0.01) // the pops of the touches at that moment are gone
    expect(after.pops).toHaveLength(w.steps.filter(x => x.at > at && x.at <= at + POP_SEC + 0.01 && Math.round((x.p - w.steps[w.steps.indexOf(x) - 1].p) * 100)).length)
    expect(winFrameAt(w, -1e9).pops).toEqual([])
  })
  it('pops the change as the touching player\'s team sees it', () => {
    // The other team's pass, the team's two touches, then theirs again: each pop is signed for its own side.
    const x = winOverlay(winRally(sets, rally[0])!, 'HTH', '*', 0, undefined, () => spot)
    let theirs = 0
    rally.forEach((play, i) => {
      const k = i + 1, change = x.steps[k].p - x.steps[k - 1].p
      const own = play.side === '*' ? change : -change
      if (play.side !== '*') theirs++
      if (Math.round(change * 100)) expect(winFrameAt(x, x.steps[k].at).pops).toContainEqual({ at: popSpots(x)[k], delta: own, age: 0 })
    })
    expect(theirs).toBeGreaterThan(0)
    // Their winning attack lowers the team's chance, and shows as a gain above their player.
    const last = x.steps.length - 1
    expect(x.steps[last].p).toBeLessThan(x.steps[last - 1].p)
    expect(winFrameAt(x, x.steps[last].at).pops.at(-1)!.delta).toBeGreaterThan(0)
    expect(winFrameAt(x, x.steps[last].at).frame.delta).toBeLessThan(0) // the monitor stays the team's
  })
  it('keeps the pops of touches at the same place apart, and in place once shown', () => {
    const line = POP_LINE / 720
    const of = (steps: [number, number, number, number][]) => ({ team: 'HTH', set: 1, past: [], rest: [], steps: [{ at: -Infinity, p: 0.5 }, ...steps.map(([at, p, x, y]) => ({ at, p, spot: { x, y } }))] })
    // A blocked attack and its block at the same moment, the blocker a little higher in the picture: above.
    const block = popSpots(of([[10, 0.4, 0.5, 0.4], [10, 0.3, 0.52, 0.39]]))
    expect(block[1]).toEqual({ x: 0.5, y: 0.4 })
    expect(block[2]!.x).toBe(0.52)
    expect(block[2]!.y).toBeCloseTo(0.4 - line)
    // A second later: below the earlier one, which is rising; the frame shows it there also once that one is gone.
    const later = of([[10, 0.4, 0.5, 0.4], [11, 0.3, 0.5, 0.39]])
    expect(popSpots(later)[2]!.y).toBeCloseTo(0.4 + line)
    expect(winFrameAt(later, 11.2).pops.map(p => p.at)).toEqual(popSpots(later).slice(1))
    expect(winFrameAt(later, 11.9).pops.map(p => p.at)).toEqual([popSpots(later)[2]])
    // Three at one place, larger pops: all apart.
    const three = popSpots(of([[10, 0.4, 0.5, 0.4], [10.2, 0.3, 0.5, 0.4], [10.4, 0.2, 0.5, 0.4]]), 1.5).slice(1).map(p => p!.y)
    expect(Math.min(three[1] - three[0], three[2] - three[1])).toBeGreaterThanOrEqual(line * 1.5 - 1e-9)
    // Far apart, or the earlier one gone: where the player is.
    expect(popSpots(of([[10, 0.4, 0.2, 0.4], [10, 0.3, 0.7, 0.4]]))[2]).toEqual({ x: 0.7, y: 0.4 })
    expect(popSpots(of([[10, 0.4, 0.5, 0.4], [10 + POP_SEC, 0.3, 0.5, 0.4]]))[2]).toEqual({ x: 0.5, y: 0.4 })
    // A change too small to show takes no room.
    expect(popSpots(of([[10, 0.501, 0.5, 0.4], [10, 0.3, 0.5, 0.4]]))).toEqual([null, null, { x: 0.5, y: 0.4 }])
  })
  it('breaks the export where the drawing changes, and only at the touches for the plate', () => {
    const all = winBreaks(w, -1e9, 1e9), plate = winBreaks(w, -1e9, 1e9, false)
    expect(plate.slice(1)).toEqual(w.steps.slice(1).map(s => s.at))
    expect(all.length).toBeGreaterThan(plate.length)
    expect([...all].sort((a, b) => a - b)).toEqual(all)
  })
  it('finds the touch in the picture, above the court, on a fitted match', () => {
    const fit = { corners: DEFAULT_CORNERS, nearSet1: '*' as const }
    const p = contactSpot({ ...rally[1], startClick: { u: 0.5, v: 0.2 }, endClick: { u: 0.5, v: 0.3 } }, fit, 1280, 720)
    expect(p).not.toBeNull()
    expect(p!.x).toBeGreaterThan(0.3)
    expect(p!.x).toBeLessThan(0.7)
  })
  it('is a form of the win probability, off by default, with the pops off', () => {
    expect(DEFAULT_OVERLAY.winMonitor).toEqual({ scale: 1, playPops: false })
    expect(DEFAULT_OVERLAY.winProb).toEqual({ enabled: false, anchor: 'tr', scale: 1, monitor: false })
    const form = (p: Parameters<typeof overlaySettings>[0]) => winForm(overlaySettings(p))
    expect(form({})).toBeNull()
    expect(form({ winProb: { enabled: true } })).toBe('plate')
    expect(form({ winProb: { enabled: true, monitor: true } })).toBe('monitor')
    expect(form({ winProb: { enabled: false, monitor: true } })).toBeNull()
  })
  it('keeps a monitor saved with its old switch, also beside a plate, and lets it be turned off after', () => {
    const both = overlaySettings({ winProb: { enabled: true, anchor: 'bl', scale: 1.2 }, winMonitor: { enabled: true, scale: 0.8, playPops: true } })
    expect(winForm(both)).toBe('monitor')
    expect(both.winProb).toEqual({ enabled: true, anchor: 'bl', scale: 1.2, monitor: true })
    expect(both.winMonitor).toEqual({ scale: 0.8, playPops: true })
    expect(winForm(overlaySettings({ winMonitor: { enabled: true } }))).toBe('monitor')
    expect(winForm(overlaySettings({ winProb: { enabled: true }, winMonitor: { enabled: false } }))).toBe('plate')
    expect(winForm(overlaySettings({ ...both, winProb: { ...both.winProb, enabled: false } }))).toBeNull()
  })
})
