// The six (or some of them) stood on one side of the court at once, as mannequins posed for a phase of
// play: a starting point, each moved, turned and posed on its own afterwards. Pure: no DOM.
import type { Annotation } from './annotation'
import { makeDollAt, type DollPose, type DollStage } from './courtDoll'
import { RECEIVE } from './rotationBoard'
import { DEFAULT_EDITS } from './rotationRuns'

export const FORMATIONS = ['so1', 'so6', 'so5', 'so4', 'so3', 'so2', 'base', 'vs4', 'vs2', 'cover4', 'cover2', 'approach', 'back', 'front'] as const
export type Formation = typeof FORMATIONS[number]
export type DollSide = 'near' | 'far'

// In the team's own metres: x from its left sideline, z from its end line to the net at 9; face: degrees
// turned to its right from facing the net; lift: how high it jumps, when not the pose's own.
export interface DollSpot { pose: DollPose; x: number; z: number; face: number; lift?: number }
const NET = 9, WIDTH = 9, FRONT = 6 // z of the attack line
const facing = (pose: DollPose, x: number, z: number, to?: [number, number]): DollSpot => ({ pose, x, z, face: to ? Math.round((Math.atan2(to[0] - x, to[1] - z) * 180) / Math.PI) : 0 })
const mirrored = (list: DollSpot[]): DollSpot[] => list.map(s => ({ ...s, x: WIDTH - s.x, face: -s.face }))

// Waiting for the other side's attack: the back three low, the front three at the net with their hands up.
const BACK = [facing('wait', 1.8, 4.2), facing('wait', 4.5, 2), facing('wait', 7.2, 4.2)]
const FRONT_ROW = [facing('ready', 2, 8.45), facing('ready', 4.5, 8.45), facing('ready', 7, 8.45)]

// Their zone 4 hits, over our right side: our zones 2 and 3 block; one player guards the line behind them,
// one the deep middle, one the long cross-court, and the front player left out drops off for the sharp one.
const HIT_4: [number, number] = [8.2, 9.8]
const VS_4 = [facing('block', 8.15, 8.55), facing('block', 7.35, 8.55),
  facing('wait', 8.2, 3.6, HIT_4), facing('wait', 5.4, 1.2, HIT_4), facing('wait', 1.6, 3.2, HIT_4), facing('wait', 2.6, 6, HIT_4)]

// Our zone 4 hits, as set up by hand: one inside the hitter by the net, one behind them, one between those
// two, and two farther off, deep and on the right.
const COVER_4: DollSpot[] = [
  { pose: 'spike', x: 0.9, z: 8.05, face: 25 },
  { pose: 'wait', x: 3.75, z: 7.6, face: -61 },
  { pose: 'wait', x: 1.18, z: 5.44, face: 2 },
  { pose: 'wait', x: 3.56, z: 5.4, face: -29 },
  { pose: 'wait', x: 7.49, z: 6.15, face: -51 },
  { pose: 'wait', x: 3.65, z: 1.66, face: -20 },
]

// Four coming in to hit, as set up by hand: the left side, the quick, the right side and the pipe, with the
// setter jump setting and the sixth player waiting behind.
const APPROACH: DollSpot[] = [
  { pose: 'approach', x: 0.5, z: 6.2, face: 18 },
  { pose: 'approach', x: 4.1, z: 7.1, face: 7 },
  { pose: 'approach', x: 8.5, z: 6.2, face: -12 },
  { pose: 'approach', x: 3.23, z: 4.51, face: 0 },
  { pose: 'set', x: 5.35, z: 8.19, face: -90, lift: 0.7 },
  { pose: 'wait', x: 4.43, z: 1.75, face: 0 },
]

// Rotation r's serve receive, as the rotation sheet has it: the three passers ready, the rest standing. In the
// order of RECEIVE (setter, outside 1, middle 1, opposite, outside 2, middle 2): both outsides pass, and the
// back row's middle, who is the libero.
function receiving(r: number): DollSpot[] {
  return RECEIVE[r].map(([u, v], d) => {
    const at = DEFAULT_EDITS[r]?.spots?.[d] ?? { u, v }, zone = ((r - 1 + d) % 6) + 1
    const passes = d === 1 || d === 4 || ((d === 2 || d === 5) && (zone === 1 || zone >= 5))
    return facing(passes ? 'wait' : 'stand', at.u * WIDTH, at.v * 2 * NET)
  })
}

export function formationSpots(f: Formation): DollSpot[] {
  switch (f) {
    case 'base': return [...FRONT_ROW, ...BACK]
    case 'vs4': return VS_4
    case 'vs2': return mirrored(VS_4)
    case 'cover4': return COVER_4
    case 'cover2': return mirrored(COVER_4)
    case 'approach': return APPROACH
    case 'back': return BACK
    case 'front': return FRONT_ROW
    default: return receiving(Number(f.slice(2)))
  }
}

// The sides that can be seen, so stood on: a court drawing may show one half only.
export const sidesShown = (stage: DollStage): DollSide[] => ('at' in stage || !['near', 'far'].includes(stage.range) ? ['near', 'far'] : [stage.range as DollSide])

// The formation stood on a side in place of the mannequins there. The back or the front three alone take only
// that row's place, so the one can be added to the other. Balls and everything else drawn are left.
export function placeFormation(list: Annotation[], stage: DollStage, f: Formation, side: DollSide, newId: () => string = () => crypto.randomUUID()): { list: Annotation[]; made: Annotation[] } {
  const far = side === 'far'
  const replaced = (a: Annotation) => {
    if (a.kind !== 'polygon' || !a.doll || a.doll.pose === 'ball' || a.locked || a.doll.at[1] > NET !== far) return false
    const z = far ? 2 * NET - a.doll.at[1] : a.doll.at[1]
    return f === 'back' ? z < FRONT : f === 'front' ? z >= FRONT : true
  }
  const made = formationSpots(f).map(s => makeDollAt(stage, far ? [WIDTH - s.x, 2 * NET - s.z] : [s.x, s.z], s.pose, newId(), s.face + (far ? 180 : 0), s.lift))
  return { list: [...list.filter(a => !replaced(a)), ...made], made }
}
