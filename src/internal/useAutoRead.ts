import { useEffect, useRef, useState } from 'react'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { blockTargets } from './blockSpots.ts'
import { receptionTargets, ROW_VERSION } from './receptionSpots.ts'
import { useReceptionView } from './useReceptionSpots.ts'

// Reads serves (レセプション位置) and attacks (ブロック位置) by itself, so nobody has to ask for it from the
// analysis dialog, one match and one kind at a time: the open match first, its serves then its attacks,
// then its movement round each serve (for the circles that follow); after it every match in the library whose court is fitted, the newest first, all their serves before
// any attacks (those take several times as long). A match just added has no corners, and no saying which
// team is near, so it waits for those.

export type Kind = 'serves' | 'blocks'
const KINDS: Kind[] = ['serves', 'blocks']
const SETTLE_MS = 10_000 // the offset or a corner may still be moving
const NEXT_MS = 300 // from one read to the next: most of a library has nothing left, and says so at once
// What this window has started, by kind and match: the court and offset it was read with. One stopped or
// failed is not started again.
const started = new Map<string, string>()
const background = new Set<string>() // those started for no one looking: the open match comes before them
const failed = new Set<string>() // serves whose movement could not be read
let stopped = false // 中止 stops the going through, library and movement, until the app is opened again

export function stopAutoRead(): void { stopped = true; showTracking(null) }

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

const stampOf = (m: Match) => JSON.stringify([m.court?.corners, m.court?.nearSet1, m.court?.changeRule, m.offsetSec, ...(m.court?.set3Change ? [m.court.set3Change] : [])])
const keyOf = (kind: Kind, matchId: string) => `${kind}|${matchId}`
// Matches still at their court steps (App's guide keeps the list).
const unconfirmed = (): string[] => { try { const v = JSON.parse(localStorage.getItem('vr.courtPending') ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }

const api = {
  serves: { state: (id: string) => window.api.receptionState(id), cancel: () => window.api.receptionCancel() },
  blocks: { state: (id: string) => window.api.blockSpotsState(id), cancel: () => window.api.blockSpotsCancel() },
}

// open: the match on screen and its scout, when its court is confirmed and its video is there.
export function useAutoRead(on: boolean, open: { match: Match; dvw: ParsedDVW } | null, roles?: Record<string, PlayerRole>): void {
  const id = open?.match.id ?? null
  const stamp = open?.match.court ? stampOf(open.match) : null
  const [turn, setTurn] = useState(0) // a read ending lets the next one start
  const [view] = useReceptionView()
  const follows = view.marks && view.follow // no circle to follow, no movement to read
  useEffect(() => {
    const ended = (e: { kind: string }) => { if (e.kind === 'end') setTurn(n => n + 1) }
    const off = [window.api.onReceptionEvent(ended), window.api.onBlockSpotsEvent(ended)]
    return () => off.forEach(f => f())
  }, [])
  const seen = useRef('')
  useEffect(() => {
    if (!on) return
    let gone = false // another match, court or setting: the reading ahead starts over
    const moved = seen.current !== `${id}|${stamp}|${!!open?.dvw}`
    seen.current = `${id}|${stamp}|${!!open?.dvw}`
    const start = async (kind: Kind, match: string, stampNow: string, quiet: boolean) => {
      const key = keyOf(kind, match)
      started.set(key, stampNow)
      if (quiet) background.add(key); else background.delete(key)
      // One that can't even begin (its scout file gone, say) sends no end: go on from here.
      await (kind === 'serves' ? window.api.receptionStart(match) : window.api.blockSpotsStart(match, null, roles ?? {}))
        .catch(e => { console.error(e); setTurn(n => n + 1) })
    }
    const timer = setTimeout(() => {
      void (async () => {
        // Both are read with the same model.
        if (!await window.api.receptionAvailable()) return
        const library = await window.api.getLibrary()
        if (!library) return
        const any = id ?? library.matches[0]?.id ?? ''
        const states = { serves: await api.serves.state(any), blocks: await api.blocks.state(any) }

        // The open match's first kind with something left to read.
        const left = (kind: Kind) => {
          if (!open || !stamp || started.get(keyOf(kind, open.match.id)) === stamp) return false
          const { court, offsetSec, serveMarks } = open.match
          if (kind === 'serves') {
            const done = new Set(states.serves.rows.filter(r => r.v === ROW_VERSION).map(r => r.fp))
            return receptionTargets(open.dvw, court!, offsetSec, undefined, serveMarks).some(k => !done.has(k.fp))
          }
          const done = new Set(states.blocks.rows.map(r => r.fp))
          return blockTargets(open.dvw, court!, offsetSec, roles).some(k => !done.has(k.fp))
        }
        const wanted = KINDS.find(left)
        const serves = open && stamp ? receptionTargets(open.dvw, open.match.court!, open.match.offsetSec, undefined, open.match.serveMarks) : []
        let ahead: string[] = []
        if (open && follows && !stopped) {
          const have = new Set(await window.api.receptionTracked(open.match.id))
          ahead = serves.filter(k => !have.has(k.fp) && !failed.has(k.fp)).map(k => k.fp)
        }
        if (gone) return

        const busy = KINDS.find(k => states[k].running)
        if (busy) {
          const running = states[busy].running!.matchId, key = keyOf(busy, running)
          // Read over a court or offset since changed, it is of no use; read for no one, it can wait.
          const stale = running === id && started.has(key) && started.get(key) !== stamp
          const behind = (!!wanted || ahead.length > 0) && running !== id && background.has(key)
          if (behind) started.delete(key)
          if (stale || behind) await api[busy].cancel()
          return
        }
        if (wanted) return start(wanted, open!.match.id, stamp!, false)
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
          // One may have been asked for by hand meanwhile.
          if ((await api.serves.state(open.match.id)).running || (await api.blocks.state(open.match.id)).running) return
        }
        const waiting = unconfirmed()
        for (const kind of KINDS) {
          const next = [...library.matches].reverse().find(m => m.id !== id && m.court && !library.missing[m.id] && !waiting.includes(m.id) && started.get(keyOf(kind, m.id)) !== stampOf(m))
          if (next) return start(kind, next.id, stampOf(next), true)
        }
      })().catch(e => console.error(e))
    }, moved ? SETTLE_MS : NEXT_MS)
    return () => { gone = true; clearTimeout(timer); showTracking(null) }
  }, [on, id, stamp, turn, follows, !!open?.dvw])
}
