// Editing annotation geometry with handles (v3 step 3): arrow ends, 8-way box resize, and
// Office-style "edit points" for polylines, polygons and freehand — drag a vertex, drag a midpoint
// to insert one, delete one. Pure functions on normalized coordinates, so they are unit-tested.
import { curveControls, isPoints, normalizeBox, pointsBox, withQuad, withTextQuad, type Annotation, type ImageAnnotation, type PointsAnnotation, type Rect, type Quad, type Pose } from './annotation'
import { resizeOnFloor, type CourtFit } from './courtGeometry'

type HandleKind = 'end' | 'resize' | 'vertex' | 'mid' | 'ctrl' // ctrl: a curve's control point
export interface Handle { id: string; kind: HandleKind; x: number; y: number }

const BOX_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
export type BoxHandle = (typeof BOX_HANDLES)[number]

// Freehand strokes can have hundreds of points; past this many, simplify before editing points.
export const MAX_EDIT_POINTS = 80
const MIN_POINTS = { polyline: 2, freehand: 2, polygon: 3 } as const

// Point shapes show the 8 box handles (resize the whole shape) unless points are being edited,
// as in Office's "Edit Points" mode.
export function handlesOf(a: Annotation, editPoints = false): Handle[] {
  switch (a.kind) {
    case 'arrow': return [{ id: 'p1', kind: 'end', x: a.x1, y: a.y1 }, { id: 'p2', kind: 'end', x: a.x2, y: a.y2 },
      ...(a.c1 && a.c2 ? [{ id: 'c1', kind: 'ctrl' as const, x: a.c1[0], y: a.c1[1] }, { id: 'c2', kind: 'ctrl' as const, x: a.c2[0], y: a.c2[1] }] : [])]
    case 'image': return a.quad ? a.quad.map(([x, y], i) => ({ id: `q${i}`, kind: 'vertex' as const, x, y })) : boxHandles(a)
    case 'rect': case 'circle': return boxHandles(a)
    case 'text': return a.quad ? a.quad.map(([x, y], i) => ({ id: `q${i}`, kind: 'vertex' as const, x, y })) : []
    default: {
      if (a.kind === 'polygon' && (a.doll || a.spots)) return [] // a mannequin is moved and turned, not stretched
      // A plain triangle has a handle on its middle: dragged aside, its long sides curve.
      const bend: Handle[] = a.kind === 'polygon' && a.points.length === 3 && !a.disc && !a.cell && !a.curtain ? [{ id: 'bend', kind: 'ctrl', ...bendAt(a.points, a.bend) }] : []
      if (!editPoints) return [...bend, ...boxHandles(pointsBox(a.points))]
      if (a.points.length > MAX_EDIT_POINTS) return []
      const pts = a.points, closed = a.kind === 'polygon'
      const out: Handle[] = pts.map((p, i) => ({ id: `v${i}`, kind: 'vertex' as const, x: p[0], y: p[1] }))
      const n = closed ? pts.length : pts.length - 1
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length]
        out.push({ id: `m${i}`, kind: 'mid', x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 })
      }
      return [...bend, ...out]
    }
  }
}

function boxHandles({ x, y, w, h }: { x: number; y: number; w: number; h: number }): Handle[] {
  const at: Record<BoxHandle, [number, number]> = {
    nw: [x, y], n: [x + w / 2, y], ne: [x + w, y], e: [x + w, y + h / 2],
    se: [x + w, y + h], s: [x + w / 2, y + h], sw: [x, y + h], w: [x, y + h / 2],
  }
  return BOX_HANDLES.map(id => ({ id, kind: 'resize' as const, x: at[id][0], y: at[id][1] }))
}

// Where a triangle's bend handle sits: the middle of the line from its tip to its base, carried along
// half the bend (the sides' curves pass that far aside).
function bendAt([tip, b, c]: [number, number][], bend: [number, number] = [0, 0]): { x: number; y: number } {
  return { x: (tip[0] + (b[0] + c[0]) / 2) / 2 + bend[0] / 2, y: (tip[1] + (b[1] + c[1]) / 2) / 2 + bend[1] / 2 }
}

// A player waiting to receive, as a ring of points in a box 1 × 1: the right half, mirrored.
const HALF_FIGURE: [number, number][] = [[0.5, 0], [0.57, 0.015], [0.61, 0.06], [0.605, 0.12], [0.565, 0.165], [0.56, 0.19], [0.68, 0.215], [0.76, 0.25], [0.83, 0.34], [0.9, 0.45],
  [0.97, 0.56], [1, 0.62], [0.97, 0.655], [0.92, 0.63], [0.88, 0.57], [0.8, 0.47], [0.72, 0.37], [0.68, 0.46], [0.7, 0.55], [0.82, 0.66], [0.88, 0.73], [0.85, 0.84], [0.86, 0.94],
  [0.93, 0.985], [0.92, 1], [0.73, 1], [0.74, 0.93], [0.73, 0.84], [0.72, 0.75], [0.62, 0.67], [0.5, 0.61]]
const FIGURE: [number, number][] = [...HALF_FIGURE, ...HALF_FIGURE.slice(1, -1).reverse().map(([x, y]): [number, number] => [1 - x, y])]
// Receiving and blocking, cut out of two pictures of a player on court and outlined.
const RECEIVE: [number, number][] = [
  [0.542, 0.0], [0.598, 0.008], [0.622, 0.033], [0.62, 0.088], [0.626, 0.102], [0.598, 0.163], [0.704, 0.211], [0.724, 0.242], [0.727, 0.282], [0.752, 0.335], [0.782, 0.368], [0.805, 0.421],
  [0.836, 0.442], [0.846, 0.457], [0.844, 0.48], [0.831, 0.491], [0.81, 0.499], [0.77, 0.497], [0.736, 0.481], [0.717, 0.452], [0.609, 0.401], [0.58, 0.48], [0.604, 0.507], [0.702, 0.538],
  [0.84, 0.615], [0.868, 0.691], [0.864, 0.711], [0.895, 0.887], [0.911, 0.888], [0.932, 0.917], [0.989, 0.933], [1.0, 0.947], [0.997, 0.968], [0.971, 0.982], [0.873, 1.0], [0.825, 0.993],
  [0.831, 0.903], [0.808, 0.835], [0.77, 0.77], [0.761, 0.725], [0.755, 0.691], [0.736, 0.679], [0.631, 0.666], [0.594, 0.684], [0.571, 0.686], [0.498, 0.648], [0.433, 0.631], [0.396, 0.642],
  [0.348, 0.68], [0.32, 0.68], [0.293, 0.67], [0.279, 0.673], [0.259, 0.681], [0.23, 0.705], [0.201, 0.772], [0.128, 0.871], [0.118, 0.897], [0.113, 0.977], [0.094, 0.985], [0.051, 0.984],
  [0.008, 0.963], [0.0, 0.953], [0.007, 0.927], [0.034, 0.908], [0.045, 0.886], [0.064, 0.875], [0.11, 0.725], [0.13, 0.68], [0.186, 0.612], [0.208, 0.572], [0.257, 0.522], [0.271, 0.479],
  [0.292, 0.46], [0.322, 0.398], [0.356, 0.215], [0.368, 0.197], [0.391, 0.181], [0.489, 0.147], [0.489, 0.129], [0.475, 0.119], [0.467, 0.099], [0.469, 0.046], [0.503, 0.01]]
const BLOCK: [number, number][] = [
  [0.344, 0.0], [0.356, 0.0], [0.35, 0.037], [0.387, 0.012], [0.399, 0.012], [0.37, 0.049], [0.374, 0.063], [0.387, 0.065], [0.415, 0.057], [0.434, 0.062], [0.321, 0.097], [0.241, 0.182],
  [0.305, 0.227], [0.384, 0.25], [0.434, 0.245], [0.427, 0.219], [0.411, 0.215], [0.399, 0.196], [0.403, 0.157], [0.421, 0.138], [0.454, 0.126], [0.493, 0.122], [0.546, 0.126], [0.583, 0.139],
  [0.597, 0.153], [0.603, 0.199], [0.566, 0.229], [0.573, 0.249], [0.618, 0.249], [0.675, 0.233], [0.742, 0.196], [0.753, 0.184], [0.685, 0.105], [0.566, 0.061], [0.569, 0.056], [0.605, 0.064],
  [0.63, 0.06], [0.632, 0.048], [0.601, 0.012], [0.613, 0.013], [0.646, 0.038], [0.644, 0.0], [0.656, 0.001], [0.673, 0.036], [0.679, 0.001], [0.689, 0.002], [0.699, 0.039], [0.724, 0.016],
  [0.736, 0.017], [0.724, 0.042], [0.732, 0.079], [0.832, 0.156], [0.859, 0.188], [0.806, 0.253], [0.726, 0.32], [0.695, 0.396], [0.691, 0.447], [0.71, 0.54], [0.738, 0.559], [0.738, 0.572],
  [0.828, 0.661], [0.83, 0.689], [0.896, 0.783], [0.912, 0.904], [0.947, 0.945], [1.0, 0.963], [1.0, 0.98], [0.904, 1.0], [0.861, 1.0], [0.83, 0.994], [0.838, 0.928], [0.773, 0.834],
  [0.759, 0.772], [0.685, 0.715], [0.671, 0.709], [0.601, 0.71], [0.54, 0.658], [0.495, 0.64], [0.452, 0.663], [0.407, 0.708], [0.329, 0.71], [0.243, 0.771], [0.229, 0.831], [0.162, 0.92],
  [0.168, 0.994], [0.096, 1.0], [0.014, 0.986], [0.0, 0.979], [0.006, 0.96], [0.053, 0.945], [0.086, 0.912], [0.104, 0.783], [0.17, 0.692], [0.172, 0.663], [0.256, 0.577], [0.258, 0.562],
  [0.286, 0.542], [0.282, 0.524], [0.305, 0.462], [0.305, 0.402], [0.274, 0.324], [0.196, 0.257], [0.141, 0.186], [0.166, 0.153], [0.268, 0.077], [0.274, 0.039], [0.264, 0.017], [0.276, 0.016],
  [0.29, 0.037], [0.301, 0.038], [0.305, 0.003], [0.315, 0.001], [0.325, 0.036]]
// Each pose's ring of points and its width over its height, in pixels.
const POSES: Record<Pose, { ring: [number, number][]; shape: number }> = {
  player: { ring: FIGURE, shape: 0.72 },
  receive: { ring: RECEIVE, shape: 0.822 },
  block: { ring: BLOCK, shape: 0.451 },
}
const FIGURE_HEIGHT = 0.25 // of the picture, when only clicked

// The silhouette dragged from `from` to `to`: as tall as the drag, feet and head at its ends. A click
// puts one of the usual size there. ratio: the picture's height over its width.
export function figurePoints(from: [number, number], to: [number, number], ratio: number, pose: Pose = 'player'): [number, number][] {
  const { ring, shape } = POSES[pose]
  const dragged = Math.abs(to[1] - from[1])
  // A blocker is tall for the room it takes: one clicked is drawn taller.
  const h = dragged > 0.02 ? dragged : FIGURE_HEIGHT * (pose === 'block' ? 1.2 : 1), w = h * shape * ratio
  const x = (from[0] + (dragged > 0.02 ? to[0] : from[0])) / 2 - w / 2
  const y = dragged > 0.02 ? Math.min(from[1], to[1]) : from[1] - h / 2
  return ring.map(([px, py]) => [x + px * w, y + py * h])
}

// A silhouette put in another pose: as tall, standing on the same spot.
export function setPose(a: Annotation, pose: Pose): Annotation {
  if (a.kind !== 'polygon' || !a.figure || a.figure === pose) return a
  const xs = a.points.map(p => p[0]), ys = a.points.map(p => p[1])
  const left = Math.min(...xs), top = Math.min(...ys), w = Math.max(...xs) - left, h = Math.max(...ys) - top
  const ratio = w / (h * POSES[a.figure].shape) // the picture's height over its width, as it was drawn
  const mid = left + w / 2, foot = top + h
  return { ...a, figure: pose, points: figurePoints([mid, foot - h], [mid, foot], ratio, pose) }
}

// A straight arrow bent into a curve, or a curve made straight again.
export function setCurved(a: Annotation, curved: boolean): Annotation {
  if (a.kind !== 'arrow') return a
  if (!curved) { const { c1: _a, c2: _b, ...rest } = a; return rest }
  return a.c1 && a.c2 ? a : { ...a, ...curveControls(a.x1, a.y1, a.x2, a.y2) }
}

// An isosceles triangle in the box dragged from `from` to `to` (apex at the top middle).
export function trianglePoints(from: [number, number], to: [number, number]): [number, number][] {
  const b = normalizeBox({ x: from[0], y: from[1], w: to[0] - from[0], h: to[1] - from[1] })
  return [[b.x + b.w / 2, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]
}

// A rectangle or ellipse as a polygon, so its points can be edited; the format is kept.
export function toPolygon(a: Annotation): Annotation {
  if (a.kind !== 'rect' && a.kind !== 'circle') return a
  const { x, y, w, h, kind: _k, ...rest } = a
  const points: [number, number][] = a.kind === 'rect'
    ? [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
    : Array.from({ length: 16 }, (_, i) => {
      const t = (i / 16) * Math.PI * 2
      return [x + w / 2 + (Math.cos(t) * w) / 2, y + h / 2 + (Math.sin(t) * h) / 2] as [number, number]
    })
  return { ...rest, kind: 'polygon', points } as Annotation
}

// Drags a handle to (x, y). Dragging a midpoint inserts a vertex there; the result says which
// handle to keep dragging (the new vertex). keepAspect (Shift) holds a box's proportions.
// floor: the court fitted to the picture (W × H pixels): a picture laid on its floor or stood on it
// grows or shrinks from a corner, keeping its shape on the floor (Shift: the corner moves alone).
export function dragHandle(a: Annotation, id: string, x: number, y: number,
  opts: { keepAspect?: boolean; floor?: { corners: CourtFit['corners']; W: number; H: number } | null } = {}): { a: Annotation; id: string } {
  if (a.kind === 'arrow') {
    // On a curve, an end takes its control point along, so the curve keeps its shape there (as in Office).
    if (id === 'c1' || id === 'c2') return { a: a.c1 && a.c2 ? { ...a, [id]: [x, y] } : a, id }
    const curved = !!(a.c1 && a.c2)
    if (id === 'p1') return { a: { ...a, x1: x, y1: y, ...(curved ? { c1: [a.c1![0] + x - a.x1, a.c1![1] + y - a.y1] as [number, number] } : {}) }, id }
    return { a: { ...a, x2: x, y2: y, ...(curved ? { c2: [a.c2![0] + x - a.x2, a.c2![1] + y - a.y2] as [number, number] } : {}) }, id }
  }
  if (a.kind === 'rect' || a.kind === 'circle') return { a: { ...a, ...resizeBox(a, id as BoxHandle, x, y, !!opts.keepAspect) }, id }
  // A picture laid with perspective: each corner moves on its own.
  if (a.kind === 'image' && a.quad) {
    const i = Number(id.slice(1))
    if (id[0] === 'q' && a.quad[i] && a.floor && opts.floor && !opts.keepAspect) {
      const q = resizeOnFloor(opts.floor.corners, opts.floor.W, opts.floor.H, a.quad, a.floor === 'stand', i, { x, y })
      return { a: q ? withQuad(a, q) : a, id }
    }
    return { a: id[0] === 'q' && a.quad[i] ? withQuad(a, a.quad.map((p, j) => (j === i ? [x, y] : p)) as Quad) : a, id }
  }
  // A text on the floor: each corner moves on its own, as a picture's.
  if (a.kind === 'text' && a.quad) {
    const i = Number(id.slice(1))
    return { a: id[0] === 'q' && a.quad[i] ? withTextQuad(a, a.quad.map((p, j) => (j === i ? [x, y] : p)) as Quad) : a, id }
  }
  // Pictures keep their proportions at the corners unless Shift is held (Office does the same).
  if (a.kind === 'image') return { a: { ...a, ...resizeBox(a, id as BoxHandle, x, y, !opts.keepAspect) }, id }
  if (!isPoints(a)) return { a, id }
  if (id === 'bend' && a.kind === 'polygon') {
    const middle = bendAt(a.points)
    const bend: [number, number] = [(x - middle.x) * 2, (y - middle.y) * 2]
    const { bend: _old, ...straight } = a
    return { a: Math.hypot(...bend) < 0.015 ? straight : { ...a, bend }, id } // near the middle: straight again
  }
  if ((BOX_HANDLES as readonly string[]).includes(id)) {
    // A silhouette keeps its proportions unless Shift is held, as a picture does.
    const keep = a.kind === 'polygon' && a.figure ? !opts.keepAspect : !!opts.keepAspect
    const points = resizePoints(a.points, id as BoxHandle, x, y, keep)
    if (a.kind !== 'polygon' || !a.bend) return { a: withPoints(a, points), id }
    const was = pointsBox(a.points), now = pointsBox(points)
    return { a: { ...a, points, bend: [was.w ? a.bend[0] * (now.w / was.w) : a.bend[0], was.h ? a.bend[1] * (now.h / was.h) : a.bend[1]] }, id }
  }
  const i = Number(id.slice(1))
  if (id[0] === 'v' && a.points[i]) return { a: withPoints(a, a.points.map((p, j) => (j === i ? [x, y] : p))), id }
  if (id[0] === 'm') {
    const pts = [...a.points]
    pts.splice(i + 1, 0, [x, y])
    return { a: withPoints(a, pts), id: `v${i + 1}` }
  }
  return { a, id }
}

// Shift while drawing a line or an arrow: the end goes straight up/down or straight across from the
// start, whichever is nearer to where the pointer is (measured in pixels, not 0..1).
export function axisLock(from: [number, number], x: number, y: number, W: number, H: number): [number, number] {
  return Math.abs((x - from[0]) * W) >= Math.abs((y - from[1]) * H) ? [x, from[1]] : [from[0], y]
}

// Shift while dragging a vertex (or an arrow end): the point lines up with a neighbor — the nearer of
// "same x" and "same y" always, so that edge stays upright or level; the other one too when it is
// within tolPx. Neighbors are the vertices on either side (for a midpoint, the edge's two ends).
export function snapToNeighbors(a: Annotation, id: string, x: number, y: number, W: number, H: number, tolPx = 10): [number, number] {
  let nbrs: [number, number][] = []
  if (a.kind === 'arrow') nbrs = id === 'p1' ? [[a.x2, a.y2]] : id === 'p2' ? [[a.x1, a.y1]] : id === 'c1' ? [[a.x1, a.y1]] : id === 'c2' ? [[a.x2, a.y2]] : []
  else if (isPoints(a)) {
    const pts = a.points, n = pts.length, i = Number(id.slice(1)), closed = a.kind === 'polygon'
    const at = (j: number) => (closed ? pts[(j + n) % n] : pts[j])
    nbrs = (id[0] === 'v' ? [at(i - 1), at(i + 1)] : id[0] === 'm' ? [at(i), at(i + 1)] : []).filter((p): p is [number, number] => !!p)
  }
  if (!nbrs.length) return [x, y]
  const bx = nbrs.reduce((b, p) => (Math.abs(p[0] - x) * W < Math.abs(b - x) * W ? p[0] : b), nbrs[0][0])
  const by = nbrs.reduce((b, p) => (Math.abs(p[1] - y) * H < Math.abs(b - y) * H ? p[1] : b), nbrs[0][1])
  const dx = Math.abs(bx - x) * W, dy = Math.abs(by - y) * H
  if (dx <= dy) return [bx, dy <= tolPx ? by : y]
  return [dx <= tolPx ? bx : x, by]
}

// Dragging a show / hide time: it sticks to the nearest of the given times (other objects' times,
// the clip's IN / OUT, the key play) when within tol seconds. Returns the time and what it stuck to.
export function snapTime(t: number, targets: number[], tol: number): { t: number; snapped: number | null } {
  let best: number | null = null
  for (const x of targets) if (Math.abs(x - t) <= tol && (best === null || Math.abs(x - t) < Math.abs(best - t))) best = x
  return best === null ? { t, snapped: null } : { t: best, snapped: best }
}

// Moves one edge or corner; dragging past the opposite side flips the box, which is then stored
// with positive size again.
export function resizeBox(b: { x: number; y: number; w: number; h: number }, h: BoxHandle, x: number, y: number, keepAspect: boolean) {
  let l = b.x, t = b.y, r = b.x + b.w, btm = b.y + b.h
  if (h.includes('w')) l = x
  if (h.includes('e')) r = x
  if (h.includes('n')) t = y
  if (h.includes('s')) btm = y
  if (keepAspect && h.length === 2 && b.w > 0 && b.h > 0) {
    const ratio = b.w / b.h
    const w = Math.abs(r - l), hh = Math.abs(btm - t)
    // Follow whichever side moved further, and size the other from the original ratio.
    if (w / ratio > hh) { const nh = w / ratio; if (h.includes('n')) t = btm - Math.sign(btm - t || 1) * nh; else btm = t + Math.sign(btm - t || 1) * nh }
    else { const nw = hh * ratio; if (h.includes('w')) l = r - Math.sign(r - l || 1) * nw; else r = l + Math.sign(r - l || 1) * nw }
  }
  return normalizeBox({ x: l, y: t, w: r - l, h: btm - t })
}

// Scales every point with the shape's bounding box.
function resizePoints(pts: [number, number][], h: BoxHandle, x: number, y: number, keepAspect: boolean): [number, number][] {
  const o = pointsBox(pts), n = resizeBox(o, h, x, y, keepAspect)
  const map = (v: number, o0: number, ow: number, n0: number, nw: number) => (ow > 0 ? n0 + ((v - o0) / ow) * nw : v)
  return pts.map(([px, py]) => [map(px, o.x, o.w, n.x, n.w), map(py, o.y, o.h, n.y, n.h)])
}

// ---- cropping a picture (Office-style: the frame shows part of the picture; the picture can be
// moved and zoomed under the frame). "full" is where the whole picture would be on the frame.

export function fullRect(a: ImageAnnotation): Rect {
  const c = a.crop ?? { x: 0, y: 0, w: 1, h: 1 }
  const w = a.w / c.w, h = a.h / c.h
  return { x: a.x - c.x * w, y: a.y - c.y * h, w, h }
}

function withFrame(a: ImageAnnotation, box: Rect, full: Rect): ImageAnnotation {
  const crop = { x: (box.x - full.x) / full.w, y: (box.y - full.y) / full.h, w: box.w / full.w, h: box.h / full.h }
  const whole = Math.abs(crop.x) < 1e-6 && Math.abs(crop.y) < 1e-6 && Math.abs(crop.w - 1) < 1e-6 && Math.abs(crop.h - 1) < 1e-6
  const { crop: _c, ...rest } = a
  return { ...rest, ...box, ...(whole ? {} : { crop }) }
}

// Drags a frame handle: the frame changes, the picture stays; the frame can't leave the picture.
export function cropHandle(a: ImageAnnotation, full: Rect, h: BoxHandle, x: number, y: number): ImageAnnotation {
  const b = resizeBox(a, h, Math.max(full.x, Math.min(full.x + full.w, x)), Math.max(full.y, Math.min(full.y + full.h, y)), false)
  if (b.w < 0.01 || b.h < 0.01) return a
  return withFrame(a, b, full)
}

// Moves the picture under the frame, so the frame stays on the picture.
export function panCrop(a: ImageAnnotation, full: Rect, dx: number, dy: number): ImageAnnotation {
  const x = Math.min(a.x, Math.max(a.x + a.w - full.w, full.x + dx))
  const y = Math.min(a.y, Math.max(a.y + a.h - full.h, full.y + dy))
  return withFrame(a, a, { ...full, x, y })
}

// Zooms the picture around the frame's center; it never gets smaller than the frame.
export function zoomCrop(a: ImageAnnotation, factor: number): ImageAnnotation {
  const full = fullRect(a)
  const s = Math.max(factor, a.w / full.w, a.h / full.h)
  const cx = a.x + a.w / 2, cy = a.y + a.h / 2
  const z = { x: cx - (cx - full.x) * s, y: cy - (cy - full.y) * s, w: full.w * s, h: full.h * s }
  return panCrop(a, z, 0, 0)
}

// Deletes a vertex, keeping at least 2 points for lines and 3 for polygons.
export function removeVertex(a: Annotation, i: number): Annotation {
  if (!isPoints(a) || a.points.length <= MIN_POINTS[a.kind]) return a
  return withPoints(a, a.points.filter((_, j) => j !== i))
}

// Fewer points with the same look (Ramer–Douglas–Peucker), so a freehand stroke becomes editable.
// tolerance is in pixels at the given frame size.
export function simplifyPoints(pts: [number, number][], tolerancePx: number, W: number, H: number): [number, number][] {
  if (pts.length <= 2) return pts
  const keep = new Array(pts.length).fill(false)
  keep[0] = keep[pts.length - 1] = true
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()!
    let max = 0, at = -1
    for (let i = s + 1; i < e; i++) {
      const d = distToLine(pts[i], pts[s], pts[e], W, H)
      if (d > max) { max = d; at = i }
    }
    if (at >= 0 && max > tolerancePx) { keep[at] = true; stack.push([s, at], [at, e]) }
  }
  return pts.filter((_, i) => keep[i])
}

export function simplify(a: Annotation, tolerancePx: number, W: number, H: number): Annotation {
  return isPoints(a) ? withPoints(a, simplifyPoints(a.points, tolerancePx, W, H)) : a
}

// Turns a line into a polygon or back (Office: "close path" / "open path").
export function setClosed(a: Annotation, closed: boolean): Annotation {
  if (!isPoints(a)) return a
  if (closed && a.kind !== 'polygon' && a.points.length >= 3) return { ...a, kind: 'polygon' } as Annotation
  if (!closed && a.kind === 'polygon') { const { fill: _f, fillOpacity: _o, ...rest } = a; return { ...rest, kind: 'polyline' } as Annotation }
  return a
}

function withPoints(a: PointsAnnotation, points: [number, number][]): Annotation {
  return { ...a, points } as Annotation
}

function distToLine(p: [number, number], a: [number, number], b: [number, number], W: number, H: number): number {
  const [px, py, ax, ay, bx, by] = [p[0] * W, p[1] * H, a[0] * W, a[1] * H, b[0] * W, b[1] * H]
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy)
  if (!len) return Math.hypot(px - ax, py - ay)
  return Math.abs(dy * px - dx * py + bx * ay - by * ax) / len
}
