import { useState } from 'react'
import { MEETING_SHARE } from '../../../shared/attackSelection'
import { t } from '../../../shared/i18n'
import { CountInput } from './CountInput'

// How much of a pick is kept for the direct meetings, in %: the marker's own, else the last one set (this computer only).
const KEY = 'vr.pick.meeting'
function last(): number {
  try {
    const n = Number(localStorage.getItem(KEY) ?? MEETING_SHARE)
    return Number.isInteger(n) && n >= 0 && n <= 100 ? n : MEETING_SHARE
  } catch { return MEETING_SHARE }
}
export function useMeetingShare(saved?: number) {
  const [share, setShare] = useState(() => saved ?? last())
  return [share, (n: number) => {
    setShare(n)
    try { localStorage.setItem(KEY, String(n)) } catch { /* not kept */ }
  }] as const
}

export function MeetingShare({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return <label className="check" title={t('入れる本数のうち、直接対戦から先に選ぶ割合。足りない分はほかの試合で埋めます')}>{t('直接対戦の割合 %')} <CountInput min={0} max={100} value={value} onChange={onChange} /></label>
}
