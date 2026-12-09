// The run-ins on the rotation sheet's chart A. The DVW has none, so each usual spiker's is drawn from
// where they receive: as drawn for the rotation (DEFAULT_EDITS), else by the shape of their attack (outside hitter: opening out past the sideline and
// coming in at an angle; quick: short and straight; right side: out to the right; pipe and back right:
// straight from behind), and can be redrawn by hand, as can where the six players stand. In the team's own frame (u from its left, v from
// its end line to the net at 0.5). Pure: no files, no DOM.
import type { Place, Rotation, Spiker } from './rotationScout'
import type { TeamPt } from './rotationBoard'

export interface RunPath { start: TeamPt; c1: TeamPt; c2: TeamPt; end: TeamPt } // a cubic curve
export type RunPoint = keyof RunPath
export const RUN_POINTS: RunPoint[] = ['start', 'c1', 'c2', 'end']
export interface Run extends RunPath { place: Place; jersey: number; edited: boolean }
// Those redrawn by hand: a rotation's by place (whoever hits there).
// spots: players moved by hand, by their place in the formation's list.
// preset: which of P1's usual pictures (P1_PRESETS) it starts from.
export type RunEdits = Partial<Record<Place, RunPath>> & { spots?: Record<string, TeamPt>; preset?: number }
export type TeamRuns = Record<number, RunEdits> // by rotation

// Where a dragged point may go: a little off the court at the sides, never over the net.
export const keepIn = (p: TeamPt): TeamPt => ({ u: Math.max(-0.06, Math.min(1.06, p.u)), v: Math.max(0, Math.min(0.5, p.v)) })
const pt = (u: number, v: number): TeamPt => keepIn({ u, v })
// A bend only pulls the line, so it may go well outside the court.
export const keepBend = (p: TeamPt): TeamPt => ({ u: Math.max(-0.3, Math.min(1.3, p.u)), v: Math.max(-0.12, Math.min(0.5, p.v)) })

// A receiving spot for a spiker the formation doesn't have.
const WAITING: Record<Place, TeamPt> = { left: { u: 0.15, v: 0.3 }, middle: { u: 0.45, v: 0.38 }, right: { u: 0.85, v: 0.3 }, pipe: { u: 0.5, v: 0.18 } }

export function defaultRun(s: Pick<Spiker, 'place' | 'start'>, rot: number): RunPath {
  const start = s.start ?? WAITING[s.place]
  // The right side is a back-row attack with the setter at the net (P4, P3, P2).
  const back = s.place === 'pipe' || (s.place === 'right' && [4, 3, 2].includes(rot))
  if (back) {
    const u = s.place === 'pipe' ? 0.55 : 0.84
    return { start, c1: pt(start.u + (u - start.u) * 0.4, start.v), c2: pt(u, 0.24), end: pt(u, 0.36) } // takes off behind the attack line
  }
  if (s.place === 'middle') return { start, c1: pt(start.u + (0.45 - start.u) * 0.5, start.v + (0.46 - start.v) * 0.3), c2: pt(0.45, 0.39), end: pt(0.45, 0.46) }
  const left = s.place === 'left', side = left ? -1 : 1
  return { start, c1: pt(start.u + side * 0.25, start.v - 0.03), c2: pt(left ? -0.05 : 1.05, 0.31), end: pt(left ? 0.12 : 0.88, 0.46) }
}

// The usual picture of each rotation, drawn by hand: where the players stand (by their place in the
// formation's list, so by their part in the 5-1, whoever they are) and the run-ins that the shapes
// below don't give. A run starts from where its hitter stands.
export const DEFAULT_EDITS: TeamRuns = {
  1: {
    right: { start: { u: 0.11, v: 0.35 }, c1: { u: 0.36, v: 0.32 }, c2: { u: 1.06, v: 0.17 }, end: { u: 0.88, v: 0.46 } },
    pipe: { start: { u: 0.49, v: 0.12 }, c1: { u: 0.55, v: 0.18 }, c2: { u: 0.55, v: 0.21 }, end: { u: 0.55, v: 0.36 } },
    spots: { 1: { u: 0.25, v: 0.12 }, 2: { u: 0.2, v: 0.25 }, 3: { u: 0.11, v: 0.35 }, 4: { u: 0.49, v: 0.11 }, 5: { u: 0.74, v: 0.13 } },
  },
  2: {
    left: { start: { u: 0.2, v: 0.17 }, c1: { u: -0.04, v: 0.14 }, c2: { u: -0.04, v: 0.25 }, end: { u: 0.09, v: 0.46 } },
    middle: { start: { u: 0.1, v: 0.35 }, c1: { u: 0.38, v: 0.36 }, c2: { u: 0.45, v: 0.35 }, end: { u: 0.45, v: 0.46 } },
    right: { start: { u: 0.37, v: 0.05 }, c1: { u: 1.06, v: 0 }, c2: { u: 0.95, v: 0.06 }, end: { u: 0.95, v: 0.35 } },
    spots: { 1: { u: 0.21, v: 0.17 } },
  },
  3: {
    middle: { start: { u: 0.82, v: 0.33 }, c1: { u: 0.61, v: 0.34 }, c2: { u: 0.5, v: 0.36 }, end: { u: 0.49, v: 0.47 } },
    right: { start: { u: 0.66, v: 0.05 }, c1: { u: 1.06, v: 0 }, c2: { u: 0.96, v: 0.05 }, end: { u: 0.97, v: 0.35 } },
    pipe: { start: { u: 0.84, v: 0.14 }, c1: { u: 0.63, v: 0.13 }, c2: { u: 0.41, v: 0.19 }, end: { u: 0.42, v: 0.35 } },
  },
  4: {
    middle: { start: { u: 0.16, v: 0.35 }, c1: { u: 0.3, v: 0.36 }, c2: { u: 0.47, v: 0.31 }, end: { u: 0.45, v: 0.46 } },
    right: { start: { u: 0.92, v: 0.07 }, c1: { u: 0.92, v: 0.11 }, c2: { u: 0.91, v: 0.2 }, end: { u: 0.91, v: 0.36 } },
    pipe: { start: { u: 0.53, v: 0.16 }, c1: { u: 0.54, v: 0.16 }, c2: { u: 0.55, v: 0.24 }, end: { u: 0.55, v: 0.36 } },
  },
  5: {
    middle: { start: { u: 0.11, v: 0.35 }, c1: { u: 0.37, v: 0.34 }, c2: { u: 0.45, v: 0.39 }, end: { u: 0.45, v: 0.46 } },
  },
  6: {
    middle: { start: { u: 0.88, v: 0.3 }, c1: { u: 0.65, v: 0.32 }, c2: { u: 0.52, v: 0.34 }, end: { u: 0.51, v: 0.46 } },
    pipe: { start: { u: 0.82, v: 0.15 }, c1: { u: 0.62, v: 0.14 }, c2: { u: 0.42, v: 0.18 }, end: { u: 0.41, v: 0.35 } },
  },
}

// P1 differs most between teams, so it has several usual pictures to choose from. The first is the default.
// hitters: who hits at each place, by their place in the formation's list (in P1: 1 the outside hitter
// in zone 2, 2 the front middle, 3 the opposite in zone 4, 4 the outside hitter in zone 5), so the
// arrows follow the picture whoever the matches show there. The opposite stays in zone 4 to hit in
// OP→Zone4 and swings over to zone 2 in the other two.
const OP_RIGHT: Partial<Record<Place, number>> = { left: 1, middle: 2, right: 3, pipe: 4 }
const OP_LEFT: Partial<Record<Place, number>> = { left: 3, middle: 2, right: 1, pipe: 4 }
export const P1_PRESETS: { name: string; edits: RunEdits; hitters: Partial<Record<Place, number>> }[] = [
  { name: 'OP→Zone2/Front', hitters: OP_RIGHT, edits: DEFAULT_EDITS[1] },
  { name: 'OP→Zone2/Back', hitters: OP_RIGHT, edits: {
    ...DEFAULT_EDITS[1],
    right: { start: { u: 0.05, v: 0.15 }, c1: { u: -0.11, v: -0.05 }, c2: { u: 1.3, v: -0.07 }, end: { u: 0.93, v: 0.47 } },
    middle: { start: { u: 0.2, v: 0.25 }, c1: { u: 0.44, v: 0.31 }, c2: { u: 0.47, v: 0.36 }, end: { u: 0.45, v: 0.48 } },
    spots: { ...DEFAULT_EDITS[1].spots, 3: { u: 0.05, v: 0.15 } },
  } },
  { name: 'OP→Zone4', hitters: OP_LEFT, edits: {
    left: { start: { u: 0.08, v: 0.25 }, c1: { u: -0.11, v: 0.21 }, c2: { u: -0.09, v: 0.39 }, end: { u: 0.05, v: 0.46 } },
    middle: { start: { u: 0.44, v: 0.3 }, c1: { u: 0.42, v: 0.29 }, c2: { u: 0.47, v: 0.36 }, end: { u: 0.45, v: 0.48 } },
    right: { start: { u: 0.74, v: 0.14 }, c1: { u: 0.87, v: 0.18 }, c2: { u: 1.11, v: 0.23 }, end: { u: 0.91, v: 0.46 } },
    pipe: { start: { u: 0.18, v: 0.11 }, c1: { u: 0.29, v: 0.11 }, c2: { u: 0.56, v: 0.1 }, end: { u: 0.55, v: 0.36 } },
    spots: { 1: { u: 0.74, v: 0.14 }, 2: { u: 0.44, v: 0.3 }, 3: { u: 0.08, v: 0.25 }, 4: { u: 0.18, v: 0.11 }, 5: { u: 0.5, v: 0.09 } },
  } },
]
const presetOf = (edits: RunEdits) => P1_PRESETS[edits.preset ?? 0] ?? P1_PRESETS[0]
const usualOf = (rot: number, edits: RunEdits): RunEdits | undefined => (rot === 1 ? presetOf(edits).edits : DEFAULT_EDITS[rot])

// The six where they stand to receive: moved by hand, else as usual for the rotation.
export const formationOf = (r: Pick<Rotation, 'formation'> & Partial<Pick<Rotation, 'rot'>>, edits: RunEdits = {}): Rotation['formation'] =>
  r.formation.map((s, i) => { const at = edits.spots?.[i] ?? usualOf(r.rot ?? 0, edits)?.spots?.[i]; return at ? { ...s, at } : s })

// A shape carried to another start: its first bend goes with it.
const from = (path: RunPath, start: TeamPt): RunPath => ({ ...path, start, c1: keepBend({ u: path.c1.u + start.u - path.start.u, v: path.c1.v + start.v - path.start.v }) })

// A run not redrawn by hand starts where its hitter stands (moved or not). In P1 the hitter of each
// place is the preset's (by the formation), not the one the matches show most there.
export const runsOf = (r: Pick<Rotation, 'rot' | 'spikers'> & Partial<Pick<Rotation, 'formation'>>, edits: RunEdits = {}): Run[] => {
  const six = formationOf({ rot: r.rot, formation: r.formation ?? [] }, edits)
  const hitters = r.rot === 1 ? presetOf(edits).hitters : {}
  return r.spikers.map(s => {
    const by = hitters[s.place], who = by !== undefined ? six[by] : undefined
    const jersey = who?.jersey ?? s.jersey
    const own = edits[s.place], start = (who ?? six.find(p => p.jersey === jersey))?.at ?? s.start
    const usual = usualOf(r.rot, edits)?.[s.place]
    return { place: s.place, jersey, edited: !!own, ...(own ?? (usual ? from(usual, start ?? usual.start) : defaultRun({ place: s.place, start }, r.rot))) }
  })
}

// Player i moved to `to`: their spot, and the start (and first bend) of their run if it was redrawn,
// so it still leaves from them.
export function movePlayer(r: Pick<Rotation, 'formation' | 'spikers'> & Partial<Pick<Rotation, 'rot'>>, edits: RunEdits, i: number, to: TeamPt): RunEdits {
  const was = formationOf(r, edits)[i]
  const next: RunEdits = { ...edits, spots: { ...edits.spots, [i]: keepIn(to) } }
  for (const s of r.spikers) {
    const own = edits[s.place]
    if (!own || s.jersey !== was.jersey) continue
    const du = to.u - was.at.u, dv = to.v - was.at.v
    next[s.place] = { ...own, start: pt(own.start.u + du, own.start.v + dv), c1: keepBend({ u: own.c1.u + du, v: own.c1.v + dv }) }
  }
  return next
}

// Edits read back from the project: only whole ones.
export function readRuns(v: unknown): TeamRuns {
  const out: TeamRuns = {}
  const point = (p: unknown) => typeof (p as TeamPt)?.u === 'number' && typeof (p as TeamPt)?.v === 'number'
  for (const [rot, edits] of Object.entries((v ?? {}) as Record<string, RunEdits>)) {
    const { spots, preset, ...paths } = edits ?? {}
    const good: [string, unknown][] = Object.entries(paths).filter(([, path]) => RUN_POINTS.every(k => point(path?.[k])))
    const moved = Object.entries(spots ?? {}).filter(([, p]) => point(p))
    if (moved.length) good.push(['spots', Object.fromEntries(moved)])
    if (typeof preset === 'number' && preset > 0) good.push(['preset', preset])
    if (good.length) out[Number(rot)] = Object.fromEntries(good) as RunEdits
  }
  return out
}

// Every team's, by team code; undefined when there are none.
export function readTeamRuns(v: unknown): Record<string, TeamRuns> | undefined {
  const out = Object.entries((v ?? {}) as Record<string, unknown>).map(([team, runs]) => [team, readRuns(runs)] as const).filter(([, runs]) => Object.keys(runs).length)
  return out.length ? Object.fromEntries(out) : undefined
}
