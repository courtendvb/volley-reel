import { useEffect, useState } from 'react'
import type { Match } from '../shared/types'

// Reads the open match's serves by itself, so nobody has to ask for it from the analysis dialog.
// It waits for the court to be confirmed: a match just added has no corners, and no saying which team is near.

const SETTLE_MS = 10_000 // the offset or a corner may still be moving
// What this window has already started, by match: the court and offset it was read with. One stopped or
// failed is not started again.
const started = new Map<string, string>()

export function useAutoReception(match: Match | null, ready: boolean): void {
  const id = match?.id ?? null
  const stamp = match?.court ? JSON.stringify([match.court.corners, match.court.nearSet1, match.court.changeRule, match.offsetSec]) : null
  const [ended, setEnded] = useState(0) // another match's read ending lets this one start
  useEffect(() => window.api.onReceptionEvent(e => { if (e.kind === 'end') setEnded(n => n + 1) }), [])
  useEffect(() => {
    if (!ready || !id || !stamp || started.get(id) === stamp) return
    const timer = setTimeout(() => {
      void window.api.receptionAvailable().then(async can => {
        if (!can) return
        const { running } = await window.api.receptionState(id)
        // What is being read over a court or offset since changed is of no use.
        if (running) { if (running.matchId === id && started.has(id)) await window.api.receptionCancel(); return }
        started.set(id, stamp)
        await window.api.receptionStart(id)
      }).catch(e => console.error(e))
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [id, stamp, ready, ended])
}
