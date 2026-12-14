import { useEffect, useState } from 'react'
import type { Match, ParsedDVW } from '../shared/types'
import { receptionTargets, ROW_VERSION } from './receptionSpots.ts'

// Reads serves by itself, so nobody has to ask for it from the analysis dialog: the open match first,
// then every match in the library whose court is fitted, one at a time, the newest first. A match just
// added has no corners, and no saying which team is near, so it waits for those.

const SETTLE_MS = 10_000 // the offset or a corner may still be moving
// What this window has started, by match: the court and offset it was read with. One stopped or failed
// is not started again.
const started = new Map<string, string>()
const background = new Set<string>() // those started for no one looking: the open match comes before them
let stopped = false // 中止 stops the going through the library until the app is opened again

export function stopAutoReception(): void { stopped = true }

const stampOf = (m: Match) => JSON.stringify([m.court?.corners, m.court?.nearSet1, m.court?.changeRule, m.offsetSec])
// Matches still at their court steps (App's guide keeps the list).
const unconfirmed = (): string[] => { try { const v = JSON.parse(localStorage.getItem('vr.courtPending') ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }

// open: the match on screen and its scout, when its court is confirmed and its video is there.
export function useAutoReception(on: boolean, open: { match: Match; dvw: ParsedDVW } | null): void {
  const id = open?.match.id ?? null
  const stamp = open?.match.court ? stampOf(open.match) : null
  const [turn, setTurn] = useState(0) // a read ending lets the next one start
  useEffect(() => window.api.onReceptionEvent(e => { if (e.kind === 'end') setTurn(n => n + 1) }), [])
  useEffect(() => {
    if (!on) return
    const start = async (match: string, key: string, quiet: boolean) => {
      started.set(match, key)
      if (quiet) background.add(match); else background.delete(match)
      // One that can't even begin (its scout file gone, say) sends no end: go on from here.
      await window.api.receptionStart(match).catch(e => { console.error(e); setTurn(n => n + 1) })
    }
    const timer = setTimeout(() => {
      void (async () => {
        if (!await window.api.receptionAvailable()) return
        const library = await window.api.getLibrary()
        if (!library) return
        const state = await window.api.receptionState(id ?? library.matches[0]?.id ?? '')
        const { running } = state
        // Does the open match have serves to read?
        const wanted = !!open && !!stamp && started.get(open.match.id) !== stamp && (() => {
          const done = new Set(state.rows.filter(r => r.v === ROW_VERSION).map(r => r.fp))
          return receptionTargets(open.dvw, open.match.court!, open.match.offsetSec, undefined, open.match.serveMarks).some(k => !done.has(k.fp))
        })()
        if (running) {
          // Read over a court or offset since changed, it is of no use; read for no one, it can wait.
          const stale = running.matchId === id && started.has(id) && started.get(id) !== stamp
          const behind = wanted && running.matchId !== id && background.has(running.matchId)
          if (behind) started.delete(running.matchId)
          if (stale || behind) await window.api.receptionCancel()
          return
        }
        if (wanted) return start(open.match.id, stamp, false)
        if (stopped) return
        const waiting = unconfirmed()
        const next = [...library.matches].reverse().find(m => m.id !== id && m.court && !library.missing[m.id] && !waiting.includes(m.id) && started.get(m.id) !== stampOf(m))
        if (next) await start(next.id, stampOf(next), true)
      })().catch(e => console.error(e))
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [on, id, stamp, turn, !!open?.dvw])
}
