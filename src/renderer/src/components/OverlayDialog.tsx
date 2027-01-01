import { PaletteColor } from './PaletteColor'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { type BoardRotation, TELOP_LOOKS, lookTheme, winForm, type Anchor, type BoardPoint, type CaptionData, type OverlaySettings, type ScoreboardData, setCardBackground } from '../../../shared/overlay'
import { cardBackground, drawCaption, drawParts, figuresPart, drawScoreboard, drawServeSpeed, drawTitleCard } from '../../../shared/overlayDraw'
import { t } from '../../../shared/i18n'
import { packPhotoImage } from '../assets'
import { ThemePicker } from './ThemePicker'
import { ScopeChoice } from './ScopeChoice'
import type { OverlayTheme } from '../../../shared/overlay'

interface Props {
  settings: OverlaySettings
  onChange: (s: OverlaySettings) => void
  onTheme: (t: OverlayTheme) => void // the colors are the project's (or every project's), for every video
  themeOwn: boolean // the project keeps its own colors rather than the shared ones
  onThemeScope: (own: boolean, push?: boolean) => void // push: this project's colors become the shared ones
  onClose: () => void
  onDefault: (to: 'project' | 'shared') => void // these settings as where the next videos start
  sample: { scoreboard: ScoreboardData; caption: CaptionData; card: { marker: number; name: string; match: string | null } }
}

export const ANCHORS: [Anchor, string][] = [['tl', t('左上')], ['tc', t('上中央')], ['tr', t('右上')], ['bl', t('左下')], ['bc', t('下中央')], ['br', t('右下')]]
// The standalone figures can also sit halfway up a side.
export const SIDE_ANCHORS: [Anchor, string][] = [['ml', t('中央左')], ['mr', t('中央右')], ...ANCHORS]
// Made-up points for the sample of the score progress, for a clip at the start of a set.
const POINTS_SAMPLE = [...'LLRLRLLRLRRLLRRLLRRRLLR'].map((side, i, all) => ({ side, n: all.slice(0, i + 1).filter(x => x === side).length }) as BoardPoint)
const PREVIEW_W = 560, PREVIEW_H = 315

// The tabs, from what shapes the whole video down to its parts; the colors and design last.
type Tab = 'flow' | 'parts' | 'look'
const TABS: [Tab, string][] = [['flow', t('動画の流れ')], ['parts', t('画面に出すもの')], ['look', t('見た目')]]
// A made-up set for the sample of the win probability's parts.
const WIN_SAMPLE = [0.55, 0.6, 0.52, 0.47, 0.5, 0.58, 0.66, 0.61, 0.7, 0.64, 0.72, 0.69, 0.76]
type Part = 'scoreboard' | 'playerCaption' | 'serveSpeed' | 'lineup' | 'progress' | 'clipCount' | 'markerName' | 'figures'

// Reel-wide settings: how the video flows (fades, title cards), the automatic overlays (design §3.7),
// every element separately, and the colors.
// Changes apply at once; the preview draws on the current video frame.
export function OverlayDialog({ settings: s, onChange, onTheme, themeOwn, onThemeScope, onClose, onDefault, sample }: Props) {
  const [tab, setTab] = useState<Tab>('flow')
  // Where the default was just saved, or asking before every project's is replaced.
  const [def, setDef] = useState<'saved' | 'ask' | null>(null)
  const shownNow = JSON.stringify(s) // saving the default remakes s without changing it
  useEffect(() => setDef(null), [shownNow])
  const frame = useRef<HTMLCanvasElement>(null)
  const card = useRef<HTMLCanvasElement>(null)
  const set = <K extends Exclude<keyof OverlaySettings, 'look' | 'palette'>>(k: K, patch: Partial<OverlaySettings[K]>) => onChange({ ...s, [k]: { ...s[k], ...patch } })

  useEffect(() => {
    const cc = card.current
    if (cc) drawTitleCard(cc.getContext('2d')!, cc.width, cc.height, sample.card, s.titleCard, lookTheme(s))
    const c = frame.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#6B5136'; ctx.fillRect(0, 0, c.width, c.height)
    const v = document.querySelector<HTMLVideoElement>('.video-box video')
    if (v && v.readyState >= 2) ctx.drawImage(v, 0, 0, c.width, c.height)
    const count = { n: 2, total: 5, marker: 1 as const }
    // The sample's clip may have no figures (not an attack or a serve): made-up ones then, to place them by.
    const caption = { ...sample.caption,
      stats: sample.caption.stats ?? [{ label: 'KILL', value: '52%', count: '13/25' }, { label: 'EFF', value: '36%', count: '' }],
      types: sample.caption.types ?? [{ label: 'H', value: '70%', count: '14/20', on: true }, { label: 'P', value: '20%', count: '4/20', on: false }, { label: 'T', value: '10%', count: '2/20', on: false }] }
    drawParts(ctx, c.width, c.height, {
      scoreboard: s.scoreboard.enabled ? sample.scoreboard : null,
      lineup: s.lineup.enabled ? { left: { code: sample.scoreboard.left, jerseys: [1, 4, 7, 9, 11, 14] }, right: { code: sample.scoreboard.right, jerseys: [2, 5, 6, 8, 10, 12] } } : null,
      progress: s.progress.enabled ? { ...sample.scoreboard, points: sample.scoreboard.points?.length ? sample.scoreboard.points : POINTS_SAMPLE } : null,
      caption: s.playerCaption.enabled ? caption : null, photo: s.playerCaption.enabled ? packPhotoImage(sample.caption.photo) : null,
      count: s.clipCount.enabled ? count : null, marker: s.markerName.enabled ? { ...count, name: 'MARKER' } : null,
      speed: s.serveSpeed.enabled ? { kmh: 98, color: sample.caption.color } : null,
      figures: figuresPart(s, caption),
      win: winForm(s) === 'plate' ? { team: sample.scoreboard.left, set: 2, color: sample.caption.color, line: WIN_SAMPLE } : null,
      monitor: winForm(s) === 'monitor' ? { team: sample.scoreboard.left, set: 2, values: WIN_SAMPLE, pos: 8, p: WIN_SAMPLE[8], delta: 0.09 } : null,
    }, s, lookTheme(s))
  }, [s, sample, tab])

  const check = (label: string, value: boolean, on: (v: boolean) => void) => (
    <label className="check"><input type="checkbox" checked={value} onChange={e => on(e.target.checked)} /> {label}</label>
  )
  const anchor = (value: Anchor, on: (a: Anchor) => void, label: string, choices = ANCHORS) => (
    <select value={value} onChange={e => on(e.target.value as Anchor)} aria-label={label}>
      {choices.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
    </select>
  )
  const scale = (value: number, on: (v: number) => void, label: string) => (
    <span className="ov-scale"><input type="range" min={0.6} max={1.6} step={0.1} value={value} aria-label={label} onChange={e => on(+e.target.value)} />{Math.round(value * 100)}%</span>
  )

  // A part drawn over the clips: on or off; its place and size only while it is on.
  const part = (key: Part, label: string, names: [position: string, size: string], hint?: string, extra?: ReactNode) => (
    <section>
      <div className="filter-row" title={hint}>{check(label, s[key].enabled, v => set(key, { enabled: v }))}<span className="spacer" />
        {s[key].enabled && <>{anchor(s[key].anchor, v => set(key, { anchor: v }), names[0], key === 'figures' || key === 'progress' ? SIDE_ANCHORS : ANCHORS)}{scale(s[key].scale, v => set(key, { scale: v }), names[1])}</>}</div>
      {s[key].enabled && extra}
    </section>
  )
  // One switch, shown wherever a marker's number can be on screen.
  const markerNumber = <span title={t('タイトルカード・クリップの番号・マーカー名で共通の設定です')}>
    {check(t('マーカー番号'), s.titleCard.showMarkerNumber !== false, v => set('titleCard', { showMarkerNumber: v }))}</span>
  // One choice for the statistics, inside the caption or on their own (the type shares count every match).
  const figureScope = <label className="check">{t('統計を集計する試合')}
    <select value={s.figures.scope ?? 'match'} onChange={e => set('figures', { scope: e.target.value === 'project' ? 'project' : undefined })}>
      <option value="match">{t('そのプレーの試合')}</option>
      <option value="project">{t('プロジェクトの全試合')}</option>
    </select></label>
  const cards = !!s.titleCard.videoCard || s.titleCard.sceneCards || s.titleCard.enabled
  const cardPreview = <canvas ref={card} width={PREVIEW_W * 2} height={PREVIEW_H * 2} style={tab === 'flow' ? { width: PREVIEW_W, height: PREVIEW_H } : { width: PREVIEW_W / 2, height: PREVIEW_H / 2 }} />

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal overlay-modal" role="dialog" aria-label={t('動画の設定')} onClick={e => e.stopPropagation()}>
        <h2>{t('動画の設定')}</h2>
        <p className="hint">{t('ここでの変更は、この動画だけに入ります。次に作る動画にも使いたいときは、下のボタンで初期値にします（配色は含みません）。')}</p>
        <div className="filter-row">
          {def === 'ask' ? <>
            <span>{t('全プロジェクト共通の初期値を、この内容に置き換えますか？')}</span>
            <button onClick={() => { onDefault('shared'); setDef('saved') }}>{t('置き換える')}</button>
            <button onClick={() => setDef(null)}>{t('やめる')}</button>
          </> : <>
            <button onClick={() => { onDefault('project'); setDef('saved') }}>{t('このプロジェクトの初期値にする')}</button>
            <button onClick={() => setDef('ask')}>{t('全プロジェクト共通の初期値にする')}</button>
            {def === 'saved' && <span className="muted" role="status">{t('初期値にしました')}</span>}
          </>}
        </div>
        <div className="stage-tabs ov-tabs" role="tablist" aria-label={t('動画の設定')}>
          {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
        </div>
        <div className="ov-body">
          <div className="ov-preview">
            {tab !== 'flow' && <canvas ref={frame} width={PREVIEW_W * 2} height={PREVIEW_H * 2} style={{ width: PREVIEW_W, height: PREVIEW_H }} />}
            {(tab === 'flow' || tab === 'look') && cards && cardPreview}
          </div>

          <div className="ov-settings">
            {tab === 'flow' && <>
              <section>
                <div className="filter-row">
                  {check(t('切り替えでフェード（イン・アウト。クリップとカードの頭と終わり）'), s.transition.fade, v => set('transition', { fade: v }))}<span className="spacer" />
                  {s.transition.fade && <label className="check"><input type="number" min={0.1} max={2} step={0.1} value={s.transition.durationSec} aria-label={t('フェードの秒数')}
                    onChange={e => { const n = parseFloat(e.target.value); if (n >= 0.1 && n <= 2) set('transition', { durationSec: n }) }} /> {t('秒')}</label>}</div>
              </section>

              <section>
                <div className="filter-row"><span className="field-label wide">{t('タイトルカード')}</span><span className="spacer" />
                  {cards && <label className="check"><input type="number" min={1} max={8} step={0.5} value={s.titleCard.durationSec} aria-label={t('タイトルカードの秒数')} title={t('シーンとマーカーのカードの秒数（一括）')}
                    onChange={e => { const n = parseFloat(e.target.value); if (n >= 1 && n <= 8) set('titleCard', { durationSec: n }) }} /> {t('秒')}</label>}</div>
                <div className="filter-row indent">
                  {check(t('動画の頭（動画名）'), !!s.titleCard.videoCard, v => set('titleCard', { videoCard: v }))}
                  {check(t('シーンの頭（シーン名。動画のシーン一覧の「カード」でシーンごとに変えられる）'), s.titleCard.sceneCards, v => set('titleCard', { sceneCards: v }))}
                  {check(t('マーカーの頭（マーカー名。シーンの「カード」でマーカーごとに変えられる）'), s.titleCard.enabled, v => set('titleCard', { enabled: v }))}
                </div>
                {cards && <>
                  <span className="muted">{t('カードに載せるもの')}</span>
                  <div className="filter-row indent">
                    {markerNumber}
                    {check(t('マーカー名'), s.titleCard.showMarkerName, v => set('titleCard', { showMarkerName: v }))}
                    {check(t('試合名'), s.titleCard.showMatch, v => set('titleCard', { showMatch: v }))}
                    <label className="check" title={t('シーン・マーカーのカードと無地のスライドの背景色（この動画）')}>{t('背景')}
                      <PaletteColor label={t('カードの背景色')} value={cardBackground(s.titleCard, s.theme)} onChange={c => onChange({ ...s, titleCard: setCardBackground(s.titleCard, c, false) })} /></label>
                    {s.titleCard.background && <button className="link" onClick={() => onChange({ ...s, titleCard: setCardBackground(s.titleCard, undefined, false) })}>{t('配色に戻す')}</button>}
                  </div>
                </>}
              </section>
            </>}

            {tab === 'parts' && <>
              {part('scoreboard', t('スコアボード'), [t('スコアボードの位置'), t('スコアボードのサイズ')], undefined,
                <><div className="filter-row indent">{check(t('セット数'), s.scoreboard.showSets, v => set('scoreboard', { showSets: v }))}
                  <label className="check" title={t('ラリーごとに、サーブ側を S4、レセプション側を R1 のように出す（数字はセッターの位置）')}>{t('ローテ番号（S4・R1）')}
                    <select value={s.scoreboard.rotation ?? ''} onChange={e => set('scoreboard', { rotation: (e.target.value || undefined) as BoardRotation | undefined })}>
                      <option value="">{t('ローテ番号なし')}</option>
                      <option value="chip">{t('点数の隣')}</option>
                      <option value="ends">{t('ボードの両端')}</option>
                      <option value="tabs">{t('チーム名の下のタブ')}</option>
                    </select></label></div>
                <div className="filter-row indent">
                  {check(t('接戦はサーブ前に強調'), s.scoreboard.pulse, v => set('scoreboard', { pulse: v }))}
                  {s.scoreboard.pulse && <>
                    <label className="check"><input type="number" min={1} max={40} step={1} value={s.scoreboard.pulseFrom} aria-label={t('強調する点数（以降）')}
                      onChange={e => { const n = parseInt(e.target.value, 10); if (n >= 1 && n <= 40) set('scoreboard', { pulseFrom: n }) }} /> {t('点以降')}</label>
                    <label className="check"><input type="number" min={0} max={10} step={1} value={s.scoreboard.pulseGap} aria-label={t('強調する点差（以内）')}
                      onChange={e => { const n = parseInt(e.target.value, 10); if (n >= 0 && n <= 10) set('scoreboard', { pulseGap: n }) }} /> {t('点差以内')}</label>
                  </>}
                </div></>)}
              {part('playerCaption', t('選手テロップ'), [t('テロップの位置'), t('テロップのサイズ')], undefined,
              <div className="filter-row indent">
                {check(t('背番号'), s.playerCaption.showNumber, v => set('playerCaption', { showNumber: v }))}
                {check(t('名前'), s.playerCaption.showName, v => set('playerCaption', { showName: v }))}
                {check(t('スキル'), s.playerCaption.showSkill, v => set('playerCaption', { showSkill: v }))}
                {check(t('評価'), s.playerCaption.showEvaluation, v => set('playerCaption', { showEvaluation: v }))}
                <span title={t('テロップの横に、選手の数字（決定率など）を出す')}>
                  {check(t('統計'), !!s.playerCaption.showStats, v => set('playerCaption', { showStats: v }))}</span>
                <span title={t('テロップの横に、その選手のアタック・サーブの種類の割合（プロジェクトの全試合の合計。アタックの打ち方は同じテンポのアタックの中で）を出し、今のプレーの種類を目立たせる。ラベルとコードは設定の「オーバーレイ」で決める')}>
                  {check(t('タイプ割合'), !!s.playerCaption.showTypes, v => set('playerCaption', { showTypes: v }))}</span>
                {s.playerCaption.showStats && figureScope}
                {check(t('写真（選手写真パックから。下のテロップは上に、上のテロップは下に出す）'), s.playerCaption.photo, v => set('playerCaption', { photo: v }))}
              </div>)}
              {part('figures', t('数字の独立表示'), [t('数字の位置'), t('数字のサイズ')], t('統計やタイプ割合を、選手テロップとは別の場所に出します。テロップをオフにしても出せます'),
                <div className="filter-row indent">
                  {check(t('統計'), s.figures.stats, v => set('figures', { stats: v }))}
                  {check(t('タイプ割合'), s.figures.types, v => set('figures', { types: v }))}
                  {s.figures.stats && figureScope}
                </div>)}
              {part('serveSpeed', t('サーブ速度'), [t('サーブ速度の位置'), t('サーブ速度のサイズ')], t('ヒットとタッチを打ったサーブに、タッチのコマから出ます'))}
              <span className="field-label">{t('補助の表示')}</span>
              <section><div className="filter-row" title={t('設定の「レセプションの定義」を、レセプションする側のコートの床に出します（この動画のすべて。コートを合わせた試合で）')}>{check(t('レセプション範囲'), s.reception.enabled, v => set('reception', { enabled: v }))}</div></section>
              {part('progress', t('得点経過'), [t('得点経過の位置'), t('得点経過のサイズ')], t('そのラリーの前までの直近 10 点を、取ったチームの色のマスで並べます。中央左・中央右に置くと縦になります'),
                <div className="filter-row indent" title={t('セットの最初の点から、数字を小さくして全部並べます。横は画面の幅いっぱい、縦は 2 列になります')}>
                  {check(t('セット全部の点を出す'), !!s.progress.whole, v => set('progress', { whole: v || undefined }))}</div>)}
              {part('lineup', t('ローテーション（6人の並び）'), [t('ローテーションの位置'), t('ローテーションのサイズ')], t('両チームのコート上の6人を、小さなコートに背番号で出します。左が自チーム（スコアボードと同じ並び）'))}
              <section>
                <div className="filter-row" title={winForm(s) === 'monitor' ? t('そのセットの最初から最後までの勝率を、画面の下に重ねた白い線で出し、今の位置を赤い縦線で追います（大きさ 100% で画面の下 4 分の 1）') : t('自チーム（対象チーム）がそのセットを取る確率と、そのセットの線を、ボールに触るたびに伸ばして出します（分析の「勝率の推移」と同じ計算）')}>
                  {check(t('勝率'), s.winProb.enabled, v => set('winProb', { enabled: v }))}<span className="spacer" />
                  {s.winProb.enabled && <>
                    <select value={s.winProb.monitor ? 'monitor' : s.winProb.anchor} aria-label={t('勝率の位置')}
                      onChange={e => set('winProb', e.target.value === 'monitor' ? { monitor: true } : { monitor: false, anchor: e.target.value as Anchor })}>
                      {ANCHORS.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
                      <option value="monitor">{t('画面の下いっぱい（モニター）')}</option>
                    </select>
                    {s.winProb.monitor ? scale(s.winMonitor.scale, v => set('winMonitor', { scale: v }), t('勝率のサイズ')) : scale(s.winProb.scale, v => set('winProb', { scale: v }), t('勝率のサイズ'))}
                  </>}</div>
                {winForm(s) === 'monitor' && <div className="filter-row indent" title={t('タッチごとの勝率の増減（+12pts など）を、触った選手の頭の上に出します。コートを合わせた試合だけ')}>{check(t('プレーの近くに増減を出す'), s.winMonitor.playPops, v => set('winMonitor', { playPops: v }))}</div>}
              </section>
              {part('clipCount', t('クリップの番号（マーカーの中で何本目か）'), [t('クリップの番号の位置'), t('クリップの番号のサイズ')], t('マーカー番号と「2 / 5」を出します。マーカーなしのクリップは、マーカーなしの中で何本目か'), <div className="filter-row indent">{markerNumber}</div>)}
              {part('markerName', t('マーカー名（今見ているマーカー）'), [t('マーカー名の位置'), t('マーカー名のサイズ')], t('マーカー番号とマーカー名を、クリップの間ずっと出します。名前のないマーカーと、マーカーなしのクリップには出ません'), <div className="filter-row indent">{markerNumber}</div>)}
            </>}

            {tab === 'look' && <>
              <section>
                <span className="field-label">{t('配色')}</span>
                <div className="filter-row" role="radiogroup" aria-label={t('テロップの色')}>
                  <label className="check"><input type="radio" name="ov-palette" checked={s.palette !== 'video'}
                    onChange={() => { const { palette: _p, ...rest } = s; onChange(rest) }} /> {t('チームカラー')}</label>
                  <label className="check"><input type="radio" name="ov-palette" checked={s.palette === 'video'}
                    onChange={() => onChange({ ...s, palette: 'video' })} /> {t('この動画だけの配色')}</label>
                </div>
                {s.palette === 'video' ? <>
                  <ThemePicker value={s.theme} onChange={th => onChange({ ...s, theme: th })} />
                  <p className="hint">{t('この動画だけの色です。どのチームのテロップもこの色になります。')}</p>
                </> : <>
                  <ThemePicker value={s.theme} onChange={onTheme} />
                  <p className="hint">{t('札の色は、下で選んだ保存先のすべての動画に使います。背番号の札やサーブ速度などのアクセントは、各チームの色（設定の「チームのロゴ・色」で決めた色）になります。色のないチームはここのアクセントです。')}</p>
                  <ScopeChoice name={t('配色')} own={themeOwn} onChange={own => onThemeScope(own)} onPush={() => onThemeScope(false, true)} />
                </>}
              </section>

              <section>
                <span className="field-label">{t('デザイン')}</span>
                <div className="ov-looks" role="radiogroup" aria-label={t('スコアボード・テロップ・サーブ速度・タイトルカードのデザイン')}>
                  {TELOP_LOOKS.map(l => (
                    <LookButton key={l.look} name={l.name} on={(s.look ?? 'slant') === l.look} settings={{ ...s, look: l.look }} sample={sample}
                      onPick={() => onChange(l.look === 'slant' ? (({ look: _l, ...rest }) => rest)(s) : { ...s, look: l.look })} />
                  ))}
                </div>
              </section>
            </>}
          </div>
        </div>
        <div className="modal-actions"><button className="primary" onClick={onClose}>{t('閉じる')}</button></div>
      </div>
    </div>
  )
}

// One design to pick: the caption and the speed plate drawn small in it, over a plain floor color.
function LookButton({ name, on, settings, sample, onPick }: { name: string; on: boolean; settings: OverlaySettings; sample: Props['sample']; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#B08A5E'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#9C7650'; ctx.fillRect(0, c.height * 0.55, c.width, c.height * 0.45)
    const theme = lookTheme(settings)
    drawScoreboard(ctx, c.width, c.height, sample.scoreboard, { ...settings.scoreboard, anchor: 'tl', scale: 1.9 }, theme)
    drawCaption(ctx, c.width, c.height, { ...sample.caption, photo: null }, { ...settings.playerCaption, anchor: 'bl', scale: 2.6, photo: false }, theme)
    drawServeSpeed(ctx, c.width, c.height, 98, { ...settings.serveSpeed, anchor: 'tr', scale: 1.7 }, theme, sample.caption.color)
  }, [settings, sample])
  return (
    <button type="button" role="radio" aria-checked={on} className={`ov-look${on ? ' on' : ''}`} onClick={onPick}>
      <canvas ref={ref} width={LOOK_W * 2} height={LOOK_H * 2} style={{ width: LOOK_W, height: LOOK_H }} />
      <span>{name}</span>
    </button>
  )
}
const LOOK_W = 168, LOOK_H = 94
