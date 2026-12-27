import { useState, type DragEvent, type KeyboardEvent } from 'react'

// Dragging the items of a list into another order, or Alt with the arrow keys on the one in focus.
// Returns what to spread on item i; onMove gets where it was and the gap it goes to (shared/reorder.ts).
export function useReorder(length: number, axis: 'x' | 'y', onMove: (from: number, gap: number) => void) {
  const [from, setFrom] = useState<number | null>(null)
  const [gap, setGap] = useState<number | null>(null)
  const end = () => { setFrom(null); setGap(null) }
  const back = axis === 'x' ? 'ArrowLeft' : 'ArrowUp', on = axis === 'x' ? 'ArrowRight' : 'ArrowDown'
  return (i: number) => ({
    draggable: true,
    'data-drop': from === null || gap === from || gap === from + 1 ? undefined : gap === i ? 'before' : gap === length && i === length - 1 ? 'after' : undefined,
    onDragStart: (e: DragEvent) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); setFrom(i) },
    onDragOver: (e: DragEvent) => {
      if (from === null) return
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      setGap((axis === 'x' ? e.clientX > r.x + r.width / 2 : e.clientY > r.y + r.height / 2) ? i + 1 : i)
    },
    onDrop: (e: DragEvent) => {
      if (from === null) return
      e.preventDefault()
      if (gap !== null && gap !== from && gap !== from + 1) onMove(from, gap)
      end()
    },
    onDragEnd: end,
    onKeyDown: (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== back && e.key !== on)) return
      e.preventDefault()
      if (e.key === back && i > 0) onMove(i, i - 1)
      if (e.key === on && i < length - 1) onMove(i, i + 2)
    },
  })
}
