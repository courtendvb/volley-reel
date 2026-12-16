import { useEffect, useMemo, useState } from 'react'
import { t } from '../shared/i18n'
import { HEAD_KIND_NAMES, HEAD_KINDS, PHOTO_SIZE_NAMES, PHOTO_SIZES, type HeadKind, type PhotoSize } from './HeadMark.tsx'
import { LABELS, SHAPES, useReceptionRows, useReceptionView, type ReceptionView } from './useReceptionSpots.ts'

// 表示タブ「レセプション位置の印」: how the three passers are marked on the video. Only where this computer
// can read a match, or already has.

const SHAPE_NAMES = { disc: '塗りの円', ring: '輪だけ', glow: '光', link: '線で結ぶ（間隔）', none: 'なし' } as const
const LABEL_NAMES = { number: '背番号', name: '名前', none: 'なし' } as const

export function ReceptionMarkSettings({ matchId }: { matchId: string }) {
  const [view, setView] = useReceptionView()
  const ids = useMemo(() => [matchId], [matchId])
  const { rows } = useReceptionRows(ids)
  const [detector, setDetector] = useState(false)
  useEffect(() => { void window.api.receptionAvailable().then(setDetector, () => {}) }, [])
  const read = !!rows[matchId]?.length
  if (!detector && !read) return null
  return (
    <>
      <p className="stage-sec-head" title={t('レセプションする3人を映像に示します。書き出しには入りません')}>{t('レセプション位置の印')} <span className="muted small">{t('（書き出しには入りません）')}</span></p>
      <div className="ann-row reception-mark-settings">
        <label className="check"><input type="checkbox" checked={view.marks} onChange={e => setView({ marks: e.target.checked })} /> {t('出す')}</label>
        <label className="check"><input type="checkbox" checked={view.follow} disabled={!view.marks} onChange={e => setView({ follow: e.target.checked })} /> {t('選手の動きを追う')}</label>
        <label>{t('床の印')}<select value={view.shape} disabled={!view.marks} onChange={e => setView({ shape: e.target.value as ReceptionView['shape'] })}>{SHAPES.map(v => <option key={v} value={v}>{t(SHAPE_NAMES[v])}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={view.head} disabled={!view.marks} onChange={e => setView({ head: e.target.checked })} /> {t('頭の上の印')}</label>
        {view.head && <label>{t('頭の上の印の種類')}<select value={view.headKind} disabled={!view.marks} onChange={e => setView({ headKind: e.target.value as HeadKind })}>{HEAD_KINDS.map(v => <option key={v} value={v}>{t(HEAD_KIND_NAMES[v])}</option>)}</select></label>}
        {view.head && view.headKind === 'photo' && <label>{t('写真の大きさ')}<select value={view.photoSize} disabled={!view.marks} onChange={e => setView({ photoSize: e.target.value as PhotoSize })}>{PHOTO_SIZES.map(v => <option key={v} value={v}>{t(PHOTO_SIZE_NAMES[v])}</option>)}</select></label>}
        <label>{t('ラベル')}<select value={view.label} disabled={!view.marks} onChange={e => setView({ label: e.target.value as ReceptionView['label'] })}>{LABELS.map(v => <option key={v} value={v}>{t(LABEL_NAMES[v])}</option>)}</select></label>
        {!read && <span className="muted small">{t('映像の読み取りが進むと出ます（コートを合わせると自動で始まります）')}</span>}
      </div>
    </>
  )
}
