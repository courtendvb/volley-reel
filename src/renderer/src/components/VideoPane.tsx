import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Match } from '../../../shared/types'
import { playback, type PlaybackState } from '../playback'
import { formatTime } from '../format'
import { toggleMaximized, useMaximized } from '../maximize'
import { t } from '../../../shared/i18n'
import type { VideoLook } from '../../../shared/videoLook'
import { LookButton, LookFilter, lookStyle } from './VideoLook'
import { zoomAmount, zoomView, type ZoomShot } from '../../../shared/autoZoom'
import { UiIcon } from './UiIcon'

// オート・ズーム on the preview: the shot (where and when, in video time) and how far in.
export interface PaneZoom { shot: ZoomShot; keys: number[]; scale: number }

export interface EditModeSwitch { on: boolean; onToggle: () => void; tools?: ReactNode }

// What the buttons beside ▶ play through: the open scene or the whole video, each from its start.
export type PlayRange = 'scene' | 'video'
export interface PaneRange { onStart: (r: PlayRange) => void; can: Record<PlayRange, boolean>; now: { what: PlayRange; clip: number; clips: number } | null }

// The video sits in a box with its exact aspect ratio, so an overlay (annotations) laid over the
// box lines up with the picture — normalized 0..1 coordinates map straight onto it.
// editMode: the edit mode's pencil, left of the maximize button: the stage alone, the side columns put away.
// Its tools sit beside the pencil (what the put-away columns had that the stage still needs).
// range: the buttons that play the open scene or the video through (the side columns have none of
// their own), and what is playing through now. ▶ itself is always Space: the picture on screen.
// onLook: the ☀ button for the match's picture correction (match.look), drawn on the video here.
// zoom: the picture and the layers on it (overlay) close in on a player around their touch; the layers
// of `screen` (the scoreboard, captions) stay where they are on the screen, over it.
export function VideoPane({ match, overlay, screen, zoom, editMode, onLook, range }: { match: Match; overlay?: (size: { w: number; h: number }) => ReactNode;
  screen?: (size: { w: number; h: number }) => ReactNode; zoom?: PaneZoom | null; editMode?: EditModeSwitch; onLook?: (look: VideoLook | null) => void; range?: PaneRange }) {
  const ref = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })

  // Set on the stage straight from the clock (every frame shown), without a render.
  const zoomKey = zoom ? `${zoom.shot.at.x},${zoom.shot.at.y},${zoom.keys.join(',')},${zoom.scale}` : ''
  useEffect(() => {
    const el = stage.current
    if (!el) return
    if (!zoom) { el.style.transform = ''; return }
    let last = ''
    const off = playback.subscribe(s => {
      const v = zoomView(zoom.shot.at, zoomAmount(zoom.keys, s.time), zoom.scale)
      const k = 1 / v.size, tf = v.size >= 1 ? '' : `scale(${k.toFixed(4)}) translate(${(-v.x * 100).toFixed(3)}%, ${(-v.y * 100).toFixed(3)}%)`
      if (tf !== last) { el.style.transform = tf; last = tf }
    })
    return () => { off(); el.style.transform = '' }
  }, [zoomKey])

  useEffect(() => {
    playback.attach(ref.current, match.fps, match.id)
    return () => playback.attach(null, 0)
  }, [match.id, match.fps])

  useLayoutEffect(() => {
    const el = frame.current
    if (!el) return
    const ratio = match.width && match.height ? match.width / match.height : 16 / 9
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight
      setBox(w / h > ratio ? { w: Math.floor(h * ratio), h } : { w, h: Math.floor(w / ratio) })
    }
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    return () => ro.disconnect()
  }, [match.width, match.height])

  // The frame is no taller than the picture at its width (it may be less, when the window is short):
  // height it would have spent on black bars goes to the work area under the tabs instead.
  const ratio = match.width && match.height ? match.width / match.height : 16 / 9
  const lookId = `look-${match.id.replace(/[^\w-]/g, '_')}` // url(#…) takes a plain name
  return (
    <div className="video-pane">
      <div className="video-frame" ref={frame} style={{ aspectRatio: ratio }}>
        <div className="video-box" style={{ width: box.w, height: box.h }}>
          <LookFilter id={lookId} look={match.look} />
          <div className="zoom-view">
            <div className="zoom-stage" ref={stage}>
              <video ref={ref} src={`media://${match.id}/video.mp4`} crossOrigin="anonymous" muted playsInline preload="auto" style={lookStyle(lookId, match.look)} />
              {overlay && box.w > 0 && overlay(box)}
            </div>
          </div>
          {screen && box.w > 0 && screen(box)}
        </div>
      </div>
      <Transport range={range} editMode={editMode} look={onLook ? { value: match.look, onChange: onLook } : undefined} />
    </div>
  )
}

// Play / step buttons, the seek bar and the time. The only part that changes every frame, so it
// subscribes on its own: the video box and the layers over it don't re-render as the video plays.
function Transport({ range, editMode, look }: { range?: PaneRange; editMode?: EditModeSwitch; look?: { value: VideoLook | undefined; onChange: (look: VideoLook | null) => void } }) {
  const [s, setS] = useState<PlaybackState>(playback.current)
  useEffect(() => playback.subscribe(setS), [])
  const max = useMaximized()
  const now = s.seq ? range?.now : null
  return (
      <div className="transport">
        <div className="transport-position">
          <span className="time current">{formatTime(s.time, true)}</span>
          <input
            type="range" min={0} max={s.duration || 0} step={0.01} value={s.time}
            onChange={e => playback.seekWithin(+e.target.value)}
            aria-label={t('再生位置')}
          />
          <span className="time">{formatTime(s.duration)}</span>
        </div>
        <div className="transport-actions">
          <div className="transport-steps">
            <button className="transport-play" onClick={() => playback.toggle()} title={t('再生 / 一時停止 (Space)')}><UiIcon name={s.paused ? 'play' : 'pause'} /></button>
            <button onClick={() => playback.stepFrames(-1)} title={t('1フレーム戻る (Shift+←)')}><UiIcon name="stepBack" /></button>
            <button onClick={() => playback.stepFrames(1)} title={t('1フレーム進む (Shift+→)')}><UiIcon name="stepForward" /></button>
          </div>
          {range && (
            <div className="play-range">
              {s.seq ? <>
                {now && <span className="play-now">{now.what === 'scene' ? t('シーンを再生中') : t('動画を再生中')}{now.clips > 0 && <b>{now.clip} / {now.clips}</b>}</span>}
                <button onClick={() => { playback.stopSequence(); playback.pause() }} title={t('通し再生を止める')}><UiIcon name="stop" />{t('止める')}</button>
              </> : <>
                <button onClick={() => range.onStart('scene')} disabled={!range.can.scene} title={t('開いているシーンを、最初から通しで再生')}><UiIcon name="play" />{t('シーンを再生')}</button>
                <button onClick={() => range.onStart('video')} disabled={!range.can.video} title={t('動画を、最初から通しで再生')}><UiIcon name="play" />{t('動画を再生')}</button>
              </>}
            </div>
          )}
          <div className="transport-end">
            {look && <LookButton look={look.value} onLook={look.onChange} />}
            {editMode?.tools}
            {editMode && <button className={`focus-edit-btn${editMode.on ? ' on' : ''}`} aria-pressed={editMode.on} onClick={editMode.onToggle}
              title={editMode.on ? t('編集モードを終えて、左右の欄を戻す') : t('編集モード: 左右の欄をしまって、動画（スライド）と編集の欄だけを大きく出す')}><UiIcon name="pencil" /></button>}
            <button className="maximize" aria-pressed={max} onClick={() => void toggleMaximized()} title={max ? t('元の大きさに戻す (M / Esc)') : t('動画を最大化 (M)')}><UiIcon name={max ? 'restore' : 'expand'} /></button>
          </div>
        </div>
      </div>
  )
}
