// レセプション位置: serves whose three were put right by hand, kept on this computer, match by match.
import { useEffect, useState } from 'react'
import type { Three } from './receptionSpots.ts'

export type Fixes = Record<string, Record<string, Three>> // match id → serve fingerprint → the three
const KEY = 'vr.receptionFixes'
const listeners = new Set<(v: Fixes) => void>()
export const receptionFixes = (): Fixes => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Fixes } catch { return {} } }

// three: null takes the serve's correction away.
export function useReceptionFixes(): [Fixes, (matchId: string, fp: string, three: Three | null) => void] {
  const [fixes, setFixes] = useState(receptionFixes)
  useEffect(() => { listeners.add(setFixes); return () => { listeners.delete(setFixes) } }, [])
  return [fixes, (matchId, fp, three) => {
    const all = receptionFixes(), { [fp]: _, ...rest } = all[matchId] ?? {}
    const next = { ...all, [matchId]: three ? { ...rest, [fp]: three } : rest }
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* this time only */ }
    listeners.forEach(l => l(next))
  }]
}
