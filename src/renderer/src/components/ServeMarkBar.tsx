import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { TimingHint } from '../../../internal/serveTiming'
import type { ServeMark } from '../../../shared/types'
import { snapTime } from '../../../shared/annotationEdit'
import { playback } from '../playback'
import { Playhead } from './TrimBar'
import { t } from '../../../shared/i18n'
import { UiIcon } from './UiIcon'

const BEFORE_SEC = 5, AFTER_SEC = 7 // the track shows this much around the play's DVW time (a serve flies a while)

// A play picked in the list, with no clip of it open: a seek bar around its DVW time, with the red line
// (when the skill really happens) to drag, and for a serve the blue line (the reception's touch) and
// the speed they give. The same marks show on its clips.
export function ServeMarkBar({ keyTime, mark, measured, onMark, durationSec = 0, serve = true, timing }: {
  timing?: { matchId: string; fp: string }
  keyTime: number // the play's DVW time on the video
  mark: ServeMark | undefined
  measured: number | null // km/h, from both marks
  onMark: (patch: { hit?: number | null; touch?: number | null }) => void
  durationSec?: number
  serve?: boolean // false: any other skill, where only the hit (the skill's own time) is marked
}) {
  const track = useRef<HTMLDivElement>(null)
  const [hint, setHint] = useState<{ key: string; value: TimingHint | null }>()
  const key = JSON.stringify([timing?.matchId, timing?.fp, keyTime, mark?.hit, mark?.touch])
  const candidate = hint?.key === key ? hint.value : undefined
  const matchId = timing?.matchId, fp = timing?.fp
  useEffect(() => {
    if (!matchId || !fp || (mark?.hit !== undefined && mark.touch !== undefined)) return
    let request = 0
    const load = () => {
      const current = ++request
      void window.api.receptionTiming(matchId, fp).then(value => {
        if (request === current) setHint({ key, value })
      }, () => { if (request === current) setHint({ key, value: null }) })
    }
    const timer = setTimeout(load, 300)
    const off = window.api.onReceptionEvent(e => {
      if (e.kind === 'row' && e.matchId === matchId && e.row.fp === fp && e.row.auto?.hit !== undefined) {
        clearTimeout(timer)
        load()
      }
    })
    return () => { request++; clearTimeout(timer); off() }
  }, [key, matchId, fp, mark?.hit, mark?.touch])
  const [drag, setDrag] = useState<'hit' | 'touch' | null>(null)
  const [snapGuide, setSnapGuide] = useState<number | null>(null)
  const lo = Math.max(0, keyTime - BEFORE_SEC)
  const hi = Math.min(durationSec || Infinity, keyTime + AFTER_SEC)
  const pct = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  const timeAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect()
    return r.width > 0 ? lo + Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * (hi - lo) : NaN
  }
  const now = () => Math.round(playback.current.time * 1000) / 1000
  const rel = (v: number | undefined) => (v === undefined ? t('未設定') : `${v >= keyTime ? '+' : ''}${(v - keyTime).toFixed(3)}`)
  const order = mark?.hit !== undefined && mark.touch !== undefined && mark.touch <= mark.hit
  const videoHit = candidate?.source === 'video' ? candidate.hit : undefined
  const hitAt = mark?.hit ?? videoHit ?? keyTime
  const videoTouch = candidate?.contact ? candidate.touch : undefined
  const touchAt = mark?.touch ?? videoTouch

  const start = (which: 'hit' | 'touch') => (e: PointerEvent) => {
    e.stopPropagation()
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* synthetic events have no active pointer */ }
    setDrag(which)
    playback.pause()
  }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const at = timeAt(e.clientX)
    if (!Number.isFinite(at)) return
    if (drag === 'hit') {
      // Back on the DVW's time within 6 px (Alt: free), so it can be put back by hand.
      const sn = e.altKey ? { t: at, snapped: null } : snapTime(at, [keyTime], (6 / track.current!.getBoundingClientRect().width) * (hi - lo))
      setSnapGuide(sn.snapped)
      onMark({ hit: sn.snapped !== null ? null : Math.round(sn.t * 1000) / 1000 })
      playback.seek(sn.t)
      return
    }
    const touch = Math.max(hitAt + 0.05, at)
    onMark({ touch: Math.round(touch * 1000) / 1000 })
    playback.seek(touch)
  }
  const end = () => { setDrag(null); setSnapGuide(null) }

  const seconds = []
  for (let s = Math.ceil(lo - keyTime); s <= hi - keyTime; s++) seconds.push(s)

  return (
    <div className="serve-mark" title={t('Shift+← → で 1 コマずつ送り、プレーが起きたコマで「◎ 起点」（サーブは「◎ ヒット」）')}>
      <div className="trim-track" ref={track} style={{ flexBasis: '100%' }} onPointerMove={move} onPointerUp={end}
        onPointerDown={e => { const at = timeAt(e.clientX); if (Number.isFinite(at)) playback.seek(at) }}>
        {seconds.map(s => (
          <span key={s} className={`tick${s === 0 ? ' zero' : ''}`} style={{ left: pct(keyTime + s) }}>{s % 2 === 0 ? (s > 0 ? `+${s}` : s) : ''}</span>
        ))}
        <div className={`trim-key${drag === 'hit' ? ' dragging' : ''}`} style={{ left: pct(hitAt) }} onPointerDown={start('hit')}
          title={mark?.hit === undefined && videoHit !== undefined ? t('映像からの候補') : t('スキルの起点（ドラッグ）。軌道はここから動きます')} />
        {serve && touchAt !== undefined && (
          <div className={`trim-touch${drag === 'touch' ? ' dragging' : ''}`} style={{ left: pct(touchAt) }} onPointerDown={start('touch')}
            title={mark?.touch === undefined ? t('映像からの候補') : t('レセプションのタッチ（ドラッグ）。赤線からここまでで速度を出します')} />
        )}
        <Playhead lo={lo} hi={hi} />
        {snapGuide !== null && <div className="trim-snap" style={{ left: pct(snapGuide) }} />}
      </div>
      <span className="field-label">{serve ? t('サーブ速度') : t('プレーの時刻')}</span>
      <button onClick={() => onMark({ hit: now() })} title={serve ? t('再生位置をサーブのヒットにする') : t('再生位置をこのプレーの起点にする')}><UiIcon name="target" />{serve ? t('ヒット') : t('起点')}</button>
      <span className="serve-mark-time">{rel(mark?.hit ?? videoHit)}</span>
      {serve && <>
        <button onClick={() => onMark({ touch: now() })} title={t('再生位置をレセプションのタッチにする')}><UiIcon name="target" />{t('タッチ')}</button>
        <span className="serve-mark-time">{rel(touchAt)}</span>
        {measured ? <b className="serve-mark-speed">{measured} km/h</b>
          : <span className="muted small">{order ? t('タッチがヒットより前です') : t('タッチを打つと速度が出ます')}</span>}
        {measured && mark?.hit === undefined && <span className="overlap" title={t('ヒットが DVW の秒のままです。サーブを打ったコマで「◎ ヒット」を押してください')}><UiIcon name="warn" size={14} />{t('ヒット未設定')}</span>}
      </>}
      {timing && candidate && (mark?.hit === undefined || mark.touch === undefined) && (
        <div className="serve-timing-hint">
          <span className="muted small">{candidate.source === 'video' ? t('映像からの候補') : candidate.source === 'audio' ? t('打球音からの候補') : t('スカウト時刻からの候補')}</span>
          {mark?.hit === undefined && <button onClick={() => playback.seek(candidate.hit)}>{t('ヒット')} {rel(candidate.hit)}</button>}
          {mark?.touch === undefined && <button onClick={() => playback.seek(candidate.touch)}>
            {t('タッチ')} {rel(candidate.touch)} {candidate.contact?.receiver !== undefined && `#${candidate.contact.receiver}`}
          </button>}
          {mark?.touch === undefined && candidate.contact && candidate.source !== 'video' && <span className="muted small">{t('映像からの候補')}</span>}
          <button onClick={() => onMark({
            ...(mark?.hit === undefined ? { hit: candidate.hit } : {}),
            ...(mark?.touch === undefined ? { touch: candidate.touch } : {}),
          })}>{t('候補を反映')}</button>
        </div>
      )}
      {mark && <button className="link" onClick={() => onMark({ hit: null, touch: null })}>{t('外す')}</button>}
    </div>
  )
}
