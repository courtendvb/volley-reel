// What was read of a match's serves, taken over by its rallies-only cut (rallyCut.ts): the same camera and
// the same serves, so the court positions hold, and only the video times are moved into the cut's. Pure.
import { playFromFingerprint, playInCut, type CutSide } from '../shared/moveToCut.ts'
import { remap, type Segment } from '../shared/rallyCut.ts'
import { LOOK_BACK, ROW_VERSION, type ReceptionRow, type ReceptionTrack, type ServeTarget } from './receptionSpots.ts'

export interface Read { rows: ReceptionRow[]; tracks: Record<string, ReceptionTrack> }

// The scout's video times are whole seconds, so the cut's may sit a fraction of one from the moved time.
export const SLIP_SEC = 1

// full: what was read of the full video. targets: the cut's serves. A serve whose stretch read is not all in
// one kept stretch is left to be read again.
export function carryReception(full: Read, from: CutSide, to: CutSide, segs: Segment[], targets: ServeTarget[]): Read {
  const moved = (t: number) => Math.round(remap(t, segs).time * 1000) / 1000
  const whole = (a: number, b: number) => segs.some(g => a >= g.srcStart - 1e-6 && b <= g.srcEnd + 1e-6)
  const serves = new Map(targets.map(k => [k.fp, k]))
  const same = (fp: string, at: number, auto = false) => {
    const p = from.dvw.plays.find(x => x.fingerprint === fp) ?? playFromFingerprint(fp, -1)
    const q = p ? playInCut(p, from, to, segs) : null
    const k = q ? serves.get(q.fingerprint) : undefined
    // The cut's scout time can be rounded. Move an actual video hit with
    // the frames, unless the cut has its own timing or a manual mark.
    if (k && auto && !k.manual && !k.auto) return { ...k, at: moved(at) }
    return k && Math.abs(moved(at) - k.at) <= SLIP_SEC ? k : null
  }
  const impacts = new Set<string>()
  const rows = full.rows.flatMap(r => {
    const auto = r.auto?.hit !== undefined && r.auto.touch === undefined && r.at === r.auto.hit
    const k = r.v === ROW_VERSION && whole(r.at - LOOK_BACK, r.at) ? same(r.fp, r.at, auto) : null
    if (!k || k.near !== r.near) return []
    if (auto && !k.manual && !k.auto) {
      impacts.add(r.fp)
      return [{ ...r, fp: k.fp, at: k.at, auto: { hit: k.at } }]
    }
    return [{ ...r, fp: k.fp, at: k.at, auto: k.auto }]
  })
  const tracks = Object.values(full.tracks).flatMap(tr => {
    const end = tr.from + tr.step * (tr.frames.length - 1)
    const k = whole(tr.from, end) ? same(tr.fp, tr.at, impacts.has(tr.fp)) : null
    // from stays the moved time of the first picture: that is when the cut shows it.
    return k ? [[k.fp, { ...tr, fp: k.fp, at: k.at, from: moved(tr.from) }] as const] : []
  })
  return { rows, tracks: Object.fromEntries(tracks) }
}
