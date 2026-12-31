// ブロック位置: how the blockers are marked on the video, kept on this computer.
import { useEffect, useState } from 'react'
import { HEAD_KINDS, PHOTO_SIZES, type HeadKind, type PhotoSize } from './headPhoto.ts'

export const SHAPES = ['disc', 'ring', 'link', 'none'] as const // on the floor; link: rings joined by lines, with the distances
export const LABELS = ['number', 'name', 'none'] as const
export interface BlockView { marks: boolean; shape: (typeof SHAPES)[number]; label: (typeof LABELS)[number]; head: boolean; headKind: HeadKind; photoSize: PhotoSize; play: boolean } // play: how far the jumpers came and where the block is open (blockGap.ts); head: a mark over each one's head, a triangle or the pack's photo
const KEY = 'vr.blockMarks'
const listeners = new Set<(v: BlockView) => void>()
const FIRST: BlockView = { marks: true, shape: 'disc', label: 'number', head: false, headKind: 'triangle', photoSize: 'medium', play: true }
export const blockView = (): BlockView => {
  try {
    const v: BlockView = { ...FIRST, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<BlockView>) }
    return { ...v, shape: SHAPES.includes(v.shape) ? v.shape : FIRST.shape, label: LABELS.includes(v.label) ? v.label : FIRST.label, headKind: HEAD_KINDS.includes(v.headKind) ? v.headKind : FIRST.headKind, photoSize: PHOTO_SIZES.includes(v.photoSize) ? v.photoSize : FIRST.photoSize }
  } catch { return FIRST }
}

export function useBlockView(): [BlockView, (v: Partial<BlockView>) => void] {
  const [view, setView] = useState(blockView)
  useEffect(() => { listeners.add(setView); return () => { listeners.delete(setView) } }, [])
  return [view, part => {
    const next = { ...blockView(), ...part }
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* this time only */ }
    listeners.forEach(l => l(next))
  }]
}
