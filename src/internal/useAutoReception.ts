import { useEffect, useState } from 'react'
import type { Match, ParsedDVW } from '../shared/types'
import { receptionTargets, ROW_VERSION } from './receptionSpots.ts'
import { useReceptionView } from './useReceptionSpots.ts'

// Reads serves by itself, so nobody has to ask for it from the analysis dialog: the open match's passers
// first, then its movement round each serve (for the circles that follow), then every other match in the
// library whose court is fitted, one at a time, the newest first. A match just added has no corners, and
// no saying which team is near, so it waits for those.

const SETTLE_MS = 10_000 // the offset or a corner may still be moving
// What this window has started, by match: the court and offset it was read with. One stopped or failed
// is not started again.
const started = new Map<string, string>()
const failed = new Set<string>() // serves whose movement could not be read
const background = new Set<string>() // those started for no one looking: the open match comes before them
let stopped = false // 中止 stops the going through, library and movement, until the app is opened again

export function stopAutoReception(): void { stopped = true; showTracking(null) }

// The open match's movement being read ahead, for the top bar.
export interface Tracking { matchId: string; done: number; total: number }
let tracking: Tracking | null = null
const watching = new Set<(t: Tracking | null) => void>()
function showTracking(t: Tracking | null) { tracking = t; watching.forEach(f => f(t)) }
export function useTracking(): Tracking | null {
  const [now, setNow] = useState(tracking)
  useEffect(() => { watching.add(setNow); setNow(tracking); return () => { watching.delete(setNow) } }, [])
  return now
}

const stampOf = (m: Match) => JSON.stringify([m.court?.corners, m.court?.nearSet1, m.court?.changeRule, m.offsetSec])
// Matches still at their court steps (App's guide keeps the list).
const unconfirmed = (): string[] => { try { const v = JSON.parse(localStorage.getItem('vr.courtPending') ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }

// open: the match on screen and its scout, when its court is confirmed and its video is there.
export function useAutoReception(on: boolean, open: { match: Match; dvw: ParsedDVW } | null): void {
  const id = open?.match.id ?? null
  const stamp = open?.match.court ? stampOf(open.match) : null
  const [turn, setTurn] = useState(0) // a read ending lets the next one start
  const [view] = useReceptionView()
  const follows = view.marks && view.follow // no circle to follow, no movement to read
  useEffect(() => window.api.onReceptionEvent(e => { if (e.kind === 'end') setTurn(n => n + 1) }), [])
  useEffect(() => {
    if (!on) return
    let gone = false // another match, court or setting: the reading ahead starts over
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
        const serves = open ? receptionTargets(open.dvw, open.match.court!, open.match.offsetSec, undefined, open.match.serveMarks) : []
        // Does the open match have serves to read, or movement?
        const wanted = !!open && !!stamp && started.get(open.match.id) !== stamp && (() => {
          const done = new Set(state.rows.filter(r => r.v === ROW_VERSION).map(r => r.fp))
          return serves.some(k => !done.has(k.fp))
        })()
        let ahead: string[] = []
        if (open && follows && !stopped) {
          const have = new Set(await window.api.receptionTracked(open.match.id))
          ahead = serves.filter(k => !have.has(k.fp) && !failed.has(k.fp)).map(k => k.fp)
        }
        if (gone) return
        if (running) {
          // Read over a court or offset since changed, it is of no use; read for no one, it can wait.
          const stale = running.matchId === id && started.has(id) && started.get(id) !== stamp
          const behind = (wanted || ahead.length > 0) && running.matchId !== id && background.has(running.matchId)
          if (behind) started.delete(running.matchId)
          if (stale || behind) await window.api.receptionCancel()
          return
        }
        if (wanted) return start(open.match.id, stamp, false)
        if (stopped) return
        if (open && ahead.length) {
          // One at a time, so a serve being watched waits for no more than one.
          const total = serves.length, had = total - ahead.length
          for (const [i, fp] of ahead.entries()) {
            if (gone || stopped) return
            showTracking({ matchId: open.match.id, done: had + i, total })
            await window.api.receptionTrack(open.match.id, fp).catch(e => { failed.add(fp); console.error(e) })
          }
          if (gone) return
          showTracking(null)
          if ((await window.api.receptionState(open.match.id)).running) return // one asked for by hand meanwhile
        }
        const waiting = unconfirmed()
        const next = [...library.matches].reverse().find(m => m.id !== id && m.court && !library.missing[m.id] && !waiting.includes(m.id) && started.get(m.id) !== stampOf(m))
        if (next) await start(next.id, stampOf(next), true)
      })().catch(e => console.error(e))
    }, SETTLE_MS)
    return () => { gone = true; clearTimeout(timer); showTracking(null) }
  }, [on, id, stamp, turn, follows, !!open?.dvw])
}
