// 「トラッキング」 › サーブ (チーム専用): where along the end line a serve was made from. Scouts put it where the server
// stands about a second before the hit, not where the ball is struck (by then a jump server is well inside and further
// in): over 66 serves that moment agreed best. The people round the end line come from serveStartDetect.ts; the server
// is the one behind the line at the start who then moves, in the shirt of those on court.
import { floorAt, homography, project, type CourtFit } from '../shared/courtGeometry.ts'

export const START_W = 1280, START_H = 720 // boxes are in pixels of a picture this size
export const START_BACK = 1, START_FPS = 10, START_FRAMES = 13 // from a second before the hit
const HIT = 10, READY = 5 // the hit's frame; the last of those the server still stands in
export interface Body { box: [number, number, number, number]; color: number[] }

// u: along the end line from the server's own left, 0..1.
export interface ServeStart { u: number }

// The five places behind the line, from the server's own left, and the middle of each.
export const START_ZONES = ['5', '7', '6', '9', '1'] as const
export const startU = (zone: string) => (START_ZONES.indexOf(zone as (typeof START_ZONES)[number]) + 0.5) / 5
export const startZone = (u: number): string => START_ZONES[Math.max(0, Math.min(4, Math.floor(u * 5)))]
export const validStart = (zone: string) => (START_ZONES as readonly string[]).includes(zone)

const mid = (v: number[]) => { const s = [...v].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 }
const middle = (colors: number[][]) => [0, 1, 2].map(c => mid(colors.map(v => v[c])))
const unlike = (p: number[], q: number[]) => p.reduce((sum, v, c) => sum + Math.abs(v - q[c]), 0)
const tall = (p: Body) => p.box[3] - p.box[1]
const across = (p: Body) => (p.box[0] + p.box[2]) / 2

// Each person through the frames, by how little they move, grow and change colour from one to the next.
function follow(frames: Body[][]): Map<number, Body>[] {
  const all: { last: number; seen: Map<number, Body> }[] = []
  frames.forEach((people, i) => {
    const pairs = all.flatMap((t, ti) => {
      const from = t.seen.get(t.last)!, gap = i - t.last, h = tall(from)
      return gap > 3 ? [] : people.flatMap((p, pi) => {
        const dx = (across(p) - across(from)) / h, dy = (p.box[1] - from.box[1]) / h, grown = tall(p) / h
        return Math.abs(dx) < 0.45 * gap && Math.abs(dy) < 0.4 * gap && grown > 0.55 && grown < 1.8
          ? [{ ti, pi, off: Math.hypot(dx, dy) / gap ** 0.7 + unlike(p.color, from.color) / 600 + Math.abs(grown - 1) * 0.3 }] : []
      })
    }).sort((p, q) => p.off - q.off)
    const usedT = new Set<number>(), usedP = new Set<number>()
    for (const { ti, pi } of pairs) {
      if (usedT.has(ti) || usedP.has(pi)) continue
      usedT.add(ti); usedP.add(pi)
      all[ti].seen.set(i, people[pi]); all[ti].last = i
    }
    people.forEach((p, pi) => { if (!usedP.has(pi)) all.push({ last: i, seen: new Map([[i, p]]) }) })
  })
  return all.map(t => t.seen)
}

// near: the serving team is on the camera's side. null: no one who could be the server.
export function serveStart(court: CourtFit, near: boolean, frames: Body[][]): ServeStart | null {
  const H = homography(court.corners)
  // Metres behind the serving team's end line.
  const behind = (p: Body) => { const f = floorAt(court, { x: across(p) / START_W, y: p.box[3] / START_H }); return f ? (near ? f.y - 1 : -f.y) * 18 : 99 }
  // Along a line a metre behind it: the feet are off the picture (near) or behind the net and the others (far).
  const v = near ? 1 + 1 / 18 : -1 / 18, left = project(H, 0, v).x * START_W, right = project(H, 1, v).x * START_W
  const along = (p: Body) => { const u = (across(p) - left) / (right - left); return near ? u : 1 - u }
  const team = frames.flat().filter(p => { const d = behind(p); return d > -7 && d < -1 }).map(p => p.color)
  const shirt = team.length > 8 ? middle(team) : null

  const found = follow(frames).flatMap(seen => {
    const at = [...seen.keys()], people = [...seen.values()], ready = at.filter(k => k <= READY)
    if (at.length < 4 || at[0] > HIT - 2) return []
    const early = (ready.length ? ready : at.slice(0, 2)).map(k => seen.get(k)!)
    const back = mid(early.map(p => (near && p.box[3] > START_H - 8 ? 0.5 : behind(p)))) // cut off by the picture's edge: behind the line
    if (back > 9 || back < -3) return [] // the crowd; those on court
    const h = mid(people.map(tall)), tops = people.map(p => p.box[1]), xs = people.map(across)
    const moved = (Math.max(...tops) - Math.min(...tops) + 0.6 * (Math.max(...xs) - Math.min(...xs))) / h
    const u = mid(early.map(along))
    const cost = Math.max(0, 0.2 - back) + Math.max(0, back - 6) * 0.2 + Math.max(0, 0.5 - moved) * 3 - Math.min(moved, 1.2) * 0.5
      + Math.max(0, -u - 0.03, u - 1.03) * 4 + (at[0] > READY ? 0.3 : 0) + (at[at.length - 1] < HIT - 2 ? 0.3 : 0)
      + (shirt ? Math.min(1, Math.max(0, unlike(middle(people.map(p => p.color)), shirt) - 70) / 150) * 0.4 : 0)
    return [{ u, cost }]
  })
  if (!found.length) return null
  const best = found.reduce((p, q) => (q.cost < p.cost ? q : p))
  return { u: Math.max(0, Math.min(1, best.u)) }
}
