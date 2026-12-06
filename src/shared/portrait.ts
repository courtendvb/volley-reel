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
