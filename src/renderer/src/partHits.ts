// What is under a point of the video, for 表示タブ: a click on something shown opens its settings. The parts over
// the picture give their boxes as they are drawn (drawParts); a thing on the court is tried by drawing it
// alone, small, with the function that draws it on the video, so what can be clicked is what is seen.
import type { Box } from '../../shared/overlayDraw'
import { drawCourt, type CourtFit, type GridStyle, type PlayZones, type Pt } from '../../shared/court'
import type { CourtItem } from '../../shared/displayItems'

export interface PartHits { boxes: Box[]; court: ((at: Pt) => CourtItem | null) | null } // boxes: in shares of the picture, the last drawn on top
export const noHits = (): PartHits => ({ boxes: [], court: null })

type DrawArgs = [flight: number | null, ripple: number | null | undefined, forecast: { t: number; dur: number } | null, after: number | null]
const TOP_FIRST: CourtItem[] = ['touchGrade', 'chart', 'setChart', 'setCourt', 'ripple', 'setSpot', 'serveFlights', 'dots', 'gradeZones', 'landings', 'playZones', 'cones', 'heat', 'grid']

// The style and zones with only one thing left on, or null when it isn't on.
export function onlyItem(id: CourtItem, style: GridStyle, zones: PlayZones | null): { style: GridStyle; zones: PlayZones | null } | null {
  const { ripple: _r, setSpot: _s, touchGrade: _t, ...rest } = style
  const off: GridStyle = { ...rest, playZones: false, grid: false }
  if (id === 'grid') return style.grid ? { style: { ...off, grid: true }, zones: null } : null
  if (!zones) return null
  const { player: p, ...play } = zones
  switch (id) {
    case 'playZones': return style.playZones ? { style: { ...off, playZones: true }, zones: play } : null
    case 'ripple': case 'setSpot': case 'touchGrade': return style[id] ? { style: { ...off, [id]: true }, zones: play } : null
    case 'dots': return p?.grades?.dots ? { style: off, zones: { ...play, player: { grades: { ...p.grades, zones: undefined } } } } : null
    case 'gradeZones': return p?.grades?.zones ? { style: off, zones: { ...play, player: { grades: { ...p.grades, dots: undefined } } } } : null
    case 'serveFlights': return p?.flights ? { style: off, zones: { ...play, player: { flights: p.flights } } } : null
    case 'chart': return p?.chart ? { style: off, zones: { ...play, player: { chart: p.chart, chartNear: p.chartNear } } } : null
    case 'heat': case 'landings': case 'cones': case 'setChart': case 'setCourt': return p?.[id] ? { style: off, zones: { ...play, player: { [id]: p[id] } } } : null
    default: return null // オート・ズーム and セットの軌道 aren't the court layer's
  }
}

const W = 480
export function courtHits(size: { w: number; h: number }, fit: CourtFit, style: GridStyle, zones: PlayZones | null, args: DrawArgs): (at: Pt) => CourtItem | null {
  const h = Math.max(1, Math.round((W * size.h) / size.w)), masks = new Map<CourtItem, Uint8ClampedArray | null>()
  const mask = (id: CourtItem): Uint8ClampedArray | null => {
    if (!masks.has(id)) {
      const only = onlyItem(id, style, zones)
      const c = only ? document.createElement('canvas') : null
      if (c) { c.width = W; c.height = h }
      const ctx = c?.getContext('2d', { willReadFrequently: true })
      if (only && ctx) drawCourt(ctx, W, h, fit, only.style, only.zones, ...args)
      masks.set(id, ctx?.getImageData(0, 0, W, h).data ?? null)
    }
    return masks.get(id)!
  }
  return at => {
    const x = Math.round(at.x * W), y = Math.round(at.y * h)
    return TOP_FIRST.find(id => {
      const m = mask(id)
      if (!m) return false
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < h && m[((y + dy) * W + x + dx) * 4 + 3] > 20) return true
      return false
    }) ?? null
  }
}

// The part over the picture at a point: the last drawn is on top.
export const boxAt = (boxes: Box[], at: Pt): Box | undefined => boxes.findLast(b => b.part && at.x >= b.x && at.x <= b.x + b.w && at.y >= b.y && at.y <= b.y + b.h)
