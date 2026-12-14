import { useEffect, useMemo, useState } from 'react'
import { playback } from '../renderer/src/playback'
import { t } from '../shared/i18n'
import type { Match, ParsedDVW, Play, PlayerRole } from '../shared/types'
import { NetLine } from './BlockNet'
import { blockTargets, type BlockPlayer, type BlockRow } from './blockSpots.ts'

// ブロック位置 on the main screen: for the attack on screen (the one picked in the play list), where the
// blockers were at the set and at the block. An attack not read yet is read on the spot. 場面へ goes to the
// moment, where the players found are marked on the video.

const CLOSED = 'vr.blockCard'

export function BlockCard({ match, dvw, play, roles, size }: { match: Match; dvw: ParsedDVW; play: Play; roles?: Record<string, PlayerRole>; size: { w: number; h: number } }) {
  const [available, setAvailable] = useState(false)
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(CLOSED) !== 'closed' } catch { return true } })
  const [rows, setRows] = useState<BlockRow[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [time, setTime] = useState(playback.current.time)

  const target = useMemo(() => (match.court ? blockTargets(dvw, match.court, match.offsetSec, roles).find(k => k.fp === play.fingerprint) : undefined), [match, dvw, play.fingerprint, roles])

  useEffect(() => { void window.api.blockSpotsAvailable().then(setAvailable, () => {}) }, [])
  useEffect(() => {
    let gone = false
    const load = () => void window.api.blockSpotsState(match.id).then(s => { if (!gone) setRows(s.rows) }, () => {})
    const off = window.api.onBlockSpotsEvent(load)
    setRows([])
    load()
    return () => { gone = true; off() }
  }, [match.id, match.court, match.offsetSec])
  useEffect(() => { setError(null) }, [play.fingerprint])
  useEffect(() => playback.subscribe(s => setTime(s.time)), [])

  if (!available || !target) return null
  const show = (on: boolean) => { setOpen(on); try { localStorage.setItem(CLOSED, on ? 'open' : 'closed') } catch { /* this time only */ } }
  const row = rows.find(r => r.fp === target.fp)
  const read = () => {
    setBusy(target.fp); setError(null)
    void window.api.blockSpotsOne(match.id, target.fp, roles ?? {})
      .then(made => setRows(list => [...list.filter(r => r.fp !== made.fp), made]), e => setError(String(e)))
      .finally(() => setBusy(null))
  }
  const go = (at: number) => { playback.seek(at, { play: false }); playback.pause() }

  // The marks: only on the two moments' own pictures.
  const marked: BlockPlayer[] = !open || !row ? [] : Math.abs(time - row.setTime) < 0.1 ? row.set : Math.abs(time - row.blockTime) < 0.1 ? row.block : []
  const line = (label: string, at: number, players: BlockPlayer[]) => (
    <div className="block-card-line">
      <span>{label}</span>
      <NetLine row={row!} players={players} />
      <button onClick={() => go(at)}>{t('場面へ')}</button>
    </div>
  )
  return (
    <>
      {marked.length > 0 && (
        <svg className="block-marks" viewBox="0 0 1 1" preserveAspectRatio="none" style={{ width: size.w, height: size.h }}>
          {marked.map((p, i) => <rect key={i} x={p.box[0]} y={p.box[1]} width={p.box[2] - p.box[0]} height={p.box[3] - p.box[1]} />)}
        </svg>
      )}
      <div className="block-card" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
        {!open ? <button onClick={() => show(true)}>{t('ブロック位置')}</button> : (
          <>
            <div className="block-card-head">
              <strong>{t('ブロック位置')}</strong>
              <button className="link" onClick={() => show(false)} aria-label={t('閉じる')}>×</button>
            </div>
            {row ? <>{line(t('トス時'), row.setTime, row.set)}{line(t('ブロック'), row.blockTime, row.block)}</>
              : <button className="primary" disabled={busy === target.fp} onClick={read}>{busy === target.fp ? t('調べています…') : t('このアタックを調べる')}</button>}
            {error && <p className="error">{error}</p>}
          </>
        )}
      </div>
    </>
  )
}
