import { useEffect, useRef, type ReactNode } from 'react'
import { t } from '../../../shared/i18n'

// Keep the preview visible while changing settings. Escape first returns to the trigger.
export function useReportMenu() {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const away = (e: Event) => {
      const d = menu.current
      if (d?.open && !d.contains(e.target as Node)) d.open = false
    }
    const esc = (e: KeyboardEvent) => {
      const d = menu.current
      if (e.key !== 'Escape' || !d?.open) return
      e.stopPropagation()
      d.open = false
      d.querySelector('summary')?.focus()
    }
    // Pointer events inside the paper's iframe stay in its own document.
    const blur = () => {
      if (document.activeElement instanceof HTMLIFrameElement && menu.current) menu.current.open = false
    }
    window.addEventListener('blur', blur)
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    window.addEventListener('keydown', esc, true)
    return () => {
      window.removeEventListener('blur', blur)
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
      window.removeEventListener('keydown', esc, true)
    }
  }, [])
  return menu
}

export function ReportView({ zoom, levels, step, full, toggleFull }: {
  zoom: number; levels: readonly number[]; step: (delta: number) => void; full: boolean; toggleFull: () => void
}) {
  return <div className="report-view">
    <span className="report-zoom">
      <button onClick={() => step(-1)} disabled={zoom === levels[0]} aria-label={t('縮小')} title={t('縮小')}>−</button>
      <span>{Math.round(zoom * 100)}%</span>
      <button onClick={() => step(1)} disabled={zoom === levels[levels.length - 1]} aria-label={t('拡大')} title={t('拡大（画面の表示だけ。PDF は A4 のまま）')}>＋</button>
    </span>
    <button onClick={toggleFull} aria-pressed={full} title={full ? t('全画面をやめる（Esc）') : t('レポートを画面いっぱいに表示します（Esc で戻る）')}>{full ? t('全画面をやめる') : t('全画面')}</button>
  </div>
}

export function ReportHelp({ children }: { children: ReactNode }) {
  const menu = useReportMenu()
  return <details ref={menu} className="report-help">
    <summary>{t('ヘルプ')}</summary>
    {children}
  </details>
}
