import { useEffect, useRef, useState } from 'react'
import { packPhotoImage, subscribeAssets } from '../renderer/src/assets'
import { prepareCanvas } from '../renderer/src/canvas'
import type { PhotoLookup } from './trackMarks.ts'

// The marks on players over the video (trackMarks.ts), drawn again at every step of the video.
export function MarksCanvas({ size, draw, testId }: { size: { w: number; h: number }; draw: (ctx: CanvasRenderingContext2D, photos: PhotoLookup) => void; testId: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [, came] = useState(0) // a photo has been decoded
  useEffect(() => subscribeAssets(() => came(n => n + 1)), [])
  useEffect(() => { if (canvas.current) draw(prepareCanvas(canvas.current, size.w, size.h), packPhotoImage) })
  return <canvas ref={canvas} className="court-layer" data-testid={testId} style={{ width: size.w, height: size.h, pointerEvents: 'none' }} />
}
