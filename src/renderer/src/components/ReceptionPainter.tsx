import { useRef, useState } from 'react'
import { DEFAULT_RECEPTION, EMPTY_RECEPTION, RECEPTION_CELLS, RECEPTION_COLORS, RECEPTION_GRADES, RECEPTION_OPACITY_MIN, paintReception, type ReceptionGrade } from '../../../shared/reception'
import { receptionAreas, receptionOpacity, setReceptionAreas, setReceptionOpacity } from '../keys'
import { t } from '../../../shared/i18n'

const CELL = 18
const W = CELL * RECEPTION_CELLS

// The team's reception areas, painted on its half as ゾーンを塗る is: pick a grade, click or drag.
// Kept at once, on this computer.
export function ReceptionPainter() {
  const [areas, setAreas] = useState(receptionAreas)
  const [grade, setGrade] = useState<ReceptionGrade | '.'>('#')
  const [opacity, setOpacity] = useState(receptionOpacity)
  const latest = useRef(areas)
  const painting = useRef(false)
  const keep = (next: string) => { latest.current = next; setAreas(next); setReceptionAreas(next) }
  const paint = (i: number) => keep(paintReception(latest.current, i, grade))

  return (
    <>
      <div className="filter-row">
        <div className="segmented" role="radiogroup" aria-label={t('塗る評価')}>
          {RECEPTION_GRADES.map(g => (
            <button key={g} role="radio" aria-checked={grade === g} className={grade === g ? 'on' : ''} onClick={() => setGrade(g)}>
              <span className="reception-swatch" style={{ background: RECEPTION_COLORS[g] }} /> {g}</button>
          ))}
          <button role="radio" aria-checked={grade === '.'} className={grade === '.' ? 'on' : ''} onClick={() => setGrade('.')}>{t('消しゴム')}</button>
        </div>
        <button onClick={() => keep(DEFAULT_RECEPTION)}>{t('標準の # に戻す')}</button>
        <button onClick={() => keep(EMPTY_RECEPTION)}>{t('すべて消す')}</button>
      </div>
      <label className="check">{t('濃さ')}
        <input type="range" aria-label={t('レセプション範囲の濃さ')} min={RECEPTION_OPACITY_MIN} max={1} step={0.05} value={opacity}
          onChange={e => { const n = +e.target.value; setOpacity(n); setReceptionOpacity(n) }} /> {Math.round(opacity * 100)}%</label>
      <span className="muted small">{t('ネット')}</span>
      <svg width={W + 2} height={W + 2} viewBox={`-1 -1 ${W + 2} ${W + 2}`} className="zone-court" role="grid" aria-label={t('レセプションの定義')}
        onPointerUp={() => { painting.current = false }} onPointerLeave={() => { painting.current = false }}>
        <rect x={0} y={0} width={W} height={W} className="zc-floor" />
        {[...areas].map((g, i) => (
          <rect key={i} x={(i % RECEPTION_CELLS) * CELL} y={Math.floor(i / RECEPTION_CELLS) * CELL} width={CELL} height={CELL}
            fill={g === '.' ? 'transparent' : RECEPTION_COLORS[g as ReceptionGrade]} fillOpacity={0.75} stroke="rgba(148,163,184,0.25)"
            onPointerDown={e => { e.preventDefault(); painting.current = true; paint(i) }}
            onPointerEnter={() => { if (painting.current) paint(i) }} />
        ))}
        {[1, 2].map(i => <line key={`v${i}`} x1={i * W / 3} y1={0} x2={i * W / 3} y2={W} className="zc-zone" pointerEvents="none" />)}
        {[1, 2].map(i => <line key={`h${i}`} x1={0} y1={i * W / 3} x2={W} y2={i * W / 3} className="zc-zone" pointerEvents="none" />)}
        <line x1={-1} y1={0} x2={W + 1} y2={0} className="zc-net" />
        {[[4, 3, 2], [7, 8, 9], [5, 6, 1]].map((row, r) => row.map((z, c) => (
          <text key={z} x={(c + 0.5) * W / 3} y={(r + 0.5) * W / 3} className="zc-num" pointerEvents="none">{z}</text>
        )))}
      </svg>
      <p className="hint">{t('自コートを後ろから見た向きで、上がネットです。1 マスは 50 cm。クリックかドラッグで塗ります。動画では縁を丸めて出します。「自動表示」のレセプション範囲か、描画ツールのボタンで床に出します（描画ツールで出した図形は、定義を変えたら出し直してください）。このパソコンのすべてのプロジェクトに使います（すぐ保存されます）。')}</p>
    </>
  )
}
