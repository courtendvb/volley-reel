import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Match } from '../../../shared/types'
import { playback, type PlaybackState } from '../playback'
import { formatTime } from '../format'
import { toggleMaximized, useMaximized } from '../maximize'
import { cap, t } from '../../../shared/i18n'
import type { VideoLook } from '../../../shared/videoLook'
import { LookButton, LookFilter, lookStyle } from './VideoLook'
import { zoomAmount, zoomView, type ZoomShot } from '../../../shared/autoZoom'
import { UiIcon } from './UiIcon'

// オート・ズーム on the preview: the shot (where and when, in video time) and how far in.
export interface PaneZoom { shot: ZoomShot; keys: number[]; scale: number }

export interface EditModeSwitch { on: boolean; onToggle: () => void; tools?: ReactNode }

// What ▶ plays: the match video where it stands, the open scene, or the whole video, each from its start.
export type PlayRange = 'match' | 'scene' | 'video'
export interface PaneRange { value: PlayRange; onChange: (r: PlayRange) => void; onStart: (r: Exclude<PlayRange, 'match'>) => void; can: { scene: boolean; video: boolean } }

// The video sits in a box with its exact aspect ratio, so an overlay (annotations) laid over the
// box lines up with the picture — normalized 0..1 coordinates map straight onto it.
// editMode: the edit mode's pencil, left of the maximize button: the stage alone, the side columns put away.
// Its tools sit beside the pencil (what the put-away columns had that the stage still needs).
// range: the switch beside ▶ for what it plays (the side columns have no play buttons of their own).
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
  // Outside a through-play, ▶ on the scene or the video starts it from its start; within one it pauses and goes on.
  const through = range && range.value !== 'match' && !s.seq ? range.value : null
  const empty = through !== null && !range!.can[through]
  const pick = (r: PlayRange) => { if (s.seq) playback.stopSequence(); range!.onChange(r) }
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
            <button className="transport-play" onClick={() => { if (through) range!.onStart(through); else playback.toggle() }} disabled={empty}
              title={through === 'scene' ? t('このシーンを最初から再生') : through === 'video' ? t('動画を最初から再生') : t('再生 / 一時停止 (Space)')}><UiIcon name={s.paused || through ? 'play' : 'pause'} /></button>
            {s.seq && <button onClick={() => playback.stopSequence()} title={t('通し再生を止める')}><UiIcon name="stop" /></button>}
            <button onClick={() => playback.stepFrames(-1)} title={t('1フレーム戻る (Shift+←)')}><UiIcon name="stepBack" /></button>
            <button onClick={() => playback.stepFrames(1)} title={t('1フレーム進む (Shift+→)')}><UiIcon name="stepForward" /></button>
          </div>
          {range && (
            <div className="segmented play-range" role="radiogroup" aria-label={t('▶ で再生するもの')}>
              <button role="radio" aria-checked={range.value === 'match'} className={range.value === 'match' ? 'on' : ''} onClick={() => pick('match')} title={t('試合の映像を、今の位置から再生')}>{t('試合')}</button>
              <button role="radio" aria-checked={range.value === 'scene'} className={range.value === 'scene' ? 'on' : ''} onClick={() => pick('scene')} title={t('開いているシーンを、最初から通しで再生')}>{cap(t('シーン'))}</button>
              <button role="radio" aria-checked={range.value === 'video'} className={range.value === 'video' ? 'on' : ''} onClick={() => pick('video')} title={t('動画を、最初から通しで再生')}>{t('動画')}</button>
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
