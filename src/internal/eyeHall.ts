// 打つ瞬間の目線 (チーム専用): the empty hall the scene stands in, made from the match's own frames: the middle value of
// many leaves out who moves (medianBackground); the net, which the scene draws itself, is taken off the floor behind
// it; and where the floor ends is looked for, so that what stands behind it stands up there too. All seen from the
// camera's side (matchCam with near). Pixels are RGBA rows.
import { onPlane, shown, V, type Cam, type V3 } from './eyeCam.ts'

export interface Walls { end: number; left: number | null; right: number | null } // metres off the court's lines; null: none found
export const END_WALL = 7 // when it can't be told

const middle = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]

// The floor behind the net is copied from the same place of the near half, which has the same lines: the court is
// the same on both sides. Beyond what the picture has of the near half the net stays.
export function withoutNet(px: Uint8ClampedArray, w: number, h: number, cam: Cam, net: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(px), A = w / h
  const floor = (x: number, y: number) => onPlane(cam, { x: (x + 0.5) / w, y: (y + 0.5) / h }, A, 2, 0)
  // Whether the line of sight to that floor goes through the net or an antenna, a little wider than they are.
  const hidden = (p: V3): number => {
    if (p[1] >= 9) return 0
    const at = V.mix(cam.C, p, (9 - cam.C[1]) / (p[1] - cam.C[1])), [x, , z] = at
    const m = Math.min(z - (net - 1.09), net + 0.09 - z, x + 0.6, 9.6 - x), a = Math.min(net + 1 - z, z - net + 0.1, 0.12 - Math.min(Math.abs(x), Math.abs(x - 9)))
    return Math.max(0, Math.min(1, Math.max(m / 0.05, a / 0.05)))
  }
  const from = (p: V3): number[] | null => {
    const q = shown(cam, [p[0], 18 - p[1], 0], A)
    if (!q) return null
    const x = q.x * w - 0.5, y = q.y * h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y)
    if (x0 < 1 || y0 < 1 || x0 > w - 3 || y0 > h - 3) return null
    const i = (y0 * w + x0) * 4, fx = x - x0, fy = y - y0
    return [0, 1, 2].map(c => (px[i + c] * (1 - fx) + px[i + 4 + c] * fx) * (1 - fy) + (px[i + w * 4 + c] * (1 - fx) + px[i + w * 4 + 4 + c] * fx) * fy)
  }
  // The near half may be lit otherwise: by how much, where both can be seen.
  const more: number[][] = [[], [], []]
  for (let y = 4; y < h; y += 6) for (let x = 4; x < w; x += 6) {
    const p = floor(x, y)
    if (!p || p[0] < 0.4 || p[0] > 8.6 || p[1] < 0.4 || p[1] > 8.4 || hidden(p)) continue
    const c = from(p), i = (y * w + x) * 4
    if (c) more.forEach((m, k) => m.push((px[i + k] + 4) / (c[k] + 4)))
  }
  const gain = more.map(m => (m.length > 30 ? Math.max(0.6, Math.min(1.6, middle(m))) : 1))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = floor(x, y)
    if (!p || p[1] < -9 || p[0] < -5 || p[0] > 14) continue
    const a = hidden(p), c = a > 0 ? from(p) : null
    if (!c) continue
    const i = (y * w + x) * 4
    for (let k = 0; k < 3; k++) out[i + k] = px[i + k] + (c[k] * gain[k] - px[i + k]) * a
  }
  // A photographed post would otherwise stretch across the floor when seen from the side.
  // Bridge its narrow strip horizontally so the boards and court colours stay at the same height.
  for (const x of [-1, 10]) {
    const top = shown(cam, [x, 9, net + 0.17], A), base = shown(cam, [x, 9, -0.06], A), side = shown(cam, [x + 0.36, 9, 0], A)
    if (!top || !base || !side || base.y <= top.y) continue
    const width = Math.ceil(Math.abs(side.x - base.x) * w)
    for (let y = Math.max(0, Math.floor(top.y * h)); y < Math.min(h, base.y * h); y++) {
      const mid = Math.round(w * (top.x + (base.x - top.x) * (y / h - top.y) / (base.y - top.y)))
      const left = mid - width, right = mid + width
      if (left < 0 || right >= w) continue
      const row = y * w * 4
      for (let j = left + 1; j < right; j++) {
        const a = (j - left) / (right - left)
        for (let k = 0; k < 3; k++) out[row + j * 4 + k] = out[row + left * 4 + k] * (1 - a) + out[row + right * 4 + k] * a
      }
    }
  }
  return out
}

// Going out from the court over the floor's colour, where it turns into something else and stays so: boards or a wall.
export function wallsOf(px: Uint8ClampedArray, w: number, h: number, cam: Cam): Walls {
  const A = w / h, STEP = 0.1
  const colour = (at: (k: number) => V3): number[] | null => { // the middle over a strip square to the way out
    const c: number[][] = [[], [], []]
    for (let k = 0; k < 40; k++) {
      const q = shown(cam, at(k / 39), A), x = q ? Math.floor(q.x * w) : -1, y = q ? Math.floor(q.y * h) : -1
      if (x < 2 || y < 2 || x > w - 3 || y > h - 3) continue
      c.forEach((v, n) => v.push(px[(y * w + x) * 4 + n]))
    }
    return c[0].length < 14 ? null : c.map(middle)
  }
  const end = (at: (off: number, k: number) => V3, first: number, last: number): number | null => {
    const floor: number[][] = [[], [], []]
    for (let d = 0.7; d < first; d += STEP) colour(k => at(d, k))?.forEach((v, n) => floor[n].push(v))
    if (floor[0].length < 3) return null
    const own = floor.map(middle)
    let other = 0
    for (let d = first; d < last; d += STEP) {
      const c = colour(k => at(d, k))
      if (!c) return null
      other = Math.hypot(...c.map((v, n) => v - own[n])) > 60 ? other + 1 : 0
      if (other >= 7) return Math.round((d - 6 * STEP) * 10) / 10
    }
    return null
  }
  return {
    end: end((d, k) => [1 + 7 * k, -d, 0], 2, 14) ?? END_WALL,
    left: end((d, k) => [-d, 2 + 13 * k, 0], 1.6, 9), right: end((d, k) => [9 + d, 2 + 13 * k, 0], 1.6, 9),
  }
}

// The colours someone wears, from the frame: the middle of the upper and of the lower body, a little brighter, as the
// scene has its own light.
export function wornBy(px: Uint8ClampedArray, w: number, h: number, box: readonly [number, number, number, number]): { shirt: string; shorts: string } {
  const x0 = box[0] * w, y0 = box[1] * h, bw = (box[2] - box[0]) * w, bh = (box[3] - box[1]) * h
  const band = (from: number, to: number) => {
    const c: number[][] = [[], [], []]
    for (let y = Math.max(0, Math.round(y0 + bh * from)); y <= Math.min(h - 1, y0 + bh * to); y++) for (let x = Math.max(0, Math.round(x0 + bw * 0.35)); x <= Math.min(w - 1, x0 + bw * 0.65); x++) c.forEach((v, n) => v.push(px[(y * w + x) * 4 + n]))
    return c[0].length ? `#${c.map(v => Math.min(245, Math.round(middle(v) * 1.15 + 4)).toString(16).padStart(2, '0')).join('')}` : '#888888'
  }
  return { shirt: band(0.24, 0.42), shorts: band(0.5, 0.6) }
}
