import { useEffect, useState } from 'react'
import { t } from '../shared/i18n'
import { LABELS, SHAPES, useBlockView, type BlockView } from './useBlockSpots.ts'

// 表示タブ「ブロック位置の印」: how the three at the net are marked on the video. Only where this computer
// can read a match.

const SHAPE_NAMES = { disc: '塗りの円', ring: '輪だけ', link: '線で結ぶ（間隔）', none: 'なし' } as const
const LABEL_NAMES = { number: '背番号', name: '名前', none: 'なし' } as const

export function BlockMarkSettings() {
  const [view, setView] = useBlockView()
  const [detector, setDetector] = useState(false)
  useEffect(() => { void window.api.blockSpotsAvailable().then(setDetector, () => {}) }, [])
  if (!detector) return null
  return (
    <>
      <p className="stage-sec-head" title={t('ブロックする前衛の3人を映像に示します。書き出しには入りません')}>{t('ブロック位置の印')} <span className="muted small">{t('（書き出しには入りません）')}</span></p>
      <div className="ann-row reception-mark-settings">
        <label className="check"><input type="checkbox" checked={view.marks} onChange={e => setView({ marks: e.target.checked })} /> {t('出す')}</label>
        <label>{t('床の印')}<select value={view.shape} disabled={!view.marks} onChange={e => setView({ shape: e.target.value as BlockView['shape'] })}>{SHAPES.map(v => <option key={v} value={v}>{t(SHAPE_NAMES[v])}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={view.head} disabled={!view.marks} onChange={e => setView({ head: e.target.checked })} /> {t('頭の上の印')}</label>
        <label>{t('ラベル')}<select value={view.label} disabled={!view.marks} onChange={e => setView({ label: e.target.value as BlockView['label'] })}>{LABELS.map(v => <option key={v} value={v}>{t(LABEL_NAMES[v])}</option>)}</select></label>
      </div>
    </>
  )
}
