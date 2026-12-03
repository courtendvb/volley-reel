import { createContext, useContext, type ReactNode } from 'react'
import type { AnalysisPick, Pick } from '../../../shared/analysisPick'
import { t } from '../../../shared/i18n'

// A number of the 分析 window that can be clicked to show its plays in the play list (shared/analysisPick.ts).
// The window gives the way to do it (label: what was clicked, for the list's note); a number with no plays stays plain.
export const JumpContext = createContext<((pick: AnalysisPick, label: string) => void) | null>(null)

export function JTd({ cls, pick, label, children }: { cls?: string; pick?: Pick; label: string; children: ReactNode }) {
  const jump = useContext(JumpContext)
  const on = !!(jump && pick && children !== 0 && children !== '' && children !== '0')
  return (
    <td className={[cls, on ? 'jump' : ''].filter(Boolean).join(' ') || undefined} title={on ? t('クリックすると、そのプレーだけをプレー一覧に出します') : undefined}
      onClick={on ? () => jump!(pick!, label) : undefined}>{children}</td>
  )
}
