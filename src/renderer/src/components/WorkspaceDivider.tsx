import { useRef } from 'react'
import { t } from '../../../shared/i18n'
import type { WorkspaceSide } from '../app/useWorkspaceLayout'

type Props = { side: WorkspaceSide; width: number; min: number; max: number; onResize: (width: number) => void; onReset: () => void }
export function WorkspaceDivider({ side, width, min, max, onResize, onReset }: Props) {
  const drag = useRef<{ x: number; width: number } | null>(null)
  const label = side === 'left' ? t('左の欄の幅を調整') : t('右の欄の幅を調整')
  const resize = (value: number) => onResize(Math.max(min, Math.min(max, value)))
  const sign = side === 'left' ? 1 : -1
  return <div className={`workspace-divider ${side}`} role="separator" aria-orientation="vertical" tabIndex={0}
    aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={width}
    title={`${label} · ${t('ダブルクリックで元の幅に戻す')}`}
    onDoubleClick={onReset}
    onPointerDown={e => {
      if (e.button !== 0) return
      drag.current = { x: e.clientX, width }
      e.currentTarget.setPointerCapture(e.pointerId)
      e.preventDefault()
    }}
    onPointerMove={e => { if (drag.current) resize(drag.current.width + sign * (e.clientX - drag.current.x)) }}
    onLostPointerCapture={() => { drag.current = null }}
    onKeyDown={e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') resize(width + sign * (e.key === 'ArrowRight' ? 16 : -16))
      else if (e.key === 'Home') resize(min)
      else if (e.key === 'End') resize(max)
      else return
      e.preventDefault(); e.stopPropagation()
    }} />
}
