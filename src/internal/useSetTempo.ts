// What has been read of a match's sets (setTempoJob.ts), kept up to date while it is being read.
import { useEffect, useState } from 'react'
import type { TempoState } from './setTempo.ts'

const EMPTY: TempoState = { rows: [], lone: [], read: 0, total: 0, placed: false, excluded: [], running: null }

export interface SetTempoRead { state: TempoState; error: string | null; start: () => void; cancel: () => void; exclude: (fp: string, on: boolean) => void }

export function useSetTempo(id: string): SetTempoRead {
  const [state, setState] = useState<TempoState>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let gone = false
    setState(EMPTY); setError(null)
    const read = () => void window.api.setTempoState(id).then(s => { if (!gone) setState(s) }, e => { if (!gone) setError(String(e)) })
    const off = window.api.onSetTempoEvent(e => {
      if (e.kind === 'progress') { setState(s => ({ ...s, running: { matchId: e.matchId, done: e.done, total: e.total } })); return }
      if (e.kind === 'end' && e.error) setError(e.error)
      read()
    })
    read()
    return () => { gone = true; off() }
  }, [id])
  return {
    state, error,
    start: () => { setError(null); void window.api.setTempoStart(id).catch(e => setError(String(e))) },
    cancel: () => void window.api.setTempoCancel(),
    exclude: (fp, on) => {
      setState(s => ({ ...s, excluded: on ? [...s.excluded, fp] : s.excluded.filter(x => x !== fp) }))
      void window.api.setTempoExclude(id, fp, on).catch(e => setError(String(e)))
    }
  }
}
