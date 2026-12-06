// 縦（9:16）で書き出す: the finished picture (overlays and all) is kept whole, at the width of a phone
// screen, in the middle of a tall frame, and the rest of the frame is the same picture blown up and blurred.
// The camera never moves, so the hall stays in view the way it is shot; nothing is cut off the sides.
// Applied by the exporter to every segment (clips and cards alike) after the fades, so the joined file is one size.

// The tall frame for a picture W × H: as wide as the picture is high (720 → 720×1280, 1080 → 1080×1920).
export function portraitSize(H: number): { width: number; height: number } {
  return { width: H, height: Math.round((H * 16) / 9 / 2) * 2 }
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

// ffmpeg filters turning `[inLabel]` (a W × H picture) into `[outLabel]`, the tall frame. The blur is made small
// and scaled back up: cheap, and as soft as a big blur would be.
export function portraitFilter(inLabel: string, outLabel: string, W: number, H: number): string {
  const { width: PW, height: PH } = portraitSize(H)
  const fgH = even((PW * H) / W)
  const small = (n: number) => even(n / 8)
  return [
    `[${inLabel}]split=2[pfg][pbg]`,
    `[pbg]scale=${PW}:${PH}:force_original_aspect_ratio=increase,crop=${PW}:${PH},scale=${small(PW)}:${small(PH)},gblur=sigma=3,scale=${PW}:${PH}:flags=bicubic,eq=brightness=-0.12:saturation=0.9[pbl]`,
    `[pfg]scale=${PW}:${fgH}:flags=lanczos[pfs]`,
    `[pbl][pfs]overlay=0:(H-h)/2,format=yuv420p,setsar=1[${outLabel}]`,
  ].join(';')
}

// ---- Cropped to the court -------------------------------------------------------------------------------------
// With the court fitted (Match.court), a clip is cut down to the court plus some room and closed in to the frame
// width, so the court shows about 1.3–1.5 times larger than in the whole picture; the stands and walls fall away.
// The camera still never moves: it is one fixed crop per match. Layers on the screen (the scoreboard, captions)
// are not cut: they are shrunk whole to the frame width and laid over the band above the court.

export interface Rect { x: number; y: number; w: number; h: number }
export interface PortraitPad { top: number; side: number; bottom: number } // room around the court, as shares of its width (side) and height (top, bottom)

// Jumps and blocks reach well above the far line, so the top gets the most; the sides and the near line, little.
export const PORTRAIT_PAD: PortraitPad = { top: 0.18, side: 0.04, bottom: 0.04 }

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// A pad from a saved setting, each side held to 0–0.5; missing or broken parts are the usual.
export function cleanPad(p: Partial<PortraitPad> | null | undefined): PortraitPad {
  const one = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 0.5) : d)
  return { top: one(p?.top, PORTRAIT_PAD.top), side: one(p?.side, PORTRAIT_PAD.side), bottom: one(p?.bottom, PORTRAIT_PAD.bottom) }
}

// The box around the four corners (0..1 of the picture).
export function courtBounds(corners: readonly { x: number; y: number }[]): Rect {
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

// The part of a W × H picture (0..1) to keep for the tall frame: the court's box plus the pad, widened (about
// the court's middle) when it would be taller than the frame is for its width, never larger than the picture, and
// slid back inside the picture when it hangs out. Null when the corners can't make a box.
export function portraitCrop(corners: readonly { x: number; y: number }[], W: number, H: number, pad: PortraitPad = PORTRAIT_PAD): Rect | null {
  if (!(W > 0 && H > 0) || corners.length < 4 || corners.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null
  const b = courtBounds(corners)
  const bw = b.w * W, bh = b.h * H
  if (!(bw > 1 && bh > 1)) return null
  const { width: PW, height: PH } = portraitSize(H)
  const cx = b.x * W + bw / 2
  let w = bw * (1 + 2 * pad.side)
  const top = b.y * H - pad.top * bh, bottom = (b.y + b.h) * H + pad.bottom * bh
  let h = bottom - top
  if ((h * PW) / w > PH) w = (h * PW) / PH // taller than the frame: take more of the sides instead
  w = Math.min(w, W)
  h = Math.min(h, H)
  const x = clamp(cx - w / 2, 0, W - w), y = clamp(top, 0, H - h)
  return { x: x / W, y: y / H, w: w / W, h: h / H }
}

const down2 = (n: number) => Math.max(2, Math.floor(n / 2) * 2)

// Where everything lands for a crop of a W × H picture, in pixels: the cut (even, inside the picture), the cut at
// the frame width (fgH tall) with its top edge `top` (centred), and the size and top edge of a screen layer.
export function portraitCropGeometry(crop: Rect, W: number, H: number) {
  const { width: PW, height: PH } = portraitSize(H)
  const w = Math.min(down2(crop.w * W), down2(W)), h = Math.min(down2(crop.h * H), down2(H))
  const x = Math.min(down2(crop.x * W), down2(W) - w), y = Math.min(down2(crop.y * H), down2(H) - h)
  const fgH = Math.min(PH, even((PW * h) / w))
  const top = Math.max(0, Math.floor((PH - fgH) / 4) * 2)
  const screenH = even((PW * H) / W)
  // A screen layer sits just above the court when the band has room for it, else at the very top.
  return { PW, PH, x, y, w, h, fgH, top, screenH, screenY: Math.max(0, top - screenH) }
}

// ffmpeg filters turning `[inLabel]` (the picture and its layers on it, W × H) into `[outLabel]`, the tall frame:
// the cut at the frame width in the middle, over the cut blown up and blurred.
export function portraitCropFilter(inLabel: string, outLabel: string, crop: Rect, W: number, H: number): string {
  const g = portraitCropGeometry(crop, W, H)
  const small = (n: number) => even(n / 8)
  return [
    `[${inLabel}]crop=${g.w}:${g.h}:${g.x}:${g.y},scale=${g.PW}:${g.fgH}:flags=lanczos,split=2[pfg][pbg]`,
    `[pbg]scale=${g.PW}:${g.PH}:force_original_aspect_ratio=increase,crop=${g.PW}:${g.PH},scale=${small(g.PW)}:${small(g.PH)},gblur=sigma=3,scale=${g.PW}:${g.PH}:flags=bicubic,eq=brightness=-0.12:saturation=0.9[pbl]`,
    `[pbl][pfg]overlay=0:${g.top},format=yuv420p,setsar=1[${outLabel}]`,
  ].join(';')
}
