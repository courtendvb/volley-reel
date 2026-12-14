import { useEffect, useMemo, useRef, useState } from 'react'
import { playback } from '../renderer/src/playback'
import { homography, project } from '../shared/courtGeometry.ts'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { COURT_W, follow, HALF_L, receptionTargets, settle, SLOTS, spotAt, TRACK_AFTER, TRACK_BEFORE, type ReceptionTrack, type Spot } from './receptionSpots.ts'
import { SLOT_COLORS } from './ReceptionSpotsView.tsx'
import { useReceptionRows, useReceptionView } from './useReceptionSpots.ts'

// The three passers as circles on the court in the picture, from two seconds before each serve read to
// two after (分析「レセプション位置」), moving with the players once that movement has been read. It is
// read as a serve comes up. On screen only: an export does not have them.

const AHEAD = 20 // seconds before a serve its movement is asked for: reading it takes over ten
const RADIUS = 0.55 // metres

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

  const h = homography(match.court.corners)
  // The receiving team's own metres back onto the picture.
  const onScreen = (p: Spot) => {
    const u = p.x / COURT_W, v = p.d / (2 * HALF_L)
    const q = project(h, k.near ? u : 1 - u, k.near ? 0.5 + v : 0.5 - v)
    return [q.x * size.w, q.y * size.h] as const
  }
  return (
    <svg className="reception-marks" viewBox={`0 0 ${size.w} ${size.h}`} style={{ width: size.w, height: size.h }} data-testid="reception-marks">
      {SLOTS.map(s => {
        const ring = Array.from({ length: 32 }, (_, i) => onScreen({ x: at[s].x + RADIUS * Math.cos(i * Math.PI / 16), d: at[s].d + RADIUS * Math.sin(i * Math.PI / 16) }))
        const [x, y] = onScreen({ x: at[s].x, d: at[s].d })
        const low = Math.max(...ring.map(p => p[1]))
        const number = s === 'L' ? 'L' : String(k.outsides.find(o => o.front === (s === 'F'))?.jersey ?? '')
        return (
          <g key={s}>
            {/* A guess: a broken ring, white under it so it shows on any floor, and a ? by the number. */}
            {stood[s].guess && <polygon points={ring.map(p => p.join(',')).join(' ')} fill="none" stroke="#FFF" strokeWidth="5" />}
            <polygon points={ring.map(p => p.join(',')).join(' ')} fill={SLOT_COLORS[s]} fillOpacity={stood[s].guess ? 0.15 : 0.3} stroke={SLOT_COLORS[s]} strokeWidth={stood[s].guess ? 5 : 3} strokeDasharray={stood[s].guess ? '9 7' : undefined} />
            <circle cx={x} cy={y} r="3" fill="#FFF" />
            <text x={x} y={low + 16}>{number}{stood[s].guess ? '?' : ''}</text>
          </g>
        )
      })}
    </svg>
  )
}
