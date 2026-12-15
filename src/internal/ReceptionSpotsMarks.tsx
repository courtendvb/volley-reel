import { useEffect, useMemo, useRef, useState } from 'react'
import { playback } from '../renderer/src/playback'
import { homography, project } from '../shared/courtGeometry.ts'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { COURT_W, follow, HALF_L, receptionTargets, settle, SLOTS, spotAt, swapping, TRACK_AFTER, TRACK_BEFORE, type ReceptionTrack, type Slot, type Spot } from './receptionSpots.ts'
import { SLOT_COLORS } from './ReceptionSpotsView.tsx'
import { useReceptionRows, useReceptionView } from './useReceptionSpots.ts'

// The three passers as circles on the court in the picture, from two seconds before each serve read to
// two after (分析「レセプション位置」), moving with the players once that movement has been read. It is
// read as a serve comes up. On screen only: an export does not have them.

const AHEAD = 20 // seconds before a serve its movement is asked for: reading it takes over ten
const RADIUS = 0.55 // metres
const CROUCHED = 1.7 // metres a waiting passer stands, where no box says

export function ReceptionSpotsMarks({ match, dvw, roles, size }: { match: Match; dvw: ParsedDVW; roles?: Record<string, PlayerRole>; size: { w: number; h: number } }) {
  const [view] = useReceptionView()
  const ids = useMemo(() => [match.id], [match.id])
  const { rows } = useReceptionRows(ids)
  const [time, setTime] = useState(playback.current.time)
  useEffect(() => playback.subscribe(s => setTime(s.time)), [])

  const targets = useMemo(() => (match.court ? receptionTargets(dvw, match.court, match.offsetSec, roles, match.serveMarks) : []), [dvw, match, roles])
  const three = useMemo(() => settle(targets, rows[match.id] ?? []), [targets, rows, match.id])

  // The movement of the serve coming up, or on screen.
  const [tracks, setTracks] = useState<Record<string, ReceptionTrack>>({})
  const asked = useRef(new Set<string>())
  const coming = view.marks && view.follow ? targets.find(o => time > o.at - AHEAD && time < o.at + TRACK_AFTER && (!view.nearOnly || o.near) && three.has(o.fp)) : undefined
  useEffect(() => {
    const fp = coming?.fp
    if (!fp || asked.current.has(fp)) return
    asked.current.add(fp)
    void window.api.receptionTrack(match.id, fp).then(made => setTracks(all => ({ ...all, [fp]: made })), e => console.error(e))
  }, [match.id, coming?.fp])

  const moving = (fp: string) => (view.follow ? tracks[fp] : undefined)
  const k = view.marks ? targets.find(o => time > o.at - TRACK_BEFORE && time < o.at + TRACK_AFTER) : undefined
  const stood = k && (!view.nearOnly || k.near) ? three.get(k.fp) : undefined
  const track = k ? moving(k.fp) : undefined
  const paths = useMemo(() => (track && stood ? follow(track, stood, k?.opBack) : null), [track, stood, k?.opBack])
  if (!k || !stood || !match.court) return null
  const at = Object.fromEntries(SLOTS.map(s => [s, paths && track && !stood[s].guess ? spotAt(paths[s], track, time) : stood[s]])) as Record<(typeof SLOTS)[number], Spot>

  const unsure = swapping(stood)
  const h = homography(match.court.corners)
  // The receiving team's own metres back onto the picture.
  const onScreen = (p: Spot) => {
    const u = p.x / COURT_W, v = p.d / (2 * HALF_L)
    const q = project(h, k.near ? u : 1 - u, k.near ? 0.5 + v : 0.5 - v)
    return [q.x * size.w, q.y * size.h] as const
  }
  const ring = (p: Spot, radius: number) => Array.from({ length: 32 }, (_, i) => onScreen({ x: p.x + radius * Math.cos(i * Math.PI / 16), d: p.d + radius * Math.sin(i * Math.PI / 16) }))
  const points = (list: (readonly [number, number])[]) => list.map(p => p.join(',')).join(' ')
  const name = (s: Slot) => {
    const jersey = s === 'L' ? undefined : k.outsides.find(o => o.front === (s === 'F'))?.jersey
    const team = Object.values(dvw.players).filter(p => p.side === k.side)
    // Which libero is on is not known, so one is named only where the team has one.
    const who = s === 'L' ? (team.filter(p => p.libero).length === 1 ? team.find(p => p.libero) : undefined) : team.find(p => p.jersey === jersey)
    if (view.label === 'name' && who) return `${who.jersey} ${who.lastName}`
    return s === 'L' ? 'L' : String(jersey ?? '')
  }
  // How tall each stands, in metres of floor at their feet, from their box at the serve: a guess has none, and
  // takes the others'. The mark goes that far above wherever their feet are now.
  const metre = (p: Spot) => { const a = onScreen({ x: p.x - 0.5, d: p.d }), b = onScreen({ x: p.x + 0.5, d: p.d }); return Math.hypot(b[0] - a[0], b[1] - a[1]) }
  const own = (s: Slot) => (stood[s].guess ? null : Math.min(2.4, Math.max(1.2, ((stood[s].box[3] - stood[s].box[1]) * size.h) / metre(stood[s]))))
  const others = SLOTS.map(own).filter(h => h !== null).sort((p, q) => p - q)
  const usual = others[others.length >> 1] ?? CROUCHED
  const link = view.shape === 'link'
  const radius = link ? 0.35 : view.shape === 'glow' ? 0.8 : RADIUS
  const across = [...SLOTS].sort((p, q) => at[p].x - at[q].x)
  return (
    <svg className="reception-marks" viewBox={`0 0 ${size.w} ${size.h}`} style={{ width: size.w, height: size.h }} data-testid="reception-marks">
      {view.shape === 'glow' && (
        <defs>
          {SLOTS.map(s => (
            <radialGradient key={s} id={`reception-glow-${s}`}>
              <stop offset="0" stopColor="#FFF" stopOpacity="0.85" />
              <stop offset="0.45" stopColor={SLOT_COLORS[s]} stopOpacity="0.6" />
              <stop offset="1" stopColor={SLOT_COLORS[s]} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
      )}
      {link && across.slice(1).map((s, i) => {
        const p = at[across[i]], q = at[s], guess = stood[s].guess || stood[across[i]].guess
        const a = onScreen(p), b = onScreen(q)
        return (
          <g key={s}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#000" strokeWidth="5" opacity="0.45" />
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#FFF" strokeWidth="2.5" strokeDasharray={guess ? '9 7' : undefined} />
            <text className="gap" x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 7}>{`${Math.hypot(p.x - q.x, p.d - q.d).toFixed(1)}m${guess ? '?' : ''}`}</text>
          </g>
        )
      })}
      {SLOTS.map(s => {
        const outer = ring(at[s], radius), guess = stood[s].guess || (unsure && s !== 'F') // the libero and the back outside, when they stand so close they may be taken for each other
        const [x, y] = onScreen({ x: at[s].x, d: at[s].d })
        const low = Math.max(...outer.map(p => p[1]))
        const text = view.label === 'none' ? '' : name(s)
        const top = y - (own(s) ?? usual) * metre(at[s])
        const mark = points([[x - 10, top - 22], [x + 10, top - 22], [x, top - 7]])
        return (
          <g key={s}>
            {view.shape !== 'none' && <>
            {view.shape === 'glow' && <polygon points={points(outer)} fill={`url(#reception-glow-${s})`} opacity={guess ? 0.55 : 1} />}
            {/* A guess: a broken ring, white under it so it shows on any floor, and a ? by the label. */}
            {(guess || view.shape === 'ring') && <polygon points={points(outer)} fill="none" stroke={guess ? '#FFF' : '#000'} strokeOpacity={guess ? 1 : 0.45} strokeWidth={guess ? 5 : 7} />}
            {(guess || view.shape !== 'glow') && <polygon points={points(outer)} fill={SLOT_COLORS[s]} fillOpacity={view.shape === 'ring' || view.shape === 'glow' ? 0 : guess ? 0.15 : 0.3} stroke={SLOT_COLORS[s]} strokeWidth={guess ? 5 : view.shape === 'ring' ? 4 : 3} strokeDasharray={guess ? '9 7' : undefined} />}
            {view.shape === 'disc' && <circle cx={x} cy={y} r="3" fill="#FFF" />}
            </>}
            {view.head && <>
              <polygon points={mark} fill="none" stroke="#FFF" strokeWidth={guess ? 5 : 4} strokeLinejoin="round" />
              <polygon points={mark} fill={SLOT_COLORS[s]} fillOpacity={guess ? 0.25 : 1} stroke={guess ? SLOT_COLORS[s] : 'none'} strokeWidth="3" strokeDasharray={guess ? '5 4' : undefined} />
            </>}
            {/* Above the head's mark when there is one, else under the feet. */}
            <text x={x} y={view.head ? top - 27 : low + 16}>{text}{guess ? '?' : ''}</text>
          </g>
        )
      })}
    </svg>
  )
}
