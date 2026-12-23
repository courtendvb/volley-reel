import { useEffect, useRef, useState } from 'react'
import { t } from '../../../shared/i18n'
import type { ClipSound, Narration } from '../../../shared/narration'
import { Recorder, microphones } from '../narration'
import { playback } from '../playback'
import { UiIcon } from './UiIcon'

interface Props {
  narrationOn: boolean // the voice-over's recording tools (settings: ナレーション)
  soundOn: boolean // the clip's own sound (settings: 元の音)
  clipId: string
  narration: Narration | undefined
  range: { in: number; out: number }
  onChange: (n: Narration | null) => void
  onRecording: (on: boolean) => void // while a take is being made, the clip's old voice-over stays silent
  sound: ClipSound | undefined // the clip's own sound (the match video's audio): off unless set
  onSound: (s: ClipSound | null) => void
}

const MIC_KEY = 'vr-mic'
const COUNT = 3

// The voice-over of the open clip (settings: ナレーション): record while the clip loops, listen, redo,
// take it off. Shown under the trim bar only when the setting is on.
export function NarrationBar({ narrationOn, soundOn, clipId, narration, range, onChange, onRecording, sound, onSound }: Props) {
  const [phase, setPhase] = useState<'idle' | 'count' | 'rec'>('idle')
  const [count, setCount] = useState(COUNT)
  const [level, setLevel] = useState(0)
  const [sec, setSec] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [mics, setMics] = useState<{ id: string; label: string }[]>([])
  const [mic, setMic] = useState(() => localStorage.getItem(MIC_KEY) ?? '')
  const rec = useRef<Recorder | null>(null)
  const timer = useRef(0)
  const raf = useRef(0)
  const gone = useRef(false)
  const notify = useRef(onRecording)
  notify.current = onRecording

  const abort = () => {
    clearTimeout(timer.current)
    cancelAnimationFrame(raf.current)
    rec.current?.cancel()
    rec.current = null
    notify.current(false)
  }
  // Another clip, or the bar leaving: a take in progress is thrown away.
  useEffect(() => {
    gone.current = false
    return () => { gone.current = true; if (rec.current) { abort(); playback.pause() } }
  }, [clipId])
  useEffect(() => { void microphones().then(setMics) }, [])

  const meter = () => {
    const r = rec.current
    if (!r) return
    setLevel(r.level()); setSec(r.elapsedSec)
    raf.current = requestAnimationFrame(meter)
  }

  const start = async () => {
    setError(null)
    let r: Recorder
    try { r = await Recorder.open(mic || undefined) } catch { setError(t('マイクを使えませんでした。接続と、Windows のマイクの許可を確かめてください')); return }
    if (gone.current) { r.cancel(); return }
    rec.current = r
    notify.current(true)
    void microphones().then(setMics) // the names are there once the microphone is allowed
    setPhase('count'); setCount(COUNT); setSec(0)
    const tick = (n: number) => {
      if (n > 0) { setCount(n); timer.current = window.setTimeout(() => tick(n - 1), 1000); return }
      playback.seek(range.in, { play: true }) // the clip from its start, looping while the voice is recorded
      r.start()
      setPhase('rec')
      meter()
    }
    tick(COUNT)
  }

  const stop = async () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    clearTimeout(timer.current)
    cancelAnimationFrame(raf.current)
    playback.pause()
    setPhase('idle'); setLevel(0)
    try {
      const take = await r.stop(clipId)
      if (take && !gone.current) onChange(take)
    } catch { setError(t('録音を保存できませんでした')) }
    notify.current(false)
  }

  const cancel = () => { abort(); playback.pause(); setPhase('idle'); setLevel(0) }

  return (
    <div className="narration-bar">
      {narrationOn && <span className="narration-title">{t('ナレーション')}</span>}
      {narrationOn && phase === 'idle' && (
        <>
          <button onClick={() => void start()} title={t('3 秒数えてから、クリップを繰り返し流しながら録音します')}><UiIcon name="record" size={12} />{narration ? t('録り直す') : t('録音')}</button>
          {narration && <>
            <span className="narration-len">{t('{0} 秒', narration.sec.toFixed(1))}</span>
            <button onClick={() => playback.seek(range.in, { play: true })} title={t('クリップの頭から、ナレーションと一緒に流します')}><UiIcon name="play" size={12} />{t('聞く')}</button>
            <button className="link" onClick={() => onChange(null)}>{t('削除')}</button>
          </>}
          {mics.length > 1 && (
            <select value={mic} onChange={e => { setMic(e.target.value); localStorage.setItem(MIC_KEY, e.target.value) }} title={t('マイク')}>
              <option value="">{t('マイク（既定）')}</option>
              {mics.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          )}
        </>
      )}
      {phase === 'count' && <><span className="narration-count">{count}</span><button onClick={cancel}>{t('やめる')}</button></>}
      {phase === 'rec' && (
        <>
          <button className="narration-stop" onClick={() => void stop()}><UiIcon name="stop" size={12} />{t('録音を止める')}</button>
          <span className="narration-len">{sec.toFixed(1)}</span>
          <span className="narration-meter" aria-hidden><span style={{ width: `${Math.round(level * 100)}%` }} /></span>
          <button className="link" onClick={cancel}>{t('やめる')}</button>
        </>
      )}
      {soundOn && <span className="narration-sound">
        <label className="check" title={t('試合の動画の音（歓声や笛）を、このクリップで流します。既定はオフです')}>
          <input type="checkbox" checked={!!sound} onChange={e => onSound(e.target.checked ? { volume: 1 } : null)} /> {t('元の音')}
        </label>
        {sound && <>
          <input type="range" min={0} max={100} step={5} value={Math.round(sound.volume * 100)} aria-label={t('元の音の音量')}
            onChange={e => onSound({ volume: +e.target.value / 100 })} />
          <span className="narration-len">{Math.round(sound.volume * 100)}%</span>
        </>}
      </span>}
      {error && <span className="narration-error" role="alert">{error}</span>}
    </div>
  )
}
