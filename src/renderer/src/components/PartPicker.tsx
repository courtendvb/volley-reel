// 表示タブ: while it is open, what is shown on the video can be clicked to open its settings. The name of the one
// under the pointer is said beside it. A landing point and the heatmap keep their own clicks (App's courtClick).
import { useEffect, useRef, useState } from 'react'
import type { Pt } from '../../../shared/court'
import type { Box } from '../../../shared/overlayDraw'
import { t } from '../../../shared/i18n'
import { boxAt, type PartHits } from '../partHits'
import { playback } from '../playback'

interface Props {
  hits: { current: PartHits }
  on: boolean
  selected: string | null
  names: (id: string) => string | undefined
  onPick: (id: string) => void
}
interface Over { id: string; x: number; y: number; box?: Box }

// Whether a canvas of its own (レセプション範囲, セットの軌道) has something drawn at the point.
function drawnOn(view: Element, sel: string, at: Pt): boolean {
  const c = view.querySelector<HTMLCanvasElement>(sel)
  try { return !!c && c.width > 0 && c.getContext('2d')!.getImageData(Math.floor(at.x * (c.width - 1)), Math.floor(at.y * (c.height - 1)), 1, 1).data[3] > 20 } catch { return false }
}

export function PartPicker({ hits, on, selected, names, onPick }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState<Over | null>(null)
  const live = useRef({ on, onPick })
  live.current = { on, onPick }
  useEffect(() => {
    // Over the zooming part, so that a click is seen here before the court's own.
    const view = root.current?.closest<HTMLElement>('.video-box')
    if (!view) return
    const find = (e: MouseEvent): Over | null => {
      if (!live.current.on || (e.target as Element).closest('.shot-pick, button, input, .pick')) return null
      const inside = (sel: string): Pt | null => {
        const r = view.querySelector(sel)?.getBoundingClientRect()
        return r && r.width ? { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } : null
      }
      const v = view.getBoundingClientRect(), x = e.clientX - v.left, y = e.clientY - v.top
      const screen = inside('[data-testid=overlay-canvas]'), box = screen && boxAt(hits.current.boxes, screen)
      if (box) return { id: box.part!, x, y, box }
      const floor = inside('[data-testid=court-canvas]') ?? inside('video')
      if (!floor) return null
      const id = hits.current.court?.(floor) ?? (drawnOn(view, '[data-testid=reception-canvas]', floor) ? 'reception' : drawnOn(view, '.ball-layer', floor) ? 'setBall' : null)
      return id ? { id, x, y } : null
    }
    const click = (e: MouseEvent) => {
      const o = find(e)
      if (!o || o.id === 'landings' || o.id === 'heat') return
      e.stopPropagation(); e.preventDefault()
      live.current.onPick(o.id)
    }
    let last = 0
    const move = (e: MouseEvent) => {
      if (e.timeStamp - last < 60) return
      last = e.timeStamp
      const o = e.buttons || !playback.current.paused ? null : find(e)
      view.classList.toggle('on-part', !!o)
      setOver(p => (!o && !p ? p : o))
    }
    const leave = () => { view.classList.remove('on-part'); setOver(null) }
    view.addEventListener('click', click, true)
    view.addEventListener('mousemove', move)
    view.addEventListener('mouseleave', leave)
    return () => { leave(); view.removeEventListener('click', click, true); view.removeEventListener('mousemove', move); view.removeEventListener('mouseleave', leave) }
  }, [hits])
  useEffect(() => { if (!on) { root.current?.closest('.video-box')?.classList.remove('on-part'); setOver(null) } }, [on])

  // The chosen part's box is read once the parts have been drawn again.
  const [chosen, setChosen] = useState<Box | null>(null)
  useEffect(() => {
    if (!on || !selected) { setChosen(null); return }
    const read = () => setChosen(p => { const b = hits.current.boxes.find(b => b.part === selected) ?? null; return b && p && b.x === p.x && b.y === p.y && b.w === p.w && b.h === p.h ? p : b })
    read()
    const id = setInterval(read, 200)
    return () => clearInterval(id)
  }, [on, selected, hits])
  const outline = (b: Box, cls: string) => <div className={`part-box ${cls}`} style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }} />
  const name = over && names(over.id)
  return (
    <div ref={root} className="part-picker" aria-hidden="true">
      {on && chosen && outline(chosen, 'sel')}
      {on && over?.box && over.box.part !== selected && outline(over.box, '')}
      {on && name && <span className="part-name" style={{ left: over.x, top: over.y }}>{over.id === 'landings' ? t('押すとそのプレーへ') : over.id === 'heat' ? t('押すと近い5本') : name}</span>}
    </div>
  )
}
