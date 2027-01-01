import { useRef, useState, type PointerEvent } from 'react'
import { t } from '../shared/i18n'
import { turned, V } from './eyeCam.ts'
import { kept, moveTo, type Move, type Moved, type Spot2 } from './eyePlace.ts'
import type { EyeScene, Figure } from './eyeShot.ts'

// The player views' small court: everybody of the scene from above, as the match's camera has them (its end at the bottom). The others are
// dragged to where they stood, one missed is put in by pressing the floor, one too many is dragged off. The hitter and the blockers come
// from the marks on the video and stay.

export interface Standing { side: 1 | -1; at: Spot2; shirt: string; moved?: Moved }
const under = (f: Figure): Spot2 => { const p = V.mul(V.add(f.feet[0], f.feet[1]), 0.5); return [p[0], p[1]] }
export const standingIn = (s: EyeScene): Standing[] =>
  ([[s.far, -1], [s.mates, 1]] as const).flatMap(([all, side]) => all.map(f => ({ side, at: under(f), shirt: f.shirt, ...(f.moved ? { moved: f.moved } : {}) })))

const X0 = -2.6, Y0 = -3.2, W = 14.2, H = 24.4 // metres shown
const GRAB = 1.1 // metres: near enough to be taken hold of

export function PlayerCourt({ scene, moves, mine, disabled, onMoves, onHold, onOver }: {
  scene: EyeScene; moves: Move[]
  mine: number | null // whose eyes: which of the scene's `far`, -1 nobody there; null the hitter's
  disabled: boolean
  onMoves: (m: Move[]) => void
  onHold: (at: Spot2 | null) => void // who is being moved, for the video
  onOver: (on: boolean) => void // the pointer is on the court
}) {
  const turn = ([x, y]: Spot2): Spot2 => { if (scene.near) return [x, y]; const p = turned([x, y, 0]); return [p[0], p[1]] } // to the camera's end and back
  const all = standingIn(scene), held = useRef<{ who: Standing; from: Move[]; grip: Spot2 } | null>(null), [off, setOff] = useState(false)
  const room = (side: 1 | -1) => all.filter(p => p.side === side).length < (side > 0 ? 5 : 6 - scene.blockers.length)
  const spot = (e: PointerEvent<SVGSVGElement>): { at: Spot2; out: boolean } => {
    const r = e.currentTarget.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height
    return { at: turn([X0 + u * W, Y0 + v * H]), out: u < 0 || u > 1 || v < 0 || v > 1 }
  }
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button || disabled) return
    const { at } = spot(e), away = (p: Standing) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1])
    const near = all.reduce<Standing | null>((a, p) => (away(p) < GRAB && (!a || away(p) < away(a)) ? p : a), null)
    if (near) held.current = { who: near, from: moves, grip: [near.at[0] - at[0], near.at[1] - at[1]] }
    else {
      const side = at[1] > 9 ? 1 : -1
      if (!room(side)) return
      const to = kept(at, side), next: Move[] = [...moves, { side, from: null, to }]
      held.current = { who: { side, at: to, shirt: '', moved: { by: next.length - 1, off: null } }, from: next, grip: [0, 0] }
      onMoves(next)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    onHold(held.current!.who.at)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const h = held.current
    if (!h || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const { at, out } = spot(e), to = kept([at[0] + h.grip[0], at[1] + h.grip[1]], h.who.side)
    setOff(out)
    onMoves(moveTo(h.from, h.who, to)); onHold(out ? null : to)
  }
  // Let go outside the court's picture: not there at all.
  const up = (e: PointerEvent<SVGSVGElement>) => {
    const h = held.current
    held.current = null; setOff(false); onHold(null)
    if (h && spot(e).out) onMoves(moveTo(h.from, h.who, null))
  }
  const stop = () => { const h = held.current; held.current = null; setOff(false); onHold(null); if (h) onMoves(h.from) }
  const Dot = ({ at, fill, kind }: { at: Spot2; fill: string; kind: string }) => { const [cx, cy] = turn(at); return <circle className={kind} cx={cx} cy={cy} r={0.56} fill={fill} /> }
  return (
    <svg className={`player-court${off ? ' off' : ''}${disabled ? ' idle' : ''}`} viewBox={`${X0} ${Y0} ${W} ${H}`} role="img" aria-label={t('選手の位置')}
      onPointerEnter={() => onOver(true)} onPointerLeave={() => onOver(false)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={stop}>
      <rect x={0} y={0} width={9} height={18} />
      <path d="M0 6H9M0 12H9" /><path className="net" d="M-.6 9H9.6" />
      {scene.blockers.map(b => <Dot key={`b${b.pair}`} at={under(b.figure)} fill={b.figure.shirt} kind="set" />)}
      <Dot at={[scene.eye[0], scene.eye[1]]} fill={scene.shirt} kind={mine === null ? 'set me' : 'set'} />
      {all.map((p, i) => <Dot key={i} at={p.at} fill={p.shirt} kind={`${p.moved ? 'moved' : ''}${i === mine ? ' me' : ''}`} />)}
    </svg>
  )
}
