// レセプション位置: what the screen shares between the analysis tab and the marks on the video.
import { useEffect, useState } from 'react'
import { HEAD_KINDS, PHOTO_SIZES, type HeadKind, type PhotoSize } from './headPhoto.ts'
import type { ReceptionRow, ReceptionState } from './receptionSpots.ts'

// All kept on this computer: whether the marks show on the video, and whether only the camera's near side
// is used (a low camera sees the far side badly).
export const SHAPES = ['disc', 'ring', 'glow', 'link', 'none'] as const // on the floor; link: rings joined by lines, with the distances
export const LABELS = ['number', 'name', 'none'] as const
export interface ReceptionView { marks: boolean; nearOnly: boolean; follow: boolean; shape: (typeof SHAPES)[number]; label: (typeof LABELS)[number]; head: boolean; headKind: HeadKind; photoSize: PhotoSize } // head: a mark over each one's head, a triangle or the pack's photo // follow: the circles move with the players
const KEY = 'vr.receptionSpots'
const listeners = new Set<(v: ReceptionView) => void>()
const FIRST: ReceptionView = { marks: true, nearOnly: false, follow: true, shape: 'disc', label: 'number', head: false, headKind: 'triangle', photoSize: 'medium' }
export const receptionView = (): ReceptionView => {
  try {
    const v: ReceptionView = { ...FIRST, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ReceptionView>) }
    // A choice an earlier build offered and this one does not is the first one again.
    return { ...v, shape: SHAPES.includes(v.shape) ? v.shape : FIRST.shape, label: LABELS.includes(v.label) ? v.label : FIRST.label, headKind: HEAD_KINDS.includes(v.headKind) ? v.headKind : FIRST.headKind, photoSize: PHOTO_SIZES.includes(v.photoSize) ? v.photoSize : FIRST.photoSize }
  } catch { return FIRST }
}

export function useReceptionView(): [ReceptionView, (v: Partial<ReceptionView>) => void] {
  const [view, setView] = useState(receptionView)
  useEffect(() => { listeners.add(setView); return () => { listeners.delete(setView) } }, [])
  return [view, part => {
    const next = { ...receptionView(), ...part }
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* this time only */ }
    listeners.forEach(l => l(next))
  }]
}

// Each match's rows as they are read; `ids` are the matches asked about.
export function useReceptionRows(ids: string[]): { rows: Record<string, ReceptionRow[]>; running: ReceptionState['running']; error: string | null } {
  const [rows, setRows] = useState<Record<string, ReceptionRow[]>>({})
  const [running, setRunning] = useState<ReceptionState['running']>(null)
  const [error, setError] = useState<string | null>(null)
  const key = ids.join('\n')
  useEffect(() => {
    let gone = false
    const load = (id: string) => void window.api.receptionState(id).then(s => {
      if (gone) return
      setRows(all => ({ ...all, [id]: s.rows }))
      setRunning(s.running)
    }, () => {})
    const off = window.api.onReceptionEvent(e => {
      if (e.kind === 'row') {
        setError(null)
        setRunning({ matchId: e.matchId, done: e.done, total: e.total })
        setRows(all => ({ ...all, [e.matchId]: [...(all[e.matchId] ?? []).filter(r => r.fp !== e.row.fp), e.row] }))
      } else {
        setRunning(null)
        setError(e.error ?? null)
      }
    })
    key.split('\n').filter(Boolean).forEach(load)
    return () => { gone = true; off() }
  }, [key])
  return { rows, running, error }
}
