import { useEffect, useId, useState } from 'react'
import { type Anchor, type ClipOverlayOverride, type OverlaySettings } from '../../../shared/overlay'
import { composing } from '../keys'
import { t } from '../../../shared/i18n'
import { useAnchoredPop } from './anchoredPop'
import { UiIcon } from './UiIcon'

interface Props {
  override: ClipOverlayOverride | undefined
  overlay: OverlaySettings // the video's settings: what is off for the whole video can't be turned on for one clip
  autoName: string
  autoLine: string
  onChange: (o: ClipOverlayOverride | undefined) => void
  videoName: string | undefined // the video's name for this clip's player (every clip of theirs in the video)
  canVideo: boolean // there is a video to keep it in
  onVideoName: (name: string | undefined) => void
  playerName: string | undefined // the player's name in every video (kept in the local pack)
  canPlayer: boolean // the player is in the roster: a name can be kept for them
  onPlayerName: (name: string | undefined) => void
  nameChoices: string[] // the DVW's surname, first name and both: picked in the name field
}

type Scope = 'player' | 'video' | 'clip'

// Per-clip exceptions to the video's overlay settings: hide an element, or rewrite the caption. What is
// the video's (the scoreboard's place, the serve speed...) is on the 動画全体 row above it, not here.
const SB_POSITIONS: [Anchor, string][] = [['tl', t('左上')], ['tc', t('中央上')], ['tr', t('右上')]]

export function ClipOverlayRow({ override: o, overlay: s, autoName, autoLine, onChange, videoName, canVideo, onVideoName, playerName, canPlayer, onPlayerName, nameChoices }: Props) {
  const listId = useId()
  // Where a name typed here goes: the player's name in every video, in the whole video (the default),
  // or this clip only. It opens on the one that names the player now.
  const ownName = o?.playerCaption?.name
  const scopeNow = (): Scope => (ownName ? 'clip' : videoName && canVideo ? 'video' : playerName && canPlayer ? 'player' : canVideo ? 'video' : 'clip')
  const [scope, setScope] = useState<Scope>(scopeNow)
  const nameAt = (sc: Scope) => (sc === 'clip' ? ownName ?? '' : sc === 'video' ? videoName ?? '' : playerName ?? '')
  const [name, setName] = useState(nameAt(scope))
  const [line, setLine] = useState(o?.playerCaption?.line ?? '')
  useEffect(() => { const sc = scopeNow(); setScope(sc); setName(nameAt(sc)); setLine(o?.playerCaption?.line ?? '') }, [o, videoName, canVideo, playerName, canPlayer])
  // What shows when the field is empty: the name the next scope out gives.
  const fallback = scope === 'clip' ? videoName || playerName || autoName : scope === 'video' ? playerName || autoName : autoName

  const write = (next: ClipOverlayOverride) => {
    const sb = next.scoreboard?.hidden ? { hidden: true } : undefined
    const pc = next.playerCaption
    const cap = pc && (pc.hidden || pc.name || pc.line) ? { ...(pc.hidden ? { hidden: true } : {}), ...(pc.name ? { name: pc.name } : {}), ...(pc.line ? { line: pc.line } : {}) } : undefined
    const marks = next.courtMarks?.hidden ? { hidden: true } : undefined
    const court = next.court // the clip's own court look is set on the 表示 tab: it goes through as it is
    onChange(sb || cap || marks || court ? { ...(sb ? { scoreboard: sb } : {}), ...(cap ? { playerCaption: cap } : {}), ...(marks ? { courtMarks: marks } : {}), ...(court ? { court } : {}) } : undefined)
  }
  const commit = () => {
    const n = name.trim() || undefined
    if (scope === 'player') {
      if (n !== playerName) onPlayerName(n)
      if (n && videoName) onVideoName(undefined) // the video's own name would cover it
      write({ ...o, playerCaption: { ...o?.playerCaption, name: undefined, line: line.trim() || undefined } })
    } else if (scope === 'video') {
      if (n !== videoName) onVideoName(n)
      write({ ...o, playerCaption: { ...o?.playerCaption, name: undefined, line: line.trim() || undefined } }) // the clip follows the video's name
    } else write({ ...o, playerCaption: { ...o?.playerCaption, name: n, line: line.trim() || undefined } })
  }

  const offTip = t('動画全体でオフになっています（上の「動画全体」）')
  return (
    <div className="ann-row clip-overlay">
      <label className="check" title={s.scoreboard.enabled ? undefined : offTip}><input type="checkbox" disabled={!s.scoreboard.enabled} checked={s.scoreboard.enabled && !o?.scoreboard?.hidden}
        onChange={e => write({ ...o, scoreboard: { hidden: !e.target.checked } })} /> {t('スコアボード')}</label>
      <label className="check" title={s.playerCaption.enabled ? undefined : offTip}><input type="checkbox" disabled={!s.playerCaption.enabled} checked={s.playerCaption.enabled && !o?.playerCaption?.hidden}
        onChange={e => write({ ...o, playerCaption: { ...o?.playerCaption, hidden: !e.target.checked } })} /> {t('テロップ')}</label>
      <label className="check" title={t('このクリップだけ、ヒートマップやチャートなどの集計の表示を消す（グリッドとゾーンは残る）')}>
        <input type="checkbox" checked={!o?.courtMarks?.hidden} onChange={e => write({ ...o, courtMarks: { hidden: !e.target.checked } })} /> {t('分析表示')}</label>
      <input className="ov-text" value={name} placeholder={fallback} aria-label={t('テロップの名前（空欄で自動）')} list={nameChoices.length ? listId : undefined}
        title={t('姓・名・名 姓は入力欄の候補から選べます')}
        onChange={e => setName(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter' && !composing(e)) commit() }} />
      {nameChoices.length > 0 && <datalist id={listId}>{nameChoices.map(c => <option key={c} value={c} />)}</datalist>}
      {(canVideo || canPlayer) && (
        <select className="ov-pos" value={scope} aria-label={t('名前を使う範囲')}
          title={t('この名前を、どの範囲のテロップに使うか')}
          onChange={e => { const sc = e.target.value as Scope; setScope(sc); setName(nameAt(sc)) }}>
          {canPlayer && <option value="player">{t('すべての動画（この選手）')}</option>}
          {canVideo && <option value="video">{t('動画全体（この選手）')}</option>}
          <option value="clip">{t('このクリップだけ')}</option>
        </select>
      )}
      <input className="ov-text wide" value={line} placeholder={autoLine} aria-label={t('テロップの2行目（空欄で自動）')}
        onChange={e => setLine(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter' && !composing(e)) commit() }} />
    </div>
  )
}

// The title cards' seconds and the fades (the video's settings), behind ⚙ at the end of the 動画全体 row.
export function TitleCardGear({ overlay: s, onOverlay }: { overlay: OverlaySettings; onOverlay: (s: OverlaySettings) => void }) {
  const [gear, setGear] = useState(false)
  const gearPop = useAnchoredPop<HTMLSpanElement>(gear, 'above-right')
  return (
    <span className="ov-gear-wrap" ref={gearPop.anchor}>
      <button className="ov-gear" aria-label={t('タイトルカードとフェード')} aria-expanded={gear} title={t('タイトルカードの秒数とフェード（動画全体）。配色は上部の「設定」')} onClick={() => setGear(g => !g)}><UiIcon name="gear" /></button>
      {gear && (
        <div className="ov-gear-pop" style={gearPop.style} role="dialog" aria-label={t('タイトルカード')}>
          <label className="check">{t('タイトルカード（シーン・マーカー）')}
            <input type="number" min={1} max={8} step={0.5} value={s.titleCard.durationSec} aria-label={t('タイトルカードの秒数（一括）')}
              onChange={e => { const n = parseFloat(e.target.value); if (n >= 1 && n <= 8) onOverlay({ ...s, titleCard: { ...s.titleCard, durationSec: n } }) }} /> {t('秒')}</label>
          <label className="check"><input type="checkbox" checked={s.transition.fade} aria-label={t('フェード')}
            onChange={e => onOverlay({ ...s, transition: { ...s.transition, fade: e.target.checked } })} /> {t('クリップとカードの切り替えでフェード（イン・アウト）')}</label>
          {s.transition.fade && (
            <label className="check">{t('フェードの秒数')}
              <input type="number" min={0.1} max={2} step={0.1} value={s.transition.durationSec} aria-label={t('フェードの秒数')}
                onChange={e => { const n = parseFloat(e.target.value); if (n >= 0.1 && n <= 2) onOverlay({ ...s, transition: { ...s.transition, durationSec: n } }) }} /> {t('秒')}</label>
          )}
          <span className="hint">{t('配色はプロジェクト全体の設定です（上部の「設定」）')}</span>
        </div>
      )}
    </span>
  )
}

// The serve speed plate on the video (the video's setting): a serve with its hit and touch marked shows it from the touch.
export function ServeSpeedCheck({ overlay: s, onOverlay }: { overlay: OverlaySettings; onOverlay: (s: OverlaySettings) => void }) {
  return (
    <label className="check" title={t('ヒットとタッチを打ったサーブの速度を、タッチのコマから動画に出します（この動画のすべて）')}>
      <input type="checkbox" checked={s.serveSpeed.enabled} onChange={e => onOverlay({ ...s, serveSpeed: { ...s.serveSpeed, enabled: e.target.checked } })} /> {t('サーブ速度')}</label>
  )
}

// With no clip open: the scoreboard and its place, and the caption, for every play followed in the
// list (the video's settings, or the project's while no video is open).
export function ListOverlayChecks({ overlay: s, onOverlay }: { overlay: OverlaySettings; onOverlay: (s: OverlaySettings) => void }) {
  return (
    <>
      <label className="check"><input type="checkbox" checked={s.scoreboard.enabled}
        onChange={e => onOverlay({ ...s, scoreboard: { ...s.scoreboard, enabled: e.target.checked } })} /> {t('スコアボード')}</label>
      <select className="ov-pos" aria-label={t('スコアボードの位置')} value={s.scoreboard.anchor}
        onChange={e => onOverlay({ ...s, scoreboard: { ...s.scoreboard, anchor: e.target.value as Anchor } })}>
        {SB_POSITIONS.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
        {!SB_POSITIONS.some(([a]) => a === s.scoreboard.anchor) && <option value={s.scoreboard.anchor}>{t('下')}</option>}
      </select>
      <label className="check"><input type="checkbox" checked={s.playerCaption.enabled}
        onChange={e => onOverlay({ ...s, playerCaption: { ...s.playerCaption, enabled: e.target.checked } })} /> {t('テロップ')}</label>
    </>
  )
}

// Both teams' six on a small court (the video's setting).
export function LineupCheck({ overlay: s, onOverlay }: { overlay: OverlaySettings; onOverlay: (s: OverlaySettings) => void }) {
  return (
    <label className="check" title={t('両チームのコート上の6人を、小さなコートに背番号で出します（この動画のすべて。位置と大きさは「動画の設定」）')}>
      <input type="checkbox" checked={s.lineup.enabled} onChange={e => onOverlay({ ...s, lineup: { ...s.lineup, enabled: e.target.checked } })} /> {t('ローテーション')}</label>
  )
}

// The team's chance of winning the set, growing touch by touch (the video's setting).
export function WinProbCheck({ overlay: s, onOverlay }: { overlay: OverlaySettings; onOverlay: (s: OverlaySettings) => void }) {
  return (
    <label className="check" title={t('自チームがそのセットを取る確率を、ボールに触るたびに線で伸ばして動画に出します（この動画のすべて。位置と大きさは「動画の設定」）')}>
      <input type="checkbox" checked={s.winProb.enabled} onChange={e => onOverlay({ ...s, winProb: { ...s.winProb, enabled: e.target.checked } })} /> {t('勝率')}</label>
  )
}

// The whole set's line across the bottom of the picture, a red marker following the video, with each touch's change at the play.
export function WinMonitorCheck({ overlay: s, onOverlay }: { overlay: OverlaySettings; onOverlay: (s: OverlaySettings) => void }) {
  return (
    <label className="check" title={t('そのセットの最初から最後までの勝率を画面の下に白い線で重ね、今の位置を赤い縦線で追います。プレーの近くに増減（+12pts など）も出します（この動画のすべて。大きさは「動画の設定」）')}>
      <input type="checkbox" checked={s.winMonitor.enabled} onChange={e => onOverlay({ ...s, winMonitor: { ...s.winMonitor, enabled: e.target.checked } })} /> {t('勝率モニター')}</label>
  )
}

// The team's reception areas on the receiving half (the video's setting).
export function ReceptionCheck({ overlay: s, onOverlay }: { overlay: OverlaySettings; onOverlay: (s: OverlaySettings) => void }) {
  return (
    <label className="check" title={t('設定の「レセプションの定義」を、レセプションする側のコートの床に出します（この動画のすべて。コートを合わせた試合で）')}>
      <input type="checkbox" checked={s.reception.enabled} onChange={e => onOverlay({ ...s, reception: { enabled: e.target.checked } })} /> {t('レセプション範囲')}</label>
  )
}
