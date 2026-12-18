// The report's drawing window: the video's drawing tools over a court (a court part) or over a figure or
// table of the sheet, kept when it is closed.
import { useEffect, useRef, useState } from 'react'
import { drawAnnotation, withGroups, type Annotation } from '../../../shared/annotation'
import { BOARD, boardObjects, courtLines, type Ink } from '../../../shared/reportBoard'
import { t } from '../../../shared/i18n'
import { AnnotationLayer, type AnnStyle, type Tool } from './AnnotationLayer'
import { AnnotationTools } from './AnnotationTools'

// The drawing as a picture, for the sheet and its PDF.
export function boardPicture(value: string | undefined, court: boolean): string {
  const c = document.createElement('canvas')
  c.width = BOARD.w; c.height = BOARD.h
  const g = c.getContext('2d')!
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height)
  for (const a of [...(court ? courtLines() : []), ...boardObjects(value)]) drawAnnotation(g, a, c.width, c.height)
  return c.toDataURL('image/png')
}

// What was written over a cell, as a clear picture in the cell's shape.
export function inkPicture(ink: Ink): string {
  const c = document.createElement('canvas')
  c.width = Math.round(ink.w * 3); c.height = Math.round(ink.h * 3)
  const g = c.getContext('2d')!
  for (const a of ink.list) drawAnnotation(g, a, c.width, c.height)
  return c.toDataURL('image/png')
}

// A cell of the sheet to write over: its size there, and a page that shows it alone.
export interface Under { key: string; w: number; h: number; page: string }

const WIDE = 720
// The drawing is kept short enough to stand under the tools in the window.
const tallest = () => Math.max(240, Math.min(520, window.innerHeight - 400))

export function BoardEditor({ initial, court, under: cell, onClose }: { initial: Annotation[]; court: boolean; under?: Under; onClose: (list: Annotation[]) => void }) {
  const [TALL] = useState(tallest)
  const k = cell ? Math.min(WIDE / cell.w, TALL / cell.h) : 1
  const SIZE = cell ? { w: cell.w * k, h: cell.h * k } : { w: Math.min(WIDE, (TALL * BOARD.w) / BOARD.h), h: Math.min((WIDE * BOARD.h) / BOARD.w, TALL) }
  const [list, setList] = useState(initial)
  const [tool, setTool] = useState<Tool>('select')
  // Line widths and text sizes go by the picture's height (720 of it): over a low table they are set larger,
  // so a line is as thick on screen as anywhere.
  const thick = 720 / SIZE.h
  const [style, setStyle] = useState<AnnStyle>(() => (cell ? { color: '#EF4444', width: Math.round(3.5 * thick), size: Math.round(18 * thick), textColor: '#DC2626' } : { color: '#EF4444', width: 6, size: 36, textColor: '#0F172A' }))
  const [selected, setSelected] = useState<string | null>(null)
  const [extra, setExtra] = useState<string[]>([])
  const [editPoints, setEditPoints] = useState(false)
  const past = useRef<{ list: Annotation[]; at: number }[]>([])
  const under = court ? courtLines() : []
  // A drag changes the list at every move: it is one step back.
  const change = (next: Annotation[]) => {
    const own = next.filter(a => !a.locked), last = past.current[past.current.length - 1]
    if (!last || Date.now() - last.at > 500) past.current.push({ list, at: Date.now() })
    else last.at = Date.now()
    setList(own)
  }
  const select = (id: string | null) => { setSelected(id); setExtra([]); if (!id) setEditPoints(false) }
  const done = () => onClose(list)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    // Keys stay here: the app's own shortcuts must not act on the video behind.
    <div className="modal-backdrop board-backdrop" onClick={e => e.stopPropagation()} onKeyDown={e => {
      e.stopPropagation()
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Escape') { if (selected) select(null); else done() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        const ids = withGroups(list, [selected, ...extra])
        change(list.filter(a => !ids.includes(a.id))); select(null)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const step = past.current.pop()
        if (step) { setList(step.list); select(null) }
        e.preventDefault()
      }
    }}>
      <div ref={box} tabIndex={-1} className="modal board-dialog" role="dialog" aria-label={cell ? t('書き込み') : t('コート図')}>
        <div className="row">
          <b className="grow">{cell ? t('書き込み') : t('コート図')}</b>
          <span className="muted small">{t('Delete で削除・Ctrl+Z で元に戻す')}</span>
          <button className="primary" onClick={done}>{t('完了')}</button>
        </div>
        <AnnotationTools
          tool={tool} onTool={setTool} style={style} onStyle={setStyle} cardMode noImages
          annotations={list} scopeOf={() => 'clip'} onScope={() => {}} canVideo={false} selectedId={selected}
          editPoints={editPoints} onEditPoints={setEditPoints} cropping={false} onCropping={() => {}} extraIds={extra}
          onSelect={select} onChange={change} onInsertImage={() => {}} clip={{ in: 0, out: 0 }} disabled={false}
        />
        <div className="board-stage" style={{ width: SIZE.w, height: SIZE.h }}>
          {cell && <iframe className="board-under" title="" sandbox="" srcDoc={cell.page} style={{ width: cell.w, height: cell.h, transform: `scale(${k})` }} />}
          <AnnotationLayer onMade={() => setTool('select')}
            size={SIZE} annotations={[...under, ...list]} clip={{ key: 'card', in: 0, out: 1e9 }} always
            editable tool={tool} style={style} selectedId={selected} extraIds={extra}
            onToggleExtra={id => setExtra(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]))}
            editPoints={editPoints} cropping={false} onSelect={select} onChange={change}
          />
        </div>
      </div>
    </div>
  )
}
