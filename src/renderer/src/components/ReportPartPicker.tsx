import { useState } from 'react'
import { defaultBlockWidth, type BlockType, type PartGroup } from '../../../shared/customReport'
import { searchReportParts } from '../../../shared/reportPresets'
import { t } from '../../../shared/i18n'

export function ReportPartPicker({ names, groups, onPick, onClose }: { names: Record<BlockType, string>; groups: Record<PartGroup, string>; onPick: (type: BlockType) => void; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const found = searchReportParts(query, names, groups), count = found.reduce((n, g) => n + g.types.length, 0)
  return <div className="report-part-picker" onKeyDown={e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() }
    if (e.key === 'Enter' && (e.target as Element).tagName === 'INPUT' && count === 1) { e.preventDefault(); onPick(found[0].types[0]) }
  }}>
    <div className="row">
      <input className="grow" autoFocus type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label={t('部品を検索')} placeholder={t('部品を検索')} />
      <button onClick={onClose}>{t('閉じる')}</button>
    </div>
    <div className="report-part-results" aria-label={t('部品の一覧')}>
      {found.map(g => <section key={g.id} aria-label={groups[g.id]}>
        <div className="small muted">{groups[g.id]}</div>
        {g.types.map(type => <button type="button" key={type} className="part-choice" onClick={() => onPick(type)}>
          <span>{names[type]}</span><span className="part-width" aria-label={t('幅 {0}/4', String(defaultBlockWidth(type)))}>
            {[1, 2, 3, 4].map(i => <i key={i} className={i <= defaultBlockWidth(type) ? 'filled' : ''} />)}
          </span>
        </button>)}
      </section>)}
      {!count && <p className="small muted" role="status">{t('該当する部品がありません')}</p>}
    </div>
  </div>
}
