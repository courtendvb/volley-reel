import { useEffect, useState } from 'react'

export type WorkspaceSide = 'left' | 'right'
export type PaneWidths = Record<WorkspaceSide, number>
const DEFAULT: PaneWidths = { left: 430, right: 360 }
const MIN: PaneWidths = { left: 336, right: 300 }
const MAX: PaneWidths = { left: 680, right: 640 }
const STRIP = 30
const STAGE = 420
export const COMPACT_WIDTH = MIN.left + MIN.right + STAGE
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function preferredWidth(side: WorkspaceSide, value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, MIN[side], MAX[side]) : DEFAULT[side]
}

// Shrink both panes proportionally to their available slack, not their total width.
// A temporarily smaller window must not overwrite the user's preferred widths.
export function workspaceWidths(width: number, preferred: PaneWidths, folded: Record<WorkspaceSide, boolean>, priority?: WorkspaceSide): PaneWidths {
  const left = folded.left ? STRIP : preferredWidth('left', preferred.left)
  const right = folded.right ? STRIP : preferredWidth('right', preferred.right)
  const minLeft = folded.left ? STRIP : MIN.left
  const minRight = folded.right ? STRIP : MIN.right
  if (priority === 'left') {
    const l = Math.max(minLeft, Math.min(left, width - STAGE - minRight))
    return { left: l, right: Math.max(minRight, Math.min(right, width - STAGE - l)) }
  }
  if (priority === 'right') {
    const r = Math.max(minRight, Math.min(right, width - STAGE - minLeft))
    return { left: Math.max(minLeft, Math.min(left, width - STAGE - r)), right: r }
  }
  const slack = left - minLeft + right - minRight
  const excess = Math.max(0, left + right + STAGE - width)
  const ratio = slack ? Math.max(0, 1 - excess / slack) : 0
  return { left: Math.floor(minLeft + (left - minLeft) * ratio), right: Math.floor(minRight + (right - minRight) * ratio) }
}

export function paneRange(side: WorkspaceSide, width: number, otherFolded: boolean) {
  const otherWidth = otherFolded ? STRIP : MIN[side === 'left' ? 'right' : 'left']
  return { min: MIN[side], max: clamp(width - otherWidth - STAGE, MIN[side], MAX[side]) }
}

export function useWorkspaceLayout() {
  const [width, setWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const [preferred, setPreferred] = useState<PaneWidths>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('vr.paneWidths') ?? '{}')
      return { left: preferredWidth('left', saved?.left), right: preferredWidth('right', saved?.right) }
    } catch { return DEFAULT }
  })
  useEffect(() => {
    try { localStorage.setItem('vr.paneWidths', JSON.stringify(preferred)) } catch { /* not kept */ }
  }, [preferred])
  const [priority, setPriority] = useState<WorkspaceSide | undefined>(() => {
    try { const side = localStorage.getItem('vr.panePriority'); return side === 'left' || side === 'right' ? side : undefined } catch { return undefined }
  })
  useEffect(() => {
    try { localStorage.setItem('vr.panePriority', priority ?? '') } catch { /* not kept */ }
  }, [priority])
  const setPane = (side: WorkspaceSide, value: number) => {
    setPriority(side)
    setPreferred(p => ({ ...p, [side]: preferredWidth(side, value) }))
  }
  const resetPane = (side: WorkspaceSide) => { setPreferred(p => ({ ...p, [side]: DEFAULT[side] })); setPriority(undefined) }
  return { width, compact: width < COMPACT_WIDTH, preferred, priority, setPane, resetPane }
}
