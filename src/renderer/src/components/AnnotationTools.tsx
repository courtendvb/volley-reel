import { keyName } from '../../../shared/keys'
import { PaletteColor } from './PaletteColor'
import { FONTS } from '../fonts'
import { useEffect, useState, type ReactNode } from 'react'
import { ZonePainter } from './ZonePainter'
import { Help } from './CourtControls'
import { reshapeDisc, syncDiscSides } from '../../../shared/disc'
import {
  COLORS, DEFAULT_TEXT_BOX, imageOnFloor, type ImageFloorMode, asOneObject, discPair, pickedAs, ungroup, isZonePaint, sameChange, emphasisOf, styleMany, boxQuad, hasFill, isPoints, withEmphasis, withGroups, withQuad,
  layTextOnFloor, refloorTexts, standTextOnFloor, withTextQuad,
  type Annotation, type Dash, type Emphasis, type Heads, type Pose, type StylePatch, type TextBox,
} from '../../../shared/annotation'
import { MAX_EDIT_POINTS, fullRect, setClosed, setCurved, setPose, simplify, toPolygon, zoomCrop } from '../../../shared/annotationEdit'
import { alignObjects, centerInFrame, distributeObjects, unitCount, type AlignHow, type Axis } from '../../../shared/annotationAlign'
import { annBoxOf } from '../annFrame'
import { forgetColor, usePalette } from '../palette'
import { playback } from '../playback'
import type { AnnScope } from '../../../shared/annotationScope'
import { courtQuad, type CourtFit, type CourtPart } from '../../../shared/court'
import { textStyle, type AnnStyle, type Tool } from './AnnotationLayer'
import { getLang, t } from '../../../shared/i18n'
import { BALL, DOLL_POSES, LIFT_MOST, facingNet, isDoll, jumps, liftOf, type DollPose, type DollStage } from '../../../shared/courtDoll'
import { FORMATIONS, placeFormation, sidesShown, type DollSide, type Formation } from '../../../shared/dollFormations'
import { DOT_SIZE, isSpots } from '../../../shared/courtSpots'
import { restack, type Stack } from '../../../shared/annotation'
import { UiIcon } from './UiIcon'

interface Props {
  tool: Tool
  onTool: (t: Tool) => void
  style: AnnStyle
  onStyle: (s: AnnStyle) => void
  annotations: Annotation[]
  selectedId: string | null
  scopeOf: (id: string) => AnnScope | null
  onScope: (id: string, to: AnnScope) => void
  canVideo: boolean // a video is open, so objects can be put on all of it
  marker?: number | null // the marker group the clip is open in (objects can be put on all of its clips)
  cardMode?: boolean // objects on a title card: no clip timing, no display scope
  noImages?: boolean // no picture can be put here (a report's court drawing)
  // On a title card: whether an object is on this card only or on every card of its kind (kindName:
  // 「マーカーの」…), and leaving one of every card off this card.
  cardScope?: { of: (id: string) => 'card' | 'all'; set: (id: string, to: 'card' | 'all') => void; kindName: string; hide: (id: string) => void
    both: (id: string) => void } // put on every scene card and every marker card
  extraIds?: string[] // objects picked with Shift+click besides the selected one
  editPoints: boolean
  onEditPoints: (on: boolean) => void
  cropping: boolean
  onCropping: (on: boolean) => void
  onSelect: (id: string | null) => void
  onChange: (list: Annotation[]) => void
  onInsertImage: () => void
  court?: CourtFit['corners'] | null // the clip's match has its court fitted: pictures and texts can be laid on it
  frame?: { w: number; h: number } // the picture's size on screen, to measure a text laid on the floor
  clip: { in: number; out: number }
  disabled: boolean // during through-play
  onCopy?: () => void // the picked objects again, a step aside (a report's court drawing)
  dolls?: { stage: DollStage; redo: (a: Annotation, change: { pose?: DollPose; face?: number; lift?: number }) => Annotation } // a report's court drawing: mannequins, and how one is drawn again
}

// For measuring texts laid on the floor.
let measureCtx: CanvasRenderingContext2D | null = null
const measure = () => (measureCtx ??= document.createElement('canvas').getContext('2d')!)

const TOOLS: [Tool, ReactNode, string, string][] = [
  ['select', t('選択'), 'V', t('選択・移動・頂点の編集')], ['text', 'T', 'T', t('テキスト')], ['arrow', <UiIcon name="arrow" />, 'A', t('矢印')], ['curve', <UiIcon name="curve" />, 'B', t('曲線の矢印（ベジェ曲線。ドラッグで始点から終点へ。青い点を動かして曲げる）')],
  ['circle', <UiIcon name="circle" />, 'C', t('円')], ['rect', <UiIcon name="rect" />, 'R', t('四角')], ['triangle', <UiIcon name="triangle" />, 'G', t('三角形（真ん中の丸をドラッグすると長い辺が曲がる）')], ['figure', <UiIcon name="figure" />, '', t('選手のシルエット（クリックで置く。ドラッグで大きさを決める）')], ['doll', <><UiIcon name="doll" />{t('マネキン')}</>, '', t('マネキン（コートの上をクリックして続けて置く。置いたマネキンはクリックで選んで直す。Esc で終わる）')], ['ball', <><UiIcon name="ball" />{t('ボール')}</>, '', t('ボール（コートの上をクリックで置く。マネキンと同じ縮尺。高さは後から変えられる）')], ['floorRect', <UiIcon name="floorRect" />, '', t('コート上の四角（コートの遠近に合わせて台形になる。頂点は後から動かせる）')], ['floorDisc', <UiIcon name="floorDisc" />, '', t('コート上の円柱（中心から外へドラッグ。描いたあとは、四角のつまみで半径、上の青い点で厚みを変えられる）')], ['polyline', <UiIcon name="polyline" />, 'L', t('折れ線（クリックで頂点）')],
  ['number', <UiIcon name="number" />, '', t('丸付き数字（クリックするごとに 1、2、3…。ダブルクリックで数字を直す）')],
  ['polygon', <UiIcon name="polygon" />, 'P', t('多角形（クリックで頂点）')], ['freehand', <UiIcon name="freehand" />, '', t('フリーハンド')], // no key: F and D step through the scene's clips
]
export const KIND_LABEL: Record<Annotation['kind'], string> = {
  text: t('テキスト'), arrow: t('矢印'), circle: t('円'), rect: t('四角'), freehand: t('フリーハンド'), polyline: t('折れ線'), polygon: t('多角形'), image: t('画像'),
}

// Format panel in the spirit of Office's shape format pane: line, fill and text for the selected
// object — or, with nothing selected, for the next one drawn — plus show/hide timing.
export function AnnotationTools(p: Props) {
  const [formation, setFormation] = useState<Formation>('so1') // the mannequins' formation to put on the court
  const [zonesOpen, setZonesOpen] = useState(false) // the zone painter under the tools
  const [zoneColor, setZoneColor] = useState('#EF4444')
  const [darkOpen, setDarkOpen] = useState(false) // the same panel, darkening zones
  // Silhouettes are put on slides only: the tool doesn't follow onto a video.
  useEffect(() => { if (!p.cardMode && p.tool === 'figure') p.onTool('select') }, [p.cardMode, p.tool]) // eslint-disable-line react-hooks/exhaustive-deps
  // A cylinder is one object: its top stands for it.
  const selId = p.selectedId && pickedAs(p.annotations, p.selectedId)
  const sel = p.annotations.find(a => a.id === selId) ?? null
  const extraIds = sel ? (p.extraIds ?? []).filter(id => !asOneObject(p.annotations, sel.id).includes(id)) : [] // other objects than the selected one
  // On a painted zone the change goes to the whole zone paint (asOneObject); otherwise to the one object.
  // A text on the floor whose words or look change is laid again for its new shape.
  const frame = p.frame && p.frame.w > 0 && p.frame.h > 0 ? p.frame : { w: 1280, h: 720 }
  const change = (list: Annotation[]) => p.onChange(p.court ? refloorTexts(measure(), p.annotations, list, p.court, frame.w, frame.h) : list)
  const update = (a: Annotation) => {
    const before = p.annotations.find(x => x.id === a.id), all = asOneObject(p.annotations, a.id)
    change(p.annotations.map(x => (x.id === a.id ? a : before && all.includes(x.id) ? sameChange(before, a, x) : x)))
  }
  // Several picked (Shift+click): the format applies to all of them and their groups, each taking
  // what suits its kind. The controls show the selected one's values.
  const many = sel && extraIds.length ? withGroups(p.annotations, [sel.id, ...extraIds]) : sel ? asOneObject(p.annotations, sel.id) : []
  const picked = p.annotations.filter(a => many.includes(a.id))
  // A disc's look is its top's: a picked side stands for its top, and the sides follow.
  const set = (patch: StylePatch, on?: (a: Annotation) => boolean) => {
    if (sel) change(syncDiscSides(styleMany(p.annotations, many.map(id => pickedAs(p.annotations, id)), patch, on)))
    else p.onStyle({ ...p.style, ...patch } as AnnStyle)
  }
  const notText = (a: Annotation) => a.kind !== 'text', isText = (a: Annotation) => a.kind === 'text'
  const disc = sel ? discPair(p.annotations, sel.id)?.top.disc ?? null : null // a cylinder on the court
  const pickedCount = new Set(picked.map(a => pickedAs(p.annotations, a.id))).size // a cylinder counts once

  // What the controls show: the selection's values with the old-look defaults filled in.
  const scope = sel ? p.scopeOf(sel.id) ?? 'clip' : 'clip'
  const kind = sel?.kind ?? (p.tool === 'select' ? null : p.tool === 'triangle' || p.tool === 'figure' || p.tool === 'doll' || p.tool === 'ball' || p.tool === 'floorRect' || p.tool === 'floorDisc' ? 'polygon' : p.tool === 'number' ? 'text' : p.tool === 'curve' ? 'arrow' : p.tool)
  const v = {
    color: sel?.color ?? p.style.color,
    width: sel && 'width' in sel ? sel.width : p.style.width,
    size: sel?.kind === 'text' ? sel.size : p.style.size,
    dash: (sel ? sel.dash : p.style.dash) ?? 'solid',
    lineOpacity: (sel ? sel.lineOpacity : p.style.lineOpacity) ?? 1,
    fill: sel && hasFill(sel) ? (sel as { fill?: string | null }).fill ?? null : p.style.fill ?? null,
    fillOpacity: sel && hasFill(sel) ? (sel as { fillOpacity?: number }).fillOpacity ?? 1 : p.style.fillOpacity ?? 1,
    heads: (sel?.kind === 'arrow' ? sel.heads : p.style.heads) ?? 'end',
    bold: (sel?.kind === 'text' ? sel.bold : p.style.bold) ?? true,
    outline: (sel?.kind === 'text' ? sel.outline : p.style.outline) ?? true,
    box: (sel?.kind === 'text' ? sel.box : p.style.box) ?? null,
    font: sel?.kind === 'text' ? sel.font ?? '' : '',
  }
  const kinds = pickedCount > 1 ? picked.map(a => a.kind) : [kind]
  const lineKinds = kinds.some(k => k === null || (k !== 'text' && k !== 'image'))
  const fillKinds = kinds.some(k => k === null || k === 'rect' || k === 'circle' || k === 'polygon')
  const textKinds = kinds.some(k => k === null || k === 'text')
  const setBox = (patch: Partial<TextBox>) => set({ box: { ...(v.box ?? DEFAULT_TEXT_BOX), ...patch } }, isText)
  // As the Delete key does: the picked ones and their groups (a zone paint goes whole).
  const deleteButton = sel && <button onClick={() => { const ids = withGroups(p.annotations, [sel.id, ...extraIds]); p.onChange(p.annotations.filter(a => !ids.includes(a.id))); p.onSelect(null) }} title={t('削除 (Delete)')}>{t('削除')}</button>
  // The six stood at once: the formation, and the side to stand it on. The first of them is picked, so this
  // stays open to try another in its place.
  const formationRow = (stage: DollStage) => {
    const names: Record<Formation, string> = {
      so1: 'P1', so6: 'P6', so5: 'P5', so4: 'P4', so3: 'P3', so2: 'P2',
      base: t('ブロック＆ディフェンス 初期配置'), vs4: t('対 Zone4 アタック'), vs2: t('対 Zone2 アタック'), cover4: t('Zone4 アタックカバー'), cover2: t('Zone2 アタックカバー'),
      approach: t('アタックの助走'), back: t('後衛 3 人（レシーブ構え）'), front: t('前衛 3 人（ブロック構え）'),
    }
    const shown = sidesShown(stage)
    const put = (side: DollSide) => { const { list, made } = placeFormation(p.annotations, stage, formation, side); p.onTool('select'); p.onChange(list); p.onSelect(made[0].id) }
    const option = (f: Formation) => <option key={f} value={f}>{f.startsWith('so') ? t('サイドアウト {0}', names[f]) : names[f]}</option>
    const title = t('そのコートのマネキンと入れ替わります（後衛 3 人・前衛 3 人は、その列だけ）。置いたあと 1 人ずつ動かせます')
    return <div className="doll-formation">
      <select value={formation} disabled={p.disabled} aria-label={t('初期配置')} title={t('初期配置')} onChange={e => setFormation(e.target.value as Formation)}>{FORMATIONS.map(option)}</select>
      <button disabled={p.disabled || !shown.includes('near')} title={title} onClick={() => put('near')}>{t('手前に置く')}</button>
      <button disabled={p.disabled || !shown.includes('far')} title={title} onClick={() => put('far')}>{t('奥に置く')}</button>
    </div>
  }
  const rel = (at: number | undefined, fallback: string) => (at === undefined ? fallback : t('{0}秒', (at - p.clip.in).toFixed(1)))

  return (
    <div className={`ann-tools${p.disabled ? ' disabled' : ''}`}>
      <div className="ann-row">
        <div className="segmented" role="radiogroup" aria-label={t('注釈ツール')}>
          {TOOLS.filter(([t]) => (t === 'figure' ? p.cardMode : t === 'doll' || t === 'ball' ? !!p.dolls : (t !== 'floorRect' && t !== 'floorDisc') || p.court)).map(([t, label, key, title]) => (
            <button key={t} role="radio" aria-checked={p.tool === t} className={p.tool === t ? 'on' : ''} title={key ? `${title} (${key})` : title}
              onClick={() => { if (t === 'doll' || t === 'ball') p.onSelect(null); p.onTool(t) }} disabled={p.disabled}>{label}</button>
          ))}
        </div>
        {!p.noImages && <button onClick={p.onInsertImage} disabled={p.disabled} title={t('画像ファイルか PDF（1ページ目）を動画の上に置く')}>{t('画像・PDF…')}</button>}
        {p.court && (
          <button className={zonesOpen ? 'on' : ''} aria-pressed={zonesOpen} disabled={p.disabled} onClick={() => setZonesOpen(o => !o)}
            title={t('コートのゾーン（9 分割・81 分割）を、略式のコートで選んで塗る')}>{t('ゾーンを塗る')}</button>
        )}
        {p.court && !p.dolls && ( // a report's court drawing has no darkening: it is for a video's play
          <button className={darkOpen ? 'on' : ''} aria-pressed={darkOpen} disabled={p.disabled} onClick={() => setDarkOpen(o => !o)}
            title={t('コートのゾーンを選んで、そのエリアを暗い幕で覆う')}>{t('ゾーンを暗くする')}</button>
        )}
        {sel && sel.kind !== 'text' && sel.kind !== 'arrow' && sel.kind !== 'image' && !isDoll(sel) && !isSpots(sel) && !disc && (
          <button className={p.editPoints ? 'on' : ''} aria-pressed={p.editPoints} disabled={p.disabled}
            title={t('頂点をドラッグして形を変える。辺の中点を引くと頂点が増え、頂点をダブルクリックで消せます。四角・円は多角形になります。')}
            onClick={() => {
              if (!p.editPoints && (sel.kind === 'rect' || sel.kind === 'circle')) update(toPolygon(sel))
              p.onEditPoints(!p.editPoints)
            }}>{t('頂点の編集')}</button>
        )}
        {sel && p.onCopy && <button disabled={p.disabled} onClick={p.onCopy} title={keyName(t('選んだ図形を、少しずらして複製する (Ctrl+D。Ctrl+C と Ctrl+V でも)'))}>{t('複製')}</button>}
        {sel && extraIds.length > 0 && (
          <button title={t('選んだ図形をまとめて、一緒に選択・移動できるようにする（Shift+クリックで選び足す）')} disabled={p.disabled}
            onClick={() => {
              const ids = withGroups(p.annotations, [sel.id, ...extraIds]), g = crypto.randomUUID()
              p.onChange(p.annotations.map(a => (ids.includes(a.id) ? { ...a, groupId: g } : a)))
            }}>{t('グループ化')}</button>
        )}
        {sel?.groupId && !extraIds.length && !isZonePaint(sel) && !(disc && p.annotations.filter(a => a.groupId === sel.groupId).length === 2) && (
          <button title={t('グループを解いて、図形を一つずつ扱う')} disabled={p.disabled}
            onClick={() => p.onChange(ungroup(p.annotations, sel.groupId!))}>{t('グループ解除')}</button>
        )}
        <span className="muted small">{pickedCount > 1 ? t('{0} 個をまとめて編集中', pickedCount) : sel ? t('{0}{1} を編集中', isDoll(sel) ? t('マネキン') : isSpots(sel) ? (sel.kind === 'polygon' && sel.spots?.heat ? t('ヒートマップ') : sel.kind === 'polygon' && sel.spots?.from ? t('打点からのライン') : t('落下点')) : disc ? t('円柱') : KIND_LABEL[sel.kind], sel.kind === 'text' ? t('「{0}」', sel.text) : '') : t('次に描く図形の書式')}</span>
      </div>

      {p.court && zonesOpen && (
        <ZonePainter frame={frame} annotations={p.annotations} onChange={p.onChange} court={p.court} color={zoneColor} disabled={p.disabled} onClose={() => setZonesOpen(false)}
          picker={<ColorPick label={t('ゾーンの色')} value={zoneColor} onChange={setZoneColor} disabled={p.disabled} />} />
      )}

      {p.court && darkOpen && (
        <ZonePainter dark frame={frame} annotations={p.annotations} onChange={p.onChange} court={p.court} color="#000000" picker={null} disabled={p.disabled} onClose={() => setDarkOpen(false)} />
      )}

      <div className="fmt-grid">
        {sel?.kind === 'image' && (
          <Group title={t('画像')}>
        {sel?.kind === 'image' && (
          <button className={p.cropping ? 'on' : ''} aria-pressed={p.cropping} disabled={p.disabled || !!sel.quad}
            title={sel.quad ? t('遠近をつけた画像はトリミングできません（遠近なしに戻してから）') : t('枠のつまみで切り取る範囲、画像のドラッグで位置、ホイールか ＋／− で拡大・縮小')}
            onClick={() => p.onCropping(!p.cropping)}>{t('トリミング')}</button>
        )}
        {sel?.kind === 'image' && p.cropping && (
          <>
            <button aria-label={t('画像を拡大')} title={t('画像を拡大（枠はそのまま）')} onClick={() => update(zoomCrop(sel, 1.15))}>＋</button>
            <button aria-label={t('画像を縮小')} title={t('画像を縮小（枠より小さくはならない）')} onClick={() => update(zoomCrop(sel, 1 / 1.15))}>−</button>
            {sel.crop && <button className="link" title={t('切り取りをやめて、画像全体を表示する')}
              onClick={() => { const { crop: _c, ...rest } = sel; update({ ...rest, ...fullRect(sel) }) }}>{t('元の画像に戻す')}</button>}
          </>
        )}
        {sel?.kind === 'image' && !p.cropping && (
          <>
            {/* Perspective: the picture's four corners dragged one by one, laid on the fitted court's
                floor or stood on it (its shape kept, it then moves over the floor), or stretched to the court. */}
            {(() => {
              const onFloor = (m: ImageFloorMode) => (p.court ? imageOnFloor(sel, m, p.court, frame.w, frame.h) : null)
              const floors = { lay: onFloor('lay'), stand: onFloor('stand'), nearMid: onFloor('near'), farMid: onFloor('far') }
              return (
            <select className="persp" value={!sel.quad ? 'off' : sel.floor ?? 'on'} disabled={p.disabled} aria-label={t('遠近')}
              title={t('遠近')}
              onChange={e => {
                const v = e.target.value
                if (v === 'off') update(withQuad(sel, null))
                else if (v === 'here') update(withQuad(sel, boxQuad(sel)))
                else if (v in floors) { const f = floors[v as keyof typeof floors]; if (f) update(f) }
                else if (p.court) update(withQuad(withQuad(sel, null), courtQuad(p.court, v as CourtPart)))
              }}>
              <option value="off">{t('遠近なし')}</option>
              {sel.quad && !sel.floor ? <option value="on">{t('遠近あり（四隅をドラッグ）')}</option> : !sel.quad && <option value="here">{t('遠近をつける（この位置で）')}</option>}
              <option value="lay" disabled={!floors.lay}>{t('床に沿わせる')}</option>
              <option value="stand" disabled={!floors.stand}>{t('床に立たせる')}</option>
              <option value="nearMid" disabled={!floors.nearMid}>{t('手前のコートの中央に大きく')}</option>
              <option value="farMid" disabled={!floors.farMid}>{t('奥のコートの中央に大きく')}</option>
              <option value="full" disabled={!p.court}>{t('コート全体に合わせる')}</option>
              <option value="near" disabled={!p.court}>{t('手前のコートに合わせる')}</option>
              <option value="far" disabled={!p.court}>{t('奥のコートに合わせる')}</option>
            </select>
              )
            })()}
            <Help text={[p.court ? t('画像の四隅を別々に動かして遠近をつけます。床に沿わせる・立たせると、縦横の比はそのままでコートの遠近に合わせ、動かすと床の上を動き、四隅のドラッグで大きさが変わります（Shift を押しながらだと角だけ動く。チームのロゴを各コートの中央に大きく置くと、どちらのチームか分かります）。コートに合わせると、コートのグリッドの四隅に置きます（先にトリミングで画像をコートの線までにしておくと合います）') : t('画像の四隅を別々に動かして遠近をつけます。コートのグリッドを合わせてあれば、コートにも合わせられます')]} />
            {sel.quad && sel.floor !== 'stand' && (
              <button disabled={p.disabled} title={t('画像を上下左右逆にする（反対側から見た図のとき）')}
                onClick={() => { const q = sel.quad!; update(withQuad(sel, [q[3], q[2], q[1], q[0]])) }}>{t('180°回転')}</button>
            )}
            <Pct label={t('透明度')} value={1 - (sel.opacity ?? 1)} disabled={p.disabled}
              onChange={x => update(x > 0 ? { ...sel, opacity: Math.round((1 - x) * 100) / 100 } : (({ opacity: _o, ...rest }) => rest)(sel))} />
          </>
        )}
          </Group>
        )}
        {lineKinds && (
          <Group title={kind === 'rect' || kind === 'circle' || kind === 'polygon' ? t('枠線') : t('線')}>
            <ColorPick label={t('線の色')} value={v.color} onChange={color => set({ color }, notText)} disabled={p.disabled} />
            <Num label={t('太さ')} value={v.width} min={0} max={30} step={1} onChange={width => set({ width })} disabled={p.disabled} />
            <Pct label={t('線の透明度')} value={1 - v.lineOpacity} onChange={x => set({ lineOpacity: Math.round((1 - x) * 100) / 100 })} disabled={p.disabled} />
            <select aria-label={t('線の種類')} value={v.dash} onChange={e => set({ dash: e.target.value as Dash })} disabled={p.disabled}>
              <option value="solid">{t('実線')}</option><option value="dash">{t('破線')}</option><option value="dot">{t('点線')}</option>
            </select>
            {(kind === null || kind === 'arrow') && (
              <select aria-label={t('矢印の先')} value={v.heads} onChange={e => set({ heads: e.target.value as Heads })} disabled={p.disabled}>
                <option value="end">{t('矢印: 終点')}</option><option value="both">{t('矢印: 両端')}</option><option value="none">{t('矢印: なし')}</option>
              </select>
            )}
            {(kind === 'rect' || kind === 'circle' || kind === 'polygon') && (
              // Fill only: no outline (turns the fill on, so the shape doesn't vanish).
              <label className="check"><input type="checkbox" checked={v.width === 0} aria-label={t('線なし')} disabled={p.disabled}
                onChange={e => set(e.target.checked ? { width: 0, ...(v.fill ? {} : { fill: v.color }) } : { width: 6 })} /> {t('線なし')}</label>
            )}
          </Group>
        )}
        {p.court && (disc || p.tool === 'floorDisc') && (
          <Group title={t('円柱')}>
            <Num label={t('厚み（m）')} value={disc ? disc.z : p.style.discHeight ?? 0.2} min={0} max={5} step={0.1} disabled={p.disabled}
              onChange={z => (disc && sel ? p.onChange(reshapeDisc(p.annotations, sel.id, p.court!, { z }, p.dolls ? frame : undefined)) : p.onStyle({ ...p.style, discHeight: z }))} />
            {disc && sel && (
              <Num label={t('半径（m）')} value={disc.r} min={0.1} max={9} step={0.1} disabled={p.disabled}
                onChange={r => p.onChange(reshapeDisc(p.annotations, sel.id, p.court!, { r }, p.dolls ? frame : undefined))} />
            )}
          </Group>
        )}
        {fillKinds && (
          <Group title={t('塗り')}>
            <label className="check"><input type="checkbox" checked={!!v.fill} aria-label={t('塗りつぶす')} disabled={p.disabled}
              onChange={e => set({ fill: e.target.checked ? v.fill ?? '#EF4444' : null })} /> {t('塗る')}</label>
            {v.fill && <ColorPick label={t('塗りの色')} value={v.fill} onChange={fill => set({ fill })} disabled={p.disabled} />}
            {v.fill && <Pct label={t('塗りの透明度')} value={1 - v.fillOpacity} onChange={t => set({ fillOpacity: Math.round((1 - t) * 100) / 100 })} disabled={p.disabled} />}
          </Group>
        )}
        {textKinds && (
          <Group title={t('テキスト')}>
            <ColorPick label={t('文字の色')} value={sel ? v.color : textStyle(p.style).color} disabled={p.disabled}
              onChange={color => (sel ? set({ color }, isText) : p.onStyle({ ...p.style, textColor: color }))} />
            <Num label={t('サイズ')} value={v.size} min={10} max={160} step={2} onChange={size => set({ size })} disabled={p.disabled} />
            <label className="check"><input type="checkbox" checked={v.bold} onChange={e => set({ bold: e.target.checked })} disabled={p.disabled} /> {t('太字')}</label>
            <label className="check"><input type="checkbox" checked={v.outline} onChange={e => set({ outline: e.target.checked })} disabled={p.disabled} /> {t('縁取り')}</label>
            {sel && <select value={v.font} aria-label={t('フォント')} title={t('フォント')} disabled={p.disabled} onChange={e => set({ font: e.target.value || null }, isText)}>
              <option value="">{t('標準のフォント')}</option>
              {[...new Set([...FONTS, ...(v.font ? [v.font] : [])])].map(f => <option key={f} value={f} style={{ fontFamily: `"${f}"` }}>{f}</option>)}
            </select>}
            <label className="check"><input type="checkbox" checked={!!v.box} aria-label={t('枠付き')} disabled={p.disabled}
              onChange={e => set({ box: e.target.checked ? { ...DEFAULT_TEXT_BOX } : null })} /> {t('枠付き')}</label>
            {/* On the floor: the text lies on the fitted court in its perspective; its corners can then be dragged. */}
            {sel?.kind === 'text' && p.court && (() => {
              // Laid flat on the floor or stood up on it, from where the text is now (flat on the picture).
              const mode = !sel.quad ? 'flat' : sel.stand ? 'stand' : 'floor'
              const flat = withTextQuad(sel, null)
              const lay = mode === 'floor' ? null : layTextOnFloor(measure(), flat, p.court, frame.w, frame.h)
              const stand = mode === 'stand' ? null : standTextOnFloor(measure(), flat, p.court, frame.w, frame.h)
              return (
              <>
                <select value={mode} aria-label={t('床との向き')} disabled={p.disabled}
                  title={t('文字をコートの床に寝かせるか、床に立たせる（文字を床の上に置くと使えます）')}
                  onChange={e => update(e.target.value === 'floor' && lay ? lay : e.target.value === 'stand' && stand ? stand : withTextQuad(sel, null))}>
                  <option value="flat">{t('画面に平ら')}</option>
                  <option value="floor" disabled={mode !== 'floor' && !lay}>{t('床に沿わせる')}</option>
                  <option value="stand" disabled={mode !== 'stand' && !stand}>{t('床に立たせる')}</option>
                </select>
                {mode === 'floor' && (
                  <button disabled={p.disabled} title={t('文字を上下左右逆にする（反対側から読む向き）')}
                    onClick={() => { const q = sel.quad!; update(withTextQuad(sel, [q[3], q[2], q[1], q[0]])) }}>{t('180°回転')}</button>
                )}
              </>
              )
            })()}
          </Group>
        )}
        {textKinds && v.box && (
          <Group title={t('文字の枠')}>
            <label className="check"><input type="checkbox" checked={!!v.box.fill} aria-label={t('枠を塗る')} disabled={p.disabled}
              onChange={e => setBox({ fill: e.target.checked ? '#0F172A' : null })} /> {t('塗る')}</label>
            {v.box.fill && <ColorPick label={t('枠の塗り')} value={v.box.fill} onChange={fill => setBox({ fill })} disabled={p.disabled} />}
            {v.box.fill && <Pct label={t('枠の透明度')} value={1 - v.box.fillOpacity} onChange={t => setBox({ fillOpacity: Math.round((1 - t) * 100) / 100 })} disabled={p.disabled} />}
            <label className="check"><input type="checkbox" checked={!!v.box.stroke} aria-label={t('枠線')} disabled={p.disabled}
              onChange={e => setBox({ stroke: e.target.checked ? '#FFFFFF' : null })} /> {t('枠線')}</label>
            {v.box.stroke && <ColorPick label={t('枠線の色')} value={v.box.stroke} onChange={stroke => setBox({ stroke })} disabled={p.disabled} />}
            {v.box.stroke && <Num label={t('枠線の太さ')} value={v.box.strokeWidth} min={1} max={20} step={1} onChange={strokeWidth => setBox({ strokeWidth })} disabled={p.disabled} />}
            <Num label={t('余白')} value={v.box.padding} min={0} max={60} step={2} onChange={padding => setBox({ padding })} disabled={p.disabled} />
          </Group>
        )}
        {sel && !p.cardMode && <Group title={t('表示')}>
          {sel && !p.cardMode && (
            <span className="fade-fields" title={t('出るときに透明から、消えるときに透明へ（秒）。0 でなし')}>
              <Num label={t('フェードイン')} value={sel.fadeIn ?? 0} min={0} max={5} step={0.1} disabled={p.disabled || !!sel.drawIn}
                onChange={v => { const { fadeIn: _f, ...rest } = sel; update((v > 0 ? { ...rest, fadeIn: v } : rest) as Annotation) }} />
              <Num label={t('アウト')} value={sel.fadeOut ?? 0} min={0} max={5} step={0.1} disabled={p.disabled}
                onChange={v => { const { fadeOut: _f, ...rest } = sel; update((v > 0 ? { ...rest, fadeOut: v } : rest) as Annotation) }} />
              <span className="muted">{t('秒')}</span>
            </span>
          )}
          {sel && !p.cardMode && (
            <span className="fade-fields" title={t('描くアニメーションの秒数。0 でなし')}>
              <Num label={t('描くアニメーション')} value={sel.drawIn ?? 0} min={0} max={5} step={0.1} disabled={p.disabled}
                onChange={v => { const { drawIn: _d, ...rest } = sel; update((v > 0 ? { ...rest, drawIn: v } : rest) as Annotation) }} />
              <span className="muted">{t('秒')}</span>
              <Help text={[t('出るときに、線は始点から伸び、枠は一周して描かれる（秒）。三角形（コーン）は先端の打点から開きながら浮かび上がる。文字と画像は浮かび上がる。0 でなし')]} />
              <select aria-label={t('目立たせる')} value={emphasisOf(sel) ?? ''} disabled={p.disabled}
                title={t('表示中くり返して目を引く。パルス: ふくらんで戻る／点滅: 消えてまた出る／波紋: 輪が広がって消える（矢印は先から）')}
                onChange={e => update(withEmphasis(sel, (e.target.value || undefined) as Emphasis | undefined))}>
                <option value="">{t('目立たせる: なし')}</option>
                <option value="pulse">{t('パルス')}</option>
                <option value="blink">{t('点滅')}</option>
                <option value="ripple">{t('波紋')}</option>
              </select>
            </span>
          )}
          {sel && !p.cardMode && (
            <select aria-label={t('表示範囲')} value={scope} disabled={p.disabled} className={`scope-${scope}`}
              title={t('このクリップだけ／このマーカーのすべてのクリップ／このシーンのすべてのクリップ／この動画のすべてのクリップ')}
              onChange={e => p.onScope(sel.id, e.target.value as AnnScope)}>
              <option value="clip">{t('表示: このクリップ')}</option>
              {(p.marker || scope === 'marker') && <option value="marker">{t('表示: マーカー全体{0}', p.marker ? t('（{0}）', p.marker) : '')}</option>}
              <option value="scene">{t('表示: シーン全体')}</option>
              {(p.canVideo || scope === 'video') && <option value="video">{t('表示: 動画全体')}</option>}
            </select>
          )}
        </Group>}
        {(() => {
          // A silhouette's pose: of the next one drawn while drawing them, else of the one picked (and the
          // next ones drawn take it too).
          const figure = p.tool !== 'figure' && sel?.kind === 'polygon' ? sel.figure : undefined
          if (!figure && p.tool !== 'figure') return null
          const now: Pose = figure ?? p.style.pose ?? 'receive'
          const POSES: [Pose, string][] = [['receive', t('レシーブ')], ['block', t('ブロック')]] // the older wide-legged stance is not offered
          return <Group title={t('姿勢')}>
            <div className="segmented" role="radiogroup" aria-label={t('姿勢')}>
              {POSES.map(([pose, label]) => <button key={pose} role="radio" aria-checked={now === pose} className={now === pose ? 'on' : ''} disabled={p.disabled}
                onClick={() => { if (sel && figure) update(setPose(sel, pose)); p.onStyle({ ...p.style, pose }) }}>{label}</button>)}
            </div>
          </Group>
        })()}
        {(() => {
          // A mannequin's pose and the way it faces: of the one picked, else of the next one placed. The next
          // one's pose stays as it was while a placed one is changed.
          const doll = sel?.kind === 'polygon' ? sel.doll : undefined
          if (!p.dolls || (!doll && p.tool !== 'doll')) return null
          if (doll?.pose === 'ball') return <Group title={t('ボール')}>
            <Pct label={t('高さ')} value={liftOf(doll) / BALL.most} disabled={p.disabled} cm={BALL.most * 100}
              onChange={v => { if (sel) update(p.dolls!.redo(sel, { lift: Math.round(v * BALL.most * 100) / 100 })) }} />
          </Group>
          const now: DollPose = doll?.pose ?? p.style.doll ?? 'receive'
          const redo = (change: { pose?: DollPose; face?: number; lift?: number }) => { if (sel && doll) update(p.dolls!.redo(sel, change)) }
          const names: Record<Exclude<DollPose, 'ball'>, string> = { stand: t('立ち'), wait: t('レシーブ構え'), receive: t('レシーブ'), dive: t('フライング'), set: t('トス'), approach: t('助走'), spike: t('スパイク'), ready: t('ブロック構え'), block: t('ブロック'), serve: t('サーブ') }
          return <Group title={doll ? t('選んだマネキン') : t('次に置くマネキン')}>
            <div className="segmented doll-poses" role="radiogroup" aria-label={t('姿勢')}>
              {DOLL_POSES.map(pose => <button key={pose} role="radio" aria-checked={now === pose} className={now === pose ? 'on' : ''} disabled={p.disabled}
                onClick={() => { if (doll) redo({ pose }); else p.onStyle({ ...p.style, doll: pose }) }}>{names[pose]}</button>)}
            </div>
            {doll && <div className="segmented" aria-label={t('向き')}>
              <button disabled={p.disabled} title={t('左に回す')} onClick={() => redo({ face: doll.face - 15 })}>⟲</button>
              <button disabled={p.disabled} title={t('ネットの方を向く')} onClick={() => redo({ face: facingNet(doll.at[1]) })}>{t('ネット向き')}</button>
              <button disabled={p.disabled} title={t('右に回す')} onClick={() => redo({ face: doll.face + 15 })}>⟳</button>
            </div>}
            {doll && jumps(doll.pose) && <Pct label={t('跳ぶ高さ')} value={liftOf(doll) / LIFT_MOST} disabled={p.disabled} cm={LIFT_MOST * 100}
              onChange={v => redo({ lift: Math.round(v * LIFT_MOST * 100) / 100 })} />}
            {formationRow(p.dolls.stage)}
          </Group>
        })()}
        {(() => {
          // The landings drawn as dots: how big they are.
          const spots = sel?.kind === 'polygon' && sel.spots && !sel.spots.heat ? sel.spots : undefined
          if (!sel || !spots) return null
          return <Group title={t('落下点')}>
            <Num label={t('点の大きさ')} value={spots.size ?? DOT_SIZE} min={2} max={20} step={1} disabled={p.disabled}
              onChange={n => update({ ...sel, spots: { ...spots, size: n } } as Annotation)} />
          </Group>
        })()}
        {sel && !disc && !(sel.kind === 'polygon' && (sel.figure || sel.doll || sel.spots)) && ((isPoints(sel) && sel.points.length > MAX_EDIT_POINTS) || ((sel.kind === 'polyline' || sel.kind === 'freehand') && sel.points.length >= 3) || sel.kind === 'polygon' || sel.kind === 'arrow') && <Group title={t('形')}>
          {sel && isPoints(sel) && sel.points.length > MAX_EDIT_POINTS && (
            <button onClick={() => update(simplify(sel, 2, 1280, 720))} title={t('形を保ったまま点を減らし、頂点を編集できるようにする')}>{t('点を減らす（')}{sel.points.length}{t('点）')}</button>
          )}
          {sel && (sel.kind === 'polyline' || sel.kind === 'freehand') && sel.points.length >= 3 && (
            <button onClick={() => update(setClosed(sel, true))} title={t('始点と終点をつないで多角形にする')}>{t('閉じる')}</button>
          )}
          {sel?.kind === 'polygon' && <button onClick={() => update(setClosed(sel, false))} title={t('多角形を折れ線に戻す')}>{t('開く')}</button>}
          {sel?.kind === 'polygon' && !sel.bend && !sel.disc && !sel.cell && !sel.curtain && <label className="top" title={t('角を丸くする（各角の短い方の辺に対する割合）')}>{t('角の丸み')}
            <input type="range" min={0} max={50} step={5} value={Math.round((sel.round ?? 0) * 100)} disabled={p.disabled}
              onChange={e => { const { round: _r, ...rest } = sel; update(e.target.valueAsNumber ? { ...rest, round: e.target.valueAsNumber / 100 } : rest) }} />
            <span>{Math.round((sel.round ?? 0) * 100)}%</span>
          </label>}
          {sel?.kind === 'arrow' && (sel.c1
            ? <button onClick={() => update(setCurved(sel, false))} title={t('曲線の矢印をまっすぐに戻す')}>{t('まっすぐにする')}</button>
            : <button onClick={() => update(setCurved(sel, true))} title={t('矢印を曲線にする（青い点を動かして曲げる）')}>{t('曲線にする')}</button>)}
        </Group>}
        {sel && (() => {
          // Lining up: a group counts as one object; one object on its own lines up with the picture.
          const units = unitCount(p.annotations, many), one = units < 2
          const align = (how: AlignHow) => p.onChange(alignObjects(p.annotations, many, how, annBoxOf()))
          const spread = (axis: Axis) => p.onChange(distributeObjects(p.annotations, many, axis, annBoxOf()))
          const center = (axis: Axis) => p.onChange(centerInFrame(p.annotations, many, axis, annBoxOf()))
          const ALIGN: [AlignHow, string, string][] = [
            ['left', t('左揃え'), t('画面の左端へ')], ['hcenter', t('左右中央揃え'), t('画面の左右中央へ')], ['right', t('右揃え'), t('画面の右端へ')],
            ['top', t('上揃え'), t('画面の上端へ')], ['vcenter', t('上下中央揃え'), t('画面の上下中央へ')], ['bottom', t('下揃え'), t('画面の下端へ')],
          ]
          return (
            <Group title={t('配置')}>
              <span className="align-btns">
                {ALIGN.map(([how, label, alone]) => (
                  <button key={how} className="icon-btn" aria-label={label} disabled={p.disabled} onClick={() => align(how)}
                    title={one ? t('{0}（{1}）', label, alone) : label}><AlignIcon how={how} /></button>
                ))}
              </span>
              <span className="align-btns">
                <button className="icon-btn" aria-label={t('左右に等間隔')} disabled={p.disabled || units < 3} onClick={() => spread('x')}
                  title={units < 3 ? t('左右に等間隔（3つ以上を選んだとき）') : t('左右に等間隔')}><SpreadIcon axis="x" /></button>
                <button className="icon-btn" aria-label={t('上下に等間隔')} disabled={p.disabled || units < 3} onClick={() => spread('y')}
                  title={units < 3 ? t('上下に等間隔（3つ以上を選んだとき）') : t('上下に等間隔')}><SpreadIcon axis="y" /></button>
              </span>
              <button disabled={p.disabled} onClick={() => center('x')} title={t('選んだものを、並びはそのままで画面の左右中央へ動かす')}>{t('画面の左右中央')}</button>
              <button disabled={p.disabled} onClick={() => center('y')} title={t('選んだものを、並びはそのままで画面の上下中央へ動かす')}>{t('画面の上下中央')}</button>
            </Group>
          )
        })()}
        {sel && (
          // The order they are drawn in: what is in front hides what is behind it where they overlap.
          <Group title={t('重なり')}>
            {([['front', t('最前面へ'), t('いちばん手前に出す')], ['forward', t('前面へ'), t('ひとつ手前に出す')], ['backward', t('背面へ'), t('ひとつ奥に下げる')], ['back', t('最背面へ'), t('いちばん奥に下げる')]] as [Stack, string, string][]).map(([how, label, title]) => (
              <button key={how} disabled={p.disabled} title={title} onClick={() => p.onChange(restack(p.annotations, many, how))}>{label}</button>
            ))}
          </Group>
        )}
      </div>

      <div className="ann-row">
        {sel && p.cardMode ? (
          <>
            {p.cardScope ? (
              <>
                <select aria-label={t('カードの表示範囲')} value={p.cardScope.of(sel.id)} className={`scope-${p.cardScope.of(sel.id) === 'all' ? 'video' : 'clip'}`}
                  title={t('このカードだけに置くか、この動画のすべての{0}カードに置くか', p.cardScope.kindName)}
                  onChange={e => p.cardScope!.set(sel.id, e.target.value as 'card' | 'all')}>
                  <option value="card">{t('適用先: このカードだけ')}</option>
                  <option value="all">{t('適用先: すべての{0}カード', p.cardScope.kindName)}</option>
                </select>
                <button onClick={() => p.cardScope!.both(sel.id)} title={t('この図形を、すべてのシーンのカードとマーカーのカードに置く。直したあとは、もう一度押すと両方がそろう')}>{t('シーンとマーカーの両方に置く')}</button>
                {p.cardScope.of(sel.id) === 'all' && (
                  <button onClick={() => p.cardScope!.hide(sel.id)} title={t('この図形を、このカードでだけ出さない（ほかのカードには出る）')}>{t('このカードでは出さない')}</button>
                )}
              </>
            ) : !p.noImages && <span className="muted">{t('タイトルカードの上の図形です')}</span>}
            <span className="spacer" />
            {deleteButton}
          </>
        ) : sel && scope !== 'clip' ? (
          <>
            <span className="muted">{scope === 'marker' ? t('マーカー {0} のすべてのクリップ', p.marker ?? '') : scope === 'scene' ? t('このシーンのすべてのクリップ') : t('この動画のすべてのクリップ')}{t('で、最初から最後まで表示します')}</span>
            <span className="spacer" />
            {deleteButton}
          </>
        ) : sel ? (
          <>
            <span className="muted">{t('表示')} {rel(sel.showFrom, t('最初'))} {t('〜')} {rel(sel.showTo, t('最後'))}</span>
            <button onClick={() => update({ ...sel, showFrom: playback.current.time })} title={t('今の再生位置から表示する')}>{t('ここから表示')}</button>
            <button onClick={() => update({ ...sel, showTo: playback.current.time })} title={t('今の再生位置で消す')}>{t('ここで消す')}</button>
            {(sel.showFrom !== undefined || sel.showTo !== undefined) && (
              <button className="link" onClick={() => { const { showFrom: _f, showTo: _t, ...rest } = sel; update(rest as Annotation) }}>{t('クリップ全体で表示')}</button>
            )}
            <span className="spacer" />
            {deleteButton}
          </>
        ) : (
          <span className="hint">
            {p.annotations.length ? t('注釈 {0} 個。選択ツールでクリックすると選べます。つまみで大きさを変え、「頂点の編集」で頂点を動かせます。', p.annotations.length) : t('動画の上をドラッグして描きます。折れ線・多角形はクリックで頂点を置きます。')}
            {getLang() === 'ja' ? '' : ' '}{t('表示時刻の「秒」はクリップの IN からの値です。')}
          </span>
        )}
      </div>
    </div>
  )
}

// Office-like icons for lining up: the line they meet, and two bars of different lengths on it.
function AlignIcon({ how }: { how: AlignHow }) {
  const x = how === 'left' || how === 'hcenter' || how === 'right'
  const at = how === 'left' || how === 'top' ? 2 : how === 'right' || how === 'bottom' ? 14 : 8
  const bar = (len: number, off: number) => {
    const s = how === 'left' || how === 'top' ? at : how === 'right' || how === 'bottom' ? at - len : at - len / 2
    return x ? <rect x={s} y={off} width={len} height={3.5} rx={0.5} /> : <rect x={off} y={s} width={3.5} height={len} rx={0.5} />
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      {x ? <rect x={at - 0.5} y={1} width={1} height={14} /> : <rect x={1} y={at - 0.5} width={14} height={1} />}
      {bar(11, 3.5)}{bar(7, 9)}
    </svg>
  )
}
function SpreadIcon({ axis }: { axis: Axis }) {
  const r = (p: number, len: number) => (axis === 'x' ? <rect x={p} y={8 - len / 2} width={3} height={len} rx={0.5} /> : <rect x={8 - len / 2} y={p} width={len} height={3} rx={0.5} />)
  return <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">{r(1, 12)}{r(6.5, 7)}{r(12, 10)}</svg>
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <div className="fmt-group"><span className="fmt-title">{title}</span><div className="fmt-body">{children}</div></div>
}


// The base colors, then my colors (colors picked before, kept in the library; right-click one to drop
// it), then the 20 of the palette.
function ColorPick({ label, value, onChange, disabled }: { label: string; value: string; onChange: (c: string) => void; disabled: boolean }) {
  const mine = usePalette().colors.filter(c => !COLORS.includes(c))
  const swatch = (c: string, own: boolean) => (
    <button key={c} role="radio" aria-checked={value.toUpperCase() === c} aria-label={`${label} ${c}`} className={`ann-swatch${value.toUpperCase() === c ? ' on' : ''}${own ? ' mine' : ''}`}
      style={{ background: c }} onClick={() => onChange(c)} disabled={disabled} title={own ? t('{0}（マイカラー。右クリックで外す）', c) : c}
      onContextMenu={own ? e => { e.preventDefault(); void forgetColor(c) } : undefined} />
  )
  return (
    <span className="ann-swatches" role="radiogroup" aria-label={label}>
      {COLORS.map(c => swatch(c, false))}
      {mine.length > 0 && <span className="swatch-sep" aria-hidden />}
      {mine.map(c => swatch(c, true))}
      {!disabled && <PaletteColor value={value.length === 7 ? value : '#FFFFFF'} label={t('{0}（20 色から選ぶ）', label)} onChange={onChange} />}
    </span>
  )
}

function Num({ label, value, min, max, step, onChange, disabled }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; disabled: boolean }) {
  return (
    <label className="check">{label}
      <input type="number" aria-label={label} value={value} min={min} max={max} step={step} disabled={disabled}
        onChange={e => { const n = parseFloat(e.target.value); if (isFinite(n)) onChange(Math.max(min, Math.min(max, n))) }} />
    </label>
  )
}

// Transparency as Office shows it: 0% = solid, 100% = invisible.
// cm: shown as centimetres of that many instead of a percentage.
function Pct({ label, value, onChange, disabled, cm }: { label: string; value: number; onChange: (t: number) => void; disabled: boolean; cm?: number }) {
  return (
    <label className="check fmt-pct">{label}
      <input type="range" aria-label={label} min={0} max={100} step={cm ? 100 / (cm / 5) : 5} value={Math.round(value * 100)} disabled={disabled}
        onChange={e => onChange(+e.target.value / 100)} />
      <span>{cm ? `${Math.round(value * cm)} cm` : `${Math.round(value * 100)}%`}</span>
    </label>
  )
}
