// The settings of each thing on the 表示 tab, shown in its row: one choice in sight (main), the rest folded
// under 詳しい設定 (more). The parts over the picture are the video's OverlaySettings; the ones on the court
// the GridStyle, of which a clip or a marker can have some its own way (displayItems.ts itemPins).
import type { ReactNode } from 'react'
import { winForm, type Anchor, type BoardRotation, type OverlaySettings } from '../../../shared/overlay'
import { CONE_COLOR, HEAT_OPACITY, RIPPLE_COLOR, RIPPLE_LEAD_MAX, markSkill, type GridStyle, type PlayerMarkStyle } from '../../../shared/court'
import { marksOf, withMarks, type CourtItem } from '../../../shared/displayItems'
import { SET_COURT_OPACITY_MIN, SET_COURT_SIZE_MAX, SET_COURT_SIZE_MIN, setFilterCount, type SetChartView, type SetCourtLayer, type SetFilter, type SetShareLook } from '../../../shared/setChart'
import type { ChartScope } from '../../../shared/chart'
import type { MarkRange } from '../../../shared/markRange'
import { ZOOM_BEFORE_RANGE, ZOOM_BEFORE_SEC, ZOOM_SCALE, ZOOM_SCALE_RANGE, ZOOM_SEC, ZOOM_SEC_RANGE, cleanZoomBefore, cleanZoomScale, cleanZoomSec } from '../../../shared/autoZoom'
import { t } from '../../../shared/i18n'
import { Placement } from './CourtControls'
import { ANCHORS, SIDE_ANCHORS } from './OverlayDialog'
import { PaletteColor } from './PaletteColor'
import { SetFilterButton } from './SetFilterButton'

export interface RowParts { main?: ReactNode; more?: ReactNode; help?: string[] }

const check = (label: string, value: boolean, on: (v: boolean) => void, title?: string) => (
  <label className="check" title={title}><input type="checkbox" checked={value} onChange={e => on(e.target.checked)} /> {label}</label>
)
const percent = (n: number) => `${Math.round(n * 100)}%`

// ---- over the picture --------------------------------------------------------------------------------
export type OverlayItem = 'scoreboard' | 'playerCaption' | 'figures' | 'serveSpeed' | 'progress' | 'lineup' | 'winProb' | 'clipCount' | 'markerName' | 'reception'

export function overlayParts(id: OverlayItem, s: OverlaySettings, onChange: (s: OverlaySettings) => void): RowParts {
  const set = <K extends keyof OverlaySettings>(key: K, patch: Partial<OverlaySettings[K]>) => onChange({ ...s, [key]: { ...(s[key] as object), ...patch } })
  const place = (key: Exclude<OverlayItem, 'reception' | 'winProb'>, names: [position: string, size: string], choices = ANCHORS): { main: ReactNode; size: ReactNode } => ({
    main: <label className="check">{t('位置')}
      <select value={s[key].anchor} aria-label={names[0]} onChange={e => set(key, { anchor: e.target.value as Anchor })}>
        {choices.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
      </select></label>,
    size: size(s[key].scale, v => set(key, { scale: v }), names[1]),
  })
  const size = (value: number, on: (v: number) => void, label: string) => (
    <label className="check">{t('大きさ')} <input type="range" min={0.6} max={1.6} step={0.1} value={value} aria-label={label} onChange={e => on(+e.target.value)} /> {percent(value)}</label>
  )
  const markerNumber = check(t('マーカー番号'), s.titleCard.showMarkerNumber !== false, v => set('titleCard', { showMarkerNumber: v }), t('タイトルカード・クリップの番号・マーカー名で共通の設定です'))
  const figureScope = <label className="check">{t('統計を集計する試合')}
    <select value={s.figures.scope ?? 'match'} onChange={e => set('figures', { scope: e.target.value === 'project' ? 'project' : undefined })}>
      <option value="match">{t('そのプレーの試合')}</option>
      <option value="project">{t('プロジェクトの全試合')}</option>
    </select></label>
  switch (id) {
    case 'scoreboard': {
      const p = place('scoreboard', [t('スコアボードの位置'), t('スコアボードのサイズ')]), b = s.scoreboard
      return { ...p, more: <>
        {p.size}
        {check(t('セット数'), b.showSets, v => set('scoreboard', { showSets: v }))}
        <label className="check" title={t('ラリーごとに、サーブ側を S4、レセプション側を R1 のように出す（数字はセッターの位置）')}>{t('ローテ番号（S4・R1）')}
          <select value={b.rotation ?? ''} onChange={e => set('scoreboard', { rotation: (e.target.value || undefined) as BoardRotation | undefined })}>
            <option value="">{t('ローテ番号なし')}</option>
            <option value="chip">{t('点数の隣')}</option>
            <option value="ends">{t('ボードの両端')}</option>
            <option value="tabs">{t('チーム名の下のタブ')}</option>
          </select></label>
        {check(t('接戦はサーブ前に強調'), b.pulse, v => set('scoreboard', { pulse: v }))}
        {b.pulse && <>
          <label className="check"><input type="number" className="num-short" min={1} max={40} step={1} value={b.pulseFrom} aria-label={t('強調する点数（以降）')}
            onChange={e => { const n = parseInt(e.target.value, 10); if (n >= 1 && n <= 40) set('scoreboard', { pulseFrom: n }) }} /> {t('点以降')}</label>
          <label className="check"><input type="number" className="num-short" min={0} max={10} step={1} value={b.pulseGap} aria-label={t('強調する点差（以内）')}
            onChange={e => { const n = parseInt(e.target.value, 10); if (n >= 0 && n <= 10) set('scoreboard', { pulseGap: n }) }} /> {t('点差以内')}</label>
        </>}
      </> }
    }
    case 'playerCaption': {
      const p = place('playerCaption', [t('テロップの位置'), t('テロップのサイズ')]), c = s.playerCaption
      return { ...p, more: <>
        {p.size}
        {check(t('背番号'), c.showNumber, v => set('playerCaption', { showNumber: v }))}
        {check(t('名前'), c.showName, v => set('playerCaption', { showName: v }))}
        {check(t('スキル'), c.showSkill, v => set('playerCaption', { showSkill: v }))}
        {check(t('評価'), c.showEvaluation, v => set('playerCaption', { showEvaluation: v }))}
        {check(t('統計'), !!c.showStats, v => set('playerCaption', { showStats: v }), t('テロップの横に、選手の数字（決定率など）を出す'))}
        {check(t('タイプ割合'), !!c.showTypes, v => set('playerCaption', { showTypes: v }), t('テロップの横に、その選手のアタック・サーブの種類の割合（プロジェクトの全試合の合計。アタックの打ち方は同じテンポのアタックの中で）を出し、今のプレーの種類を目立たせる。ラベルとコードは設定の「オーバーレイ」で決める'))}
        {check(t('写真'), c.photo, v => set('playerCaption', { photo: v }), t('写真（選手写真パックから。下のテロップは上に、上のテロップは下に出す）'))}
        {c.showStats && figureScope}
      </> }
    }
    case 'figures': {
      const p = place('figures', [t('数字の位置'), t('数字のサイズ')], SIDE_ANCHORS)
      return { ...p, more: <>
        {p.size}
        {check(t('統計'), s.figures.stats, v => set('figures', { stats: v }))}
        {check(t('タイプ割合'), s.figures.types, v => set('figures', { types: v }))}
        {s.figures.stats && figureScope}
      </> }
    }
    case 'serveSpeed': { const p = place('serveSpeed', [t('サーブ速度の位置'), t('サーブ速度のサイズ')]); return { ...p, more: p.size } }
    case 'progress': { const p = place('progress', [t('得点経過の位置'), t('得点経過のサイズ')], SIDE_ANCHORS); return { ...p, more: p.size } }
    case 'lineup': { const p = place('lineup', [t('ローテーションの位置'), t('ローテーションのサイズ')]); return { ...p, more: p.size } }
    case 'clipCount': { const p = place('clipCount', [t('クリップの番号の位置'), t('クリップの番号のサイズ')]); return { ...p, more: <>{p.size}{markerNumber}</> } }
    case 'markerName': { const p = place('markerName', [t('マーカー名の位置'), t('マーカー名のサイズ')]); return { ...p, more: <>{p.size}{markerNumber}</> } }
    case 'winProb': {
      const monitor = winForm(s) === 'monitor', w = s.winProb
      return {
        main: <label className="check">{t('位置')}
          <select value={w.monitor ? 'monitor' : w.anchor} aria-label={t('勝率の位置')}
            onChange={e => set('winProb', e.target.value === 'monitor' ? { monitor: true } : { monitor: false, anchor: e.target.value as Anchor })}>
            {ANCHORS.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
            <option value="monitor">{t('画面の下いっぱい（モニター）')}</option>
          </select></label>,
        more: <>
          {w.monitor ? size(s.winMonitor.scale, v => set('winMonitor', { scale: v }), t('勝率のサイズ')) : size(w.scale, v => set('winProb', { scale: v }), t('勝率のサイズ'))}
          {monitor && check(t('プレーの近くに増減を出す'), s.winMonitor.playPops, v => set('winMonitor', { playPops: v }), t('タッチごとの勝率の増減（+12pts など）を、触った選手の頭の上に出します。コートを合わせた試合だけ'))}
        </>,
      }
    }
    case 'reception': return {}
  }
}

// ---- on the court -------------------------------------------------------------------------------------
export interface CourtPartsProps {
  s: GridStyle // as the clip on screen looks
  skill: string | null
  whole: boolean // the change goes to every clip: what a clip or a marker can't have its own way is offered too
  edit: (change: (s: GridStyle) => GridStyle) => void
  calls: { code: string; name?: string }[] // the setter calls in the matches, for the set filter
}

const DETAILS: [GridStyle['detail'], string][] = [['zone', t('ゾーン')], ['sub', t('サブゾーン')], ['point', t('座標（点）')]]
const EFFECTS: [NonNullable<GridStyle['rippleKind']>, string][] = [['ripple', t('波紋')], ['lock', t('ロックオン')], ['flash', t('閃光')], ['trail', t('軌跡の残光')]]
const CHART_SCOPES: [ChartScope, string][] = [['code', t('同じアタックコード')], ['zone', t('同じ開始ゾーン')], ['player', t('全本')], ['filter', t('絞り込みの結果')]]
const SET_VIEWS: [SetChartView, string][] = [['auto', t('自動')], ['points', t('トスの位置（点）')], ['zones', t('ゾーンだけ（簡略）')]]
const SET_LAYERS: [SetCourtLayer, string][] = [['shares', t('配分')], ['spots', t('トスの位置')]]
const GRID_SIDES: ['' | 'top' | 'bottom', string][] = [['', t('コート全体')], ['top', t('上半分')], ['bottom', t('下半分')]]
const options = <T extends string>(list: [T, string][]) => list.map(([v, l]) => <option key={v} value={v}>{l}</option>)

// A key set, or taken away when it is the usual.
const put = <K extends keyof GridStyle>(key: K, value: GridStyle[K] | undefined) => (s: GridStyle): GridStyle => {
  const { [key]: _old, ...rest } = s
  return (value === undefined ? rest : { ...rest, [key]: value }) as GridStyle
}

export function courtParts(id: CourtItem, { s, skill, whole, edit, calls }: CourtPartsProps): RowParts {
  const k = markSkill(skill), m: PlayerMarkStyle = k ? marksOf(s, k) : {}
  // A mark's own settings, changed where the mark is on (it may be off in the layers under this clip).
  const mark = <K extends keyof PlayerMarkStyle>(key: K, change: (v: NonNullable<PlayerMarkStyle[K]>) => PlayerMarkStyle[K]) => edit(x => {
    const now = k ? marksOf(x, k) : {}, v = now[key]
    return k && v ? withMarks(x, k, { ...now, [key]: change(v as NonNullable<PlayerMarkStyle[K]>) }) : x
  })
  const points = s.playZones && s.detail === 'point' // the 座標 view: clicks, flights, heights
  const animate = check(t('アニメーション'), !s.flightStill, v => edit(x => ({ ...x, flightStill: !v })), t('オン: プレーに合わせて放物線が伸びる。オフ: クリップの間、放物線の全体を出したままにする'))
  const setFilter = <span className="check"><span>{t('トスの対象')}</span><SetFilterButton value={m.setFilter ?? {}} calls={calls} onChange={(f: SetFilter) => edit(x => {
    if (!k) return x
    const { setFilter: _f, ...rest } = marksOf(x, k)
    return withMarks(x, k, setFilterCount(f) ? { ...rest, setFilter: f } : rest)
  })} /></span>

  switch (id) {
    case 'playZones': return {
      help: [t('選んだプレーの開始ゾーン（緑）と終了ゾーン（赤）を塗ります。'), t('・サブゾーン: ゾーンを A〜D の4つに分けて塗ります。DVW にない場合はゾーン全体です。'), t('・座標: スカウトがクリックした位置を点で出します。レセプションとディグは、ボールが来た位置です。'), t('・打点の高さは設定の「打点とネットの高さ」で変えられます。'), t('・座標がないプレーは、ゾーンの中央を白抜きの点と破線で示します。')],
      main: <label className="check">{t('細かさ')}
        <select value={s.detail} aria-label={t('ゾーンの細かさ')} onChange={e => { const v = e.target.value as GridStyle['detail']; edit(x => ({ ...x, detail: v })) }}>{options(DETAILS)}</select></label>,
      more: whole && (points || !skill || skill === 'S' || skill === 'A') ? <>
        {points && check(t('軌道（放物線）'), !!s.flight, v => edit(x => ({ ...x, flight: v })), t('矢印の代わりに放物線の軌道を描く（時刻が秒単位なので、実際のボールとは重ならない）'))}
        {points && s.flight && animate}
        {points && s.flight && !s.flightStill && check(t('先読み'), s.forecast !== false, v => edit(put('forecast', v ? undefined : false)), t('サーブ・アタックの前に、軌道の予告線・着弾点・カウントを出す'))}
        {points && check(t('打点の高さの線'), !s.noLift, v => edit(x => ({ ...x, noLift: !v })), t('サーブ・アタックの打点は空中にあるので、真下の床からそこまで点線を引き、床に輪を出す'))}
        {(!skill || skill === 'S' || skill === 'A') && <>
          {check(t('着弾のあとに結果アイコン'), s.resultMark !== false, v => edit(put('resultMark', v ? undefined : false)), t('着弾点の上に結果を出す。エース・決定は星、ミスは×、ブロックされたは盾、続行は評価記号（+ ! − /）そのもの'))}
          {check(t('着弾のあとに色分け'), s.resultTint !== false, v => edit(put('resultTint', v ? undefined : false)), t('着弾の瞬間から、軌跡と着弾点を結果の色にする（エース・決定は緑、ミス・ブロックされたは赤。続行は変えない）'))}
        </>}
      </> : undefined,
    }
    case 'ripple': return {
      help: [t('選んだサーブ・アタックの着弾点に、約3秒の演出を出します。'), t('・調整: 着弾の時刻は推定です。映像とずれるときは「秒前」を変えます（マイナスで遅らせます）。')],
      main: <label className="check">{t('種類')}
        <select aria-label={t('着弾の演出の種類')} value={s.rippleKind ?? 'ripple'} onChange={e => { const v = e.target.value as NonNullable<GridStyle['rippleKind']>; edit(put('rippleKind', v === 'ripple' ? undefined : v)) }}>{options(EFFECTS)}</select></label>,
      more: <>
        <span className="check">{t('色')} <PaletteColor label={t('波紋の色')} value={s.rippleColor ?? RIPPLE_COLOR} onChange={c => edit(put('rippleColor', c))} /></span>
        <label className="check" title={t('波紋を着弾の何秒前に出すか')}>{t('着弾の')}
          <input type="number" className="num-short" min={-RIPPLE_LEAD_MAX} max={RIPPLE_LEAD_MAX} step={0.1} value={s.rippleLead ?? 0} aria-label={t('波紋を着弾の何秒前に出すか')}
            onChange={e => { const n = parseFloat(e.target.value); if (!Number.isFinite(n)) return; const v = Math.round(Math.max(-RIPPLE_LEAD_MAX, Math.min(RIPPLE_LEAD_MAX, n)) * 10) / 10; edit(put('rippleLead', v || undefined)) }} />
          {t('秒前に出す')}</label>
      </>,
    }
    case 'zoom': return {
      help: [t('ボールに触る前後だけ、その選手に映像を寄せます。'), t('・調整: 寄るのが遅いときは「秒前から」を大きくします。'), t('・位置はスカウトの入力をもとにするため、選手が中央からずれることがあります。'), t('・スコアボードとテロップは拡大されません。')],
      main: whole && <label className="check" title={t('ズームの倍率')}>{t('倍率')}
        <input type="number" className="num-short" min={ZOOM_SCALE_RANGE.min} max={ZOOM_SCALE_RANGE.max} step={ZOOM_SCALE_RANGE.step} value={s.zoomScale ?? ZOOM_SCALE} aria-label={t('ズームの倍率')}
          onChange={e => { const v = cleanZoomScale(parseFloat(e.target.value)); if (v !== undefined) edit(put('zoomScale', v === ZOOM_SCALE ? undefined : v)) }} />
        {t('倍')}</label>,
      more: whole && <label className="check" title={t('ズームを始める時刻と長さ。映像が DVW の時刻より遅れて見えるときは、秒前を大きくする')}>{t('触る')}
        <input type="number" className="num-short" min={ZOOM_BEFORE_RANGE.min} max={ZOOM_BEFORE_RANGE.max} step={ZOOM_BEFORE_RANGE.step} value={s.zoomBefore ?? ZOOM_BEFORE_SEC} aria-label={t('ズームを触る何秒前から始めるか')}
          onChange={e => { const v = cleanZoomBefore(parseFloat(e.target.value)); if (v !== undefined) edit(put('zoomBefore', v === ZOOM_BEFORE_SEC ? undefined : v)) }} />
        {t('秒前から')}
        <input type="number" className="num-short" min={ZOOM_SEC_RANGE.min} max={ZOOM_SEC_RANGE.max} step={ZOOM_SEC_RANGE.step} value={s.zoomSec ?? ZOOM_SEC} aria-label={t('ズームを何秒間出すか')}
          onChange={e => { const v = cleanZoomSec(parseFloat(e.target.value)); if (v !== undefined) edit(put('zoomSec', v === ZOOM_SEC ? undefined : v)) }} />
        {t('秒間')}</label>,
    }
    case 'setBall': return { help: [t('セットの実際のボールを、軌道に沿って並べます。アタックを選ぶと、直前のセットが対象です。'), t('・表示まで数秒かかります。'), t('・使えないとき: カメラが動く映像。'), t('・手前を横切るセッターの手やアタッカーが、一緒に写ることがあります。')] }
    case 'setSpot': return { help: [t('アタックの前のセットを上げた位置に、S の印を出します。'), t('・DVW にセットの座標がないときは、ゾーンの中央に白抜きの印を出します。ゾーンもないときは出ません。')] }
    case 'touchGrade': return { help: [t('レセプション・ディグに触れた瞬間から約 3 秒、触った位置の上に評価の記号を出します。'), t('・色: # + は緑、! は黄、− / は橙、= は赤。'), t('・DVW に触った位置の座標がないときは、ゾーンの中央に出します。')] }
    case 'heat': return {
      main: whole && <label className="check" title={t('ヒートマップの濃さ。下げると透けて床や選手が見えます。スライドのヒートマップも同じ')}>{t('濃さ')}
        <input type="range" min={0.1} max={1} step={0.05} value={s.heatOpacity ?? HEAT_OPACITY} aria-label={t('ヒートマップの濃さ')} onChange={e => { const v = +e.target.value; edit(x => ({ ...x, heatOpacity: v })) }} /> {percent(s.heatOpacity ?? HEAT_OPACITY)}</label>,
    }
    case 'serveFlights': return { main: whole && animate }
    case 'landings': return {}
    case 'cones': return { main: whole && <span className="check">{t('色')} <PaletteColor label={t('コーンの色')} value={s.coneColor ?? CONE_COLOR} onChange={c => edit(x => ({ ...x, coneColor: c }))} /></span> }
    case 'chart': {
      const c = m.chart
      if (!c) return {}
      const set = (patch: Partial<typeof c>) => mark('chart', v => ({ ...v, ...patch }))
      return {
        main: <label className="check">{t('入れるプレー')}
          <select value={c.scope} aria-label={t('チャートの対象')} title={t('チャートに入れるプレー。サーブにアタックコードはないので、同じアタックコードでは全本を出す')} onChange={e => set({ scope: e.target.value as ChartScope })}>{options(CHART_SCOPES)}</select></label>,
        more: <>
          {check(t('点'), c.points !== false, v => set({ points: v }))}
          {check(t('線'), c.lines, v => set({ lines: v }))}
          {check(t('ヒートマップ'), !!c.heat, v => set({ heat: v }))}
          {c.lines && <label className="check">{t('線の濃さ')} <input type="range" min={0.1} max={1} step={0.05} value={c.lineOpacity ?? 0.7} aria-label={t('線の濃さ')} onChange={e => set({ lineOpacity: +e.target.value })} /></label>}
          {check(t('データ'), c.stats, v => set({ stats: v }))}
          {check(t('名前'), c.name, v => set({ name: v }))}
          <select value={c.followCourt ? 'court' : c.flip ? 'down' : 'up'} aria-label={t('チャートの向き')} title={t('打った側のエンドラインの位置。「コートの向きに合わせる」は、手前の選手なら下にします')}
            onChange={e => { const to = e.target.value; mark('chart', v => { const { flip: _f, followCourt: _c, ...rest } = v; return to === 'court' ? { ...rest, followCourt: true } : to === 'down' ? { ...rest, flip: true } : rest }) }}>
            <option value="up">{t('打った側を上')}</option>
            <option value="down">{t('打った側を下')}</option>
            <option value="court">{t('コートの向きに合わせる')}</option>
          </select>
          <Placement corner={c.corner} scale={c.scale} cornerLabel={t('チャートの位置')} scaleLabel={t('チャートの大きさ')} onCorner={corner => set({ corner })} onScale={scale => set({ scale })} />
        </>,
      }
    }
    case 'setChart': {
      const c = m.setChart
      if (!c) return {}
      return {
        help: k === 'E' ? [t('このローテーションのセットの配分を、動画の隅に出します（対象の範囲の分）。'), t('・点の色: Zone4 青、Zone3 緑、Zone2/1 赤、Pipe 紫、SD 黄。'), t('・塗りは決定、白抜きは続行、×は失点です。'), t('・最も多い先は赤枠、少ない先は青枠です。')] : undefined,
        main: <label className="check">{t('見せ方')}
          <select value={c.view ?? 'auto'} aria-label={t('セット配分の見せ方')} title={t('点: トスを上げた位置（DVW にセットの座標が必要）。ゾーン: 行き先ごとの割合。自動: 座標が半分以上あれば点')}
            onChange={e => { const to = e.target.value as SetChartView; mark('setChart', v => { const { view: _v, ...rest } = v; return to === 'auto' ? rest : { ...rest, view: to } }) }}>{options(SET_VIEWS)}</select></label>,
        more: <>
          {check(t('上下反転'), !!c.flip, on => mark('setChart', v => { const { flip: _f, ...rest } = v; return on ? { ...rest, flip: true } : rest }), t('オン: ネットを上にして、セッターの側から見る。オフ: ネットを下にして、相手の側から見る'))}
          <Placement corner={c.corner} scale={c.scale} cornerLabel={t('セット配分の位置')} scaleLabel={t('セット配分の大きさ')}
            onCorner={corner => mark('setChart', v => ({ ...v, corner }))} onScale={scale => mark('setChart', v => ({ ...v, scale }))} />
          {setFilter}
        </>,
      }
    }
    case 'setCourt': {
      const c = m.setCourt
      if (!c) return {}
      return {
        help: [t('このローテーションのセット配分を、動画のコートに重ねます。'), t('・「配分」: 割合が高いほど濃く塗ります。最多は赤枠、最少は青枠です。'), t('・「トスの位置」: セットを上げた位置を点で出します。DVW にセットの座標が必要です。')],
        main: <label className="check">{t('重ねるもの')}
          <select aria-label={t('コートに重ねるもの')} value={c.layer} onChange={e => { const layer = e.target.value as SetCourtLayer; mark('setCourt', v => ({ ...v, layer })) }}>{options(SET_LAYERS)}</select></label>,
        more: <>
          {c.layer === 'shares' && <>
            <label className="check">{t('割合の書き方')}
              <select aria-label={t('割合の書き方')} title={t('割合の見せ方。ポール: 札、光のカーテン: 光の高さ、床・立てる: 数字だけ')} value={c.look ?? 'poles'}
                onChange={e => { const look = e.target.value as SetShareLook; mark('setCourt', v => ({ ...v, look })) }}>
                <option value="stand">{t('床に立てる')}</option><option value="poles">{t('ポール')}</option><option value="curtain">{t('光のカーテン')}</option><option value="floor">{t('床に数字')}</option>
              </select></label>
            <label className="check" title={t('コートのセット配分の文字（割合と、エリア名のある書き方では名前も）の大きさ')}>{t('文字の大きさ')}
              <input type="range" min={SET_COURT_SIZE_MIN} max={SET_COURT_SIZE_MAX} step={0.1} value={c.size ?? 1} aria-label={t('コートのセット配分の文字の大きさ')}
                onChange={e => { const n = +e.target.value; mark('setCourt', v => { const { size: _z, ...rest } = v; return n !== 1 ? { ...rest, size: n } : rest }) }} /> {percent(c.size ?? 1)}</label>
          </>}
          <label className="check" title={t('コートのセット配分の濃さ（色・名前・割合）。下げると透けて床や選手が見えます')}>{t('濃さ')}
            <input type="range" min={SET_COURT_OPACITY_MIN} max={1} step={0.05} value={c.opacity ?? 1} aria-label={t('コートのセット配分の濃さ')}
              onChange={e => { const n = +e.target.value; mark('setCourt', v => { const { opacity: _o, ...rest } = v; return n < 1 ? { ...rest, opacity: n } : rest }) }} /> {percent(c.opacity ?? 1)}</label>
          {whole && <label className="check" title={t('右下に出る、配分の内容を説明するテロップの言語。アタックとセットで共通です')}>{t('テロップの言語')}
            <select value={s.setNoteLang ?? ''} aria-label={t('テロップの言語')} onChange={e => { const v = e.target.value; edit(put('setNoteLang', v === 'ja' || v === 'en' ? v : undefined)) }}>
              <option value="">{t('画面と同じ')}</option><option value="ja">日本語</option><option value="en">English</option>
            </select></label>}
          {setFilter}
        </>,
      }
    }
    case 'dots': return { help: [t('その選手の全試合のレセプション（ディグを選んだときはディグ）を、触った位置に評価の記号で出します。'), t('・色: # + は緑、! は黄、− / は橙、= は赤。'), t('・座標がないものはゾーンの中で散らし、薄く出します。')] }
    case 'gradeZones': return {
      help: [t('ゾーンごとに、# と + の割合（大きい数字）と記号ごとの本数を床に出します。割合が高いほど緑、低いほど赤です。'), t('・受けた位置: 選手が触ったゾーンで分けます（得意・苦手なエリア）。'), t('・打たれた位置: サーブ・アタックを打たれたゾーンで分けます（どこからのボールに強いか）。相手コート側に出ます。')],
      main: whole && skill !== 'D' && <label className="check">{t('ゾーンの分け方')}
        <select value={s.grades?.zones ?? 'end'} aria-label={t('ゾーンの分け方')} title={t('レセプションのゾーンの分け方。ディグはいつも受けた位置で分けます')} onChange={e => { const zones = e.target.value as 'end' | 'start'; edit(x => ({ ...x, grades: { ...x.grades, zones } })) }}>
          <option value="end">{t('受けた位置')}</option><option value="start">{t('打たれた位置')}</option>
        </select></label>,
    }
    case 'grid': return {
      main: whole && <label className="check" title={t('グリッドを出す範囲。上半分は奥側（画面の上）、下半分は手前側（画面の下）だけ')}>{t('範囲')}
          <select aria-label={t('グリッドを出す範囲')} value={s.gridSide ?? ''} onChange={e => edit(put('gridSide', (e.target.value || undefined) as GridStyle['gridSide']))}>{options(GRID_SIDES)}</select></label>,
      more: whole && <>
        <label className="check" title={t('グリッドの濃さ（プロジェクトのどの動画でも同じ）')}>{t('濃さ')}
        <input type="range" min={0.1} max={1} step={0.05} value={s.opacity} aria-label={t('グリッドの濃さ')} onChange={e => { const v = +e.target.value; edit(x => ({ ...x, opacity: v })) }} /> {percent(s.opacity)}</label>
        <span className="check">{t('色')} <PaletteColor value={s.color} label={t('グリッドの色')} onChange={c => edit(x => ({ ...x, color: c }))} /></span>
        <label className="check">{t('線の太さ')}
          <input type="number" className="num-short" min={1} max={8} step={1} value={s.lineWidth} onChange={e => { const n = +e.target.value; if (n >= 1 && n <= 8) edit(x => ({ ...x, lineWidth: n })) }} /> px</label>
      </>,
    }
  }
}

// ---- from which plays the player's marks are made: at the head of their group, for all of them ---------
export function MarkSource({ s, skill, whole, edit }: Omit<CourtPartsProps, 'calls'>) {
  const k = markSkill(skill), g = s.grades ?? {}
  const range = k ? marksOf(s, k).range : undefined
  const grade = <K extends 'serve' | 'block' | 'shot'>(key: K, v: string) => edit(x => {
    const { [key]: _old, ...rest } = x.grades ?? {}
    return { ...x, grades: v ? { ...rest, [key]: v } : rest }
  })
  return (
    <>
      {k && (
        <label className="check" title={t('集計の表示（ヒートマップ・チャートなど）に使うプレーの範囲')}>{t('対象')}
          <select value={range ?? 'all'} aria-label={t('表示に使うプレーの範囲')} className={range ? 'on' : ''}
            onChange={e => { const v = e.target.value as MarkRange; edit(x => { const { range: _r, ...rest } = marksOf(x, k); return withMarks(x, k, v === 'all' ? rest : { ...rest, range: v }) }) }}>
            <option value="all">{t('全試合の全本')}</option>
            <option value="match">{t('この試合だけ')}</option>
            <option value="scene">{t('このシーンだけ')}</option>
            <option value="marker">{t('このマーカーだけ')}</option>
            <option value="rally">{t('このラリーだけ')}</option>
            <option value="filter">{t('検索条件のみ')}</option>
          </select></label>
      )}
      {whole && (g.dots || g.zones) && skill === 'R' && (
        <label className="check" title={t('レセプションを、受けたサーブの種類で絞る')}>{t('サーブ')}
          <select value={g.serve ?? ''} aria-label={t('サーブの種類で絞る')} onChange={e => grade('serve', e.target.value)}>
            <option value="">{t('すべて')}</option><option value="Q">{t('ジャンプサーブ')}</option><option value="M">{t('ジャンプフローター')}</option><option value="H">{t('フローター')}</option>
          </select></label>
      )}
      {whole && (g.dots || g.zones) && skill === 'D' && <>
        <label className="check" title={t('ディグの直前に自チームのブロックタッチがあったもの。ブロックで向きが変わるので、ふだんは除きます（スカウトが記録したタッチだけ）')}>{t('ブロックタッチ')}
          <select value={g.block ?? ''} aria-label={t('ブロックタッチの扱い')} onChange={e => grade('block', e.target.value)}>
            <option value="">{t('除く')}</option><option value="with">{t('含める')}</option><option value="only">{t('タッチありだけ')}</option>
          </select></label>
        <label className="check" title={t('ディグを、相手アタックの打ち方で絞る（DVW のアタックの打ち方の記録から）')}>{t('相手の打ち方')}
          <select value={g.shot ?? ''} aria-label={t('相手の打ち方で絞る')} onChange={e => grade('shot', e.target.value)}>
            <option value="">{t('すべて')}</option><option value="hard">{t('強打')}</option><option value="soft">{t('軟打・フェイント')}</option>
          </select></label>
      </>}
    </>
  )
}
