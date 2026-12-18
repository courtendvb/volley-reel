// The drawing of a custom report's court part: what was drawn with the video's own drawing tools, over a
// plain court (or nothing), on a 4:3 picture. Kept in the report's written content as JSON.
import type { Annotation } from './annotation'

export const BOARD = { w: 960, h: 720 }
const LINE = '#33527D'

// The whole court seen from behind one end: the sides run in toward the far end, lines across at these heights.
const FAR = 0.14, NEAR = 0.96
const sideAt = (y: number) => 0.22 - ((y - FAR) / (NEAR - FAR)) * 0.2 // the left side's x; the right's is 1 − this

export function courtLines(): Annotation[] {
  const line = (id: string, points: [number, number][], width = 3, dash?: 'dash'): Annotation =>
    ({ id: `court-${id}`, kind: 'polyline', color: LINE, width, points, locked: true, ...(dash ? { dash } : {}) })
  const across = (id: string, y: number, width?: number) => line(id, [[sideAt(y), y], [1 - sideAt(y), y]], width)
  const beyond = (id: string, y: number) => [
    line(`${id}-l`, [[sideAt(y) - 0.05, y], [sideAt(y), y]], 3, 'dash'),
    line(`${id}-r`, [[1 - sideAt(y), y], [1 - sideAt(y) + 0.05, y]], 3, 'dash'),
  ]
  return [
    line('left', [[sideAt(FAR), FAR], [sideAt(NEAR), NEAR]]), line('right', [[1 - sideAt(FAR), FAR], [1 - sideAt(NEAR), NEAR]]),
    across('far', FAR), across('far-attack', 0.29), across('net', 0.39, 6), across('attack', 0.5), across('near', NEAR),
    ...beyond('far-attack-x', 0.29), ...beyond('attack-x', 0.5),
  ]
}

const KINDS = ['text', 'arrow', 'circle', 'rect', 'freehand', 'polyline', 'polygon']
// What a part has drawn on it, read back; anything unreadable is left out.
export function boardObjects(value: string | undefined): Annotation[] {
  try {
    const v: unknown = JSON.parse(value || '[]')
    if (!Array.isArray(v)) return []
    return v.filter((a): a is Annotation => !!a && typeof a === 'object' && typeof (a as Annotation).id === 'string' && KINDS.includes((a as Annotation).kind))
  } catch { return [] }
}
export const boardValue = (list: Annotation[]) => { const own = list.filter(a => !a.locked); return own.length ? JSON.stringify(own) : '' }

// What is written over a figure or table of the report: the objects, and the size of the cell they were
// drawn on (the picture laid over it is made in that shape). Kept under `<cell>:ink` in the content.
export const inkKey = (cell: string) => `${cell}:ink`
export interface Ink { w: number; h: number; list: Annotation[] }
export function readInk(value: string | undefined): Ink | null {
  try {
    const v = JSON.parse(value || 'null') as { w?: unknown; h?: unknown; list?: unknown } | null
    const size = (n: unknown): n is number => typeof n === 'number' && n > 0 && n <= 4000
    if (!v || !size(v.w) || !size(v.h)) return null
    const list = boardObjects(JSON.stringify(v.list ?? []))
    return list.length ? { w: v.w, h: v.h, list } : null
  } catch { return null }
}
export const inkValue = (w: number, h: number, list: Annotation[]) => (list.some(a => !a.locked) ? JSON.stringify({ w, h, list: list.filter(a => !a.locked) }) : '')
