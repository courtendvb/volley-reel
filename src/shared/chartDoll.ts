// Mannequins on a chart's court (an attack or serve chart of a sheet, written over): a camera for
// courtDoll.ts made from the chart's own drawing (serveScoutHtml.ts chartFloor), so a mannequin stands on
// the court as it is drawn there, the receivers' end line at the bottom. The floor is the drawing's;
// standing up is straight up the picture, a metre as long as a metre across there, less as the court is
// seen more from above. Pure: no DOM.
import type { CourtCamera, P3 } from './reportBoard'
import { chartFloor, type CourtShape } from './serveScoutHtml'

// Where the chart's court is in what is written over: its drawing's box, as shares of the cell.
export interface ChartCourt { shape: CourtShape; box: [number, number, number, number] }

export function chartCamera(c: ChartCourt, cellW: number, cellH: number): CourtCamera {
  const f = chartFloor(c.shape), [bx, by, bw, bh] = c.box
  const out = ([sx, sy]: [number, number]): [number, number] => [bx + (sx / f.w) * bw, by + (sy / f.h) * bh]
  // How flat the floor looks at the receivers' end: a metre along against a metre across, on the page.
  const along = Math.abs(f.on(0.5, 0)[1] - f.on(0.5, 1 / 18)[1]) * (bh / f.h) * cellH, across = f.metre(0) * (bw / f.w) * cellW
  const stand = Math.sqrt(1 - Math.min(0.95, along / (across || 1)) ** 2)
  const at = ([x, y, z]: P3): [number, number] => {
    const u = z / 18, [sx, sy] = f.on(x / 9, u)
    return out([sx, sy - y * f.metre(u) * stand * (bw / f.w) * cellW / ((bh / f.h) * cellH)])
  }
  const floor = ([u, v]: [number, number]): [number, number] | null => {
    const spot = f.under(((u - bx) / bw) * f.w, ((v - by) / bh) * f.h)
    return spot ? [spot[0] * 9, spot[1] * 18] : null
  }
  return { at, floor, depth: p => p[2], w: cellW, h: cellH, zoom: 1 }
}
