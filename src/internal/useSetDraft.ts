// What has been put right or ticked in 「トラッキング」 › セット and not written yet, by match and by the play's
// fingerprint. Kept on this PC, so going to another tab, another match or out of the app loses nothing.
import { useState } from 'react'
import type { Spot } from './setPlace.ts'

export interface Edit { zone: string; spot: Spot | null }
export interface SetDraft { edits: Record<string, Edit>; ticks: Record<string, boolean> }
type Drafts = Record<string, SetDraft>

const KEY = 'vr.setDraft'
const NONE: SetDraft = { edits: {}, ticks: {} }
let kept: Drafts | null = null

const load = (): Drafts => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Partial<SetDraft>>
    return Object.fromEntries(Object.entries(v).map(([id, d]) => [id, { edits: d.edits ?? {}, ticks: d.ticks ?? {} }]))
  } catch { return {} }
}

export const setDraft = (matchId: string): SetDraft => (kept ??= load())[matchId] ?? NONE

export function changeSetDraft(matchId: string, change: (d: SetDraft) => SetDraft): void {
  const next = change(setDraft(matchId)), { [matchId]: _, ...others } = kept!
  kept = Object.keys(next.edits).length || Object.keys(next.ticks).length ? { ...others, [matchId]: next } : others
  try { localStorage.setItem(KEY, JSON.stringify(kept)) } catch { /* this time only */ }
}

// Without what was kept for these plays: written, or put back as it was read.
export const withoutPlays = (d: SetDraft, plays: Set<string>): SetDraft => {
  const rest = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !plays.has(k)))
  return { edits: rest(d.edits), ticks: rest(d.ticks) }
}

export function useSetDraft(matchId: string): [SetDraft, (change: (d: SetDraft) => SetDraft) => void] {
  const [, again] = useState(0)
  return [setDraft(matchId), change => { changeSetDraft(matchId, change); again(n => n + 1) }]
}
