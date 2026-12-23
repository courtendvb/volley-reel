import { useEffect, useRef, useState } from 'react'
import { errorText, formatTime } from '../format'
import { t } from '../../../shared/i18n'
import { hms, RALLY_CUT_DEFAULTS, samePath, type Board, type RallyCutEstimate, type RallyCutEvent } from '../../../shared/rallyCut'
import { clipsOn, type MoveProblem } from '../../../shared/moveToCut'
import type { Reel } from '../../../shared/reel'
import type { Match } from '../../../shared/types'
import { AccountNote } from './AccountDialog'
import { askYes } from './AskDialog'
import { UiIcon } from './UiIcon'

const api = window.api

const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`)
const pct = (r: number) => `${Math.round(r * 100)}%`

type Stage = Extract<RallyCutEvent, { kind: 'progress' }>['stage']
const stageLabel = (s: Stage) => (s === 'scan' ? t('動画の切れ目を調べています') : s === 'cut' ? t('ラリーを切り出しています')
  : s === 'scout' ? t('スカウトの時刻を書き換えています') : t('試合として取り込んでいます'))

// Make → a video of the rallies only: one of the project's matches cut down to its rallies, each with a
// margin before the serve and after the last play, as one MP4; its scout (with the corrections made here)
// moved into the cut video's time beside it; and, if wanted, the pair added to the project as a match.
// When the project has a cut of the chosen match, the scenes' clips on its full video can be moved onto it.
// where 'library': opened from a library row (no project): that one match, and the cut goes into the library.
export function RallyCutDialog({ matches, matchId, reels, boards, onMoveClips, onMade, onClose, where = 'project' }: {
  matches: Match[]
  matchId: string | null // the match open now, chosen first
  where?: 'project' | 'library'
  reels: Reel[] // the project's scenes, to count and move the clips on the full video
  boards: (match: Match, pre: number) => Promise<Board[]> // the scoreboards to burn into the cut (rallyBoards.ts)
  onMoveClips: (fromId: string, toId: string) => Promise<{ moved: number; problems: MoveProblem[] }>
  onMade: (matchId: string) => Promise<void> // the new match, to be added to the project
  onClose: () => void
}) {
  const [id, setId] = useState(matchId && matches.some(m => m.id === matchId) ? matchId : matches[0]?.id ?? '')
  const [pre, setPre] = useState(RALLY_CUT_DEFAULTS.pre)
  const [post, setPost] = useState(RALLY_CUT_DEFAULTS.post)
  const [add, setAdd] = useState(true)
  const [board, setBoard] = useState(false) // off each time: the video for analysis goes without
  const [est, setEst] = useState<RallyCutEstimate | null>(null)
  const [estError, setEstError] = useState<string | null>(null)
  const [run, setRun] = useState<{ stage: Stage; ratio?: number } | null>(null)
  const [result, setResult] = useState<Extract<RallyCutEvent, { kind: 'done' }> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const addRef = useRef(add)
  addRef.current = add
  const match = matches.find(m => m.id === id) ?? null
  const burned = !!match?.rallyCut?.scoreboard // already in its picture
  // The project's newest rallies-only cut of this match's video, and the clips still on the full video.
  const cut = match && !match.rallyCut ? [...matches].reverse().find(m => m.rallyCut && samePath(m.rallyCut.sourceVideo, match.sourceVideoPath)) ?? null : null
  const onFull = match ? clipsOn(reels, match.id) : 0
  const [moving, setMoving] = useState(false)
  const [movedNote, setMovedNote] = useState<{ moved: number; problems: MoveProblem[] } | null>(null)
  const moveClips = async () => {
    if (!match || !cut) return
    setMoving(true); setError(null)
    try { setMovedNote(await onMoveClips(match.id, cut.id)) } catch (e) { setError(errorText(e)) } finally { setMoving(false) }
  }
  useEffect(() => setMovedNote(null), [id])
  const reelName = (p: MoveProblem) => p.reelName || t('名前のないシーン')

  // What it would keep, worked out again a moment after the margins stop changing.
  useEffect(() => {
    if (!id) return
    let live = true
    setEstError(null)
    const timer = setTimeout(() => {
      api.rallyCutEstimate(id, pre, post).then(e => { if (live) setEst(e) }, e => { if (live) { setEst(null); setEstError(errorText(e)) } })
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [id, pre, post])

  useEffect(() => api.onRallyCutEvent(ev => {
    if (ev.kind === 'progress') { setRun({ stage: ev.stage, ratio: ev.ratio }); return }
    setRun(null)
    if (ev.kind === 'done') {
      setResult(ev)
      if (ev.matchId && addRef.current) void onMade(ev.matchId).catch(e => setError(errorText(e)))
    } else if (ev.kind === 'error') setError(ev.message)
    else setError(t('キャンセルしました'))
  }), [onMade])

  const start = async () => {
    setError(null); setResult(null)
    try {
      const out = await api.rallyCutChoosePath(id)
      if (!out) return
      if ((out.scoutExists || out.reportExists) && !await askYes({ title: t('同じ名前のスカウトまたは時刻変換ファイルがあります。上書きしますか？'), yes: t('上書きする'), danger: true })) return
      setRun({ stage: 'scan' })
      const drawn = board && !burned && match ? await boards(match, pre) : null
      await api.rallyCutStart({ matchId: id, pre, post, outPath: out.path, addToProject: add, ...(drawn?.length ? { boards: drawn } : {}) })
    } catch (e) { setRun(null); setError(errorText(e)) }
  }

  const busy = run !== null
  const margin = (label: string, value: number, set: (n: number) => void) => (
    <label className="filter-row rallycut-margin">
      <span className="field-label">{label}</span>
      <input type="number" min={0} max={60} step={1} value={value} disabled={busy} aria-label={label}
        onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n)) set(Math.min(60, Math.max(0, n))) }} />
      <span>{t('秒')}</span>
    </label>
  )

  // The clips on the full video, movable onto the project's cut of this match (also once a cut is just made).
  const moveSection = cut && !busy && (onFull > 0 || movedNote) ? (
    <div className="rallycut-move">
      <p>{t('ラリー版「{0}」がこのプロジェクトにあります。シーンでこの試合のフル動画を使っているクリップは {1} 本です', cut.name, onFull)}</p>
      {onFull > 0 && <button disabled={moving} onClick={() => void moveClips()}
        title={t('クリップをラリー版に付け替え、始め・終わり、図形の表示時間、スロー、セット配分の範囲をラリー版の時刻に直します。Ctrl+Z（Mac は ⌘Z）で元に戻せます')}>{t('クリップをラリー版に移す')}</button>}
      {movedNote && (
        <div className="hint">
          <p>{t('{0} 本をラリー版に移しました。Ctrl+Z（Mac は ⌘Z）で元に戻せます', movedNote.moved)}</p>
          {movedNote.problems.slice(0, 12).map(p => (
            <p key={p.reelId + p.clipId}>{reelName(p)}：S{p.setNum} {p.score} {p.code} — {p.kind === 'noPlay'
              ? t('ラリー版のスカウトにこのプレーが見つからないため、フル動画のままにしました')
              : t('範囲にカットした部分が入るため、ラリー版では短くなるか、次のラリーにつながります')}</p>
          ))}
          {movedNote.problems.length > 12 && <p>{t('ほか {0} 本', movedNote.problems.length - 12)}</p>}
        </div>
      )}
    </div>
  ) : null

  const fileOf = (p: string) => p.split(/[\\/]/).pop() ?? p
  // Made: what it came to, where it is, and only Close as the next step (no Make, which would make it again).
  if (result) {
    const ratio = result.srcBytes ? 1 - result.outBytes / result.srcBytes : 0
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal rallycut-dialog rallycut-done" role="dialog" aria-label={t('ラリーだけの試合動画ができました')} onClick={e => e.stopPropagation()}>
          <h3><span className="rallycut-check" aria-hidden="true"><UiIcon name="check" /></span> {t('ラリーだけの試合動画ができました')}</h3>
          {result.previewId && <CutPreview id={result.previewId} spans={result.spans} />}
          <dl className="rallycut-facts">
            <dt>{t('時間')}</dt><dd>{hms(result.duration)} → {hms(result.kept)}</dd>
            <dt>{t('容量')}</dt><dd>{size(result.srcBytes)} → {size(result.outBytes)}{t('（{0} 削減）', pct(ratio))}</dd>
            <dt>{t('動画')}</dt><dd title={result.videoPath}>{fileOf(result.videoPath)}</dd>
            <dt>{t('スカウト')}</dt><dd title={result.scoutPath}>{fileOf(result.scoutPath)}</dd>
          </dl>
          {result.matchId && <p>{where === 'library' ? t('「{0}」として倉庫に取り込みました', `${match?.name ?? ''} ${t('ラリーのみ')}`) : t('「{0}」としてプロジェクトに加えました', `${match?.name ?? ''} ${t('ラリーのみ')}`)}</p>}
          {result.warnings.map(w => <p key={w} className="hint">{w}</p>)}
          {moveSection}
          {error && <p className="export-result error">{error}</p>}
          <div className="modal-actions">
            <button className="link" onClick={() => { setResult(null); setMovedNote(null) }}>{t('別の余白でもう一度作る')}</button>
            <span className="spacer" />
            <button onClick={() => void api.showInFolder(result.videoPath)}>{t('フォルダを開く')}</button>
            <button className="primary" onClick={onClose}>{t('閉じる')}</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="modal-backdrop" onClick={() => { if (!busy) onClose() }}>
      <div className="modal rallycut-dialog" role="dialog" aria-label={t('ラリーだけの試合動画を作る')} onClick={e => e.stopPropagation()}>
        <h3>{t('ラリーだけの試合動画を作る')}</h3>
        <p className="hint">{board && !burned ? t('セット間・タイムアウト・ラリー間を削り、全ラリーを前後の余白つきで 1 本の動画にします。スカウトの時刻もカット後の動画に合わせて書き換えます。')
          : t('セット間・タイムアウト・ラリー間を削り、全ラリーを前後の余白つきで 1 本の動画にします。画質はそのままで、スカウトの時刻もカット後の動画に合わせて書き換えます。')}</p>
        <p className="hint">{t('スカウトの時刻は実際のプレーと少しずれることがあるため、余白を短くしすぎると、サーブの前やラリーの終わりが切れることがあります。')}</p>
        <AccountNote what="export" />
        {matches.length > 1 && (
          <label className="filter-row">
            <span className="field-label">{t('元の試合')}</span>
            <select value={id} disabled={busy} aria-label={t('元の試合')} onChange={e => setId(e.target.value)}>
              {matches.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        {margin(t('サーブ前の余白'), pre, setPre)}
        {margin(t('最後のプレー後の余白'), post, setPost)}
        {!burned && <label className="check"><input type="checkbox" checked={board} disabled={busy} onChange={e => setBoard(e.target.checked)} /> {t('スコアボードを載せる')}</label>}
        {!burned && board && <p className="hint">{t('映像に焼き込むため、作るのに時間がかかり、後から消せません。画質はわずかに変わり、容量も下の見積もりとは違ってきます。位置と大きさは今のスコアボードの設定を使います。')}</p>}
        <p className="rallycut-estimate" aria-live="polite">
          {estError ? <span className="error">{estError}</span>
            : est ? t('ラリー {0} 本：時間 {1} → {2}、容量 約 {3} → 約 {4}（約 {5} 削減）', est.rallies, hms(est.duration), hms(est.kept), size(est.sizeBytes), size(est.sizeBytes * (1 - est.saved)), pct(est.saved))
              : t('見積もっています…')}
        </p>
        {est && est.offset !== 0 && <p className="hint">{t('スカウトの時刻は、この試合のずれ（{0} 秒）を足して動画に合わせます', est.offset)}</p>}
        <label className="check" title={where === 'library' ? t('できた動画とスカウトを、試合として倉庫に取り込みます。時刻はカット後の動画に合わせてあるので、ずれは 0 です')
          : t('できた動画とスカウトを倉庫に取り込み、このプロジェクトの試合に加えます。時刻はカット後の動画に合わせてあるので、ずれは 0 です')}>
          <input type="checkbox" checked={add} disabled={busy} onChange={e => setAdd(e.target.checked)} /> {where === 'library' ? t('できた動画を倉庫に取り込む') : t('できた動画をこのプロジェクトの試合に加える')}</label>
        {moveSection}
        {busy && (
          <div className="export-progress">
            <span>{stageLabel(run.stage)}</span>
            {run.ratio !== undefined && <><progress value={run.ratio} max={1} /><span>{pct(run.ratio)}</span></>}
            <button onClick={() => void api.rallyCutCancel()}>{t('キャンセル')}</button>
          </div>
        )}
        {error && <p className="export-result error">{error}</p>}
        <div className="modal-actions">
          <span className="spacer" />
          <button onClick={onClose} disabled={busy}>{t('閉じる')}</button>
          <button className="primary" onClick={() => void start()} disabled={busy || !id || !est || est.rallies === 0}>{t('作る')}</button>
        </div>
      </div>
    </div>
  )
}

// The made cut, large: its first two rallies play through (muted) and stop; ‹ › play another rally from
// its start to its end; the strip under it marks where each kept stretch begins (click to go there).
// After a stop, the player's own controls play on freely.
function CutPreview({ id, spans }: { id: string; spans: { start: number; end: number }[] }) {
  const ref = useRef<HTMLVideoElement>(null)
  const stopAt = useRef<number | null>(spans.length ? spans[Math.min(1, spans.length - 1)].end : null)
  const target = useRef(0) // where the last jump went: a seek anywhere else is the user's, and plays on freely
  const held = useRef<number | null>(null) // stopped at the end of this stretch: it stays the one shown until play goes on
  const [at, setAt] = useState(0) // the stretch playing
  const [failed, setFailed] = useState(false)
  const total = spans.length ? spans[spans.length - 1].end : 0
  const go = (i: number) => {
    const v = ref.current
    if (!v || !spans[i]) return
    stopAt.current = spans[i].end
    held.current = null
    target.current = spans[i].start + 0.01
    v.currentTime = target.current
    setAt(i)
    void v.play().catch(() => {})
  }
  const onTime = () => {
    const v = ref.current
    if (!v) return
    if (held.current !== null) { if (v.paused) return; held.current = null }
    if (stopAt.current !== null && v.currentTime >= stopAt.current - 0.05) {
      // Stopped on the stretch's last frame (not the next one's first), and that stretch stays the one shown.
      const end = stopAt.current
      stopAt.current = null
      v.pause()
      held.current = Math.max(0, spans.findIndex(g => Math.abs(g.end - end) < 0.01))
      target.current = end - 0.04
      v.currentTime = target.current
      setAt(held.current)
      return
    }
    const i = spans.findIndex(g => v.currentTime < g.end - 0.01)
    if (i >= 0 && i !== at) setAt(i)
  }
  if (failed) return <p className="rallycut-preview-failed">{t('この動画の形式は、ここでは再生できません。「フォルダを開く」から、ふだん使っているプレイヤーで確かめてください')}</p>
  return (
    <div className="rallycut-preview">
      <video ref={ref} src={`media://${id}/video.mp4`} controls muted autoPlay playsInline preload="auto"
        onTimeUpdate={onTime} onSeeking={() => { if (ref.current && Math.abs(ref.current.currentTime - target.current) > 0.5) stopAt.current = null }}
        onError={() => setFailed(true)} />
      {spans.length > 1 && (
        <div className="rallycut-preview-nav">
          <button className="small" disabled={at <= 0} onClick={() => go(at - 1)}>{t('‹ 前のラリー')}</button>
          <span className="muted">{t('{0} / {1} 本目', at + 1, spans.length)}</span>
          <button className="small" disabled={at >= spans.length - 1} onClick={() => go(at + 1)}>{t('次のラリー ›')}</button>
          <div className="rallycut-strip" role="list" aria-label={t('ラリーの切れ目')}>
            {spans.map((g, i) => (
              <button key={i} role="listitem" className={`rallycut-tick${i === at ? ' on' : ''}`} style={{ left: `${(g.start / total) * 100}%`, width: `${Math.max(0.15, ((g.end - g.start) / total) * 100)}%` }}
                title={t('{0} 本目（{1}〜）', i + 1, formatTime(g.start))} aria-label={t('{0} 本目', i + 1)} onClick={() => go(i)} />
            ))}
          </div>
        </div>
      )}
      <p className="hint">{t('初めの 2 本を通しで流します（音は消しています）。ラリーの始まりと終わりが切れていないか確かめてください')}</p>
    </div>
  )
}
