import { useRef, useState, type PointerEvent } from 'react'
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
export function ServeMarkBar({ keyTime, mark, measured, onMark, durationSec = 0, serve = true }: {
  keyTime: number // the play's DVW time on the video
  mark: ServeMark | undefined
  measured: number | null // km/h, from both marks
  onMark: (patch: { hit?: number | null; touch?: number | null }) => void
  durationSec?: number
  serve?: boolean // false: any other skill, where only the hit (the skill's own time) is marked
}) {
  const track = useRef<HTMLDivElement>(null)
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
  const hitAt = mark?.hit ?? keyTime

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
          title={t('スキルの起点（ドラッグ）。軌道はここから動きます')} />
        {serve && mark?.touch !== undefined && (
          <div className={`trim-touch${drag === 'touch' ? ' dragging' : ''}`} style={{ left: pct(mark.touch) }} onPointerDown={start('touch')}
            title={t('レセプションのタッチ（ドラッグ）。赤線からここまでで速度を出します')} />
        )}
        <Playhead lo={lo} hi={hi} />
        {snapGuide !== null && <div className="trim-snap" style={{ left: pct(snapGuide) }} />}
      </div>
      <span className="field-label">{serve ? t('サーブ速度') : t('プレーの時刻')}</span>
      <button onClick={() => onMark({ hit: now() })} title={serve ? t('再生位置をサーブのヒットにする') : t('再生位置をこのプレーの起点にする')}><UiIcon name="target" />{serve ? t('ヒット') : t('起点')}</button>
      <span className="serve-mark-time">{rel(mark?.hit)}</span>
      {serve && <>
        <button onClick={() => onMark({ touch: now() })} title={t('再生位置をレセプションのタッチにする')}><UiIcon name="target" />{t('タッチ')}</button>
        <span className="serve-mark-time">{rel(mark?.touch)}</span>
        {measured ? <b className="serve-mark-speed">{measured} km/h</b>
          : <span className="muted small">{order ? t('タッチがヒットより前です') : t('タッチを打つと速度が出ます')}</span>}
        {measured && mark?.hit === undefined && <span className="overlap" title={t('ヒットが DVW の秒のままです。サーブを打ったコマで「◎ ヒット」を押してください')}><UiIcon name="warn" size={14} />{t('ヒット未設定')}</span>}
      </>}
      {mark && <button className="link" onClick={() => onMark({ hit: null, touch: null })}>{t('外す')}</button>}
    </div>
  )
}
