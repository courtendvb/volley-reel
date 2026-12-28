import { PaletteColor } from './PaletteColor'
import { Help, Placement } from './CourtControls'
import { Children, useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_CHART, type ChartScope } from '../../../shared/chart'
import { CourtRuleDialog } from './CourtRuleDialog'
import { CONE_COLOR, DEFAULT_CORNERS, HEAT_OPACITY, RIPPLE_COLOR, RIPPLE_LEAD_MAX, isGradeSkill, markSkill, type CourtFit, type GridStyle, type MarkSkill, type PlayerMarkStyle } from '../../../shared/court'
import type { Match } from '../../../shared/types'
import { DEFAULT_SET_CHART, DEFAULT_SET_COURT, REC_EFFECTS, SCORE_BANDS, SET_COURT_OPACITY_MIN, SET_COURT_SIZE_MAX, SET_COURT_SIZE_MIN, setFilterCount, type SetChartView, type SetCourtLayer, type SetFilter, type SetPhase, type SetShareLook } from '../../../shared/setChart'
import { effectName, skillName } from '../../../shared/labels'
import type { MarkRange } from '../../../shared/markRange'
import { getLang, t } from '../../../shared/i18n'
import { askYes } from './AskDialog'
import { useAnchoredPop } from './anchoredPop'
import { ZOOM_BEFORE_RANGE, ZOOM_BEFORE_SEC, ZOOM_SCALE, ZOOM_SCALE_RANGE, ZOOM_SEC, ZOOM_SEC_RANGE, cleanZoomBefore, cleanZoomScale, cleanZoomSec } from '../../../shared/autoZoom'
import { UiIcon } from './UiIcon'

interface Props {
  match: Match
  style: GridStyle
  onStyle: (s: GridStyle) => void
  fitting: boolean
  onFitting: (on: boolean) => void
  onFit: (fit: CourtFit | null) => void
  onAuto: () => Promise<void>
  onAskNear: () => void // plays the first serve of set 1 and asks which end it came from
  playSkill: string | null // the selected play's skill: its tab of the player marks opens
  setterCalls: { code: string; name?: string }[] // the setter calls in the matches, for the set filter
  // The clip on screen can look its own way (overlayOverride.court): this is its switch. `style` then is how that clip looks,
  // and what is changed here that is the clip's goes to the clip. Not given: no clip to pin to.
  pin?: { on: boolean; onChange: (on: boolean) => void }
  // The same for the clip's whole marker (Reel.markerCourts). Not given: the clip is under no marker.
  markerPin?: { on: boolean; onChange: (on: boolean) => void }
}

// The chart's own settings, shown to the right of its checkbox.
function ChartOptions({ chart: c, onChange }: { chart: NonNullable<GridStyle['chart']>; onChange: (c: NonNullable<GridStyle['chart']>) => void }) {
  return (
    <>
      <select value={c.scope} aria-label={t('チャートの対象')} title={t('チャートに入れるプレー。サーブにアタックコードはないので、同じアタックコードでは全本を出す')} onChange={e => onChange({ ...c, scope: e.target.value as ChartScope })}>
        <option value="code">{t('同じアタックコード')}</option>
        <option value="zone">{t('同じ開始ゾーン')}</option>
        <option value="player">{t('全本')}</option>
        <option value="filter">{t('絞り込みの結果')}</option>
      </select>
      <label className="check"><input type="checkbox" checked={c.points !== false} onChange={e => onChange({ ...c, points: e.target.checked })} /> {t('点')}</label>
      <label className="check"><input type="checkbox" checked={c.lines} onChange={e => onChange({ ...c, lines: e.target.checked })} /> {t('線')}</label>
      <label className="check"><input type="checkbox" checked={!!c.heat} onChange={e => onChange({ ...c, heat: e.target.checked })} /> {t('ヒートマップ')}</label>
      {c.lines && <label className="check">{t('線の濃さ')} <input type="range" min={0.1} max={1} step={0.05} value={c.lineOpacity ?? 0.7} aria-label={t('線の濃さ')} onChange={e => onChange({ ...c, lineOpacity: +e.target.value })} /></label>}
      <label className="check"><input type="checkbox" checked={c.stats} onChange={e => onChange({ ...c, stats: e.target.checked })} /> {t('データ')}</label>
      <label className="check"><input type="checkbox" checked={c.name} onChange={e => onChange({ ...c, name: e.target.checked })} /> {t('名前')}</label>
      <select value={c.followCourt ? 'court' : c.flip ? 'down' : 'up'} aria-label={t('チャートの向き')} title={t('打った側のエンドラインの位置。「コートの向きに合わせる」は、手前の選手なら下にします')}
        onChange={e => { const { flip: _f, followCourt: _c, ...rest } = c; const v = e.target.value; onChange(v === 'court' ? { ...rest, followCourt: true } : v === 'down' ? { ...rest, flip: true } : rest) }}>
        <option value="up">{t('打った側を上')}</option>
        <option value="down">{t('打った側を下')}</option>
        <option value="court">{t('コートの向きに合わせる')}</option>
      </select>
      <Placement corner={c.corner} scale={c.scale} cornerLabel={t('チャートの位置')} scaleLabel={t('チャートの大きさ')} onCorner={corner => onChange({ ...c, corner })} onScale={scale => onChange({ ...c, scale })} />
    </>
  )
}

// One thing that can be shown: its checkbox at the left, its own settings at the right (only while it is on),
// so what turns it on and what shapes it are on the same row.
function Layer({ label, title, on, onToggle, help, children }: { label: string; title?: string; on: boolean; onToggle: (on: boolean) => void; help?: string[]; children?: React.ReactNode }) {
  // Off, or on with nothing to set, a layer is a chip that shares its row; with settings open it takes the whole row.
  const wide = on && Children.toArray(children).length > 0
  return (
    <div className={`court-layer-row${on ? ' on' : ''}${wide ? ' wide' : ''}`}>
      <label className="check layer-main" title={title}><input type="checkbox" checked={on} onChange={e => onToggle(e.target.checked)} /> {label}</label>
      <div className="layer-opts">{on && children}{on && help && <Help text={help} />}</div>
    </div>
  )
}

// A group of the bar that folds to its heading (with how many things are on in it). Kept open or shut between runs,
// so the groups that are rarely touched stay out of the way.
function Fold({ id, title, tip, count, children }: { id: string; title: string; tip: string; count: number; children: ReactNode }) {
  const key = `vr.courtFold.${id}`
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(key) !== '0' } catch { return true } })
  return (
    <details className="court-group court-fold" open={open}
      onToggle={e => { const o = (e.currentTarget as HTMLDetailsElement).open; setOpen(o); try { localStorage.setItem(key, o ? '1' : '0') } catch { /* private mode: not kept */ } }}>
      <summary className="court-group-head" title={tip}>{title}{count > 0 && <span className="mark-count">{count}</span>}</summary>
      {children}
    </details>
  )
}

// セット is also a set of the match ("Set" in Spanish too); the skill is el armado there.
const MARK_TABS: [MarkSkill, string][] = [['S', t('サーブ')], ['A', t('アタック')], ['E', ['ja', 'en'].includes(getLang()) ? t('セット') : skillName('E')]]
const tabName = (k: MarkSkill) => MARK_TABS.find(([x]) => x === k)![1]

// The court grid for the match on screen: fit its corners, what to show, which team is near. What
// is laid over the selected play from the player's other plays is set for each kind of play on its
// own tab (a serve, an attack, a set), with only what applies to it; the selected play's tab opens.
export function CourtBar({ match, style: s, onStyle, fitting, onFitting, onFit, onAuto, onAskNear, playSkill, setterCalls, pin, markerPin }: Props) {
  const [ruleOpen, setRuleOpen] = useState(false)
  const selected = markSkill(playSkill), grading = isGradeSkill(playSkill)
  // The tabs of the player's marks: a serve, an attack, a set, and the receptions and digs (RD), which go by evaluation.
  const [openTab, setTab] = useState<MarkSkill | 'RD'>(grading ? 'RD' : selected ?? 'A')
  useEffect(() => { if (grading) setTab('RD'); else if (selected) setTab(selected) }, [selected, grading])
  // A clip that looks its own way has the marks of its own kind of play only: the other tabs are the tab's.
  const pinned = !!pin?.on
  // Where a change below goes: every clip (the tab's settings), the marker's clips, or this clip alone.
  const scope: 'all' | 'marker' | 'clip' = pinned ? 'clip' : markerPin?.on ? 'marker' : 'all'
  const toScope = async (to: 'all' | 'marker' | 'clip') => {
    if (to === scope) return
    if (to === 'clip') { pin?.onChange(true); return }
    // Leaving the clip's (or the marker's) own look throws it away: asked first, as it can't be got back.
    const drops = scope === 'clip' ? t('このクリップ') : to === 'all' ? t('このマーカー') : null
    if (drops && !await askYes({ title: t('「{0}」用の表示を消しますか？', drops), body: t('「{0}」だけに合わせた表示の設定は消え、{1}の設定に戻ります。あとから元には戻せません。', drops, to === 'all' ? t('すべてのクリップ') : t('このマーカー')), yes: t('消して切り替える'), danger: true })) return
    if (pinned) pin?.onChange(false)
    if (to === 'marker' && !markerPin?.on) markerPin?.onChange(true)
    if (to === 'all' && markerPin?.on) markerPin.onChange(false)
  }
  // The selected play's kind: what does not apply to it (a ripple on a dig...) is not shown. With no play, all is.
  const fits = (...skills: string[]) => !playSkill || skills.includes(playSkill)
  // What is on but not shown for this play: said under the layers, so it isn't lost.
  const hiddenOn = [
    s.ripple && !fits('S', 'A') && t('着弾の演出'),
    s.setBall && !fits('E', 'A') && t('セットの軌道'),
    s.setSpot && !fits('A') && t('セット位置'),
    s.touchGrade && !fits('R', 'D') && t('評価'),
  ].filter((x): x is string => !!x)
  const tab: MarkSkill | 'RD' = grading && openTab === 'RD' ? 'RD' : pinned && selected ? selected : openTab
  const markTab: MarkSkill = tab === 'RD' ? selected ?? 'A' : tab
  const m: PlayerMarkStyle = s.bySkill?.[markTab] ?? {}
  const g = s.grades ?? {}
  const putGrades = (next: NonNullable<GridStyle['grades']>) => { const { grades: _g, ...rest } = s; onStyle(next.dots || next.zones ? { ...rest, grades: next } : rest) }
  const put = <K extends keyof PlayerMarkStyle>(key: K, value: PlayerMarkStyle[K] | undefined) => {
    const { [key]: _old, ...rest } = m
    onStyle({ ...s, bySkill: { ...s.bySkill, [markTab]: value === undefined ? rest : { ...rest, [key]: value } } })
  }
  const [gear, setGear] = useState(false)
  const gearPop = useAnchoredPop<HTMLSpanElement>(gear, 'above-right')
  const [finding, setFinding] = useState(false)
  const [prepOpen, setPrepOpen] = useState(false) // コートの準備 folded unless opened (or while fitting)
  const autoButton = (after?: () => void) => (
    <button disabled={finding} title={t('動画の中のコートの線を探して、四隅の候補を置きます。少し時間がかかります。最後は線に合っているか確かめてください')}
      onClick={async () => { if (match.court && !await askYes({ title: t('今の四隅を置き換えますか？'), body: t('動画からコートの線を探し直します。手で合わせた四隅は、新しい候補に変わります。'), yes: t('置き換える'), danger: true })) return; after?.(); setFinding(true); void onAuto().finally(() => setFinding(false)) }}>{finding ? t('探しています…') : t('自動で合わせる')}</button>
  )
  const fit = match.court
  const [home, away] = match.teams

  if (!fit) {
    return (
      <div className="ann-row court-bar">
        <span className="field-label">{t('コート')}</span>
        <button onClick={() => { onFit({ corners: DEFAULT_CORNERS, nearSet1: '*' }); onFitting(true) }}
          title={t('動画のコートにゾーンのグリッドを重ねます。四隅を一度合わせると、この試合では保存されます')}>{t('グリッドを合わせる')}</button>
        {autoButton()}
      </div>
    )
  }

  const points = s.playZones && s.detail === 'point' // the 座標 view: clicks, flights, heights
  const animate = (
    <label className="check" title={t('オン: プレーに合わせて放物線が伸びる。オフ: クリップの間、放物線の全体を出したままにする')}>
      <input type="checkbox" checked={!s.flightStill} onChange={e => onStyle({ ...s, flightStill: !e.target.checked })} /> {t('アニメーション')}</label>
  )
  const ripple = s.ripple
  const forecast = (
    <label className="check" title={t('サーブ・アタックの前に、軌道の予告線・着弾点・カウントを出す')}>
      <input type="checkbox" checked={s.forecast !== false} onChange={e => { const { forecast: _f, ...rest } = s; onStyle(e.target.checked ? rest : { ...rest, forecast: false }) }} /> {t('先読み')}</label>
  )
  return (
    <div className="court-bar">
      {/* 1. What the one selected play shows. */}
      <Fold id="one" title={t('このプレー')} tip={t('一覧やシーンで選んだプレー 1 本の表示')} count={[s.playZones, s.ripple, s.setSpot, s.touchGrade].filter(Boolean).length}>
        {pin && (
          <div className="ann-row court-scope">
            <span className="field-label" title={t('下の表示の変更が、どのクリップに入るか。グリッドと手前のチームは、いつも試合の設定です')}>{t('変更の範囲')}</span>
            <div className="segmented" role="radiogroup" aria-label={t('変更の範囲')}>
              <button role="radio" aria-checked={scope === 'all'} className={scope === 'all' ? 'on' : ''} onClick={() => void toScope('all')}
                title={t('この試合の、別の表示にしていないクリップすべて')}>{t('すべてのクリップ')}</button>
              {markerPin && <button role="radio" aria-checked={scope === 'marker'} className={scope === 'marker' ? 'on' : ''} onClick={() => void toScope('marker')}
                title={t('このマーカーのクリップすべてを、下の表示の別の設定にする（あとで足したクリップにも効く）')}>{t('このマーカー')}</button>}
              <button role="radio" aria-checked={scope === 'clip'} className={scope === 'clip' ? 'on' : ''} onClick={() => void toScope('clip')}
                title={t('このクリップだけ、下の表示を別の設定にする（あとで「表示」を変えても変わらない）')}>{t('このクリップ')}</button>
            </div>
          </div>
        )}
        <div className="court-layers">
        <Layer label={t('ゾーン')} title={t('選んだプレーの開始ゾーン（緑）と終了ゾーン（赤）')} on={s.playZones} onToggle={on => onStyle({ ...s, playZones: on })}
          help={[t('選んだプレーの開始ゾーン（緑）と終了ゾーン（赤）を塗ります。'), t('・サブゾーン: ゾーンを A〜D の4つに分けて塗ります。DVW にない場合はゾーン全体です。'), t('・座標: スカウトがクリックした位置を点で出します。レセプションとディグは、ボールが来た位置です。'), t('・打点の高さは設定の「打点とネットの高さ」で変えられます。'), t('・座標がないプレーは、ゾーンの中央を白抜きの点と破線で示します。')]}>
          <select value={s.detail} aria-label={t('ゾーンの細かさ')} title={t('ゾーンの細かさ')} onChange={e => onStyle({ ...s, detail: e.target.value as GridStyle['detail'] })}>
            <option value="zone">{t('ゾーン')}</option>
            <option value="sub">{t('サブゾーン')}</option>
            <option value="point">{t('座標（点）')}</option>
          </select>
          {points && (
            <>
              <label className="check" title={t('矢印の代わりに放物線の軌道を描く（時刻が秒単位なので、実際のボールとは重ならない）')}>
                <input type="checkbox" checked={!!s.flight} onChange={e => onStyle({ ...s, flight: e.target.checked })} /> {t('軌道（放物線）')}</label>
              {s.flight && animate}
              {s.flight && !s.flightStill && forecast}
              <label className="check" title={t('サーブ・アタックの打点は空中にあるので、真下の床からそこまで点線を引き、床に輪を出す')}>
                <input type="checkbox" checked={!s.noLift} onChange={e => onStyle({ ...s, noLift: !e.target.checked })} /> {t('打点の高さの線')}</label>
            </>
          )}
        </Layer>
        {fits('S', 'A') && <Layer label={t('着弾の演出')} title={t('選んだサーブ・アタックの着弾点に演出を出す')} on={!!ripple}
          onToggle={on => { const { ripple: _r, ...rest } = s; onStyle(on ? { ...rest, ripple: true } : rest) }}
          help={[t('選んだサーブ・アタックの着弾点に、約3秒の演出を出します。'), t('・調整: 着弾の時刻は推定です。映像とずれるときは「秒前」を変えます（マイナスで遅らせます）。')]}>
          <select aria-label={t('着弾の演出の種類')} value={s.rippleKind ?? 'ripple'} onChange={e => { const { rippleKind: _k, ...rest } = s; onStyle(e.target.value === 'ripple' ? rest : { ...rest, rippleKind: e.target.value as GridStyle['rippleKind'] }) }}>
            <option value="ripple">{t('波紋')}</option><option value="lock">{t('ロックオン')}</option><option value="flash">{t('閃光')}</option><option value="trail">{t('軌跡の残光')}</option>
          </select>
          <PaletteColor label={t('波紋の色')} value={s.rippleColor ?? RIPPLE_COLOR} onChange={c => onStyle({ ...s, rippleColor: c })} />
          <label className="check" title={t('波紋を着弾の何秒前に出すか')}>{t('着弾の')}
            <input type="number" className="num-short" min={-RIPPLE_LEAD_MAX} max={RIPPLE_LEAD_MAX} step={0.1} value={s.rippleLead ?? 0} aria-label={t('波紋を着弾の何秒前に出すか')}
              onChange={e => { const n = parseFloat(e.target.value); if (!Number.isFinite(n)) return; const { rippleLead: _l, ...rest } = s; const v = Math.round(Math.max(-RIPPLE_LEAD_MAX, Math.min(RIPPLE_LEAD_MAX, n)) * 10) / 10; onStyle(v ? { ...rest, rippleLead: v } : rest) }} />
            {t('秒前に出す')}</label>
        </Layer>}
        <Layer label={t('オート・ズーム')} title={t('選んだプレーの選手に、ボールに触る前後だけ映像を寄せる')} on={!!s.zoom}
          onToggle={on => { const { zoom: _z, ...rest } = s; onStyle(on ? { ...rest, zoom: true } : rest) }}
          help={[t('ボールに触る前後だけ、その選手に映像を寄せます。'), t('・調整: 寄るのが遅いときは「秒前から」を大きくします。'), t('・位置はスカウトの入力をもとにするため、選手が中央からずれることがあります。'), t('・スコアボードとテロップは拡大されません。')]}>
          <label className="check" title={t('ズームの倍率')}>{t('倍率')}
            <input type="number" className="num-short" min={ZOOM_SCALE_RANGE.min} max={ZOOM_SCALE_RANGE.max} step={ZOOM_SCALE_RANGE.step} value={s.zoomScale ?? ZOOM_SCALE} aria-label={t('ズームの倍率')}
              onChange={e => { const v = cleanZoomScale(parseFloat(e.target.value)); if (v === undefined) return; const { zoomScale: _s, ...rest } = s; onStyle(v === ZOOM_SCALE ? rest : { ...rest, zoomScale: v }) }} />
            {t('倍')}</label>
          <label className="check" title={t('ズームを始める時刻と長さ。映像が DVW の時刻より遅れて見えるときは、秒前を大きくする')}>{t('触る')}
            <input type="number" className="num-short" min={ZOOM_BEFORE_RANGE.min} max={ZOOM_BEFORE_RANGE.max} step={ZOOM_BEFORE_RANGE.step} value={s.zoomBefore ?? ZOOM_BEFORE_SEC} aria-label={t('ズームを触る何秒前から始めるか')}
              onChange={e => { const v = cleanZoomBefore(parseFloat(e.target.value)); if (v === undefined) return; const { zoomBefore: _v, ...rest } = s; onStyle(v === ZOOM_BEFORE_SEC ? rest : { ...rest, zoomBefore: v }) }} />
            {t('秒前から')}
            <input type="number" className="num-short" min={ZOOM_SEC_RANGE.min} max={ZOOM_SEC_RANGE.max} step={ZOOM_SEC_RANGE.step} value={s.zoomSec ?? ZOOM_SEC} aria-label={t('ズームを何秒間出すか')}
              onChange={e => { const v = cleanZoomSec(parseFloat(e.target.value)); if (v === undefined) return; const { zoomSec: _v, ...rest } = s; onStyle(v === ZOOM_SEC ? rest : { ...rest, zoomSec: v }) }} />
            {t('秒間')}</label>
        </Layer>
        {fits('E', 'A') && <Layer label={t('セットの軌道')} title={t('選んだセット（アタックなら直前のセット）の実際のボールを、軌道に沿って点々と並べる')} on={!!s.setBall}
          onToggle={on => { const { setBall: _b, ...rest } = s; onStyle(on ? { ...rest, setBall: true } : rest) }}
          help={[t('セットの実際のボールを、軌道に沿って並べます。アタックを選ぶと、直前のセットが対象です。'), t('・表示まで数秒かかります。'), t('・使えないとき: カメラが動く映像。'), t('・手前を横切るセッターの手やアタッカーが、一緒に写ることがあります。')]} />}
        {fits('A') && <Layer label={t('セット位置')} title={t('選んだアタックの前のセットを上げた位置に、S の印を出す')} on={!!s.setSpot}
          onToggle={on => { const { setSpot: _s, ...rest } = s; onStyle(on ? { ...rest, setSpot: true } : rest) }}
          help={[t('アタックの前のセットを上げた位置に、S の印を出します。'), t('・DVW にセットの座標がないときは、ゾーンの中央に白抜きの印を出します。ゾーンもないときは出ません。')]} />}
        {fits('R', 'D') && <Layer label={t('評価')} title={t('選んだレセプション・ディグに触れた瞬間、触った位置に評価（# + ! − / =）を出す')} on={!!s.touchGrade}
          onToggle={on => { const { touchGrade: _t, ...rest } = s; onStyle(on ? { ...rest, touchGrade: true } : rest) }}
          help={[t('レセプション・ディグに触れた瞬間から約 3 秒、触った位置の上に評価の記号を出します。'), t('・色: # + は緑、! は黄、− / は橙、= は赤。'), t('・DVW に触った位置の座標がないときは、ゾーンの中央に出します。')]} />}
        </div>
        {hiddenOn.length > 0 && <p className="muted small court-hidden-on" title={t('そのプレーを選ぶと、ここに出ます')}>
          {t('ほかのプレー用に {0} 件オン：{1}', hiddenOn.length, hiddenOn.join('・'))}</p>}
        {fits('S', 'A') && <div className="ann-row court-sub">
          <span className="court-sub-label" title={t('選んだサーブ・アタックが着弾したあとに、DVW の評価から結果を出す')}>{t('着弾のあと')}</span>
          {([
            ['resultMark', '結果アイコン', '着弾点の上に結果を出す。エース・決定は星、ミスは×、ブロックされたは盾、続行は評価記号（+ ! − /）そのもの'],
            ['resultTint', '色分け', '着弾の瞬間から、軌跡と着弾点を結果の色にする（エース・決定は緑、ミス・ブロックされたは赤。続行は変えない）'],
          ] as const).map(([key, label, tip]) => (
            <label key={key} className="check" title={t(tip)}>
              <input type="checkbox" checked={s[key] !== false} onChange={e => { const { [key]: _k, ...rest } = s; onStyle(e.target.checked ? rest : { ...rest, [key]: false }) }} /> {t(label)}</label>
          ))}
        </div>}
      </Fold>

      {/* 2. The selected play's player, over all their matches: per kind of play, and from which plays. A pinned clip of
          another kind of play (a block, a dig...) has no marks of its own to set. */}
      {!(pinned && !selected && !grading) && <Fold id="player" title={t('この選手の傾向')} tip={t('選んだプレーの選手の、全試合の分を重ねる。サーブ・アタック・セット・レセプションとディグで別々に決める')}
        count={MARK_TABS.reduce((n, [k]) => n + Object.entries(s.bySkill?.[k] ?? {}).filter(([key, v]) => key !== 'range' && v).length, 0) + (g.dots ? 1 : 0) + (g.zones ? 1 : 0)}>
        <div className="ann-row mark-tabs-row">
          <div className="segmented" role="tablist" aria-label={t('プレーの種類')}>
            {MARK_TABS.map(([k, label]) => {
              const n = Object.entries(s.bySkill?.[k] ?? {}).filter(([key, v]) => key !== 'range' && v).length
              return (
                <button key={k} role="tab" aria-selected={tab === k} className={`${tab === k ? 'on' : ''}${selected === k ? ' current' : ''}`} onClick={() => setTab(k)}
                  disabled={pinned && selected !== k}
                  title={pinned && selected !== k ? t('このクリップは別の種類のプレーなので、ここは「表示」の設定のままです') : selected === k ? t('いま選んでいるプレー') : t('{0}を選んだときに出すもの', label)}>
                  {label}{n > 0 && <span className="mark-count">{n}</span>}
                </button>
              )
            })}
            <button role="tab" aria-selected={tab === 'RD'} className={`${tab === 'RD' ? 'on' : ''}${grading ? ' current' : ''}`} onClick={() => setTab('RD')}
              disabled={pinned && !grading} title={grading ? t('いま選んでいるプレー') : t('レセプション・ディグを選んだときに出すもの')}>
              {t('レセプション・ディグ')}{(g.dots || g.zones) && <span className="mark-count">{(g.dots ? 1 : 0) + (g.zones ? 1 : 0)}</span>}
            </button>
          </div>
{tab !== 'RD' && <>
          <label className="check" title={t('下の表示に使うプレーの範囲。ふだんは選手の全試合の全本')}>{t('対象')}
            <select value={m.range ?? 'all'} aria-label={t('表示に使うプレーの範囲')} className={m.range ? 'on' : ''}
              title={t('集計の表示（ヒートマップ・チャートなど）に使うプレーの範囲')}
              onChange={e => put('range', e.target.value === 'all' ? undefined : e.target.value as MarkRange)}>
              <option value="all">{t('全試合の全本')}</option>
              <option value="match">{t('この試合だけ')}</option>
              <option value="scene">{t('このシーンだけ')}</option>
              <option value="marker">{t('このマーカーだけ')}</option>
              <option value="rally">{t('このラリーだけ')}</option>
              <option value="filter">{t('検索条件のみ')}</option>
            </select>
          </label>
          {selected !== tab && <span className="muted small">{selected ? t('いま選んでいるのは{0}。この設定は{1}を選んだときに出ます', tabName(selected), tabName(tab)) : t('この設定は{0}を選んだときに出ます', tabName(tab))}</span>}
          </>}
          {tab === 'RD' && !grading && <span className="muted small">{t('この設定はレセプション・ディグを選んだときに出ます')}</span>}
        </div>
        {tab === 'RD' && (
          <div className="court-layers">
            <Layer label={t('触った位置の評価')} title={t('その選手のレセプション（ディグ）を、触った位置に評価の記号で並べる')} on={!!g.dots}
              onToggle={on => putGrades({ ...g, dots: on || undefined })}
              help={[t('その選手の全試合のレセプション（ディグを選んだときはディグ）を、触った位置に評価の記号で出します。'), t('・色: # + は緑、! は黄、− / は橙、= は赤。'), t('・座標がないものはゾーンの中で散らし、薄く出します。')]} />
            <Layer label={t('ゾーン別の評価')} title={t('ゾーンごとに # と + の割合と、記号ごとの本数を床に出す')} on={!!g.zones}
              onToggle={on => putGrades({ ...g, zones: on ? 'end' : undefined })}
              help={[t('ゾーンごとに、# と + の割合（大きい数字）と記号ごとの本数を床に出します。割合が高いほど緑、低いほど赤です。'), t('・受けた位置: 選手が触ったゾーンで分けます（得意・苦手なエリア）。'), t('・打たれた位置: サーブ・アタックを打たれたゾーンで分けます（どこからのボールに強いか）。相手コート側に出ます。')]}>
              {playSkill !== 'D' && (
                <select value={g.zones ?? 'end'} aria-label={t('ゾーンの分け方')} title={t('レセプションのゾーンの分け方。ディグはいつも受けた位置で分けます')} onChange={e => putGrades({ ...g, zones: e.target.value as 'end' | 'start' })}>
                  <option value="end">{t('受けた位置')}</option><option value="start">{t('打たれた位置')}</option>
                </select>
              )}
            </Layer>
          </div>
        )}
        {tab === 'RD' && (g.dots || g.zones) && (
          <div className="ann-row grade-filters">
            {playSkill !== 'D' && (
              <label className="check" title={t('レセプションを、受けたサーブの種類で絞る')}>{t('サーブ')}
                <select value={g.serve ?? ''} aria-label={t('サーブの種類で絞る')} onChange={e => { const { serve: _s, ...rest } = g; putGrades(e.target.value ? { ...rest, serve: e.target.value as 'Q' | 'M' | 'H' } : rest) }}>
                  <option value="">{t('すべて')}</option><option value="Q">{t('ジャンプサーブ')}</option><option value="M">{t('ジャンプフローター')}</option><option value="H">{t('フローター')}</option>
                </select></label>
            )}
            {playSkill !== 'R' && (
              <>
                <label className="check" title={t('ディグの直前に自チームのブロックタッチがあったもの。ブロックで向きが変わるので、ふだんは除きます（スカウトが記録したタッチだけ）')}>{t('ブロックタッチ')}
                  <select value={g.block ?? ''} aria-label={t('ブロックタッチの扱い')} onChange={e => { const { block: _b, ...rest } = g; putGrades(e.target.value ? { ...rest, block: e.target.value as 'with' | 'only' } : rest) }}>
                    <option value="">{t('除く')}</option><option value="with">{t('含める')}</option><option value="only">{t('タッチありだけ')}</option>
                  </select></label>
                <label className="check" title={t('ディグを、相手アタックの打ち方で絞る（DVW のアタックの打ち方の記録から）')}>{t('相手の打ち方')}
                  <select value={g.shot ?? ''} aria-label={t('相手の打ち方で絞る')} onChange={e => { const { shot: _h, ...rest } = g; putGrades(e.target.value ? { ...rest, shot: e.target.value as 'hard' | 'soft' } : rest) }}>
                    <option value="">{t('すべて')}</option><option value="hard">{t('強打')}</option><option value="soft">{t('軟打・フェイント')}</option>
                  </select></label>
              </>
            )}
          </div>
        )}
        {tab !== 'RD' && <div className="court-layers">
        {tab !== 'E' && (
          <Layer label={t('ヒートマップ')} on={!!m.heat} onToggle={on => put('heat', on || undefined)}
            title={tab === 'S' ? t('その選手のサーブの落下点の多さを、同じスタートゾーンのものから色で出す。コートをクリックすると近い 5 本を出す') : t('その選手のアタックの落下点の多さを、同じアタックコードのものから色で出す。コートをクリックすると近い 5 本を出す')}>
            <label className="check" title={t('ヒートマップの濃さ。下げると透けて床や選手が見えます。スライドのヒートマップも同じ')}>{t('濃さ')}
              <input type="range" min={0.1} max={1} step={0.05} value={s.heatOpacity ?? HEAT_OPACITY} aria-label={t('ヒートマップの濃さ')} onChange={e => onStyle({ ...s, heatOpacity: +e.target.value })} /> {Math.round((s.heatOpacity ?? HEAT_OPACITY) * 100)}%</label>
          </Layer>
        )}
        {tab === 'S' && (
          <Layer label={t('サーブ軌道')} title={t('その選手のサーブの軌道をすべて、そのサーブと一緒に飛ばす')} on={!!m.serveFlights} onToggle={on => put('serveFlights', on || undefined)}>
            {!(points && s.flight) && animate}
          </Layer>
        )}
        {tab !== 'E' && (
          <Layer label={t('落下点')} on={!!m.landings} onToggle={on => put('landings', on || undefined)}
            title={tab === 'S' ? t('その選手のサーブの落下点を点で出す。点をクリックするとそのプレーへ飛ぶ') : t('その選手の同じアタックコードのアタックの落下点を点で出す。点をクリックするとそのプレーへ飛ぶ')} />
        )}
        {tab === 'A' && (
          <Layer label={t('コーン')} title={t('同じアタックコードの打球の方向を、5 つのコーンと割合で出す（多いほど濃い）')} on={!!m.cones} onToggle={on => put('cones', on || undefined)}>
            <PaletteColor label={t('コーンの色')} value={s.coneColor ?? CONE_COLOR} onChange={c => onStyle({ ...s, coneColor: c })} />
          </Layer>
        )}
        {tab !== 'E' && (
          <Layer label={t('チャート')} title={t('その選手のディレクションチャートを動画に重ねる。落ちた位置を結果ごとの色で出し、本数・決定率なども出す')} on={!!m.chart} onToggle={on => put('chart', on ? DEFAULT_CHART : undefined)}>
            {m.chart && <ChartOptions chart={m.chart} onChange={chart => put('chart', chart)} />}
          </Layer>
        )}
        {tab !== 'S' && (
          <Layer label={t('セット配分チャート')} on={!!m.setChart} onToggle={on => put('setChart', on ? DEFAULT_SET_CHART : undefined)}
            title={tab === 'E' ? t('そのセッターのそのローテーションのトスを、動画の隅にチャートで出す（対象の範囲の分）') : t('アタックの前にトスを上げたセッターの、そのローテーションのセット配分チャートを出す')}
            help={tab === 'E' ? [t('このローテーションのセットの配分を、動画の隅に出します（対象の範囲の分）。'), t('・点の色: Zone4 青、Zone3 緑、Zone2/1 赤、Pipe 紫、SD 黄。'), t('・塗りは決定、白抜きは続行、×は失点です。'), t('・最も多い先は赤枠、少ない先は青枠です。')] : undefined}>
            {m.setChart && (
              <>
                <select value={m.setChart.view ?? 'auto'} aria-label={t('セット配分の見せ方')} title={t('点: トスを上げた位置（DVW にセットの座標が必要）。ゾーン: 行き先ごとの割合。自動: 座標が半分以上あれば点')}
                  onChange={e => { const { view: _v, ...rest } = m.setChart!; const v = e.target.value as SetChartView; put('setChart', v === 'auto' ? rest : { ...rest, view: v }) }}>
                  <option value="auto">{t('自動')}</option><option value="points">{t('トスの位置（点）')}</option><option value="zones">{t('ゾーンだけ（簡略）')}</option>
                </select>
                <label className="check" title={t('オン: ネットを上にして、セッターの側から見る。オフ: ネットを下にして、相手の側から見る')}><input type="checkbox" checked={!!m.setChart.flip} onChange={e => { const { flip: _f, ...rest } = m.setChart!; put('setChart', e.target.checked ? { ...rest, flip: true } : rest) }} /> {t('上下反転')}</label>
                <Placement corner={m.setChart.corner} scale={m.setChart.scale} cornerLabel={t('セット配分の位置')} scaleLabel={t('セット配分の大きさ')}
                  onCorner={corner => put('setChart', { ...m.setChart!, corner })} onScale={scale => put('setChart', { ...m.setChart!, scale })} />
              </>
            )}
          </Layer>
        )}
        {tab !== 'S' && (
          <Layer label={t('コートのセット配分')} title={t('そのセッターのそのローテーションのセット配分を、動画のコートにそのまま重ねる')} on={!!m.setCourt} onToggle={on => put('setCourt', on ? DEFAULT_SET_COURT : undefined)}
            help={[t('このローテーションのセット配分を、動画のコートに重ねます。'), t('・「配分」: 割合が高いほど濃く塗ります。最多は赤枠、最少は青枠です。'), t('・「トスの位置」: セットを上げた位置を点で出します。DVW にセットの座標が必要です。')]}>
            {m.setCourt && (
              <select aria-label={t('コートに重ねるもの')} value={m.setCourt.layer} onChange={e => put('setCourt', { ...m.setCourt!, layer: e.target.value as SetCourtLayer })}>
                <option value="shares">{t('配分')}</option><option value="spots">{t('トスの位置')}</option>
              </select>
            )}
            {m.setCourt?.layer === 'shares' && (
              <select aria-label={t('割合の書き方')} title={t('割合の見せ方。ポール: 札、光のカーテン: 光の高さ、床・立てる: 数字だけ')} value={m.setCourt.look ?? 'poles'}
                onChange={e => put('setCourt', { ...m.setCourt!, look: e.target.value as SetShareLook })}>
                <option value="stand">{t('床に立てる')}</option><option value="poles">{t('ポール')}</option><option value="curtain">{t('光のカーテン')}</option><option value="floor">{t('床に数字')}</option>
              </select>
            )}
            {m.setCourt?.layer === 'shares' && (
              <label className="check" title={t('コートのセット配分の文字（割合と、エリア名のある書き方では名前も）の大きさ')}>{t('文字の大きさ')}
                <input type="range" min={SET_COURT_SIZE_MIN} max={SET_COURT_SIZE_MAX} step={0.1} value={m.setCourt.size ?? 1} aria-label={t('コートのセット配分の文字の大きさ')}
                  onChange={e => { const { size: _z, ...rest } = m.setCourt!; const v = +e.target.value; put('setCourt', v !== 1 ? { ...rest, size: v } : rest) }} /> {Math.round((m.setCourt.size ?? 1) * 100)}%</label>
            )}
            {m.setCourt && (
              <label className="check" title={t('コートのセット配分の濃さ（色・名前・割合）。下げると透けて床や選手が見えます')}>{t('濃さ')}
                <input type="range" min={SET_COURT_OPACITY_MIN} max={1} step={0.05} value={m.setCourt.opacity ?? 1} aria-label={t('コートのセット配分の濃さ')}
                  onChange={e => { const { opacity: _o, ...rest } = m.setCourt!; const v = +e.target.value; put('setCourt', v < 1 ? { ...rest, opacity: v } : rest) }} /> {Math.round((m.setCourt.opacity ?? 1) * 100)}%</label>
            )}
            {m.setCourt && (
              <label className="check" title={t('右下に出る、配分の内容を説明するテロップの言語。アタックとセットで共通です')}>{t('テロップの言語')}
                <select value={s.setNoteLang ?? ''} aria-label={t('テロップの言語')}
                  onChange={e => { const { setNoteLang: _l, ...rest } = s; const v = e.target.value; onStyle(v === 'ja' || v === 'en' ? { ...rest, setNoteLang: v } : rest) }}>
                  <option value="">{t('画面と同じ')}</option><option value="ja">日本語</option><option value="en">English</option>
                </select></label>
            )}
          </Layer>
        )}
        </div>}
        {tab !== 'S' && tab !== 'RD' && (m.setChart || m.setCourt) && (
          <div className="court-layer-row on">
            <span className="layer-main muted small">{t('トスの対象')}</span>
            <div className="layer-opts"><SetFilterButton value={m.setFilter ?? {}} calls={setterCalls} onChange={f => put('setFilter', setFilterCount(f) ? f : undefined)} /></div>
          </div>
        )}
      </Fold>}

      {/* Last, folded: set up once per match (the corners, which team is near) and the grid's colour and width.
          Open while the corners are being fitted, so 完了 is in reach. */}
      <details className="court-group court-prepare" open={prepOpen || fitting} onToggle={e => setPrepOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary className="court-group-head" title={t('四隅、手前のチーム、グリッドの色と太さ。試合ごとに一度合わせれば、ふだんは開かなくてよい')}>{t('コートの準備')}</summary>
        <div className="ann-row">
          <button className={fitting ? 'primary' : ''} onClick={() => onFitting(!fitting)}
            title={t('四隅の丸をドラッグして、コートのエンドラインとサイドラインの交点に合わせます')}>{fitting ? t('完了') : t('四隅を合わせる')}</button>
          {fitting && <button onClick={() => onFit({ ...fit, corners: DEFAULT_CORNERS })} title={t('四隅を画面の中の初めの位置に戻します')}>{t('四隅をリセット')}</button>}
          <label className="check" title={t('第1セットで手前（カメラ側）にいるチーム。セットごとに入れ替わり、第5セットは8点で入れ替わります')}>{t('手前のチーム（第1セット）')}
          <select className="near-team" value={fit.nearSet1} aria-label={t('手前（第1セット）')} onChange={e => onFit({ ...fit, nearSet1: e.target.value as CourtFit['nearSet1'] })}>
            <option value="*">{home.name || home.code}</option>
            <option value="a">{away.name || away.code}</option>
          </select></label>
          <button onClick={() => setRuleOpen(true)} title={t('コートが入れ替わるタイミング。大会のルールに合わせます')}>{t('コートチェンジ…')}</button>
          {ruleOpen && <CourtRuleDialog fit={fit} onFit={onFit} onClose={() => setRuleOpen(false)} />}
          <button onClick={onAskNear} title={t('第1セット最初のサーブを再生して、手前と奥のどちらから打たれたかで手前のチームを決めます')}>{t('サーブで確かめる')}</button>
          <span className="spacer" />
          <span className="ov-gear-wrap" ref={gearPop.anchor}>
            <button className="ov-gear" aria-label={t('グリッドの見た目')} aria-expanded={gear} onClick={() => setGear(g => !g)}><UiIcon name="gear" /></button>
            {gear && (
              <div className="ov-gear-pop" style={gearPop.style} role="dialog" aria-label={t('グリッドの見た目')}>
                <label className="check">{t('色')} <PaletteColor value={s.color} label={t('グリッドの色')} onChange={c => onStyle({ ...s, color: c })} /></label>
                <label className="check">{t('線の太さ')}
                  <input type="number" min={1} max={8} step={1} value={s.lineWidth} onChange={e => { const n = +e.target.value; if (n >= 1 && n <= 8) onStyle({ ...s, lineWidth: n }) }} /> px</label>
                {autoButton(() => setGear(false))}
                <button onClick={() => { setGear(false); onFit(null); onFitting(false) }}>{t('この試合のグリッドを消す')}</button>
              </div>
            )}
          </span>
        </div>
      </details>
    </div>
  )
}

// What the setter's sets are kept to, in a dialog so the row stays short and every choice has room:
// their rotation (the selected play's, all, or some), the other team's rotation, the phase, the
// reception the set came from, the score, and setter calls. The button shows how many are set.
function SetFilterButton({ value: f, calls, onChange }: { value: SetFilter; calls: { code: string; name?: string }[]; onChange: (f: SetFilter) => void }) {
  const [open, setOpen] = useState(false)
  const n = setFilterCount(f)
  const set = (patch: Partial<SetFilter>) => {
    const next = { ...f, ...patch } as SetFilter
    for (const k of Object.keys(next) as (keyof SetFilter)[]) { const v = next[k]; if (v === undefined || (Array.isArray(v) && !v.length)) delete next[k] }
    onChange(next)
  }
  const flip = <T,>(list: T[] | undefined, v: T): T[] => { const l = list ?? []; return l.includes(v) ? l.filter(x => x !== v) : [...l, v] }
  const rots = Array.isArray(f.rot) ? f.rot : []
  const ROTS = [1, 2, 3, 4, 5, 6]
  const chip = (key: string, on: boolean, label: string, toggle: () => void, title?: string) => (
    <label key={key} className={`filter-chip${on ? ' on' : ''}`} title={title}><input type="checkbox" checked={on} onChange={toggle} /> {label}</label>
  )
  return (
    <>
      <button className={n ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(true)} title={t('トスを、ローテ・相手ローテ・フェイズ・レセプション・得点域・セッターコールで絞る')}>{t('絞り込み')}{n ? ` (${n})` : ''}</button>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal set-filter-dialog" role="dialog" aria-label={t('トスの絞り込み')} onClick={e => e.stopPropagation()}>
            <h2>{t('トスの絞り込み')}</h2>
            <div className="set-filter-grid">
              <span className="field-label">{t('ローテ')}</span>
              <div className="set-filter-chips">
                <div className="segmented" role="radiogroup">
                  <button role="radio" aria-checked={!f.rot} className={!f.rot ? 'on' : ''} onClick={() => set({ rot: undefined })}>{t('選んだプレーと同じ')}</button>
                  <button role="radio" aria-checked={f.rot === 'all'} className={f.rot === 'all' ? 'on' : ''} onClick={() => set({ rot: 'all' })}>{t('すべて')}</button>
                </div>
                {ROTS.map(r => chip(`s${r}`, rots.includes(r), `P${r}`, () => set({ rot: flip(rots, r).sort() })))}
              </div>
              <span className="field-label">{t('相手ローテ')}</span>
              <div className="set-filter-chips">{ROTS.map(r => chip(`r${r}`, !!f.oppRots?.includes(r), `P${r}`, () => set({ oppRots: flip(f.oppRots, r).sort() })))}</div>
              <span className="field-label">{t('フェイズ')}</span>
              <div className="set-filter-chips">
                <div className="segmented" role="radiogroup" aria-label={t('フェイズ')}>
                  {([[undefined, t('選んだプレーと同じ'), t('選んだプレーがレセプションからならレセプション、そうでなければトランジション')], ['r', t('レセプション'), t('自チームのレセプションからの攻撃')], ['t', t('トランジション'), t('ディグなどからの攻撃')]] as [SetPhase | undefined, string, string][]).map(([p, label, title]) => {
                    const on = p ? f.phases?.[0] === p : !f.phases?.length
                    // Transition has no reception to keep to: picking it drops those.
                    return <button key={p ?? 'own'} role="radio" aria-checked={on} className={on ? 'on' : ''} title={title} onClick={() => set({ phases: p ? [p] : undefined, ...(p === 't' ? { recs: undefined } : {}) })}>{label}</button>
                  })}
                </div>
              </div>
              <span className="field-label">{t('レセプション')}</span>
              <div className="set-filter-chips">
                {REC_EFFECTS.map(e => chip(`q${e}`, !!f.recs?.includes(e), `${e} ${effectName('R', e)}`, () => set({ recs: REC_EFFECTS.filter(x => x === e ? !f.recs?.includes(e) : f.recs?.includes(x)), ...(f.phases?.[0] === 't' ? { phases: undefined } : {}) })))}
              </div>
              <span className="field-label">{t('得点域')}</span>
              <div className="set-filter-chips">
                {SCORE_BANDS.map(b => chip(b.band, !!f.scores?.includes(b.band), t('{0} 点', b.label), () => set({ scores: SCORE_BANDS.map(x => x.band).filter(x => (x === b.band ? !f.scores?.includes(x) : f.scores?.includes(x))) }), t('セッターのチームのラリー前の得点')))}
              </div>
              <span className="field-label">{t('セッターコール')}</span>
              <div className="set-filter-chips">
                {calls.length ? calls.map(c => chip(c.code, !!f.calls?.includes(c.code), `${c.code}${c.name ? ` ${c.name}` : ''}`, () => set({ calls: flip(f.calls, c.code) }))) : <span className="muted small">{t('DVW にセッターコールがありません')}</span>}
              </div>
            </div>
            <p className="hint">{t('フェイズはいつもレセプションかトランジションのどちらか一方（はじめは選んだプレーと同じ）。ほかの段は、何も選ばなければすべて。レセプションで絞るとレセプションからの攻撃だけ、セッターコールで絞るとコールのないツー（SD）は入りません')}</p>
            <div className="modal-actions">
              {n > 0 && <button className="link" onClick={() => onChange({})}>{t('絞り込みを外す')}</button>}
              <span className="spacer" />
              <button className="primary" onClick={() => setOpen(false)}>{t('閉じる')}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
