// レセプション位置: what the screen shares between the analysis tab and the marks on the video.
import { useEffect, useState } from 'react'
import type { ReceptionRow, ReceptionState } from './receptionSpots.ts'

// All kept on this computer: whether the marks show on the video, and whether only the camera's near side
// is used (a low camera sees the far side badly).
export interface ReceptionView { marks: boolean; nearOnly: boolean; follow: boolean } // follow: the circles move with the players
const KEY = 'vr.receptionSpots'
const listeners = new Set<(v: ReceptionView) => void>()
const read = (): ReceptionView => {
  try { return { marks: true, nearOnly: false, follow: true, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ReceptionView>) } } catch { return { marks: true, nearOnly: false, follow: true } }
}

export function useReceptionView(): [ReceptionView, (v: Partial<ReceptionView>) => void] {
  const [view, setView] = useState(read)
  useEffect(() => { listeners.add(setView); return () => { listeners.delete(setView) } }, [])
  return [view, part => {
    const next = { ...read(), ...part }
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* this time only */ }
    listeners.forEach(l => l(next))
  }]
}

// Each match's rows as they are read; `ids` are the matches asked about.
export function useReceptionRows(ids: string[]): { rows: Record<string, ReceptionRow[]>; running: ReceptionState['running']; error: string | null } {
  const [rows, setRows] = useState<Record<string, ReceptionRow[]>>({})
  const [running, setRunning] = useState<ReceptionState['running']>(null)
  const [error, setError] = useState<string | null>(null)
  const key = ids.join('\n')
  useEffect(() => {
    let gone = false
    const load = (id: string) => void window.api.receptionState(id).then(s => {
      if (gone) return
      setRows(all => ({ ...all, [id]: s.rows }))
      setRunning(s.running)
    }, () => {})
    const off = window.api.onReceptionEvent(e => {
      if (e.kind === 'row') {
        setError(null)
        setRunning({ matchId: e.matchId, done: e.done, total: e.total })
        setRows(all => ({ ...all, [e.matchId]: [...(all[e.matchId] ?? []).filter(r => r.fp !== e.row.fp), e.row] }))
      } else {
        setRunning(null)
        setError(e.error ?? null)
      }
    })
    key.split('\n').filter(Boolean).forEach(load)
    return () => { gone = true; off() }
  }, [key])
  return { rows, running, error }
}
