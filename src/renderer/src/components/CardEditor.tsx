import { PaletteColor } from './PaletteColor'
import { Help } from './CourtControls'
import { restyleBoard } from '../../../shared/board'
import { ChartShow } from './BoardDialog'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { DEFAULT_MARKER_LAYOUT, lookTheme, DEFAULT_SCENE_LAYOUT, DEFAULT_VIDEO_LAYOUT, sceneTopLeft, type CardLayout, type OverlaySettings } from '../../../shared/overlay'
import { cardBackground, cardKind, drawCard, maxTitleScale, type Box } from '../../../shared/overlayDraw'
import { drawFlights, drawSlideMarks } from '../../../shared/court'
import type { Slide } from '../../../shared/reel'
import type { Card } from '../../../shared/video'
import { assetImage, subscribeAssets } from '../assets'
import { prepareCanvas } from '../canvas'
import { t } from '../../../shared/i18n'
import type { AlignChoice } from '../../../shared/cardAlign'
import type { CardKind } from '../../../shared/overlay'
import type { CardScope } from '../app/useCardEdit'

interface Props {
  size: { w: number; h: number }
  heatOpacity?: number // of a slide's heatmap
  card: Card
  settings: OverlaySettings
  onChange: (s: OverlaySettings) => void
  onOwn: (l: CardLayout | undefined) => void // this card's own title place and size; undefined: back with its kind
  scope: CardScope // who a move or resize is for
  active: boolean // the title can be grabbed (else the objects on the card are being edited)
}

type Drag = { mode: 'move' | 'scale'; from: [number, number]; start: CardLayout; box: Box }

const HANDLE = 9 // px, the resize corner

// The title card drawn over the video window, with its title in a frame: drag it to move, drag the
// corner to resize (a slide is only drawn: it has no title). Changes this card's own layout, or the video's for that kind of card (all scene cards, or all marker cards): see writeTitle.
export function CardEditor({ heatOpacity, size, card, settings, onChange, onOwn, scope, active }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<Box | null>(null)
  const drag = useRef<Drag | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => subscribeAssets(() => setTick(n => n + 1)), [])
  const kind = layoutKey(card)
  const layout = asTopLeft(card, card.layout ?? settings.titleCard[kind] ?? defaultLayout(card))

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ctx = prepareCanvas(c, size.w, size.h)
    const b = drawCard(ctx, size.w, size.h, card, settings.titleCard, lookTheme(settings), assetImage)
    boxRef.current = b
    if (card.slide) drawSlideMarks(ctx, size.w, size.h, card.slide, heatOpacity)
    if (card.slide?.flights) drawFlights(ctx, size.w, size.h, card.slide.flights, 1)
    const g = b
    if (!active || !g) return // a slide has no title to move
    ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#FACC15'
    ctx.strokeRect(g.x - 6, g.y - 6, g.w + 12, g.h + 12)
    ctx.setLineDash([])
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#FACC15'
    ctx.fillRect(g.x + g.w + 6 - HANDLE / 2, g.y + g.h + 6 - HANDLE / 2, HANDLE, HANDLE)
    ctx.strokeRect(g.x + g.w + 6 - HANDLE / 2, g.y + g.h + 6 - HANDLE / 2, HANDLE, HANDLE)
  }, [heatOpacity, size.w, size.h, card, settings, tick, active])

  const at = (e: PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const set = (l: CardLayout) => writeTitle(card, scope, l, settings, onChange, onOwn)

  const onDown = (e: PointerEvent) => {
    const b = boxRef.current
    if (!b) return
    const [x, y] = at(e)
    const corner = Math.abs(x - (b.x + b.w + 6)) <= HANDLE && Math.abs(y - (b.y + b.h + 6)) <= HANDLE
    const inside = x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6
    if (!corner && !inside) return
    try { canvas.current!.setPointerCapture(e.pointerId) } catch { /* synthetic events have no active pointer */ }
    drag.current = { mode: corner ? 'scale' : 'move', from: [x, y], start: layout, box: b }
  }
  const onMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const [x, y] = at(e)
    if (d.mode === 'move') {
      set({ ...d.start, x: clamp(d.start.x + (x - d.from[0]) / size.w, 0, 1), y: clamp(d.start.y + (y - d.from[1]) / size.h, 0, 1) })
      return
    }
    // Resize by the corner: the title grows from its top-left, from the size it is shown at.
    const w0 = d.box.w, w1 = x - d.box.x
    if (w0 > 0) set({ ...d.start, scale: clampTitle((d.box.scale ?? d.start.scale) * (w1 / w0), fitOf(card, d.start, settings)) })
  }
  const onUp = () => { drag.current = null }

  return (
    <canvas ref={canvas} className="card-editor" data-testid="card-editor" style={{ width: size.w, height: size.h, cursor: active ? 'move' : 'default', pointerEvents: active ? 'auto' : 'none' }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} />
  )
}

// A move or resize written where it belongs: this card's own layout, or the one every card of its
// kind shares (this card then follows it again). A video has one opening card, so it has no choice.
function writeTitle(card: Card, scope: CardScope, l: CardLayout, settings: OverlaySettings, onChange: (s: OverlaySettings) => void, onOwn: (l: CardLayout | undefined) => void) {
  const shared = () => onChange({ ...settings, titleCard: { ...settings.titleCard, [layoutKey(card)]: l } })
  if (card.video) { if (card.layout) onOwn(l); else shared(); return }
  if (scope === 'card') { onOwn(l); return }
  shared()
  if (card.layout) onOwn(undefined)
}
// The largest size this card's title can be shown at (measured off screen), and a size kept within it.
const fitOf = (card: Card, l: CardLayout, settings: OverlaySettings) => {
  const ctx = document.createElement('canvas').getContext('2d')
  return ctx ? maxTitleScale(ctx, card, l, settings.titleCard, lookTheme(settings)) : 3
}
const clampTitle = (v: number, fit: number) => clamp(v, 0.3, Math.max(0.3, fit))

const layoutKey = (card: Card): 'videoLayout' | 'sceneLayout' | 'markerLayout' => (card.video ? 'videoLayout' : card.marker === null ? 'sceneLayout' : 'markerLayout')
// A scene or video card's layout as a top-left (one saved as a centre is read as one), so what the
// editor saves is a top-left.
const asTopLeft = (card: Card, l: CardLayout) => (card.marker === null ? sceneTopLeft(l) : l)
const defaultLayout = (card: Card) => (card.video ? DEFAULT_VIDEO_LAYOUT : card.marker === null ? DEFAULT_SCENE_LAYOUT : DEFAULT_MARKER_LAYOUT)
const cardKindName = (card: Card) => (card.video ? t('動画') : card.marker === null ? t('シーン') : t('マーカー'))

// Below the video while a card is being edited: whether it is shown, its text (the name unless set;
// a line break makes a second line), the background of every card, what the pointer edits (the
// objects on this card, or the title's place and size for every card of this kind), reset and done.
// What can be put on a card as a picture: players' photos from the packs (the card's own players
// first) and the logos the library has for teams.
export interface CardPhotoChoice { key: string; label: string; own: boolean; pack: string; photo: string }
export interface CardInserts { photos: CardPhotoChoice[]; logos: { code: string; label: string }[]; onPhoto: (pack: string, photo: string) => void; onLogo: (code: string) => void
  onFrame: () => void } // a photo frame: filled with the card's player with the most clips when it plays

export function CardEditBar({ card, settings, onChange, onOwn, scope, onScope, kindCount, onDone, tool, onTool, shown, onShown, title, nameTitle, onTitle, inserts, hiddenCount = 0, onShowHidden, onAlign }: {
  card: Card; settings: OverlaySettings; onChange: (s: OverlaySettings) => void; onOwn: (l: CardLayout | undefined) => void; onDone: () => void
  scope: CardScope; onScope: (s: CardScope) => void; kindCount: number // cards of this kind in the video
  tool: 'objects' | 'title'; onTool: (t: 'objects' | 'title') => void; shown: boolean; onShown: (on: boolean) => void
  title: string; nameTitle: string; onTitle: (t: string) => void // title '' = the name (nameTitle)
  inserts?: CardInserts
  hiddenCount?: number; onShowHidden?: () => void // objects of every card of this kind left off this one
  onAlign?: (c: AlignChoice & { resetOwn: boolean }) => void // ほかのカードにも揃える
}) {
  const [aligning, setAligning] = useState(false)
  const kind = layoutKey(card), def = defaultLayout(card)
  const shared = asTopLeft(card, settings.titleCard[kind] ?? def), own = !!card.layout
  const layout = card.layout ? asTopLeft(card, card.layout) : shared
  const set = (l: CardLayout) => writeTitle(card, scope, l, settings, onChange, onOwn)
  const what = cardKindName(card)
  const kindOfWhat = card.video ? t('動画の') : card.marker === null ? t('シーンの') : t('マーカーの')
  const forAll = !card.video && scope === 'all'
  const fit = tool === 'title' ? fitOf(card, layout, settings) : 3
  const shownScale = Math.min(layout.scale, Math.max(0.3, fit))
  return (
    <div className="card-edit-bar">
      <div className="card-row">
      <b>{what}{t('のタイトルカード')}{card.name ? t('「{0}」', card.name) : ''}</b>
      <label className="check"><input type="checkbox" checked={shown} onChange={e => onShown(e.target.checked)} /> {t('このカードを出す')}</label>
      <span className="spacer" />
      {onAlign && <button onClick={() => setAligning(true)} title={t('このカードのタイトルの位置・図形を、ほかの種類のカード（動画・シーン・マーカー）にも同じにする')}>{t('ほかのカードにも揃える…')}</button>}
      <button className="primary" onClick={onDone}>{t('完了')}</button>
      </div>
      <div className="card-row">
      <label className="check card-title-field" title={t('カードに出す文字。改行（Enter）で 2 段になる。空にすると名前を出す')}>{t('文字')}
        <textarea aria-label={t('カードの文字')} rows={Math.max(1, Math.min(3, (title || nameTitle).split('\n').length))} value={title} placeholder={nameTitle || t('（名前）')}
          onChange={e => onTitle(e.target.value)} /></label>
      <label className="check" title={t('すべてのタイトルカードと無地のスライドの背景色（この動画）')}>{t('背景')}
        <PaletteColor label={t('カードの背景色')} value={cardBackground(settings.titleCard, settings.theme)}
          onChange={c => onChange({ ...settings, titleCard: { ...settings.titleCard, background: c } })} /></label>
      {settings.titleCard.background && <button className="link" title={t('配色（テーマ）から決まる色に戻す')}
        onClick={() => { const { background: _bg, ...rest } = settings.titleCard; onChange({ ...settings, titleCard: rest }) }}>{t('配色に戻す')}</button>}
      </div>
      {!card.video && (
        <div className="card-row">
          <span title={t('タイトルをドラッグしたり大きさを変えたりするときの相手。図形や画像は、選ぶと出る「適用先」で決める')}>{t('タイトルの適用先')}</span>
          <div className="segmented" role="radiogroup" aria-label={t('タイトルの適用先')}>
            <button role="radio" aria-checked={!forAll} className={forAll ? '' : 'on'} onClick={() => onScope('card')}>{t('このカードだけ')}</button>
            <button role="radio" aria-checked={forAll} className={forAll ? 'on' : ''} onClick={() => onScope('all')}>
              {kindCount ? t('すべての{0}カード（{1} 枚）', kindOfWhat, kindCount) : t('すべての{0}カード', kindOfWhat)}</button>
          </div>
          {own && <span className="muted">{forAll ? t('このカードは別の位置と大きさです。変えると、すべてのカードがその位置と大きさになります（ほかに別にしたカードはそのまま）') : t('このカードは別の位置と大きさです')}</span>}
          {own && !forAll && <button className="link" onClick={() => onOwn(undefined)}>{t('ほかのカードと同じに戻す')}</button>}
        </div>
      )}
      <div className="card-row">
      <div className="segmented" role="radiogroup" aria-label={t('カードの編集')}>
        <button role="radio" aria-checked={tool === 'objects'} className={tool === 'objects' ? 'on' : ''} onClick={() => onTool('objects')}
          title={t('このカードに文字・画像・図形を置く')}>{t('図形・文字')}</button>
        <button role="radio" aria-checked={tool === 'title'} className={tool === 'title' ? 'on' : ''} onClick={() => onTool('title')}
          title={t('タイトルの位置と大きさ')}>{t('タイトルの位置')}</button>
      </div>
      {tool === 'objects' && inserts && (
        <>
          <button onClick={inserts.onFrame} title={t('写真枠を置く（ドラッグで位置と大きさ）')}>{t('＋ 写真枠')}</button>
          <Help text={[t('写真枠を置く。再生と書き出しでは、このマーカー（シーンのカードはシーン、動画のカードは動画）でいちばんクリップの多い選手の写真が入る（パックに写真がある選手）。ドラッグで位置と大きさ')]} />
          {inserts.photos.length > 0 && (
            <select value="" aria-label={t('選手の写真を入れる')} title={t('パックの選手の顔写真を、このカードに画像として入れる（あとで動かせる）')}
              onChange={e => { const c = inserts.photos.find(x => x.key === e.target.value); if (c) inserts.onPhoto(c.pack, c.photo) }}>
              <option value="">{t('＋ 選手の写真')}</option>
              {[true, false].map(own => {
                const list = inserts.photos.filter(x => x.own === own)
                return list.length ? <optgroup key={String(own)} label={own ? t('このカードのクリップの選手') : t('試合のほかの選手')}>
                  {list.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}</optgroup> : null
              })}
            </select>
          )}
          {inserts.logos.length > 0 && (
            <select value="" aria-label={t('ロゴを入れる')} title={t('チームのロゴを、このカードに画像として入れる（あとで動かせる。ロゴは「設定」で登録）')}
              onChange={e => { if (e.target.value) inserts.onLogo(e.target.value) }}>
              <option value="">{t('＋ ロゴ')}</option>
              {inserts.logos.map(x => <option key={x.code} value={x.code}>{x.label}</option>)}
            </select>
          )}
        </>
      )}
      {tool === 'title' && (
        <>
          <span className="muted">{forAll || card.video ? <>{t('ドラッグで移動、右下の角で大きさ（すべての')}{what}{t('のカード）')}</> : t('ドラッグで移動、右下の角で大きさ（このカードだけ）')}</span>
          <label className="check">{t('大きさ')}
            <input type="range" aria-label={t('タイトルの大きさ')} min={30} max={300} step={5} value={Math.round(shownScale * 100)}
              onChange={e => set({ ...layout, scale: clampTitle(+e.target.value / 100, fit) })} />
            <span>{Math.round(shownScale * 100)}%</span></label>
          {fit < 3 && layout.scale >= fit - 0.001 && <span className="muted">{t('この文字の長さではこれが最大です')}</span>}
          {(forAll || card.video) && <button onClick={() => (card.video && own ? onOwn(undefined) : set(def))}>{t('元に戻す')}</button>}
        </>
      )}
      {tool === 'objects' && hiddenCount > 0 && onShowHidden && (
        <span className="muted">{t('すべての{0}のカードの図形 {1} 個を、このカードでは出していません', what, hiddenCount)}
          {' '}<button className="link" onClick={onShowHidden}>{t('出す')}</button></span>
      )}
      </div>
      {aligning && onAlign && (
        <AlignCardsDialog from={cardKind(card)} objects={card.annotations?.length ?? 0} onClose={() => setAligning(false)}
          onAlign={c => { onAlign(c); setAligning(false) }} />
      )}
    </div>
  )
}

const KIND_NAMES = (): Record<CardKind, string> => ({ video: t('動画のカード'), scene: t('シーンのカード'), marker: t('マーカーのカード') })

// What to make the same, and on which other kinds of card. Nothing is ticked by default for the
// objects (they replace what those cards share), the title's place is.
function AlignCardsDialog({ from, objects, onAlign, onClose }: { from: CardKind; objects: number; onAlign: (c: AlignChoice & { resetOwn: boolean }) => void; onClose: () => void }) {
  const others = (['video', 'scene', 'marker'] as CardKind[]).filter(k => k !== from)
  const [to, setTo] = useState<CardKind[]>(others)
  const [title, setTitle] = useState(true)
  const [objs, setObjs] = useState(false)
  const [resetOwn, setResetOwn] = useState(false)
  const names = KIND_NAMES()
  const nothing = !(title || objs || resetOwn) || (!to.length && !resetOwn && !objs)
  const check = (label: string, v: boolean, set: (v: boolean) => void, title?: string, disabled = false) => (
    <label className="check" title={title}><input type="checkbox" checked={v} disabled={disabled} onChange={e => set(e.target.checked)} /> {label}</label>
  )
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal align-cards" role="dialog" aria-label={t('ほかのカードにも揃える')} onClick={e => e.stopPropagation()}>
        <h2>{t('{0}の設定を、ほかのカードにも揃える', names[from])}</h2>
        <section>
          <b>{t('揃えるもの')}</b>
          {check(t('タイトルの位置と大きさ'), title, setTitle)}
          {check(t('このカードの図形（{0} 個）を、すべてのカードに置く', objects), objs, setObjs,
            t('このカードの図形・文字・写真枠を、この種類のすべてのカードと、下で選んだ種類のすべてのカードに置きます。それらのカードに共通で置いていた図形は、これに置き換わります'), !objects)}
        </section>
        <section>
          <b>{t('揃える先')}</b>
          {others.map(k => check(names[k], to.includes(k), v => setTo(s => (v ? [...s, k] : s.filter(x => x !== k)))))}
          {check(t('「このカードだけ」の位置にしたカードも、共通の位置に戻す'), resetOwn, setResetOwn,
            t('この種類と、上で選んだ種類のカードで、「このカードだけ」にしてあるタイトルの位置を外します'))}
        </section>
        <div className="modal-actions">
          <button onClick={onClose}>{t('キャンセル')}</button>
          <button className="primary" disabled={nothing} onClick={() => onAlign({ title, objects: objs, to, resetOwn })}>{t('揃える')}</button>
        </div>
      </div>
    </div>
  )
}

// Below the video while a slide is being edited: how long it stays up, reading its file again, done.
// What can go on a slide from the court: from the play selected in the list.
// The bar for a data slide: a sheet of data, so only what makes up that sheet.
export function BoardEditBar({ slide, onChange, onBoard, onSave, onDone }: {
  slide: Slide; onChange: (s: Slide) => void; onBoard?: () => void; // missing: a slide this edition can't make again (board.ts canMake)
  onSave: (as: 'png' | 'pdf' | 'pptx') => void; onDone: () => void
}) {
  const look = slide.charts?.[0]?.chart.look
  return (
    <div className="card-edit-bar">
      <b>{t('データスライド')}</b>
      {onBoard && <button onClick={onBoard} title={t('選手・アタックコード・人数などを変えて作り直します。手で足した図形とノートは残ります')}>{t('構成を変える…')}</button>}
      <span className="spacer" />
      <button onClick={() => onSave('png')} title={t('このスライドを画像に書き出します')}>{t('PNG に書き出す…')}</button>
      <button onClick={() => onSave('pdf')} title={t('このシーンのカードとスライドを、順に 1 つの PDF にします')}>{t('PDF に書き出す…')}</button>
      <button onClick={() => onSave('pptx')} title={t('このシーンのスライドから選んで、1 つの PowerPoint ファイルにします')}>{t('PowerPoint に書き出す…')}</button>
      <button className="primary" onClick={onDone}>{t('完了')}</button>
      <div className="slide-marks">
        {look && <ChartShow value={look} skill={slide.board?.config.skill ?? slide.charts?.[0]?.chart.skill ?? 'A'} onChange={p => onChange(restyleBoard(slide, p))} />}
        <span className="spacer" />
        <label className="check muted" title={t('動画の中で流すときの秒数')}>{t('動画では')}
          <input type="number" aria-label={t('動画で出す秒数')} min={0.5} max={120} step={0.5} value={slide.durationSec} style={{ width: 56 }}
            onChange={e => { const n = parseFloat(e.target.value); if (isFinite(n) && n >= 0.5) onChange({ ...slide, durationSec: Math.min(120, n) }) }} />{t('秒')}</label>
      </div>
    </div>
  )
}

export type SlideMark = 'zones' | 'heat' | 'landings' | 'flights' | 'cones' | 'chart'

export function SlideEditBar({ slide, onChange, onReload, onDone, target, onMark, onSave }: {
  slide: Slide; onChange: (s: Slide) => void; onReload: (() => void) | null; onDone: () => void
  onSave: (as: 'png' | 'pdf' | 'pptx') => void
  target: string | null // the play the court marks come from, in words; null: none to use
  onMark: (mark: SlideMark, on: boolean) => void
}) {
  const src = slide.bg.kind === 'image' ? slide.bg.source : undefined
  return (
    <div className="card-edit-bar">
      <b>{slide.charts || src ? t('カード') : t('スライド')}{src ? t('「{0}」', `${src.name}${src.page ? ` p.${src.page}` : ''}`) : slide.bg.kind === 'blank' ? t('（無地）') : t('（静止画）')}</b>
      <label className="check">{t('表示')}
        <input type="number" aria-label={t('スライドを出す秒数')} min={0.5} max={120} step={0.5} value={slide.durationSec} style={{ width: 64 }}
          onChange={e => { const n = parseFloat(e.target.value); if (isFinite(n) && n >= 0.5) onChange({ ...slide, durationSec: Math.min(120, n) }) }} />{t('秒')}</label>
      <span className="muted">{t('下の道具で文字・図形・画像を置けます')}</span>
      {onReload && <button onClick={onReload} title={t('{0} を読み直す（PowerPoint で直して書き出し直したとき）', src?.path ?? '')}>{t('元のファイルを読み直す')}</button>}
      <span className="spacer" />
      <button onClick={() => onSave('png')} title={t('このカードを画像に書き出します')}>{t('PNG に書き出す…')}</button>
      <button onClick={() => onSave('pdf')} title={t('このシーンのカードとスライドを、順に 1 つの PDF にします')}>{t('PDF に書き出す…')}</button>
      <button onClick={() => onSave('pptx')} title={t('このシーンのスライドから選んで、1 つの PowerPoint ファイルにします')}>{t('PowerPoint に書き出す…')}</button>
      <button className="primary" onClick={onDone}>{t('完了')}</button>
      <div className="slide-marks">
        <span className="court-row-label" title={t('左の一覧で選んだプレーから、コートの表示をこのスライドに載せます。載せた内容は固定され、あとでプレーを変えても変わりません')}>{t('コートの表示')}</span>
        {([['zones', t('ゾーン')], ['heat', t('ヒートマップ')], ['landings', t('落下点')], ['flights', t('サーブ軌道')], ['cones', t('コーン')], ['chart', t('チャート')]] as [SlideMark, string][]).map(([m, label]) => (
          <label key={m} className="check">
            <input type="checkbox" checked={!!slide[m]} disabled={!target && !slide[m]} onChange={e => onMark(m, e.target.checked)} /> {label}</label>
        ))}
        <span className="muted">{target ? t('元のプレー: {0}', target) : t('左の一覧でプレーを選び、コートを合わせた試合の動画を出すと使えます')}</span>
      </div>
    </div>
  )
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
