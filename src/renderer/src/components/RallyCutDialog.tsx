import { useEffect, useRef, useState } from 'react'
import { t } from '../../../shared/i18n'
import { hms, RALLY_CUT_DEFAULTS, type RallyCutEstimate, type RallyCutEvent } from '../../../shared/rallyCut'
import type { Match } from '../../../shared/types'
import { AccountNote } from './AccountDialog'

const api = window.api

const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`)
const pct = (r: number) => `${Math.round(r * 100)}%`

type Stage = Extract<RallyCutEvent, { kind: 'progress' }>['stage']
const stageLabel = (s: Stage) => (s === 'scan' ? t('動画の切れ目を調べています') : s === 'cut' ? t('ラリーを切り出しています')
  : s === 'scout' ? t('スカウトの時刻を書き換えています') : t('試合として取り込んでいます'))

// Make → a video of the rallies only: one of the project's matches cut down to its rallies, each with a
// margin before the serve and after the last play, as one MP4; its scout (with the corrections made here)
// moved into the cut video's time beside it; and, if wanted, the pair added to the project as a match.
export function RallyCutDialog({ matches, matchId, onMade, onClose }: {
  matches: Match[]
  matchId: string | null // the match open now, chosen first
  onMade: (matchId: string) => Promise<void> // the new match, to be added to the project
  onClose: () => void
}) {
  const [id, setId] = useState(matchId && matches.some(m => m.id === matchId) ? matchId : matches[0]?.id ?? '')
  const [pre, setPre] = useState(RALLY_CUT_DEFAULTS.pre)
  const [post, setPost] = useState(RALLY_CUT_DEFAULTS.post)
  const [add, setAdd] = useState(true)
  const [est, setEst] = useState<RallyCutEstimate | null>(null)
  const [estError, setEstError] = useState<string | null>(null)
  const [run, setRun] = useState<{ stage: Stage; ratio?: number } | null>(null)
  const [result, setResult] = useState<Extract<RallyCutEvent, { kind: 'done' }> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const addRef = useRef(add)
  addRef.current = add
  const match = matches.find(m => m.id === id) ?? null

  // What it would keep, worked out again a moment after the margins stop changing.
  useEffect(() => {
    if (!id) return
    let live = true
    setEstError(null)
    const timer = setTimeout(() => {
      api.rallyCutEstimate(id, pre, post).then(e => { if (live) setEst(e) }, e => { if (live) { setEst(null); setEstError((e as Error).message) } })
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [id, pre, post])

  useEffect(() => api.onRallyCutEvent(ev => {
    if (ev.kind === 'progress') { setRun({ stage: ev.stage, ratio: ev.ratio }); return }
    setRun(null)
    if (ev.kind === 'done') {
      setResult(ev)
      if (ev.matchId && addRef.current) void onMade(ev.matchId).catch(e => setError((e as Error).message))
    } else if (ev.kind === 'error') setError(ev.message)
    else setError(t('キャンセルしました'))
  }), [onMade])

  const start = async () => {
    setError(null); setResult(null)
    try {
      const out = await api.rallyCutChoosePath(id)
      if (!out) return
      setRun({ stage: 'scan' })
      await api.rallyCutStart({ matchId: id, pre, post, outPath: out.path, addToProject: add })
    } catch (e) { setRun(null); setError((e as Error).message) }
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

  return (
    <div className="modal-backdrop" onClick={() => { if (!busy) onClose() }}>
      <div className="modal rallycut-dialog" role="dialog" aria-label={t('ラリーだけの試合動画を作る')} onClick={e => e.stopPropagation()}>
        <h3>{t('ラリーだけの試合動画を作る')}</h3>
        <p className="hint">{t('セット間・タイムアウト・ラリー間を削り、全ラリーを前後の余白つきで 1 本の動画にします。画質はそのままで、スカウトの時刻もカット後の動画に合わせて書き換えます')}</p>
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
        <p className="rallycut-estimate" aria-live="polite">
          {estError ? <span className="error">{estError}</span>
            : est ? t('ラリー {0} 本：{1} → {2}（約 {3} 削減、約 {4}）', est.rallies, hms(est.duration), hms(est.kept), pct(est.saved), size(est.sizeBytes * (1 - est.saved)))
              : t('見積もっています…')}
        </p>
        {est && est.offset !== 0 && <p className="hint">{t('スカウトの時刻は、この試合のずれ（{0} 秒）を足して動画に合わせます', est.offset)}</p>}
        <label className="check" title={t('できた動画とスカウトを倉庫に取り込み、このプロジェクトの試合に加えます。時刻はカット後の動画に合わせてあるので、ずれは 0 です')}>
          <input type="checkbox" checked={add} disabled={busy} onChange={e => setAdd(e.target.checked)} /> {t('できた動画をこのプロジェクトの試合に加える')}</label>
        {busy && (
          <div className="export-progress">
            <span>{stageLabel(run.stage)}</span>
            {run.ratio !== undefined && <><progress value={run.ratio} max={1} /><span>{pct(run.ratio)}</span></>}
            <button onClick={() => void api.rallyCutCancel()}>{t('キャンセル')}</button>
          </div>
        )}
        {result && (
          <div className="export-result done">
            <p>{t('できました：{0} → {1}（{2} → {3}、{4} 削減）', hms(result.duration), hms(result.kept), size(result.srcBytes), size(result.outBytes), pct(result.srcBytes ? 1 - result.outBytes / result.srcBytes : 0))}
              {' '}<button className="link" onClick={() => void api.showInFolder(result.videoPath)}>{t('フォルダを開く')}</button></p>
            {result.matchId && <p className="hint">{t('「{0}」としてプロジェクトに加えました', `${match?.name ?? ''} ${t('ラリーのみ')}`)}</p>}
            {result.warnings.map(w => <p key={w} className="hint">{w}</p>)}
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
