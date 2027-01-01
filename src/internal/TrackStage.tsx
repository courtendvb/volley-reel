import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { UiIcon } from '../renderer/src/components/UiIcon'
import { LookFilter, lookStyle } from '../renderer/src/components/VideoLook'
import { formatTime } from '../renderer/src/format'
import { floorAt, homography, project, type Pt } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import type { Match } from '../shared/types'
import { DrawBoard, type Drawn } from './DrawBoard'
import { floorOfSpot, spotOnHalf, zoneOfSpot, type Spot } from './setPlace.ts'

// 「トラッキング」: what its tabs share: the picked play's moment in the video with the court over it, the small court,
// and the page's keys.

const FRAME = 1 / 30
const WIDE = 1600 // the picture's width in the drawing over it

// Keys that work anywhere on the page but in a field or under a dialog.
export function useKeys(keys: Record<string, () => void>) {
  const now = useRef(keys)
  now.current = keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target, run = now.current[e.key]
      if (!run || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('.modal-backdrop')) return
      if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'checkbox')) return
      if ((e.key === ' ' || e.key === 'Enter') && (el instanceof HTMLButtonElement || el instanceof HTMLInputElement)) return
      e.preventDefault()
      run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

// play: which one is shown. from, to: the seconds played round it. ball: where it is at the moment, 0..1 of the picture.
// marks: its other moments, to go to; onNow: told the time on screen.
export interface Moment { label: string; time: number; now: boolean; go: () => void }
export function TrackVideo({ match, play, moment, from, to, near, spot, ball, says, moments, onSpot, onNow, drawn }: {
  match: Match; play: string; moment: number; from: number; to: number; near: boolean; spot: Spot | null; ball?: Pt
  says: { play: string }; moments: Moment[]; onSpot: (s: Spot) => void; onNow?: (time: number) => void; drawn: Drawn // drawn: for 図を描く
}) {
  const video = useRef<HTMLVideoElement>(null)
  const until = useRef<number | null>(null) // playing round the moment: where it stops
  const [paused, setPaused] = useState(true)
  const [now, setNow] = useState(0)
  const seek = (time: number) => { const v = video.current; if (v) { v.pause(); until.current = null; v.currentTime = Math.max(0, time) } }
  useEffect(() => { seek(moment) }, [play, moment])
  const step = (by: number) => { if (video.current) seek(video.current.currentTime + by * FRAME) }
  const toggle = () => {
    const v = video.current
    if (!v) return
    if (!v.paused) { v.pause(); return }
    if (until.current === null || v.currentTime >= until.current) { v.currentTime = Math.max(0, from); until.current = to }
    void v.play().catch(() => {}) // stopped before it began
  }
  useKeys({ ' ': toggle, ArrowLeft: () => step(-1), ArrowRight: () => step(1) })
  // Stop on time, and go back to the moment.
  const tick = () => {
    const v = video.current!
    setNow(v.currentTime); onNow?.(v.currentTime)
    if (until.current !== null && !v.paused && v.currentTime >= until.current) seek(moment)
  }

  const ratio = match.width && match.height ? match.width / match.height : 16 / 9, tall = WIDE / ratio, look = `track-look-${match.id.replace(/[^\w-]/g, '_')}`
  const H = match.court ? homography(match.court.corners) : null
  const on = (u: number, v: number) => { const p = project(H!, u, v); return `${p.x * WIDE} ${p.y * tall}` }
  const foot = H && spot ? project(H, floorOfSpot(spot, near).x, floorOfSpot(spot, near).y) : null
  const place = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), f = match.court && floorAt(match.court, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
    if (f) onSpot(spotOnHalf(f, near))
  }
  const [v0, v1] = near ? [0.5, 1] : [0, 0.5]
  return (
    <div className="track-player">
      <div className="track-screen">
        <div className="track-video" style={{ aspectRatio: ratio, width: `min(100cqw, ${ratio * 100}cqh)` }}>
          <LookFilter id={look} look={match.look} />
          <video ref={video} src={`media://${match.id}/video.mp4`} muted playsInline preload="auto" style={lookStyle(look, match.look)}
            onLoadedMetadata={() => seek(moment)} onTimeUpdate={tick} onSeeked={tick} onPlay={() => setPaused(false)} onPause={() => setPaused(true)} />
          {H && (
            <svg viewBox={`0 0 ${WIDE} ${tall}`} onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); video.current?.pause(); place(e) }}
              onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e) }}>
              {[0, 1, 2, 3].map(i => <path key={`c${i}`} d={`M${on(i / 3, v0)}L${on(i / 3, v1)}`} />)}
              {[0, 1, 2, 3].map(i => <path key={`r${i}`} d={`M${on(0, v0 + i / 6)}L${on(1, v0 + i / 6)}`} />)}
              {foot && <ellipse className="track-foot" cx={foot.x * WIDE} cy={foot.y * tall} rx={22} ry={11} />}
              {ball && paused && Math.abs(now - moment) < FRAME && <circle className="track-ball" cx={ball.x * WIDE} cy={ball.y * tall} r={24} />}
            </svg>
          )}
        </div>
      </div>
      <div className="track-transport">
        <button className="main" onClick={toggle} aria-label={says.play} title={says.play}><UiIcon name={paused ? 'play' : 'pause'} /></button>
        <button onClick={() => step(-1)} title={t('1フレーム戻る (←)')} aria-label={t('1フレーム戻る (←)')}><UiIcon name="stepBack" /></button>
        <button onClick={() => step(1)} title={t('1フレーム進む (→)')} aria-label={t('1フレーム進む (→)')}><UiIcon name="stepForward" /></button>
        {moments.map(o => <button key={o.label} disabled={o.now && paused && Math.abs(now - o.time) < FRAME} onClick={() => { o.go(); seek(o.time) }}>{o.label}</button>)}
        <DrawBoard match={match} drawn={drawn} time={() => { video.current?.pause(); return video.current?.currentTime ?? moment }} />
        <span className="time">{formatTime(now, true)}</span>
      </div>
    </div>
  )
}

// A team's half as the video shows it, with the floor round it: the net at the top for the near side, at the bottom
// for the far one.
export function HalfCourt({ near, spot, label, onSpot }: { near: boolean; spot: Spot | null; label: string; onSpot: (s: Spot) => void }) {
  const top = near ? 0.5 : 0, y0 = near ? -0.5 : -1.8, net = near ? 0 : 9, floor = spot && floorOfSpot(spot, near)
  const place = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onSpot(spotOnHalf({ x: ((e.clientX - r.left) / r.width * 12.6 - 1.8) / 9, y: top + ((e.clientY - r.top) / r.height * 11.3 + y0) / 18 }, near))
  }
  return (
    <svg className="track-court" viewBox={`-1.8 ${y0} 12.6 11.3`} role="img" aria-label={label}
      onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); place(e) }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e) }}>
      <rect width="9" height="9" />
      <path d="M0 3H9M0 6H9M3 0V9M6 0V9" />
      <path className="net" d={`M-0.3 ${net}H9.3`} />
      {[0, 1, 2].flatMap(r => [0, 1, 2].map(c => <text key={`${r}${c}`} x={c * 3 + 1.5} y={r * 3 + 1.9}>{zoneOfSpot(spotOnHalf({ x: (c + 0.5) / 3, y: top + (r + 0.5) / 6 }, near))[0]}</text>))}
      {floor && <circle cx={floor.x * 9} cy={(floor.y - top) * 18} r="0.35" />}
    </svg>
  )
}
