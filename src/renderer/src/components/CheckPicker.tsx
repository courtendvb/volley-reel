// A drop-down of check boxes: nothing ticked means all of them. Its list is placed on the window, so
// the scrolling sidebar doesn't cut it off. It closes with its 閉じる button, Esc, or a click anywhere
// outside it, and stays inside the window: below the button, or above it when there is more room there.
// It follows the button when the column moves (ticking a player can add the saved-filter row above it).
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { t } from '../../../shared/i18n'
import { Chevron } from './UiIcon'

// side: the target team's or an opponent's, shown apart by a heading and a colour.
export interface PickerOption { key: string; label: string; side?: 'our' | 'opp' }

interface Props {
  label: string // for screen readers
  all: string // the first row, and the button when nothing is ticked
  options: PickerOption[]
  groups?: Record<NonNullable<PickerOption['side']>, string> // the name of each side, when the options have one
  selected: string[]
  onChange: (keys: string[]) => void
  className?: string
}

const GAP = 2, MARGIN = 8, MAX_SHARE = 0.5 // the list's room: at most half the window's height

// Where the list goes for a button at `r` in a window `h` high: below it, or above it when the
// room below is short and there is more above. Its height is held to the room it has.
export function pickerPlace(r: { left: number; top: number; bottom: number; width: number }, h: number): CSSProperties {
  const below = h - r.bottom - GAP - MARGIN, above = r.top - GAP - MARGIN
  const up = below < 200 && above > below
  const room = Math.max(120, Math.min(h * MAX_SHARE, up ? above : below))
  return { left: r.left, width: Math.max(r.width, 260), maxHeight: room, ...(up ? { bottom: h - r.top + GAP } : { top: r.bottom + GAP }) }
}

export function CheckPicker({ label, all, options, groups, selected, onChange, className }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<CSSProperties | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const place = () => pickerPlace(button.current!.getBoundingClientRect(), window.innerHeight)
  const open = () => setAt(place())
  // After every render while open (the column may have moved): put the list back by the button.
  useLayoutEffect(() => {
    if (!at || !button.current) return
    const next = place()
    if (JSON.stringify(next) !== JSON.stringify(at)) setAt(next)
  })
  const close = () => { setAt(null); button.current?.focus() }
  // Esc closes it; so does a change of the window's size, which would leave it out of place.
  useEffect(() => {
    if (!at) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    const onResize = () => setAt(null)
    const onScroll = (e: Event) => { if (!(e.target instanceof Node && listRef.current?.contains(e.target)) && button.current) setAt(place()) } // the column scrolled: follow the button
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', onResize); window.removeEventListener('scroll', onScroll, true) }
  }, [at])
  const one = selected.length === 1 ? options.find(o => o.key === selected[0]) : undefined
  // Several picked from both sides: how many of each, so the button says it without opening.
  const picked = (['our', 'opp'] as const).map(side => ({ side, n: options.filter(o => o.side === side && selected.includes(o.key)).length })).filter(x => x.n)
  const shown = selected.length === 1 ? one?.label ?? all
    : selected.length ? t('{0} 件を選択中', selected.length) : all
  const tag = (side: NonNullable<PickerOption['side']>, text: string) => <span key={side} className={`side-tag ${side}`}>{text}</span>
  return (
    <>
      <button ref={button} type="button" className={`check-picker${className ? ` ${className}` : ''}`} aria-label={label} aria-haspopup="listbox" aria-expanded={!!at}
        title={selected.length > 1 ? options.filter(o => selected.includes(o.key)).map(o => o.label).join('\n') : undefined}
        onClick={() => (at ? close() : open())}>
        {groups && picked.map(x => tag(x.side, selected.length === 1 ? groups[x.side] : `${groups[x.side]} ${x.n}`))}
        <span className="check-picker-text">{shown}</span><Chevron /></button>
      {at && (
        <>
          <div className="menu-backdrop" onClick={close} />
          <div ref={listRef} className="check-picker-list" role="listbox" aria-multiselectable aria-label={label} style={at}>
            <div className="check-picker-items">
              <label className="check"><input type="checkbox" checked={!selected.length} onChange={() => onChange([])} /> {all}</label>
              {options.map((o, i) => (
                <Fragment key={o.key}>
                  {groups && o.side && o.side !== options[i - 1]?.side && <div className={`check-picker-group ${o.side}`} role="presentation">{groups[o.side]}</div>}
                  <label className={`check${groups && o.side ? ` side ${o.side}` : ''}`}>
                    <input type="checkbox" checked={selected.includes(o.key)}
                      onChange={e => onChange(e.target.checked ? [...selected, o.key] : selected.filter(k => k !== o.key))} /> {o.label}</label>
                </Fragment>
              ))}
            </div>
            <div className="check-picker-foot">
              <span className="muted">{selected.length ? t('{0} 件を選択中', selected.length) : all}</span>
              <button type="button" className="primary" onClick={close}>{t('閉じる')}</button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
