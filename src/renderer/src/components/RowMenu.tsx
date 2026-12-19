import { useEffect, useRef, useState } from 'react'
import { t } from '../../../shared/i18n'
import { useAnchoredPop } from './anchoredPop'
import { RowIcon, type RowIconName } from './RowIcons'

// danger: the item that takes something away, red and set apart by a line at the foot of the list.
export type RowMenuItem = { label: string; note: string; icon: RowIconName; onClick: () => void; danger?: boolean }

// A row's less used actions behind one "…" button, so the row shows only what is done most (open the match).
// Each item keeps its longer note as the tooltip. It opens under the button, or over it near the window's foot.
export function RowMenu({ items, busy }: { items: RowMenuItem[]; busy: boolean }) {
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const pop = useAnchoredPop<HTMLSpanElement>(open, up ? 'above-right' : 'below-right', 4)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!pop.anchor.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc, true)
    menu.current?.querySelector('button')?.focus()
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true) }
  }, [open, pop.anchor])
  const toggle = () => {
    const r = pop.anchor.current?.getBoundingClientRect()
    setUp(!!r && r.bottom + 40 * items.length + 24 > window.innerHeight)
    setOpen(o => !o)
  }
  return (
    <span className="row-menu" ref={pop.anchor}>
      <button className={`small icon-only${open ? ' on' : ''}`} disabled={busy} onClick={toggle} aria-haspopup="menu" aria-expanded={open}
        aria-label={t('ほかの操作')} title={t('ほかの操作')}><RowIcon name="more" /></button>
      {open && (
        <div className="row-menu-pop" role="menu" ref={menu} style={pop.style}>
          {items.map(it => (
            <button key={it.label} role="menuitem" className={it.danger ? 'danger-item' : undefined} title={it.note}
              onClick={() => { setOpen(false); it.onClick() }}>
              <RowIcon name={it.icon} />{it.label}
            </button>
          ))}
        </div>
      )}
    </span>
  )
}
