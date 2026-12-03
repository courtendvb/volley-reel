// The headline (a clip's quick text): where a new one goes, and keeping it clear of the parts the
// video draws (scoreboard, captions…). It is the headline that moves, only while shown or exported:
// what is saved stays. One moved by hand stays where it was put.
import { bounds, type Annotation, type TextAnnotation } from './annotation'
import type { Ctx } from './court'
import type { Box } from './overlayDraw'

const TOP = 0.05
// A new headline's place. At the bottom it is remembered as its home, to tell it from a moved one.
export function headlineSpot(position: 'bottom' | undefined, size: number): { y: number; home?: number } {
  if (position !== 'bottom') return { y: TOP }
  const y = 1 - TOP - (size * 1.2) / 720
  return { y, home: y }
}

const docked = (a: Annotation): a is TextAnnotation => a.kind === 'text' && !!a.quick && !a.quad && a.x === 0.5 && a.y === (a.home ?? TOP)

// The objects with a headline at its home moved past the parts it would cover: down from the top,
// up from the bottom. parts: their boxes in px of a W × H frame.
export function clearHeadline(ctx: Ctx, list: Annotation[], parts: Box[], W: number, H: number): Annotation[] {
  if (!parts.length || !list.some(docked)) return list
  return list.map(a => {
    if (!docked(a)) return a
    const gap = H * 0.008, down = a.y < 0.5
    let moved = a
    for (let i = 0; i <= parts.length; i++) {
      const r = bounds(ctx, moved, W, H), x = r.x * W, y = r.y * H, w = r.w * W, h = r.h * H
      const hit = parts.find(p => x < p.x + p.w && p.x < x + w && y < p.y + p.h && p.y < y + h)
      if (!hit) break
      const to = down ? hit.y + hit.h + gap : hit.y - gap - h
      moved = { ...moved, y: Math.max(0, Math.min(1 - r.h, moved.y + (to - y) / H)) }
    }
    return moved
  })
}

// Objects edited while shown that way, given back as saved: a headline not moved by the edit takes
// its own place again.
export function restoreHeadline(edited: Annotation[], saved: Annotation[], shown: Annotation[]): Annotation[] {
  return edited.map(a => {
    const was = saved.find(s => s.id === a.id), seen = shown.find(s => s.id === a.id)
    if (!was || !seen || was === seen || a.kind !== 'text' || was.kind !== 'text' || seen.kind !== 'text') return a
    return a.x === seen.x && a.y === seen.y ? { ...a, y: was.y } : a
  })
}
