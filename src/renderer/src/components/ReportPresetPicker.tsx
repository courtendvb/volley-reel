import { useState } from 'react'
import { defaultBlockWidth, type BlockType, type ReportTemplate } from '../../../shared/customReport'
import { REPORT_PRESETS, createReportPreset } from '../../../shared/reportPresets'
import { t } from '../../../shared/i18n'

export function ReportPresetPicker({ names, onCreate, onClose }: { names: Record<BlockType, string>; onCreate: (template: Omit<ReportTemplate, 'id'>) => void; onClose: () => void }) {
  const [picked, setPicked] = useState('opponent')
  const preset = REPORT_PRESETS.find(p => p.id === picked) ?? REPORT_PRESETS[0]
  return <section className="report-preset-picker" aria-label={t('用途別のひな形')}>
    <b>{t('用途別のひな形')}</b>
    <select autoFocus value={picked} aria-label={t('用途別のひな形')} onChange={e => setPicked(e.target.value)}>
      {REPORT_PRESETS.map(p => <option key={p.id} value={p.id}>{t(p.name)}</option>)}
    </select>
    <p className="small">{t(preset.description)}</p>
    <div className="small muted">{t('構成プレビュー（印刷時は自動で改ページします）')}</div>
    {preset.pages.map((parts, i) => <div className="page-map" key={i}>
      <div className="page-map-head">{t('{0} ページ目', String(i + 1))}</div>
      <div className="page-map-grid preset-map">
        {parts.map((b, k) => <span className="tile" key={k} style={{ gridColumn: `span ${b.width ?? defaultBlockWidth(b.type)}` }} title={b.title ? t(b.title) : names[b.type]}>{b.title ? t(b.title) : names[b.type]}</span>)}
        {!parts.length && <span className="small muted" style={{ gridColumn: 'span 4' }}>{t('白紙')}</span>}
      </div>
    </div>)}
    <div className="row">
      <button className="primary grow" onClick={() => onCreate(createReportPreset(preset, t))}>{t('このひな形で作成')}</button>
      <button onClick={onClose}>{t('キャンセル')}</button>
    </div>
  </section>
}
