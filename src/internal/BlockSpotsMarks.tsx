import { useEffect, useMemo, useRef, useState } from 'react'
import { playback } from '../renderer/src/playback'
import { homography, project } from '../shared/courtGeometry.ts'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { blockTargets, follow, NET, standsAt, stepAt, TRACK_AFTER, TRACK_BEFORE, type BlockRead } from './blockSpots.ts'
import { usePacks } from '../renderer/src/packs'
import { HeadPhoto, headPhotoOf, labelAbove } from './HeadMark.tsx'
import { useReadingAsked } from './readAsked.ts'
import { useBlockView } from './useBlockSpots.ts'

// The three at the defending side's net as circles on the court in the picture, moving with them, round each
// attack. Those who jump are filled in from the jump, the others fade. An attack
// is read as it comes up. On screen only: an export does not have them.

const AHEAD = 20 // seconds before an attack it is asked for: reading it takes about ten
const RADIUS = 0.45 // metres
const JUMP_SHOWN = 0.3 // seconds before the block's frame the jumpers are picked out
const COLORS = ['#2FC4FF', '#FFD21F', '#FF5CA8'] // from the camera's left

export function BlockSpotsMarks({ match, dvw, roles, size }: { match: Match; dvw: ParsedDVW; roles?: Record<string, PlayerRole>; size: { w: number; h: number } }) {
  const [view] = useBlockView()
  const packs = usePacks()
  const [time, setTime] = useState(playback.current.time)
  useEffect(() => playback.subscribe(s => setTime(s.time)), [])
  const targets = useMemo(() => (match.court ? blockTargets(dvw, match.court, match.offsetSec, roles) : []), [dvw, match, roles])

  // The attack on screen (the closest, where two windows overlap), and the ones coming up.
  const k = view.marks ? targets.filter(o => time > o.time - TRACK_BEFORE && time < o.time + TRACK_AFTER).sort((p, q) => Math.abs(p.time - time) - Math.abs(q.time - time))[0] : undefined
  const coming = view.marks ? [...(k ? [k] : []), ...targets.filter(o => o.time > time && o.time - time < AHEAD).sort((p, q) => p.time - q.time)] : []

  const [reads, setReads] = useState<Record<string, BlockRead>>({})
  const [excluded, setExcluded] = useState<string[]>([])
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  const asked = useRef(new Set<string>())
  // A court or offset since changed makes what was read another picture's.
  const stamp = JSON.stringify([match.court, match.offsetSec])
  useEffect(() => { asked.current.clear(); setReads({}) }, [match.id, stamp])
  // Until 「トラッキング」 has been opened, only attacks read before are shown.
  const reading = useReadingAsked()
  const next = coming.find(o => !asked.current.has(o.fp) && (reading || kept.has(o.fp)))?.fp
  useEffect(() => {
    if (!next) return
    let gone = false
    void window.api.blockSpotsAvailable().then(ok => {
      if (gone || !ok || asked.current.has(next)) return
      asked.current.add(next)
      return window.api.blockSpotsTrack(match.id, next, roles ?? {}).then(made => setReads(all => ({ ...all, [next]: made })))
    }).catch(e => console.error(e))
    return () => { gone = true }
  }, [match.id, stamp, next])
  useEffect(() => { void window.api.blockSpotsState(match.id).then(s => { setExcluded(s.excluded); setKept(new Set(s.rows.map(r => r.fp))) }, () => {}) }, [match.id, stamp, k?.fp])

  const made = k && !excluded.includes(k.fp) ? reads[k.fp] : undefined
  const three = useMemo(() => (made && k ? follow(k, made.track, made.row) : []), [made, k?.fp])
  if (!k || !made || !three.length || !match.court) return null

  const h = homography(match.court.corners)
  const side = k.near ? 1 : -1
  const onScreen = (across: number, off: number) => {
    const q = project(h, across / NET, 0.5 + side * off / 18)
    return [q.x * size.w, q.y * size.h] as const
  }
  const points = (list: (readonly [number, number])[]) => list.map(p => p.join(',')).join(' ')
  const jumping = time >= made.row.blockTime - JUMP_SHOWN
  const shown = three.map((x, i) => {
    const at = stepAt(x.path, made.track, time)
    return { ...x, at, floor: standsAt(match.court!, k.near, at), color: COLORS[i] }
  }).sort((p, q) => p.at.across - q.at.across)
  const name = (x: (typeof shown)[number]) => {
    if (view.label === 'none' || x.jersey === undefined) return ''
    const who = view.label === 'name' ? Object.values(dvw.players).find(p => p.side !== k.side && p.jersey === x.jersey) : undefined
    return `${x.jersey}${who ? ` ${who.lastName}` : ''}`
  }
  const link = view.shape === 'link'
  const radius = link ? 0.3 : RADIUS
  return (
    <svg className="reception-marks" viewBox={`0 0 ${size.w} ${size.h}`} style={{ width: size.w, height: size.h }} data-testid="block-marks">
      {link && shown.slice(1).map((q, i) => {
        const p = shown[i], a = onScreen(p.floor.across, p.floor.off), b = onScreen(q.floor.across, q.floor.off)
        return (
          <g key={q.color}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#000" strokeWidth="5" opacity="0.45" />
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#FFF" strokeWidth="2.5" />
            <text className="gap" x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 7}>{`${Math.hypot(q.floor.across - p.floor.across, q.floor.off - p.floor.off).toFixed(1)}m`}</text>
          </g>
        )
      })}
      {shown.map(x => {
        const ring = Array.from({ length: 32 }, (_, i) => onScreen(x.floor.across + radius * Math.cos(i * Math.PI / 16), x.floor.off + radius * Math.sin(i * Math.PI / 16)))
        const [cx, cy] = onScreen(x.floor.across, x.floor.off)
        const low = Math.max(...ring.map(p => p[1]))
        const top = x.at.top * size.h
        const up = jumping && x.jumped, faded = jumping && !x.jumped
        const text = name(x)
        const mark = points([[cx - 10, top - 20], [cx + 10, top - 20], [cx, top - 5]])
        const photo = view.head && view.headKind === 'photo' ? headPhotoOf(packs, dvw, k.side === '*' ? 'a' : '*', x.jersey) : null // the defenders are the side not attacking
        return (
          <g key={x.color} opacity={faded ? 0.5 : 1}>
            {/* Not seen in this frame: a broken ring, where it was on the way. */}
            {view.shape !== 'none' && <>
              <polygon points={points(ring)} fill="none" stroke="#000" strokeOpacity="0.45" strokeWidth={up ? 8 : 6} />
              <polygon points={points(ring)} fill={x.color} fillOpacity={view.shape === 'disc' ? (up ? 0.55 : 0.25) : up ? 0.35 : 0} stroke={x.color} strokeWidth={up ? 5 : 3} strokeDasharray={x.at.seen ? undefined : '9 7'} />
              {view.shape === 'disc' && <circle cx={cx} cy={cy} r="3" fill="#FFF" />}
            </>}
            {photo && <HeadPhoto photo={photo} size={view.photoSize} x={cx} top={top} color={x.color} />}
            {view.head && !photo && <polygon points={mark} fill={x.color} stroke="#FFF" strokeWidth="2" strokeLinejoin="round" />}
            {/* Above the head's mark when there is one, else under the feet. */}
            <text x={cx} y={view.head ? labelAbove(top, photo, view.photoSize, 25) : low + 16}>{text}</text>
          </g>
        )
      })}
    </svg>
  )
}
