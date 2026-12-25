// A court drawing's zoom in percent: a slider for a rough size, and a number with up and down buttons for a fine one.
import { useState } from 'react'
import { ZOOM } from '../../../shared/customReport'
import { t } from '../../../shared/i18n'

// What a typed zoom stands for: whole and held in range; null: not a number.
export const zoomOf = (typed: string): number | null => {
  const n = typed.trim() === '' ? NaN : Number(typed)
  return Number.isFinite(n) ? Math.min(ZOOM.max, Math.max(ZOOM.min, Math.round(n))) : null
}

export function ZoomField({ value, onChange }: { value: number; onChange: (percent: number) => void }) {
  // While it is typed, the number may be out of range (the "1" of "120"): it is held in range when left.
  const [typed, setTyped] = useState<string | null>(null)
  const settle = () => {
    const n = typed === null ? null : zoomOf(typed)
    setTyped(null)
    if (n !== null && n !== value) onChange(n)
  }
  return (
    <div className="top zoom-field" role="group" aria-label={t('図の拡大率')}>
      <span>{t('図の拡大率')}</span>
      <input className="grow" type="range" min={ZOOM.min} max={ZOOM.max} step={1} value={value} aria-label={t('図の拡大率')}
        onChange={e => { setTyped(null); onChange(e.target.valueAsNumber) }} />
      <input type="number" min={ZOOM.min} max={ZOOM.max} step={1} value={typed ?? value} aria-label={`${t('図の拡大率')} (%)`}
        onChange={e => { const s = e.target.value; setTyped(s); if (s !== '' && zoomOf(s) === Number(s)) onChange(Number(s)) }}
        onBlur={settle} onKeyDown={e => { if (e.key === 'Enter') settle() }} />
      <span>%</span>
    </div>
  )
}
