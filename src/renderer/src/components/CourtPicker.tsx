import { useRef, useState } from 'react'
import { t } from '../../../shared/i18n'

export interface Clicks { start: { u: number; v: number } | null; end: { u: number; v: number } | null }

// A court seen from above, the play's own half at the bottom (as the scout clicks it: u across, v from its own end
// line up, the net at v 0.5). Drag from where the play starts to where it ends to put both clicks, or click the start
// and then click the end; drag a point to move it. Green is the start, red the end. `flip` turns the court half a turn
// (the play's own team is the far side in the video), so the picture matches the video.
const W = 180, H = 360, M = 36 // the court and the room around it (serves start behind the end line)
const toXY = (p: { u: number; v: number }, flip: boolean) => ({ x: M + (flip ? 1 - p.u : p.u) * W, y: M + (flip ? p.v : 1 - p.v) * H })
const toUV = (x: number, y: number, flip: boolean) => { const u = (x - M) / W, v = 1 - (y - M) / H; return flip ? { u: 1 - u, v: 1 - v } : { u, v } }

export function CourtPicker({ value, onChange, flip = false, own, other, onCommit }: { value: Clicks; onChange: (c: Clicks) => void; flip?: boolean; own?: string; other?: string; onCommit?: () => void }) {
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<'start' | 'end' | null>(null)
  const [wait, setWait] = useState(false) // the start is put by a click; the next click puts the end
  const down = useRef<{ x: number; y: number } | null>(null) // where a new line began, to tell a click from a drag
  const at = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * (W + 2 * M), y = ((e.clientY - r.top) / r.height) * (H + 2 * M)
    const p = toUV(Math.max(0, Math.min(W + 2 * M, x)), Math.max(0, Math.min(H + 2 * M, y)), flip)
    return { u: Math.round(p.u * 1000) / 1000, v: Math.round(p.v * 1000) / 1000 }
  }
  const near = (p: { u: number; v: number } | null, e: React.PointerEvent) => {
    if (!p) return false
    const a = toXY(p, flip), r = svg.current!.getBoundingClientRect(), k = (W + 2 * M) / r.width
    return Math.hypot(a.x - (e.clientX - r.left) * k, a.y - (e.clientY - r.top) * k) < 12
  }
  const s = value.start && toXY(value.start, flip), en = value.end && toXY(value.end, flip)
  const lines = [...[1, 2].map(i => ({ x1: M + (W / 3) * i, y1: M, x2: M + (W / 3) * i, y2: M + H })), ...[1, 2, 4, 5].map(i => ({ x1: M, y1: M + (H / 6) * i, x2: M + W, y2: M + (H / 6) * i }))]
  return (
    <svg ref={svg} className="court-picker" viewBox={`0 0 ${W + 2 * M} ${H + 2 * M}`} role="img" aria-label={t('コートの座標')}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const p = at(e)
        if (wait && value.start) { onChange({ ...value, end: p }); setWait(false); setDrag('end'); return }
        if (near(value.end, e)) setDrag('end')
        else if (near(value.start, e)) setDrag('start')
        else { onChange({ start: p, end: p }); setDrag('end'); down.current = { x: e.clientX, y: e.clientY } }
      }}
      onPointerMove={e => { if (drag) onChange({ ...value, [drag]: at(e) }) }}
      onPointerUp={e => {
        const d = down.current; down.current = null
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) setWait(true) // a click, not a drag: the next click is the end
        else if (drag) onCommit?.() // a line or a point put down: the caller may keep it
        setDrag(null)
      }}>
      <rect x={M} y={M} width={W} height={H} className="cp-floor" />
      {own && <rect x={M} y={flip ? M : M + H / 2} width={W} height={H / 2} className="cp-own" />}
      {own && <text x={M + W / 2} y={M + H * (flip ? 0.25 : 0.75)} className="cp-team cp-team-own" textAnchor="middle" dominantBaseline="middle">{own}</text>}
      {other && <text x={M + W / 2} y={M + H * (flip ? 0.75 : 0.25)} className="cp-team" textAnchor="middle" dominantBaseline="middle">{other}</text>}
      {lines.map((l, i) => <line key={i} {...l} className="cp-zone" />)}
      <line x1={M - 10} y1={M + H / 2} x2={M + W + 10} y2={M + H / 2} className="cp-net" />
      <text x={12} y={M + H * (flip ? 0.25 : 0.75)} className="cp-label" textAnchor="middle" transform={`rotate(-90 12 ${M + H * (flip ? 0.25 : 0.75)})`}>{own ? '' : t('自チーム側')}</text>
      {wait && s && <circle cx={s.x} cy={s.y} r={11} className="cp-wait" />}
      {s && en && <line x1={s.x} y1={s.y} x2={en.x} y2={en.y} className="cp-path" />}
      {s && <circle cx={s.x} cy={s.y} r={6} className="cp-start" />}
      {en && <circle cx={en.x} cy={en.y} r={6} className="cp-end" />}
    </svg>
  )
}
