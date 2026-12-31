import { useEffect, useState } from 'react'
import type { ExtraItem } from '../renderer/src/components/DisplayPanel'
import { t } from '../shared/i18n'
import { HEAD_KIND_NAMES, HEAD_KINDS, PHOTO_SIZE_NAMES, PHOTO_SIZES, type HeadKind, type PhotoSize } from './headPhoto.ts'
import { LABELS, SHAPES, useBlockView, type BlockView } from './useBlockSpots.ts'

// 表示タブ「ブロック位置の印」: how the three at the net are marked on the video. Only where this computer
// can read a match.

const SHAPE_NAMES = { disc: '塗りの円', ring: '輪だけ', link: '線で結ぶ（間隔）', none: 'なし' } as const
const LABEL_NAMES = { number: '背番号', name: '名前', none: 'なし' } as const

export function useBlockMarkItem(enabled: boolean): ExtraItem | null {
  const [view, setView] = useBlockView()
  const [detector, setDetector] = useState(false)
  useEffect(() => { if (enabled) void window.api.blockSpotsAvailable().then(setDetector, () => {}) }, [enabled])
  if (!enabled || !detector) return null
  return {
    id: 'blocks', label: t('ブロック位置の印'), title: t('ブロックする前衛の3人を映像に示します。書き出しにも同じ印が入ります'), on: view.marks, onToggle: marks => setView({ marks }),
    main: <label className="check">{t('床の印')}<select value={view.shape} onChange={e => setView({ shape: e.target.value as BlockView['shape'] })}>{SHAPES.map(v => <option key={v} value={v}>{t(SHAPE_NAMES[v])}</option>)}</select></label>,
    more: <>
      <label className="check" title={t('跳んだブロッカーがトスから動いた距離を矢印で、2人の間が1.4m以上空いたブロックをその間を光らせて示します。間隔は体の中心どうしで測ります')}><input type="checkbox" checked={view.play} onChange={e => setView({ play: e.target.checked })} /> {t('割れと移動')}</label>
      <label className="check"><input type="checkbox" checked={view.head} onChange={e => setView({ head: e.target.checked })} /> {t('頭の上の印')}</label>
      {view.head && <label className="check">{t('頭の上の印の種類')}<select value={view.headKind} onChange={e => setView({ headKind: e.target.value as HeadKind })}>{HEAD_KINDS.map(v => <option key={v} value={v}>{t(HEAD_KIND_NAMES[v])}</option>)}</select></label>}
      {view.head && view.headKind === 'photo' && <label className="check">{t('写真の大きさ')}<select value={view.photoSize} onChange={e => setView({ photoSize: e.target.value as PhotoSize })}>{PHOTO_SIZES.map(v => <option key={v} value={v}>{t(PHOTO_SIZE_NAMES[v])}</option>)}</select></label>}
      <label className="check">{t('ラベル')}<select value={view.label} onChange={e => setView({ label: e.target.value as BlockView['label'] })}>{LABELS.map(v => <option key={v} value={v}>{t(LABEL_NAMES[v])}</option>)}</select></label>
    </>,
  }
}
