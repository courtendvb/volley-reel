// Which end a serve is hit from, read from where the ball is seen in the frames round it (ballModel.ts).
// Served from the near end, the ball starts low in the picture and shoots up it; from the far end it starts
// high, rises little and comes down the picture. The first serves of each set are read that way, and the
// team near the camera in set 1, with the change rule, is the one that agrees with most of them. Pure.
import { CHANGE_RULES, type CourtFit, type CourtRule, nearSide } from './courtGeometry'
import type { Play, Side } from './types'

export type Seen = [x: number, y: number, sure: number] // 0..1 of the picture
export const BALL_FPS = 30000 / 1001

// The ball followed from frame to frame: places on one smooth path. [frame, x, y], in heights of the picture.
type Path = [number, number, number][]
const WIDE = 16 / 9
const FROM = 0.4, ON = 0.2 // how sure the model is where a path begins, and where one goes on
const LOST = 6 // frames a path goes on without being seen

export function ballPaths(frames: readonly (readonly Seen[])[]): Path[] {
  const done: Path[] = []
  let live: Path[] = []
  frames.forEach((seen, i) => {
    const at = seen.filter(s => s[2] >= ON), pairs: [number, number, number][] = []
    live.forEach((p, k) => {
      const [j, x, y] = p[p.length - 1], gap = i - j
      const q = p.length >= 3 ? p[Math.max(0, p.length - 4)] : null
      const vx = q ? (x - q[1]) / (j - q[0]) : 0, vy = q ? (y - q[2]) / (j - q[0]) : 0
      at.forEach((s, n) => {
        const u = s[0] * WIDE, off = Math.hypot(u - x - vx * gap, s[1] - y - vy * gap), step = Math.hypot(u - x, s[1] - y)
        if (off < 0.02 + 0.012 * gap || (!q && step < 0.07 * gap)) pairs.push([Math.min(off, step) - 0.02 * s[2] - 0.0005 * Math.min(p.length, 30), k, n])
      })
    })
    const used = new Set<number>(), taken = new Set<number>()
    for (const [, k, n] of pairs.sort((a, b) => a[0] - b[0])) {
      if (used.has(k) || taken.has(n)) continue
      used.add(k); taken.add(n)
      live[k].push([i, at[n][0] * WIDE, at[n][1]])
    }
    live = live.filter(p => i - p[p.length - 1][0] < LOST || !done.push(p))
    at.forEach((s, n) => { if (!taken.has(n) && s[2] >= FROM) live.push([[i, s[0] * WIDE, s[1]]]) })
  })
  return [...done, ...live]
}

// What the learnt rule looks at: the first three paths of some length, then what goes on in each stretch of the clip.
const STRETCHES = [[0, 50], [50, 80], [80, 110], [110, 150], [150, 200]] as const // frames
export function serveFeatures(paths: readonly Path[]): number[] {
  const ps = paths.filter(p => p.length >= 7).map(p => {
    const y = p.map(q => q[2]), x = p.map(q => q[1]), first = p[0], last = p[p.length - 1]
    let up = 0, down = 0 // the quickest over four places, in heights a frame
    for (let k = 0; k + 4 < p.length; k++) {
      const v = (y[k] - y[k + 4]) / (p[k + 4][0] - p[k][0])
      up = Math.max(up, v); down = Math.max(down, -v)
    }
    return { t0: first[0], t1: last[0], n: p.length, from: first[2], to: last[2], top: Math.min(...y), up: Math.min(up, 0.06) * 20, down: Math.min(down, 0.06) * 20,
      size: Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) }
  }).sort((a, b) => a.t0 - b.t0)
  const main = ps.filter(p => p.size > 0.1 && p.n >= 8)
  const out: number[] = []
  for (let k = 0; k < 3; k++) {
    const p = main[k]
    out.push(...(p ? [1, p.from, p.to, p.top, p.up, p.down, p.from - p.top, p.to - p.top, p.t0 / 60] : [0, 0, 0, 0, 0, 0, 0, 0, 0]))
  }
  for (const [a, b] of STRETCHES) {
    const inside = (t: number) => t >= a && t < b, most = (v: number[], none: number) => (v.length ? Math.max(...v) : none)
    const low = [...ps.filter(p => inside(p.t0)).map(p => p.from), ...ps.filter(p => inside(p.t1)).map(p => p.to)]
    out.push(most(low, 0.3), low.length ? 1 : 0, most(ps.filter(p => inside(p.t0)).map(p => p.up), 0), most(ps.filter(p => inside(p.t1)).map(p => p.down), 0))
  }
  return out
}

// ---- which serves are read, and what they say of the match -----------------------------------

export const SERVES_READ = 6 // from the start of each set, and in set 5 as many again from 8 points on
export const CLIP_BEFORE = 1.5 // seconds before the scout's time
export const CLIP_FRAMES = 198

type Serve = Pick<Play, 'skill' | 'setNum' | 'score' | 'side' | 'time'>
const lead = (p: Pick<Play, 'score'>) => Math.max(p.score.home, p.score.away)
// The stretches of a match the sides stay put in: the sets, with set 5 split at 8 points and set 3 at 13.
const partOf = (p: Pick<Play, 'setNum' | 'score'>) => `${p.setNum}${(p.setNum === 5 && lead(p) >= 8) || (p.setNum === 3 && lead(p) >= 13) ? '+' : ''}`
// A best of three gone to set 3 (one set each, no set 4), where high school matches change sides at 13. Whoever
// leads in a set's last rally won it.
function decidedInSet3(plays: readonly Pick<Play, 'setNum' | 'score'>[]): boolean {
  const last = new Map<number, Pick<Play, 'score'>>()
  for (const p of plays) last.set(p.setNum, p)
  const home = (n: number) => { const s = last.get(n)?.score; return s && s.home !== s.away ? s.home > s.away : null }
  return Math.max(...last.keys()) === 3 && home(1) !== null && home(2) !== null && home(1) !== home(2)
}
// In rounds: the first serve of every set, then the second of every set, and so on.
export function servesToRead<T extends Serve>(plays: readonly T[]): T[][] {
  const count = new Map<string, number>(), rounds: T[][] = Array.from({ length: SERVES_READ }, () => []), split3 = decidedInSet3(plays)
  for (const p of plays) {
    if (p.skill !== 'S') continue
    const part = partOf(p)
    if (part === '3+' && !split3) continue
    const n = count.get(part) ?? 0
    count.set(part, n + 1)
    rounds[n]?.push(p)
  }
  return rounds.filter(r => r.length)
}

// lean: above 0 for the near end, below for the far end, 0 when nothing was seen.
export interface ServeRead { play: Pick<Play, 'setNum' | 'score' | 'side'>; lean: number }
export type CourtSides = Pick<CourtFit, 'nearSet1'> & CourtRule
const MOST = 3 // one serve weighs no more than this
const SURE = 6 // how much better than its rival an answer has to fit
const SURE_RULE = 12 // and a change rule other than the one in use: four serves' worth, as most matches keep to it

const RULES: CourtRule[] = CHANGE_RULES.flatMap((changeRule): CourtRule[] => changeRule !== 'every-set' ? [{ changeRule }]
  : [{}, { noSet5Change: true }, { set5Start: 'same-as-set1' }, { set5Start: 'same-as-set1', noSet5Change: true }])
const RULES_SET3: CourtRule[] = [{ set3Change: 'same-as-set1' }, { set3Change: 'same-as-set2' }] // only where set 3 was read from 13 on too

const agrees = (s: CourtSides, r: ServeRead) => Math.max(-MOST, Math.min(MOST, r.lean)) * (nearSide(s, r.play) === r.play.side ? 1 : -1)

// Whether every set read so far speaks clearly for the answer, so the rest need not be read.
const CLEAR = 4
export function settled(reads: readonly ServeRead[]): boolean {
  const s = sidesFromServes(reads)
  if (!s) return false
  const sums = new Map<string, number>()
  for (const r of reads) sums.set(partOf(r.play), (sums.get(partOf(r.play)) ?? 0) + agrees(s, r))
  return [...sums.values()].every(v => v >= CLEAR)
}

// The team near in set 1 and the change rule that agree with the serves; null when they do not settle the
// team. The rule in use stays unless another fits clearly better.
export function sidesFromServes(reads: readonly ServeRead[], rule: CourtRule = {}): CourtSides | null {
  const fits = (s: CourtSides) => reads.reduce((sum, r) => sum + agrees(s, r), 0)
  const rules = reads.some(r => partOf(r.play) === '3+') ? [...RULES, ...RULES_SET3] : RULES
  const best = (nearSet1: Side) => {
    let pick: CourtSides = { nearSet1, ...rule }, top = fits(pick)
    for (const r of rules) {
      const s = { nearSet1, ...r }, v = fits(s) - SURE_RULE
      if (v > top) { pick = s; top = v }
    }
    return { pick, top }
  }
  const [win, lose] = [best('*'), best('a')].sort((a, b) => b.top - a.top)
  return win.top - lose.top >= SURE && win.top > 0 ? win.pick : null
}
