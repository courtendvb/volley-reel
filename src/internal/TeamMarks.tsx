import type { ReactNode } from 'react'
import type { ExtraItem } from '../renderer/src/components/DisplayPanel'
import { useBlockMarkItem } from './BlockMarkSettings.tsx'
import { useReceptionMarkItem } from './ReceptionMarkSettings.tsx'

// The team's own marks as rows of the 表示 tab's list: none for an account without them, or for a match
// they can't be drawn on.
export function TeamMarks({ matchId, enabled, children }: { matchId: string; enabled: boolean; children: (items: ExtraItem[]) => ReactNode }) {
  const receivers = useReceptionMarkItem(matchId, enabled), blocks = useBlockMarkItem(enabled)
  return children([receivers, blocks].filter(x => x !== null))
}
