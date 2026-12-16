import { useEffect, useState } from 'react'
import { t } from '../shared/i18n'
import { ROW_VERSION } from './receptionSpots.ts'
import { stopAutoRead, useTracking, type Kind } from './useAutoRead.ts'

// The reading of serves or attacks under way, in the top bar: which, the match being read, how many of the
// library's are done, and 中止.

interface Running { kind: Kind; matchId: string; done: number; total: number }

export function ReadProgress() {
  const [running, setRunning] = useState<Running | null>(null)
  const [library, setLibrary] = useState<{ name: string; read: number; of: number } | null>(null)
  useEffect(() => {
    const take = (kind: Kind) => (e: { kind: string; matchId: string; done?: number; total?: number }) => {
      if (e.kind === 'row') setRunning({ kind, matchId: e.matchId, done: e.done!, total: e.total! })
      else if (e.kind === 'end') setRunning(now => (now?.kind === kind ? null : now))
    }
    const off = [window.api.onReceptionEvent(take('serves')), window.api.onBlockSpotsEvent(take('blocks'))]
    // One already under way as the window opens.
    void window.api.getLibrary().then(async l => {
      const id = l?.matches[0]?.id
      if (!id) return
      const serves = (await window.api.receptionState(id)).running
      if (serves) return setRunning({ kind: 'serves', ...serves })
      if (!await window.api.blockSpotsAvailable()) return
      const blocks = (await window.api.blockSpotsState(id)).running
      if (blocks) setRunning({ kind: 'blocks', ...blocks })
    }).catch(() => {})
    return () => off.forEach(f => f())
  }, [])
  const ahead = useTracking() // the open match's movement, read after its serves and attacks
  const id = running?.matchId, kind = running?.kind
  // Counted once a match: those with a court, and of them those read.
  useEffect(() => {
    let gone = false
    if (!id) return
    void (async () => {
      const l = await window.api.getLibrary()
      if (!l) return
      const all = l.matches.filter(m => m.court && !l.missing[m.id])
      const has = async (match: string) => (kind === 'serves'
        ? (await window.api.receptionState(match)).rows.some(r => r.v === ROW_VERSION)
        : (await window.api.blockSpotsState(match)).rows.length > 0)
      let read = 0
      for (const m of all) if (m.id !== id && await has(m.id)) read++
      if (!gone) setLibrary({ name: l.matches.find(m => m.id === id)?.name ?? '', read, of: all.length })
    })().catch(e => console.error(e))
    return () => { gone = true }
  }, [id, kind])
  if (!running?.total) {
    return ahead && (
      <span className="reception-progress">
        <span>{t('追尾を読み取り中')}</span>
        <progress value={ahead.done} max={ahead.total} />
        <span>{ahead.done}/{ahead.total}</span>
        <button className="small" onClick={stopAutoRead}>{t('中止')}</button>
      </span>
    )
  }
  const serves = running.kind === 'serves'
  return (
    <span className="reception-progress" title={library ? t(serves ? 'レセプション位置を読み取り中: {0}' : 'ブロック位置を読み取り中: {0}', library.name) : undefined}>
      <span>{t(serves ? 'サーブを読み取り中' : 'ブロックを読み取り中')}</span>
      <progress value={running.done} max={running.total} />
      <span>{running.done}/{running.total}</span>
      {library && <span className="muted">{t('完了 {0}/{1}試合', library.read, library.of)}</span>}
      <button className="small" onClick={() => { stopAutoRead(); void (serves ? window.api.receptionCancel() : window.api.blockSpotsCancel()) }}>{t('中止')}</button>
    </span>
  )
}
