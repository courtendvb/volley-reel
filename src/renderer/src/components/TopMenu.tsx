import { useEffect, useRef, useState } from 'react'
import { TopIcon, type TopIconName } from './TopIcons'
import { Chevron } from './UiIcon'

// apart: a different kind of item from those above it, set off by a line
export type TopMenuItem = { label: string; note: string; icon: TopIconName; onClick: () => void; disabled?: boolean; apart?: boolean }

// A top-bar button that opens a short list, so features of one kind share one place in the bar.
// Each item shows its note under it: the hover text it had as its own button, which a menu would otherwise hide.
// Without a label the icon alone is the button, and the title its accessible name.
export function TopMenu({ label, icon, title, items }: { label?: string; icon: TopIconName; title?: string; items: TopMenuItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div className="top-menu" ref={ref}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu" title={title ?? label} aria-label={label ? undefined : title}
        className={`top-btn${open ? ' on' : ''}`}><TopIcon name={icon} />{label}<Chevron /></button>
      {open && (
        <div className="top-menu-pop" role="menu">
          {items.map(it => (
            <button key={it.label} role="menuitem" className={it.apart ? 'apart' : undefined} disabled={it.disabled} onClick={() => { setOpen(false); it.onClick() }}>
              <TopIcon name={it.icon} />
              <span className="top-menu-text">
                <span className="top-menu-label">{it.label}</span>
                <span className="top-menu-note">{it.note}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
