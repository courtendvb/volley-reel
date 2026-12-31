// The caption's words for the open clip, in the 選手テロップ row of the 表示 tab: the player's name (in every
// video, the whole video or this clip) and the second line (this clip's).
import { useEffect, useId, useState } from 'react'
import { cleanOverride, type ClipOverlayOverride } from '../../../shared/overlay'
import { composing } from '../keys'
import { t } from '../../../shared/i18n'

interface Props {
  override: ClipOverlayOverride | undefined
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

export function CaptionNameFields({ override: o, autoName, autoLine, onChange, videoName, canVideo, onVideoName, playerName, canPlayer, onPlayerName, nameChoices }: Props) {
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

  const write = (caption: ClipOverlayOverride['playerCaption']) => onChange(cleanOverride({ ...o, playerCaption: caption }))
  const commit = () => {
    const n = name.trim() || undefined
    if (scope === 'player') {
      if (n !== playerName) onPlayerName(n)
      if (n && videoName) onVideoName(undefined) // the video's own name would cover it
      write({ ...o?.playerCaption, name: undefined, line: line.trim() || undefined })
    } else if (scope === 'video') {
      if (n !== videoName) onVideoName(n)
      write({ ...o?.playerCaption, name: undefined, line: line.trim() || undefined }) // the clip follows the video's name
    } else write({ ...o?.playerCaption, name: n, line: line.trim() || undefined })
  }

  return (
    <div className="ann-row caption-names">
      <span className="field-label">{t('テロップの名前')}</span>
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
