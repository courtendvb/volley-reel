import { useEffect, useMemo, useState } from 'react'
import { playback } from '../renderer/src/playback'
import { homography, project } from '../shared/courtGeometry.ts'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { COURT_W, HALF_L, receptionTargets, settle, SLOTS, type Spot } from './receptionSpots.ts'
import { SLOT_COLORS } from './ReceptionSpotsView.tsx'
import { useReceptionRows, useReceptionView } from './useReceptionSpots.ts'

// The three passers as circles on the court in the picture, around the moment of each serve read
// (分析「レセプション位置」). On screen only: an export does not have them.

const BEFORE = 0.4, AFTER = 0.8 // seconds round the moment read: after the hit they move off their circles
const RADIUS = 0.55 // metres

export function ReceptionSpotsMarks({ match, dvw, roles, size }: { match: Match; dvw: ParsedDVW; roles?: Record<string, PlayerRole>; size: { w: number; h: number } }) {
  const [view] = useReceptionView()
  const ids = useMemo(() => [match.id], [match.id])
  const { rows } = useReceptionRows(ids)
  const [time, setTime] = useState(playback.current.time)
  useEffect(() => playback.subscribe(s => setTime(s.time)), [])

  const targets = useMemo(() => (match.court ? receptionTargets(dvw, match.court, match.offsetSec, roles, match.serveMarks) : []), [dvw, match, roles])
  const three = useMemo(() => settle(targets, rows[match.id] ?? []), [targets, rows, match.id])

  const k = view.marks ? targets.find(o => time > o.at - BEFORE && time < o.at + AFTER) : undefined
  const at = k && (!view.nearOnly || k.near) ? three.get(k.fp) : undefined
  if (!k || !at || !match.court) return null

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
            <polygon points={ring.map(p => p.join(',')).join(' ')} fill={SLOT_COLORS[s]} fillOpacity="0.3" stroke={SLOT_COLORS[s]} strokeWidth="3" />
            <circle cx={x} cy={y} r="3" fill="#FFF" />
            <text x={x} y={low + 16}>{number}</text>
          </g>
        )
      })}
    </svg>
  )
}
