import { useEffect, useRef } from 'react'
import { drawAnnotation, type Annotation } from '../../../shared/annotation'
import { prepareCanvas } from '../canvas'

// The reception areas of 自動表示 on the floor: under the court's lines and everything else.
export function ReceptionLayer({ size, shapes }: { size: { w: number; h: number }; shapes: Annotation[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvas.current) return
    const ctx = prepareCanvas(canvas.current, size.w, size.h)
    for (const a of shapes) drawAnnotation(ctx, a, size.w, size.h)
  }, [size.w, size.h, shapes])
  return <canvas ref={canvas} className="court-layer" data-testid="reception-canvas" style={{ width: size.w, height: size.h, pointerEvents: 'none' }} />
}
