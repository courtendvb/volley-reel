import { useEffect, useMemo, useState } from 'react'
import type { ExtraItem } from '../renderer/src/components/DisplayPanel'
import { t } from '../shared/i18n'
import { HEAD_KIND_NAMES, HEAD_KINDS, PHOTO_SIZE_NAMES, PHOTO_SIZES, type HeadKind, type PhotoSize } from './headPhoto.ts'
import { LABELS, SHAPES, useReceptionRows, useReceptionView, type ReceptionView } from './useReceptionSpots.ts'

// 表示タブ「レセプション位置の印」: how the three passers are marked on the video. Only where this computer
// can read a match, or already has.

const SHAPE_NAMES = { disc: '塗りの円', ring: '輪だけ', glow: '光', link: '線で結ぶ（間隔）', none: 'なし' } as const
const LABEL_NAMES = { number: '背番号', name: '名前', none: 'なし' } as const

export function useReceptionMarkItem(matchId: string, enabled: boolean): ExtraItem | null {
  const [view, setView] = useReceptionView()
  const ids = useMemo(() => (enabled ? [matchId] : []), [matchId, enabled])
  const { rows } = useReceptionRows(ids)
  const [detector, setDetector] = useState(false)
  useEffect(() => { if (enabled) void window.api.receptionAvailable().then(setDetector, () => {}) }, [enabled])
  const read = !!rows[matchId]?.length
  if (!enabled || (!detector && !read)) return null
  return {
    id: 'receivers', label: t('レセプション位置の印'), title: t('レセプションする3人を映像に示します。書き出しにも同じ印が入ります'), on: view.marks, onToggle: marks => setView({ marks }),
    ...(read ? {} : { note: t('映像の読み取りが進むと出ます（コートを合わせると自動で始まります）') }),
    main: <label className="check">{t('床の印')}<select value={view.shape} onChange={e => setView({ shape: e.target.value as ReceptionView['shape'] })}>{SHAPES.map(v => <option key={v} value={v}>{t(SHAPE_NAMES[v])}</option>)}</select></label>,
    more: <>
      <label className="check"><input type="checkbox" checked={view.follow} onChange={e => setView({ follow: e.target.checked })} /> {t('選手の動きを追う')}</label>
      <label className="check"><input type="checkbox" checked={view.head} onChange={e => setView({ head: e.target.checked })} /> {t('頭の上の印')}</label>
      {view.head && <label className="check">{t('頭の上の印の種類')}<select value={view.headKind} onChange={e => setView({ headKind: e.target.value as HeadKind })}>{HEAD_KINDS.map(v => <option key={v} value={v}>{t(HEAD_KIND_NAMES[v])}</option>)}</select></label>}
      {view.head && view.headKind === 'photo' && <label className="check">{t('写真の大きさ')}<select value={view.photoSize} onChange={e => setView({ photoSize: e.target.value as PhotoSize })}>{PHOTO_SIZES.map(v => <option key={v} value={v}>{t(PHOTO_SIZE_NAMES[v])}</option>)}</select></label>}
      <label className="check">{t('ラベル')}<select value={view.label} onChange={e => setView({ label: e.target.value as ReceptionView['label'] })}>{LABELS.map(v => <option key={v} value={v}>{t(LABEL_NAMES[v])}</option>)}</select></label>
    </>,
  }
}
