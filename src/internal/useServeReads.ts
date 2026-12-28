// The serves of a match read for 「トラッキング」 › サーブ, one after another while the tab is open: the one looked at
// first, then those after it. One the run through the match has not come to is asked for again once it has.
import { useEffect, useRef, useState } from 'react'
import { readNext, type ServeRead } from './serveRead.ts'

// fps: those to read, in the match's order. A serve is missing from `reads` until it is read; null: nothing found.
export function useServeReads(id: string, fps: string[], picked: string | null): { reads: Record<string, ServeRead | null>; error: string | null } {
  const [reads, setReads] = useState<Record<string, ServeRead | null> | null>(null) // null: those kept are still being fetched
  const [error, setError] = useState<string | null>(null)
  const [later, setLater] = useState<ReadonlySet<string>>(new Set()) // the run through the match has not come to these
  const [busy, setBusy] = useState(false)
  const want = useRef(picked)
  want.current = picked
  useEffect(() => {
    let gone = false
    void window.api.receptionServes(id).then(kept => { if (!gone) setReads(now => ({ ...kept, ...now })) }, e => { if (!gone) { setReads({}); setError(String(e)) } })
    const off = window.api.onReceptionEvent(e => {
      if (e.kind !== 'row' || e.matchId !== id) return
      setLater(all => { if (!all.has(e.row.fp)) return all; const next = new Set(all); next.delete(e.row.fp); return next })
    })
    return () => { gone = true; off() }
  }, [id])
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const next = reads && !busy ? readNext(fps, want.current, fp => reads[fp] !== undefined || later.has(fp)) : undefined
  useEffect(() => {
    if (!next) return
    setBusy(true)
    void window.api.receptionServe(id, next).then(read => {
      if (!alive.current) return
      if (read === undefined) setLater(all => new Set(all).add(next))
      else setReads(all => ({ ...all, [next]: read }))
    }, e => { if (alive.current) { setError(String(e)); setReads(all => ({ ...all, [next]: null })) } }).finally(() => { if (alive.current) setBusy(false) })
  }, [id, next])
  return { reads: reads ?? {}, error }
}
