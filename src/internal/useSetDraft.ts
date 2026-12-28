// What has been put right or ticked in 「トラッキング」 and not written yet, by match and by the play's
// fingerprint. Kept on this PC, so going to another tab, another match or out of the app loses nothing.
import { useState } from 'react'
import type { ServeEdit } from './serveRead.ts'
import type { Spot } from './setPlace.ts'

export interface Edit { zone: string; spot: Spot | null }
export interface Draft<E> { edits: Record<string, E>; ticks: Record<string, boolean> }
export type SetDraft = Draft<Edit>
export type ServeDraft = Draft<ServeEdit>

// Without what was kept for these plays: written, or put back as it was read.
export const withoutPlays = <E,>(d: Draft<E>, plays: Set<string>): Draft<E> => {
  const rest = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !plays.has(k)))
  return { edits: rest(d.edits), ticks: rest(d.ticks) }
}

function drafts<E>(key: string) {
  const none: Draft<E> = { edits: {}, ticks: {} }
  let kept: Record<string, Draft<E>> | null = null
  const load = (): Record<string, Draft<E>> => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, Partial<Draft<E>>>
      return Object.fromEntries(Object.entries(v).map(([id, d]) => [id, { edits: d.edits ?? {}, ticks: d.ticks ?? {} }]))
    } catch { return {} }
  }
  const get = (matchId: string): Draft<E> => (kept ??= load())[matchId] ?? none
  const change = (matchId: string, to: (d: Draft<E>) => Draft<E>): void => {
    const next = to(get(matchId)), { [matchId]: _, ...others } = kept!
    kept = Object.keys(next.edits).length || Object.keys(next.ticks).length ? { ...others, [matchId]: next } : others
    try { localStorage.setItem(key, JSON.stringify(kept)) } catch { /* this time only */ }
  }
  const use = (matchId: string): [Draft<E>, (to: (d: Draft<E>) => Draft<E>) => void] => {
    const [, again] = useState(0)
    return [get(matchId), to => { change(matchId, to); again(n => n + 1) }]
  }
  return { get, change, use }
}

export const { get: setDraft, change: changeSetDraft, use: useSetDraft } = drafts<Edit>('vr.setDraft')
export const { use: useServeDraft } = drafts<ServeEdit>('vr.serveDraft')
