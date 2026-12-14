import { useEffect, useState } from 'react'
import { t } from '../shared/i18n'
import { ROW_VERSION, type ReceptionState } from './receptionSpots.ts'
import { stopAutoReception, useTracking } from './useAutoReception.ts'

// The reading of serves under way, in the top bar: the match being read, how many of the library's are
// done, and 中止.

export function ReceptionProgress() {
  const [running, setRunning] = useState<ReceptionState['running']>(null)
  const [library, setLibrary] = useState<{ name: string; read: number; of: number } | null>(null)
  useEffect(() => {
    const off = window.api.onReceptionEvent(e => setRunning(e.kind === 'row' ? { matchId: e.matchId, done: e.done, total: e.total } : null))
    // One already under way as the window opens.
    void window.api.getLibrary().then(async l => { if (l?.matches[0]) setRunning((await window.api.receptionState(l.matches[0].id)).running) }).catch(() => {})
    return off
  }, [])
  const ahead = useTracking() // the open match's movement, read after its passers
  const id = running?.matchId
  // Counted once a match: those with a court, and of them those with serves read.
  useEffect(() => {
    let gone = false
    if (!id) return
    void (async () => {
      const l = await window.api.getLibrary()
      if (!l) return
      const all = l.matches.filter(m => m.court && !l.missing[m.id])
      let read = 0
      for (const m of all) if (m.id !== id && (await window.api.receptionState(m.id)).rows.some(r => r.v === ROW_VERSION)) read++
      if (!gone) setLibrary({ name: l.matches.find(m => m.id === id)?.name ?? '', read, of: all.length })
    })().catch(e => console.error(e))
    return () => { gone = true }
  }, [id])
  if (!running?.total) {
    return ahead && (
      <span className="reception-progress">
        <span>{t('追尾を読み取り中')}</span>
        <progress value={ahead.done} max={ahead.total} />
        <span>{ahead.done}/{ahead.total}</span>
        <button className="small" onClick={stopAutoReception}>{t('中止')}</button>
      </span>
    )
  }
  return (
    <span className="reception-progress" title={library ? t('レセプション位置を読み取り中: {0}', library.name) : undefined}>
      <span>{t('読み取り中')}</span>
      <progress value={running.done} max={running.total} />
      <span>{running.done}/{running.total}</span>
      {library && <span className="muted">{t('完了 {0}/{1}試合', library.read, library.of)}</span>}
      <button className="small" onClick={() => { stopAutoReception(); void window.api.receptionCancel() }}>{t('中止')}</button>
    </span>
  )
}
