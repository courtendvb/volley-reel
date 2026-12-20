// The court grid's on/off, 濃さ and 範囲, first on the 表示 tab: the grid's on/off and range are the video's,
// its 濃さ the project's. Its colour and line width are behind ⚙ in コートの準備, with the corners.
import type { GridStyle } from '../../../shared/court'
import { t } from '../../../shared/i18n'

export function GridQuick({ style: s, onStyle }: { style: GridStyle; onStyle: (s: GridStyle) => void }) {
  return (
    <span className="grid-quick">
      <label className="check" title={t('動画のコートにグリッドを重ねる（書き出しも同じ）。色・太さは「コートの準備」の ⚙')}>
        <input type="checkbox" checked={s.grid} onChange={e => onStyle({ ...s, grid: e.target.checked })} /> {t('グリッド')}
      </label>
      <input type="range" min={0.1} max={1} step={0.05} value={s.opacity} disabled={!s.grid} aria-label={t('グリッドの濃さ')}
        title={t('グリッドの濃さ（プロジェクトのどの動画でも同じ）')} onChange={e => onStyle({ ...s, opacity: +e.target.value })} />
      <span className="grid-quick-pct">{Math.round(s.opacity * 100)}%</span>
      {s.grid && (
        <select aria-label={t('グリッドを出す範囲')} title={t('グリッドを出す範囲。上半分は奥側（画面の上）、下半分は手前側（画面の下）だけ')} value={s.gridSide ?? ''}
          onChange={e => { const { gridSide: _g, ...rest } = s; onStyle(e.target.value ? { ...rest, gridSide: e.target.value as 'top' | 'bottom' } : rest) }}>
          <option value="">{t('コート全体')}</option><option value="top">{t('上半分')}</option><option value="bottom">{t('下半分')}</option>
        </select>
      )}
    </span>
  )
}
