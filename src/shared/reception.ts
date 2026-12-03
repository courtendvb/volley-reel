// The team's own idea of where a reception is a #, +, ! or -: areas painted on its half in 50 cm
// squares, laid on the court's floor in the picture. As the team sees its half from behind its end
// line: the net at the top (row 0), column 0 by its left sideline.
import type { Annotation } from './annotation'
import { homography, nearSide, project, type CourtFit } from './court'
import type { Play, Side } from './types'

export const RECEPTION_CELLS = 18 // across and down: 9 m in 50 cm squares
export const RECEPTION_GRADES = ['#', '+', '!', '-'] as const
export type ReceptionGrade = (typeof RECEPTION_GRADES)[number]
export const RECEPTION_COLORS: Record<ReceptionGrade, string> = { '#': '#EF4444', '+': '#F97316', '!': '#EAB308', '-': '#3B82F6' }
export const RECEPTION_OPACITY = 0.5 // unless set
export const RECEPTION_OPACITY_MIN = 0.1
export type ReceptionAreas = string // a character a square, row by row: a grade, or '.' for none

const SIZE = RECEPTION_CELLS * RECEPTION_CELLS
const CELL_M = 9 / RECEPTION_CELLS

// The usual # to start from: a half circle of 1 m on the net, between zones 2 and 3 (3 m in from the right sideline).
export const DEFAULT_RECEPTION: ReceptionAreas = Array.from({ length: SIZE }, (_, i) => {
  const x = ((i % RECEPTION_CELLS) + 0.5) * CELL_M, y = (Math.floor(i / RECEPTION_CELLS) + 0.5) * CELL_M
  return Math.hypot(x - 6, y) <= 1 ? '#' : '.'
}).join('')
export const EMPTY_RECEPTION: ReceptionAreas = '.'.repeat(SIZE)

export const cleanReception = (x: unknown): ReceptionAreas => (typeof x === 'string' && x.length === SIZE && /^[#+!.-]*$/.test(x) ? x : DEFAULT_RECEPTION)
export const paintReception = (areas: ReceptionAreas, i: number, grade: ReceptionGrade | '.'): ReceptionAreas => areas.slice(0, i) + grade + areas.slice(i + 1)

type Corner = [number, number] // column and row of a grid line

// The outlines of a grade's squares, clockwise round the outside and the other way round a hole.
export function receptionLoops(areas: ReceptionAreas, grade: ReceptionGrade): Corner[][] {
  const N = Math.round(Math.sqrt(areas.length)) // the painted squares, or the finer ones of smoothAreas
  const has = (c: number, r: number) => c >= 0 && r >= 0 && c < N && r < N && areas[r * N + c] === grade
  const from = new Map<string, Corner[]>()
  const edge = (a: Corner, b: Corner) => { const k = a.join(); from.set(k, [...(from.get(k) ?? []), b]) }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (!has(c, r)) continue
    if (!has(c, r - 1)) edge([c, r], [c + 1, r])
    if (!has(c + 1, r)) edge([c + 1, r], [c + 1, r + 1])
    if (!has(c, r + 1)) edge([c + 1, r + 1], [c, r + 1])
    if (!has(c - 1, r)) edge([c, r + 1], [c, r])
  }
  const loops: Corner[][] = []
  for (const [key, next] of from) {
    while (next.length) {
      const start = key.split(',').map(Number) as Corner, loop: Corner[] = [start]
      for (let at = next.pop()!; at.join() !== key; at = from.get(at.join())!.pop()!) loop.push(at)
      // Only the corners where the outline turns.
      loops.push(loop.filter((p, i) => {
        const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length]
        return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0])
      }))
    }
  }
  return loops
}

const SMOOTH = 8 // fine squares across and down a painted one
const SOFT = 0.45 // how far a painted square reaches into its neighbours, in squares

// The painted areas with their corners rounded off: each grade's squares spread softly into the
// ones around, and every fine square goes to whichever is strongest there, so neighbouring grades
// still meet without a gap or an overlap. The court's own edges (the net) stay straight.
// The last one worked out is kept: the player asks for it again at every redraw.
let smoothed: { of: ReceptionAreas; fine: ReceptionAreas } | null = null
export function smoothAreas(areas: ReceptionAreas): ReceptionAreas {
  if (smoothed?.of !== areas) smoothed = { of: areas, fine: smooth(areas) }
  return smoothed.fine
}

function smooth(areas: ReceptionAreas): ReceptionAreas {
  const N = RECEPTION_CELLS, M = N * SMOOTH, kinds = [...new Set(areas)]
  // Along one way: how much each painted square counts at each fine square.
  const weights = Array.from({ length: M }, (_, i) => {
    const at = (i + 0.5) / SMOOTH - 0.5, near = Math.round(at)
    const w = [-2, -1, 0, 1, 2].map(d => ({ cell: Math.min(N - 1, Math.max(0, near + d)), w: Math.exp(-((near + d - at) ** 2) / (2 * SOFT * SOFT)) }))
    const sum = w.reduce((s, x) => s + x.w, 0)
    return w.map(x => ({ cell: x.cell, w: x.w / sum }))
  })
  const out: string[] = []
  for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) {
    const share = new Map<string, number>(kinds.map(k => [k, 0]))
    for (const y of weights[r]) for (const x of weights[c]) {
      const k = areas[y.cell * N + x.cell]
      share.set(k, share.get(k)! + x.w * y.w)
    }
    out.push(kinds.reduce((best, k) => (share.get(k)! > share.get(best)! ? k : best)))
  }
  return out.join('')
}

// All of a grade's outlines as one polygon: from each loop to the next and back the same way, so the
// ways between them enclose nothing and a hole stays a hole.
function asOnePolygon(loops: Corner[][]): Corner[] {
  if (loops.length === 1) return loops[0]
  return [...loops.flatMap(l => [...l, l[0]]), ...loops.slice(1, -1).map(l => l[0]).reverse()]
}

// The areas laid on the near or far half, one filled shape a grade, all one group.
export function receptionAnnotations(areas: ReceptionAreas, corners: CourtFit['corners'], near: boolean, groupId: string, newId: () => string, opacity = RECEPTION_OPACITY): Annotation[] {
  const H = homography(corners), fine = smoothAreas(areas), across = RECEPTION_CELLS * SMOOTH
  const at = ([c, r]: Corner): [number, number] => {
    const x = c / across, y = r / across / 2
    const p = near ? project(H, x, 0.5 + y) : project(H, 1 - x, 0.5 - y)
    return [p.x, p.y]
  }
  return [...RECEPTION_GRADES].reverse().flatMap((grade): Annotation[] => {
    const loops = receptionLoops(fine, grade)
    if (!loops.length) return []
    return [{ id: newId(), kind: 'polygon', color: RECEPTION_COLORS[grade], fill: RECEPTION_COLORS[grade], fillOpacity: opacity, width: 0,
      points: asOnePolygon(loops).map(at), reception: { grade, near }, groupId, fadeIn: 0.3 }]
  })
}

// The team whose reception the rally of this play is about: the one the serve went to.
export function receivingSide(plays: Pick<Play, 'rallyId' | 'skill' | 'side'>[], play: Pick<Play, 'rallyId' | 'skill' | 'side'>): Side | null {
  const other = (s: Side): Side => (s === '*' ? 'a' : '*')
  if (play.skill === 'S') return other(play.side)
  if (play.skill === 'R') return play.side
  const first = play.rallyId === null ? undefined : plays.find(p => p.rallyId === play.rallyId && (p.skill === 'S' || p.skill === 'R'))
  return first ? (first.skill === 'S' ? other(first.side) : first.side) : null
}

// The areas on the half of the team receiving in this play's rally (自動表示); nothing when the
// file doesn't tell which team that is.
export function autoReception(areas: ReceptionAreas, opacity: number, fit: CourtFit, plays: Play[], play: Play): Annotation[] {
  const side = receivingSide(plays, play)
  if (!side) return []
  let n = 0
  return receptionAnnotations(areas, fit.corners, nearSide(fit, play) === side, 'reception', () => `reception-${n++}`, opacity)
}
