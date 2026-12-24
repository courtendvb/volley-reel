import { useState } from 'react'
import type { CodePick } from '../../../shared/attackScout'
import { addChart, mergeCodes, moveChart, removeChart, splitChart, type CodeCharts } from '../../../shared/attackCodeCharts'
import { t } from '../../../shared/i18n'

// One player's charts on the attack sheet split by attack code: a chip each, in the sheet's order,
// dragged (or moved with its arrows) to another place, taken off with ×, or another code counted in
// with it; the player's other codes below, to add. onChange(null): back to the codes hit most.
export function AttackCodePicker({ name, pick, changed, onChange }: { name: string; pick: CodePick; changed: boolean; onChange: (list: CodeCharts | null) => void }) {
  const [dragged, setDragged] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<{ i: number; after: boolean } | null>(null)
  const list = pick.shown.map(x => x.codes)
  const drop = () => {
    if (dragged !== null && dropAt && dragged !== dropAt.i) {
      const at = dropAt.i + (dropAt.after ? 1 : 0)
      onChange(moveChart(list, dragged, at > dragged ? at - 1 : at))
    }
    setDragged(null); setDropAt(null)
  }
  return (
    <div className="code-pick">
      <span className="code-pick-name" title={name}>{name}</span>
      <ol aria-label={t('{0} の図（紙面の順）', name)}>
        {pick.shown.map((x, i) => (
          <li key={x.codes.join('+')} draggable
            className={`compare-chip${dragged === i ? ' dragging' : ''}${dropAt?.i === i ? (dropAt.after ? ' drop-after' : ' drop-before') : ''}`}
            onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; setDragged(i) }}
            onDragOver={e => { if (dragged === null) return; e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); setDropAt({ i, after: e.clientX > b.left + b.width / 2 }) }}
            onDrop={e => { e.preventDefault(); drop() }}
            onDragEnd={() => { setDragged(null); setDropAt(null) }}>
            <button disabled={i === 0} aria-label={t('{0} を前へ', x.label)} onClick={() => onChange(moveChart(list, i, i - 1))}>‹</button>
            <span className="compare-chip-label">{x.label} ({x.n})</span>
            <button disabled={i === list.length - 1} aria-label={t('{0} を後ろへ', x.label)} onClick={() => onChange(moveChart(list, i, i + 1))}>›</button>
            {x.codes.length > 1 && <button title={t('合算をやめて、コードごとの図に戻します')} onClick={() => onChange(splitChart(list, i))}>{t('分ける')}</button>}
            {pick.shown.length + pick.rest.length > 1 && <select value="" aria-label={t('{0} に合算するコード', x.label)} title={t('選んだコードを、この図に合わせて数えます')}
              onChange={e => { const other = [...pick.shown, ...pick.rest].find(o => o.codes[0] === e.target.value); if (other) onChange(mergeCodes(list, i, other.codes)) }}>
              <option value="">{t('＋合算')}</option>
              {[...pick.shown.filter(o => o !== x), ...pick.rest].map(o => <option key={o.codes[0]} value={o.codes[0]}>{o.label} ({o.n})</option>)}
            </select>}
            <button aria-label={t('{0} を外す', x.label)} onClick={() => onChange(removeChart(list, i))}>×</button>
          </li>
        ))}
      </ol>
      {(pick.rest.length > 0 || changed) && <div className="code-pick-rest">
        {pick.rest.map(x => <button key={x.codes[0]} className="chip" title={t('この選手の図に足します')} onClick={() => onChange(addChart(list, x.codes[0]))}>＋ {x.label} ({x.n})</button>)}
        {changed && <button className="link" title={t('打数の多い順の 4 つに戻します')} onClick={() => onChange(null)}>{t('既定に戻す')}</button>}
      </div>}
    </div>
  )
}
