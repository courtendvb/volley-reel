import { useRef, useState } from 'react'
import { formationOf, keepBend, keepIn, movePlayer, P1_PRESETS, RUN_POINTS, runsOf, type Run, type RunEdits, type RunPoint, type TeamRuns } from '../../../shared/rotationRuns'
import { colorOf, DEFAULT_CHART, planPoint, planTeamPoint, rotationPlan } from '../../../shared/rotationScoutHtml'
import type { Place, RotationScout } from '../../../shared/rotationScout'
import type { TeamPt } from '../../../shared/rotationBoard'
import { t } from '../../../shared/i18n'

// Chart A redrawn by hand: one rotation's court, large. Either the players are dragged to where they
// stand to receive, or each run-in by a handle on its start, its two bends and its end. What was
// dragged is kept (onRuns) when the pointer is let go.

export function RotationRunEditor({ scout, runs, bottom, onRuns }: { scout: RotationScout; runs: TeamRuns; bottom: boolean; onRuns: (runs: TeamRuns) => void }) {
  // The team is on the half it has on the sheet; the court with room around it for the bends that go outside.
  const view = bottom ? '-34 -8 168 236' : '-34 -28 168 236'
  const at = (p: TeamPt) => { const [x, y] = planPoint(p, bottom); return { x, y } }
  const [rot, setRot] = useState(1)
  const [drag, setDrag] = useState<{ place: Place; point: RunPoint; edits: RunEdits; player?: undefined } | { player: number; edits: RunEdits } | null>(null)
  const [moving, setMoving] = useState<'players' | 'runs'>('players')
  const [only, setOnly] = useState<Place | null>(null) // one arrow's handles alone, when they crowd
  const over = useRef<SVGSVGElement>(null)
  const r = scout.rotations.find(x => x.rot === rot) ?? scout.rotations[0]
  const edits = drag?.edits ?? runs[r.rot] ?? {}
  const list = runsOf(r, edits)
  const move = (e: React.PointerEvent) => {
    const m = over.current?.getScreenCTM()
    if (!drag || !m) return
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    const raw = planTeamPoint(q.x, q.y, bottom)
    const to = drag.player === undefined && (drag.point === 'c1' || drag.point === 'c2') ? keepBend(raw) : keepIn(raw)
    if (drag.player !== undefined) { setDrag({ ...drag, edits: movePlayer(r, drag.edits, drag.player, to) }); return }
    const run = list.find(x => x.place === drag.place)!
    const path = { start: run.start, c1: run.c1, c2: run.c2, end: run.end, [drag.point]: to }
    setDrag({ ...drag, edits: { ...drag.edits, [drag.place]: path } })
  }
  const drop = () => {
    if (!drag) return
    onRuns({ ...runs, [r.rot]: drag.edits })
    setDrag(null)
  }
  const reset = () => { const { [r.rot]: _gone, ...rest } = runs; onRuns(rest) }
  const handle = (run: Run, point: RunPoint) => {
    const p = at(run[point]), bend = point === 'c1' || point === 'c2'
    return <circle key={`${run.place}-${point}`} data-handle={`${run.place}-${point}`} cx={p.x} cy={p.y} r={bend ? 2.6 : 3.4} fill={bend ? '#FFFFFF' : colorOf(run.place)} stroke={colorOf(run.place)} strokeWidth={1.2} style={{ cursor: 'grab' }}
      onPointerDown={e => { e.preventDefault(); over.current?.setPointerCapture(e.pointerId); setDrag({ place: run.place, point, edits }) }} />
  }
  return (
    <div className="report-page" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 10, overflow: 'auto' }}>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
        {scout.rotations.map(x => <button key={x.rot} className={x.rot === r.rot ? 'primary' : ''} aria-pressed={x.rot === r.rot} onClick={() => setRot(x.rot)}>P{x.rot}{runs[x.rot] ? ' *' : ''}</button>)}
        <button disabled={!runs[r.rot]} onClick={reset}>{t('このローテーションを自動に戻す')}</button>
        <span style={{ width: 12 }} />
        {(['players', 'runs'] as const).map(m => <button key={m} className={moving === m ? 'primary' : ''} aria-pressed={moving === m} onClick={() => setMoving(m)}>{m === 'players' ? t('選手を動かす') : t('矢印を動かす')}</button>)}
      </div>
      {(moving === 'runs' && list.length > 1 || r.rot === 1) && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
        {r.rot === 1 && <label>{t('P1 のプリセット')} <select value={edits.preset ?? 0} onChange={e => { const preset = Number(e.target.value); const { 1: _old, ...rest } = runs; onRuns(preset ? { ...rest, 1: { preset } } : rest) }}>
          {P1_PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
        </select></label>}
        {moving === 'runs' && list.length > 1 && [null, ...list.map(x => x.place)].map(p => <button key={p ?? 'all'} className={only === p ? 'primary' : ''} aria-pressed={only === p} style={p && only !== p ? { color: colorOf(p) } : undefined} onClick={() => setOnly(p)}>{p ? `● ${list.find(x => x.place === p)!.jersey}` : t('全部の矢印')}</button>)}
      </div>}
      <div style={{ position: 'relative', height: '60vh', minHeight: 320, aspectRatio: '168 / 236', background: '#FFFFFF', flex: 'none' }}>
        <div style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: rotationPlan(r, { ...DEFAULT_CHART, bottom }, edits).replace(/viewBox="[^"]*"/, `viewBox="${view}" style="width:100%;height:100%"`) }} />
        <svg ref={over} viewBox={view} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', overflow: 'visible' }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
          {moving === 'players' && formationOf(r, edits).map((s, i) => (
            <circle key={i} data-player={i} cx={at(s.at).x} cy={at(s.at).y} r={9} fill="transparent" stroke="#F59E0B" strokeWidth={0.8} strokeDasharray="2 2" style={{ cursor: 'grab' }}
              onPointerDown={e => { e.preventDefault(); over.current?.setPointerCapture(e.pointerId); setDrag({ player: i, edits }) }} />
          ))}
          {moving === 'runs' && list.filter(x => !only || !list.some(y => y.place === only) || x.place === only).map(run => (
            <g key={run.place}>
              {([[run.start, run.c1], [run.end, run.c2]] as const).map(([a, b], i) => <line key={i} x1={at(a).x} y1={at(a).y} x2={at(b).x} y2={at(b).y} stroke={colorOf(run.place)} strokeWidth={0.5} strokeDasharray="2 2" />)}
              {RUN_POINTS.map(p => handle(run, p))}
            </g>
          ))}
        </svg>
      </div>
      <p className="hint" style={{ margin: 0 }}>{moving === 'players' ? t('選手の丸をドラッグして、受ける位置を直します。チームとローテーションごとにこのプロジェクトに保存します') : list.length ? t('塗りの丸は始点と終点、白い丸は曲がり方です。ドラッグして直すと、チームとローテーションごとにこのプロジェクトに保存します') : t('このローテーションには、矢印を出す攻撃（同じ場所から 2 本以上）がありません')}</p>
    </div>
  )
}
