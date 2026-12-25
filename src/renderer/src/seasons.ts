// The library's seasons (shared/codeTable.ts) as the window holds them: read once for a library, and
// again wherever they are shown when one is changed in 設定 (saveSeasons). The open project's season is
// kept here too, for what asks without being handed it (keys.ts).
import { useEffect, useState } from 'react'
import type { CodeTable } from '../../shared/codeTable'

const CHANGED = 'vr-seasons'
let held: CodeTable[] | null = null
let current = ''

export const setCurrentSeason = (id: string) => { current = id }
// The settings show the season picked there before it is saved (null: the project's again).
let picked: string | null = null
export const setPickedSeason = (id: string | null) => { picked = id }
export const currentSeason = () => held?.find(x => x.id === (picked ?? current))
export const allSeasons = () => held ?? []

export function saveSeasons(tables: CodeTable[]): Promise<void> {
  held = tables
  window.dispatchEvent(new Event(CHANGED))
  return window.api.saveCodeTables(tables)
}

// Read again, keeping what is shown until then: an import may have made a season (Library.placeInSeasons).
export const refreshSeasons = () => void window.api.codeTables().then(v => { held = v; window.dispatchEvent(new Event(CHANGED)) }, () => {})

// Read from the library; unreadable or none open: no seasons, and the files' names and usual colours show.
export function loadSeasons(): void {
  held = []
  void window.api.codeTables().then(v => { held = v; window.dispatchEvent(new Event(CHANGED)) }, () => {})
}

export function useSeasons(): CodeTable[] {
  const [tables, setTables] = useState<CodeTable[]>(() => held ?? [])
  useEffect(() => {
    const show = () => setTables(held ?? [])
    window.addEventListener(CHANGED, show)
    if (held) show()
    else loadSeasons()
    return () => window.removeEventListener(CHANGED, show)
  }, [])
  return tables
}
