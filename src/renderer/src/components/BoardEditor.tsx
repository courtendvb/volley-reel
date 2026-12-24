import { keyName } from '../../../shared/keys'
// The report's drawing window: the video's drawing tools over a court (a court part) or over a figure or
// table of the sheet, kept when it is closed.
import { useEffect, useMemo, useRef, useState } from 'react'
import { drawAnnotation, pickedAs, reframe, translate, withGroups, zoomAbout, type Annotation } from '../../../shared/annotation'
import { PAN_MOST, frameOf, boardObjects, courtCorners, courtRoof, COURT_ANGLES, COURT_PAINTS, COURT_RANGES, COURT_TURNS, courtLines, type CourtAngle, type CourtPaint, type CourtRange, type CourtTurn, type CourtView, type Ink } from '../../../shared/reportBoard'
import { ZOOM } from '../../../shared/customReport'
import { angleNames, rangeNames, turnNames } from './CustomReportEditor'
import { onCourt, redoll, redollAll } from '../../../shared/courtDoll'
import { chartCamera, type ChartCourt } from '../../../shared/chartDoll'
import { freshIds, pasteCopies } from '../../../shared/annotation'
import { spotPlayers, spotsFrom, spotsObject, spotsOf, type SpotLook, type SpotSkill } from '../../../shared/courtSpots'
import { attackBook, playerSlots, slotPlays } from '../../../shared/attackScout'
import { playClicks } from '../../../shared/court'
import { EVERY_ATTACK } from '../../../shared/customReport'
import type { ParsedDVW, PlayerRole } from '../../../shared/types'
import { t } from '../../../shared/i18n'
import { AnnotationLayer, type AnnStyle, type Tool } from './AnnotationLayer'
import { AnnotationTools } from './AnnotationTools'
import { UiIcon } from './UiIcon'

// A court drawing is kept as drawn on the court at 100% in the middle of the picture: zoomed and moved,
// what was drawn grows, shrinks and moves with the court (the mannequins and landings are drawn again
// from where they are on it).
const own = (a: Annotation) => !(a.kind === 'polygon' && (a.doll || a.spots))
// (Kept as drawn on the report's 4:3 picture: on a taller or shorter one, reframed to be as big on the page.)
const toView = (list: Annotation[], v: CourtView) => { const [x, y] = v.pan ?? [0, 0], k = frameOf(v.tall).k; return list.map(a => (own(a) ? translate(reframe(zoomAbout(a, v.zoom ?? 1), k), x, y) : a)) }
const fromView = (list: Annotation[], v: CourtView) => { const [x, y] = v.pan ?? [0, 0], k = frameOf(v.tall).k; return list.map(a => (own(a) ? zoomAbout(reframe(translate(a, -x, -y), 1 / k), 1 / (v.zoom ?? 1)) : a)) }
const framed = (list: Annotation[], k: number) => (k === 1 ? list : list.map(a => reframe(a, k))) // drawn on nothing
const shown = (list: Annotation[], court: CourtView) => redollAll(toView(list, court), court)
const paintNames = (): Record<CourtPaint, string> => ({ wood: t('床: 木目'), gray: t('床: グレー'), blue: t('床: ブルー'), orange: t('床: オレンジ') })
const clampPan = (p: number) => Math.max(-PAN_MOST, Math.min(PAN_MOST, p))

// The drawing as a picture, for the sheet and its PDF; tall: its height over its width (CourtView.tall).
export function boardPicture(value: string | undefined, court: CourtView | null, tall?: number): string {
  const c = document.createElement('canvas'), frame = frameOf(court?.tall ?? tall)
  c.width = Math.round(frame.w); c.height = frame.h
  const g = c.getContext('2d')!
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height)
  for (const a of court ? onCourt(courtLines(court), shown(boardObjects(value), court), court) : framed(boardObjects(value), frame.k)) drawAnnotation(g, a, c.width, c.height)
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

// A cell of the sheet to write over: its size there, and a page that shows it alone; court: an attack or
// serve chart's court in it, for mannequins to stand on.
export interface Under { key: string; w: number; h: number; page: string; court?: ChartCourt }

const WIDE = 720
// What was copied with Ctrl+C: kept while the app is open, so it can be pasted into another court drawing too.
let copied: Annotation[] = []
// The drawing is kept short enough to stand under the tools in the window; widened, it takes what the window has.
const tallest = (wide: boolean) => (wide ? Math.max(300, window.innerHeight - 300) : Math.max(240, Math.min(520, window.innerHeight - 400)))
const widest = (wide: boolean) => (wide ? Math.max(WIDE, window.innerWidth * 0.94 - 48) : WIDE)

// The court can be seen another way while it is drawn on (view: what it is closed with): the mannequins
// stand where they stood on the court, and at another zoom everything grows or shrinks with it; seen from
// elsewhere, the other drawings stay where they are on the picture.
// dvws: the matches a player's landings can be drawn from (a court only).
export function BoardEditor({ initial, court: first, under: cell, dvws, roles, codeNames, tall, onClose }: { initial: Annotation[]; court: CourtView | null; under?: Under; dvws?: ParsedDVW[]; roles?: Record<string, PlayerRole>; codeNames?: Record<string, string>; tall?: number; onClose: (list: Annotation[], view: CourtView | null) => void }) {
  const [wide, setWide] = useState(false)
  const TALL = tallest(wide), WIDEST = widest(wide)
  const k = cell ? Math.min(WIDEST / cell.w, TALL / cell.h) : 1
  const frame = frameOf(first?.tall ?? tall), plainK = cell || first ? 1 : frame.k
  const SIZE = cell ? { w: cell.w * k, h: cell.h * k } : { w: Math.min(WIDEST, (TALL * frame.w) / frame.h), h: Math.min((WIDEST * frame.h) / frame.w, TALL) }
  const [court, setCourt] = useState(first)
  const [list, setList] = useState(() => (first ? shown(initial, first) : framed(initial, plainK))) // mannequins stand where they were, seen this way
  const corners = court ? courtCorners(court) : null // the court's floor, for the shapes laid on it
  // Where mannequins stand: the court drawing's court, or the court of the chart written over.
  const stage = useMemo(() => court ?? (cell?.court ? chartCamera(cell.court, cell.w, cell.h) : null), [court, cell])
  // Each change of view from the one the list is drawn for now (a drag moves it many times before a render).
  const seen = useRef(first)
  const see = (v: CourtView) => { const was = seen.current; seen.current = v; setCourt(v); setList(l => (was ? redollAll(toView(fromView(l, was), v), v) : l)) }
  // Moving the court on the picture: dragged with 手のひら on, or with Space held.
  const [hand, setHand] = useState(false)
  const [space, setSpace] = useState(false)
  const grab = useRef<{ x: number; y: number; pan: [number, number] } | null>(null)
  const [tool, setTool] = useState<Tool>('select')
  // Line widths and text sizes go by the picture's height (720 of it): over a low table they are set larger,
  // so a line is as thick on screen as anywhere.
  const thick = 720 / SIZE.h
  const [style, setStyle] = useState<AnnStyle>(() => (cell ? { color: '#EF4444', width: Math.round(3.5 * thick), size: Math.round(18 * thick), textColor: '#DC2626' } : { color: '#EF4444', width: 6, size: 36, textColor: '#0F172A' }))
  const [selected, setSelected] = useState<string | null>(null)
  const [extra, setExtra] = useState<string[]>([])
  const [editPoints, setEditPoints] = useState(false)
  const past = useRef<{ list: Annotation[]; at: number }[]>([])
  const under = court ? courtLines(court) : []
  // A drag changes the list at every move: it is one step back.
  const change = (next: Annotation[]) => {
    const own = next.filter(a => !a.locked), last = past.current[past.current.length - 1]
    if (!last || Date.now() - last.at > 500) past.current.push({ list, at: Date.now() })
    else last.at = Date.now()
    setList(stage ? own.map(a => redoll(a, stage)) : own) // a mannequin moved is stood on the floor where it was let go
  }
  // Copies a step aside from what they were copied from (a mannequin stood on the floor where it lands), picked.
  const paste = (from: Annotation[]) => {
    if (!from.length) return
    const copies = pasteCopies(freshIds(from), list)
    change([...list, ...copies]); const head = pickedAs(copies, copies[0].id); setSelected(head); setExtra(copies.map(a => a.id).filter(id => id !== head))
  }
  const picked = () => { const ids = selected ? withGroups(list, [selected, ...extra]) : []; return list.filter(a => ids.includes(a.id)) }
  const select = (id: string | null) => { setSelected(id); setExtra([]); if (!id) setEditPoints(false) }
  const done = () => onClose(court ? fromView(list, court) : framed(list, 1 / plainK), court)
  // A player's serves or attacks, where they landed: on the floor, under the lines and everything drawn, and picked.
  const [spotSkill, setSpotSkill] = useState<SpotSkill>('A')
  const [asked, setLook] = useState<SpotLook>('heat')
  const look = spotSkill === 'S' && asked === 'lines' ? 'dots' : asked // a serve's way is not drawn
  const [who, setWho] = useState('')
  const players = useMemo(() => (dvws && court ? spotPlayers(dvws, spotSkill) : []), [dvws, spotSkill, !!court]) // eslint-disable-line react-hooks/exhaustive-deps
  const teams = [...new Set(players.map(p => p.team))]
  // An attacker's attacks of one kind, as the attack part's charts split them (by the pass, by who blocks,
  // by combination...): only the kinds with landings of theirs, with how many.
  const [slot, setSlot] = useState(EVERY_ATTACK)
  const team = spotSkill === 'A' ? players.find(p => p.key === who)?.team ?? '' : ''
  const book = useMemo(() => (dvws && team ? attackBook(dvws, team, roles, codeNames) : null), [dvws, team, roles, codeNames])
  const kinds = useMemo(() => (book ? playerSlots(book, who).map(k => ({ ...k, n: slotPlays(book, who, k.slot)!.plays.filter(p => playClicks(p).end).length })).filter(k => k.n > 0) : []), [book, who])
  const kind = kinds.some(k => k.slot === slot) ? slot : EVERY_ATTACK
  const putSpots = () => {
    if (!dvws || !court || !corners || !players.some(p => p.key === who)) return
    const plays = book && kind !== EVERY_ATTACK ? slotPlays(book, who, kind)?.plays ?? [] : null
    const a = spotsObject(crypto.randomUUID(), corners, plays ? spotsFrom(plays, look) : spotsOf(dvws, who, spotSkill, look), courtRoof(court))
    change([...list, a]); setTool('select'); select(a.id) // on the floor over those put before (onCourt keeps it under the lines)
  }
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    // Keys stay here: the app's own shortcuts must not act on the video behind.
    <div className="modal-backdrop board-backdrop" onClick={e => e.stopPropagation()} onKeyUp={e => { if (e.key === ' ') setSpace(false) }} onKeyDown={e => {
      e.stopPropagation()
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === ' ' && court) { setSpace(true); e.preventDefault(); return }
      if (e.key === 'Escape') { if (selected) select(null); else done() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        const ids = withGroups(list, [selected, ...extra])
        change(list.filter(a => !ids.includes(a.id))); select(null)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        copied = picked()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        paste(copied); e.preventDefault()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        paste(picked()); e.preventDefault()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const step = past.current.pop()
        if (step) { setList(step.list); select(null) }
        e.preventDefault()
      }
    }}>
      <div ref={box} tabIndex={-1} className="modal board-dialog report-board" role="dialog" aria-label={cell ? t('書き込み') : t('コート図')}>
        <div className="row">
          <b className="grow">{cell ? t('書き込み') : t('コート図')}</b>
          <span className="muted small">{keyName(t('Delete で削除・Ctrl+Z で元に戻す・Ctrl+D で複製'))}</span>
          <button className={wide ? 'on' : ''} aria-pressed={wide} onClick={() => setWide(w => !w)} title={t('描く場所を窓いっぱいに広げる')}>{wide ? t('元の大きさ') : t('広げる')}</button>
          <button className="primary" onClick={done}>{t('完了')}</button>
        </div>
        {court && <div className="row board-view">
          <select value={court.range} aria-label={t('コートの範囲')} onChange={e => see({ ...court, range: e.target.value as CourtRange })}>
            {COURT_RANGES.map(r => <option key={r} value={r}>{rangeNames()[r]}</option>)}
          </select>
          <select value={court.turn ?? 'front'} aria-label={t('コートを見る方向')} onChange={e => see({ ...court, turn: e.target.value as CourtTurn })}>
            {COURT_TURNS.map(x => <option key={x} value={x}>{turnNames()[x]}</option>)}
          </select>
          <select value={court.angle} aria-label={t('コートの角度')} onChange={e => see({ ...court, angle: e.target.value as CourtAngle })}>
            {COURT_ANGLES.map(a => <option key={a} value={a}>{angleNames()[a]}</option>)}
          </select>
          <label className="top">{t('図の拡大率')}
            <input type="range" min={ZOOM.min} max={ZOOM.max} step={5} value={Math.round((court.zoom ?? 1) * 100)} onChange={e => see({ ...court, zoom: e.target.valueAsNumber / 100 })} />
            <span>{Math.round((court.zoom ?? 1) * 100)}%</span>
          </label>
          <select value={court.paint ?? ''} aria-label={t('床の塗り')} onChange={e => see({ ...court, paint: (e.target.value || undefined) as CourtPaint | undefined })}>
            <option value="">{t('床: 塗らない')}</option>
            {COURT_PAINTS.map(p => <option key={p} value={p}>{paintNames()[p]}</option>)}
          </select>
          <button className={hand ? 'on' : ''} aria-pressed={hand} onClick={() => setHand(h => !h)} title={t('ドラッグでコートを動かす（Space を押しながらでも）')}><UiIcon name="hand" />{t('手で動かす')}</button>
          {court.pan && <button onClick={() => see({ ...court, pan: undefined })} title={t('コートを図の真ん中に戻す')}>{t('真ん中に戻す')}</button>}
          <span className="muted small">{t('マネキンはコート上の位置のまま描き直されます')}</span>
        </div>}
        {court && dvws && players.length > 0 && <div className="row board-view" title={t('選手のサーブかアタックの落ちた所を、コートの床に描きます。選手のチームは奥側です')}>
          <select value={spotSkill} aria-label={t('プレー')} onChange={e => setSpotSkill(e.target.value as SpotSkill)}>
            <option value="A">{t('アタック')}</option><option value="S">{t('サーブ')}</option>
          </select>
          <select value={players.some(p => p.key === who) ? who : ''} aria-label={t('選手')} onChange={e => setWho(e.target.value)}>
            <option value="">{t('選手を選ぶ')}</option>
            {teams.map(tm => <optgroup key={tm} label={tm}>{players.filter(p => p.team === tm).map(p => <option key={p.key} value={p.key}>{`${p.name}（${p.n}）`}</option>)}</optgroup>)}
          </select>
          {kinds.length > 1 && <select value={kind} aria-label={t('アタックの種類')} onChange={e => setSlot(e.target.value)}>
            {kinds.map(k => <option key={k.slot} value={k.slot}>{`${k.slot === EVERY_ATTACK ? t('全アタック') : k.label}（${k.n}）`}</option>)}
          </select>}
          <select value={look} aria-label={t('描き方')} onChange={e => setLook(e.target.value as SpotLook)}>
            <option value="heat">{t('ヒートマップ')}</option><option value="dots">{t('落下点')}</option>
            {spotSkill === 'A' && <option value="lines">{t('打点からのライン')}</option>}
          </select>
          <button disabled={!players.some(p => p.key === who)} onClick={putSpots}>{t('コートに描く')}</button>
        </div>}
        <AnnotationTools
          tool={tool} onTool={setTool} style={style} onStyle={setStyle} cardMode noImages
          annotations={list} scopeOf={() => 'clip'} onScope={() => {}} canVideo={false} selectedId={selected}
          editPoints={editPoints} onEditPoints={setEditPoints} cropping={false} onCropping={() => {}} extraIds={extra}
          onSelect={select} onChange={change} onInsertImage={() => {}} clip={{ in: 0, out: 0 }} disabled={false}
          onCopy={() => paste(picked())}
          dolls={stage ? { stage, redo: (a, c) => redoll(a, stage, c) } : undefined} court={corners} frame={SIZE}
        />
        <div className="board-stage" style={{ width: SIZE.w, height: SIZE.h }}>
          {cell && <iframe className="board-under" title="" sandbox="" srcDoc={cell.page} style={{ width: cell.w, height: cell.h, transform: `scale(${k})` }} />}
          {court && (hand || space) && <div className="board-pan" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, pan: court.pan ?? [0, 0] } }}
            onPointerMove={e => { const g = grab.current; if (g) see({ ...court, pan: [clampPan(g.pan[0] + (e.clientX - g.x) / SIZE.w), clampPan(g.pan[1] + (e.clientY - g.y) / SIZE.h)] }) }}
            onPointerUp={() => { grab.current = null }} onPointerCancel={() => { grab.current = null }} />}
          <AnnotationLayer onMade={() => setTool('select')}
            size={SIZE} annotations={court ? onCourt(under, list, court) : list} clip={{ key: 'card', in: 0, out: 1e9 }} always
            editable tool={tool} style={style} selectedId={selected} extraIds={extra}
            onToggleExtra={id => setExtra(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]))}
            editPoints={editPoints} cropping={false} onSelect={select} onChange={change} dolls={stage ?? undefined} floor={corners}
          />
        </div>
      </div>
    </div>
  )
}
