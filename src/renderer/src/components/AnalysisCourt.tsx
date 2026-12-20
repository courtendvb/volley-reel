import { useLayoutEffect, useRef, useState } from 'react'
import { playInArea, type Area, type AreaPoint, type GroupKey, type Mark, type PointKind, type ToggleGroup } from '../../../shared/subCourtAnalysis'
import { t } from '../../../shared/i18n'

// The small court's analysis mode: the searched plays' points on one court seen from the play's own team
// (its half at the bottom). Drag a box to keep the list to the plays whose point is inside; a click
// without dragging lets the box go. Above the court, which points to show (direction / set, start / end),
// when the skill has more than one view. A start and its end are joined by a faint line.
const W = 180, H = 360, M = 36 // as CourtPicker: the court and the room around it (serves start behind the end line)
const X = (u: number) => M + u * W, Y = (v: number) => M + (1 - v) * H
const U = (x: number) => (x - M) / W, V = (y: number) => 1 - (y - M) / H

// One point's mark, centred on x, y.
function MarkShape({ x, y, mark, on, rough, from }: { x: number; y: number; mark: Mark; on: boolean; rough?: boolean; from?: boolean }) {
  const r = (mark.big ? 6.5 : 4.5) * (on ? 1 : 0.8) * (from ? 0.65 : 1), c = mark.color
  const cls = `ac-dot${rough ? ' rough' : ''}${on ? '' : ' off'}${mark.big ? ' big' : ''}${from ? ' from' : ''}`
  if (mark.shape === 'triangle') return <polygon points={`${x},${y - r * 1.2} ${x + r * 1.1},${y + r * 0.8} ${x - r * 1.1},${y + r * 0.8}`} className={cls} style={{ fill: c }} />
  if (mark.shape === 'square') return <rect x={x - r * 0.9} y={y - r * 0.9} width={r * 1.8} height={r * 1.8} className={cls} style={{ fill: c }} />
  if (mark.shape === 'ring') return <circle cx={x} cy={y} r={r} className={`${cls} ring`} style={{ stroke: c }} />
  if (mark.shape === 'crossSquare') {
    const d = r * 0.9
    return (
      <g className={`${cls} cross`} style={{ stroke: c }}>
        <rect x={x - d} y={y - d} width={d * 2} height={d * 2} />
        <line x1={x - d} y1={y - d} x2={x + d} y2={y + d} /><line x1={x + d} y1={y - d} x2={x - d} y2={y + d} />
      </g>
    )
  }
  return <circle cx={x} cy={y} r={r} className={cls} style={{ fill: c }} />
}

export function kindLabel(skill: string, kind: PointKind): string {
  if (kind === 'set') return t('セット')
  if (kind === 'path') return skill === 'A' ? t('ディレクション') : t('スタート・エンド')
  if (skill === 'A') return t('ディレクション')
  if (skill === 'E') return kind === 'start' ? t('セット位置') : t('エンド')
  return kind === 'start' ? t('スタート') : t('エンド')
}

const GROUP_LABELS: Record<GroupKey, () => string> = { type: () => t('種類'), combo: () => t('アタックタイプ'), phase: () => t('局面'), rec: () => t('パス評価') }
const itemLabel = (key: GroupKey, code: string): string =>
  key === 'phase' ? (code === 'r' ? t('レセプション') : code === 't' ? t('トランジション') : '–') : code || '–'

export function AnalysisCourt({ zoomControl, zoom = 1, skill, kinds, kind, onKind, plays, paths, picked = -1, area, onArea, shown, total, flip, onFlip, lines: lineAlpha, onLines, groups, onToggle }: {
  picked?: number // the index in `plays` of the play picked in the list: its points get a halo (-1: none)
  zoomControl?: React.ReactNode // the size buttons, laid on the court's corner
  zoom?: number // how large the court is drawn inside its frame (the frame keeps its size; past 1 it scrolls)
  skill: string
  kinds: PointKind[]; kind: PointKind; onKind: (k: PointKind) => void
  plays: AreaPoint[][] // the searched plays' points for this view, one list per play
  // The attack's set view: each play's direction (in the order of `plays`), drawn once a box takes its set point.
  paths?: AreaPoint[][]
  area: Area | null; onArea: (a: Area | null) => void
  shown: number; total: number // plays in the list now, plays the search found
  flip: boolean; onFlip: () => void // the court turned half a turn: the team that played at the top
  lines: number; onLines: (a: number) => void // how strong the lines from start to end are, 0–1 (0: none)
  groups: ToggleGroup[]; onToggle: (key: GroupKey, code: string, more: boolean) => void // the switches beside the court: one alone, or with Ctrl / Shift more than one
}) {
  const px = (u: number) => X(flip ? 1 - u : u), py = (v: number) => Y(flip ? 1 - v : v)
  const svg = useRef<SVGSVGElement>(null)
  // The frame keeps its size; the court inside grows. A drag draws the area; Shift + drag (or a right or
  // middle drag, or the wheel) scrolls it;
  // a zoom keeps the middle of what was in view.
  const view = useRef<HTMLDivElement>(null)
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const lastZoom = useRef(zoom)
  useLayoutEffect(() => {
    const el = view.current, was = lastZoom.current
    lastZoom.current = zoom
    if (!el || was === zoom) return
    const k = zoom / was, cx = el.scrollLeft + el.clientWidth / 2, cy = el.scrollTop + el.clientHeight / 2
    el.scrollLeft = cx * k - el.clientWidth / 2; el.scrollTop = cy * k - el.clientHeight / 2
  }, [zoom])
  const [draft, setDraft] = useState<{ u0: number; v0: number; u1: number; v1: number } | null>(null)
  const at = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const u = U(((e.clientX - r.left) / r.width) * (W + 2 * M)), v = V(((e.clientY - r.top) / r.height) * (H + 2 * M))
    return flip ? { u: 1 - u, v: 1 - v } : { u, v }
  }
  const box = draft ?? (area && area.kind === kind ? area : null)
  const inside = (pts: AreaPoint[]) => !box || playInArea(pts, { kind, ...box })
  const grid = [...[1, 2].map(i => ({ x1: M + (W / 3) * i, y1: M, x2: M + (W / 3) * i, y2: M + H })), ...[1, 2, 4, 5].map(i => ({ x1: M, y1: M + (H / 6) * i, x2: M + W, y2: M + (H / 6) * i }))]
  const directions = box && paths ? paths : null
  const hasPaths = (kinds.includes('path') && kind === 'path') || !!directions
  // A play's direction, when the box takes its set point.
  const directionOf = (i: number) => (directions && inside(plays[i]) && directions[i]?.length ? directions[i] : null)
  return (
    <div className="analysis-court">
      <div className="ac-head">
        {kinds.length > 1 && (
          <div className="ac-tabs" role="radiogroup" aria-label={t('表示する点')}>
            {kinds.map(k => <button key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => onKind(k)}>{kindLabel(skill, k)}</button>)}
          </div>
        )}
        <span className="ac-count" title={t('残っているプレー / 見つかったプレー')}><b>{shown}</b><span>/ {total}</span></span>
        <span className="spacer" />
        {area && <button className="ac-chip-btn" onClick={() => onArea(null)}>{t('範囲を外す')}</button>}
        <button className={`ac-icon${flip ? ' on' : ''}`} onClick={onFlip} title={t('コートの上下を入れ替える')} aria-pressed={flip}>⇅</button>
      </div>
      <div className="ac-body">
        <div className={`ac-rail${hasPaths ? '' : ' idle'}`} title={t('スタートとエンドを結ぶ線の濃さ')}>
          <span className="ac-rail-value">{Math.round(lineAlpha * 100)}</span>
          <input type="range" min={0} max={1} step={0.05} value={lineAlpha} disabled={!hasPaths} aria-label={t('スタートとエンドを結ぶ線の濃さ')}
            onChange={e => onLines(Number(e.target.value))} style={{ ['--fill' as string]: `${lineAlpha * 100}%` }} />
          <span className="ac-rail-label">{t('線')}</span>
        </div>
        <div className="ac-stage">
          {zoomControl}
          <div ref={view} className={`ac-view${zoom > 1 ? ' zoomed' : ''}`}
            onContextMenu={e => e.preventDefault()}
            onPointerDown={e => {
              if (!(e.button === 0 && e.shiftKey) && e.button !== 1 && e.button !== 2) return
              e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId)
              pan.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop }
              e.currentTarget.classList.add('panning')
            }}
            onPointerMove={e => { const p = pan.current; if (p) { e.currentTarget.scrollLeft = p.left - (e.clientX - p.x); e.currentTarget.scrollTop = p.top - (e.clientY - p.y) } }}
            onPointerUp={e => { if (pan.current) { pan.current = null; e.currentTarget.classList.remove('panning') } }}>
          <svg ref={svg} className="court-picker analysis-court-svg" viewBox={`0 0 ${W + 2 * M} ${H + 2 * M}`} role="img" aria-label={t('範囲で絞り込むコート')}
            style={{ width: `${zoom * 100}%` }}
            onPointerDown={e => { if (e.button !== 0 || e.shiftKey) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDraft({ u0: p.u, v0: p.v, u1: p.u, v1: p.v }) }}
            onPointerMove={e => { if (draft) { e.stopPropagation(); const p = at(e); setDraft({ ...draft, u1: p.u, v1: p.v }) } }}
            onPointerUp={e => {
              if (!draft) return
              e.stopPropagation()
              const small = Math.abs(draft.u1 - draft.u0) * W < 6 && Math.abs(draft.v1 - draft.v0) * H < 6
              onArea(small ? null : { kind, ...draft })
              setDraft(null)
            }}>
            <defs>
              <linearGradient id="ac-floor" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#E9A452" /><stop offset="0.5" stopColor="#E39A44" /><stop offset="1" stopColor="#D98C38" />
              </linearGradient>
            </defs>
            <rect x={M - 14} y={M - 14} width={W + 28} height={H + 28} rx={6} className="ac-free" />
            <rect x={M} y={M} width={W} height={H} className="cp-floor ac-floor" />
            {grid.map((l, i) => <line key={i} {...l} className="cp-zone" />)}
            <line x1={M} y1={M + H / 3} x2={M + W} y2={M + H / 3} className="ac-attack-line" />
            <line x1={M} y1={M + (H * 2) / 3} x2={M + W} y2={M + (H * 2) / 3} className="ac-attack-line" />
            <line x1={M - 10} y1={M + H / 2} x2={M + W + 10} y2={M + H / 2} className="cp-net ac-net" />
            <text x={M + W / 2} y={M - 20} className="ac-side" textAnchor="middle">{flip ? t('プレーしたチーム') : t('相手')}</text>
            <text x={M + W / 2} y={M + H + 30} className="ac-side" textAnchor="middle">{flip ? t('相手') : t('プレーしたチーム')}</text>
            {plays.map((pts, i) => {
              const on = inside(pts), path = directionOf(i), line = path ?? pts
              // Beside its direction, where the set was given from is a ring.
              const drawn = path ? [...pts.map(p => ({ ...p, mark: { ...p.mark, shape: 'ring' as const } })), ...path] : pts
              return (
                <g key={i}>
                  {lineAlpha > 0 && line.length === 2 && <line x1={px(line[0].at.u)} y1={py(line[0].at.v)} x2={px(line[1].at.u)} y2={py(line[1].at.v)} className="ac-path" style={{ stroke: line[1].mark.color, strokeOpacity: on ? lineAlpha : lineAlpha * 0.2 }} />}
                  {drawn.map((p, k) => <MarkShape key={k} x={px(p.at.u)} y={py(p.at.v)} mark={p.mark} on={on} rough={p.rough} from={p.from} />)}
                </g>
              )
            })}
            {picked >= 0 && plays[picked] && (() => {
              const path = directionOf(picked), line = path ?? plays[picked], pts = path ? [...plays[picked], ...path] : plays[picked]
              return (
                <g className="ac-picked" pointerEvents="none">
                  {line.length === 2 && <line x1={px(line[0].at.u)} y1={py(line[0].at.v)} x2={px(line[1].at.u)} y2={py(line[1].at.v)} className="ac-picked-line" />}
                  {pts.map((p, k) => <circle key={k} cx={px(p.at.u)} cy={py(p.at.v)} r={p.from ? 8 : 11} className={`ac-picked-ring${p.from ? ' from' : ''}`} />)}
                </g>
              )
            })()}
            {box && <rect x={Math.min(px(box.u0), px(box.u1))} y={Math.min(py(box.v0), py(box.v1))} width={Math.abs(box.u1 - box.u0) * W} height={Math.abs(box.v1 - box.v0) * H} rx={3} className="ac-box" />}
          </svg>
          </div>
        </div>
        {groups.length > 0 && (
          <div className="ac-side-panel">
            {groups.map(g => (
              <div key={g.key} className="ac-group" role="group" aria-label={GROUP_LABELS[g.key]()}>
                <div className="ac-group-label">{GROUP_LABELS[g.key]()}</div>
                <div className="ac-group-items">
                  {g.items.map(x => (
                    <button key={x.code} className={`ac-toggle${x.on ? ' on' : ''}`} aria-pressed={x.on} onClick={e => onToggle(g.key, x.code, e.ctrlKey || e.metaKey || e.shiftKey)}>
                      <span className="ac-toggle-name">{itemLabel(g.key, x.code)}</span><span className="ac-toggle-n">{x.count}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
