// A mannequin on a report's court drawing: a player's body as a jointed wooden doll, posed and turned,
// standing on a spot of the court and drawn by the court drawing's own camera (reportBoard.ts), so it
// grows nearer the camera and stands behind the net when it is beyond it. Kept as a polygon whose points
// are its joints on the picture (they are what is picked and moved), with where it stands in metres, so
// it is drawn again when it is moved or the court is seen another way. Pure: no DOM.
import type { Annotation } from './annotation'
import { respot } from './courtSpots'
import { courtCamera, courtCorners, courtRoof, type CourtCamera, type CourtView, type P3 } from './reportBoard'

export const DOLL_POSES = ['stand', 'wait', 'receive', 'dive', 'set', 'approach', 'spike', 'ready', 'block', 'serve'] as const
// ball: a ball in the same metres as the mannequins, its height off the floor set as a jump's is.
export type DollPose = typeof DOLL_POSES[number] | 'ball'
// pose; face: the way it looks, degrees turned from facing the far end (90: facing right); at: metres
// across and along from the near end line; m: a metre at its spot, as a share of the picture's height;
// sq: how much a circle on the floor there is squashed; order: its parts, far first; lift: metres off the
// floor, for a pose that jumps (its own height when unset); shade: the shadow's two half-axes on the picture
// (0..1, from the floor point), a circle on the floor as the camera sees it, so it leans with the court.
export interface Doll { pose: DollPose; face: number; at: [number, number]; m: number; sq: number; order: number[]; lift?: number; shade?: [number, number, number, number] }

// The joints, in the order they are kept: head, neck, pelvis, right shoulder, elbow, hand, left shoulder,
// elbow, hand, right hip, knee, foot, left hip, knee, foot; and the floor under it, last.
const GROUND = 15
// The body's own metres: x to its right, y up, z ahead. Left joints are the right ones turned over.
type Side = [P3, P3, P3] // shoulder, elbow, hand / hip, knee, foot
interface Shape { head: P3; neck: P3; pelvis: P3; right: Side; left?: Side; legR: Side; legL?: Side; lift?: number }
const mirror = (s: Side): Side => s.map(([x, y, z]) => [-x, y, z]) as Side
const SHAPES: Record<Exclude<DollPose, 'ball'>, Shape> = {
  stand: { head: [0, 1.78, 0], neck: [0, 1.58, 0], pelvis: [0, 1, 0], right: [[0.21, 1.5, 0], [0.26, 1.2, 0], [0.28, 0.92, 0.06]], legR: [[0.12, 0.98, 0], [0.13, 0.53, 0.03], [0.14, 0.06, 0]] },
  // wait: low with the hands apart, before the ball comes to be received.
  wait: { head: [0, 1.36, 0.3], neck: [0, 1.21, 0.17], pelvis: [0, 0.73, -0.2], right: [[0.21, 1.15, 0.13], [0.37, 0.89, 0.24], [0.33, 0.74, 0.49]], legR: [[0.14, 0.72, -0.2], [0.33, 0.47, 0.13], [0.42, 0.06, -0.06]] },
  receive: { head: [0, 1.33, 0.32], neck: [0, 1.2, 0.2], pelvis: [0, 0.74, -0.12], right: [[0.2, 1.15, 0.15], [0.14, 0.9, 0.42], [0.04, 0.74, 0.58]], legR: [[0.14, 0.74, -0.12], [0.32, 0.44, 0.18], [0.4, 0.06, 0.02]] },
  // dive: stretched out low over the floor, one hand reaching for the ball.
  dive: { head: [0, 0.52, 0.54], neck: [0, 0.42, 0.36], pelvis: [0, 0.27, -0.2],
    right: [[0.2, 0.38, 0.3], [0.22, 0.26, 0.6], [0.16, 0.12, 0.88]], left: [[-0.2, 0.38, 0.3], [-0.4, 0.16, 0.42], [-0.34, 0.05, 0.68]],
    legR: [[0.12, 0.26, -0.2], [0.17, 0.15, -0.64], [0.2, 0.1, -1.1]], legL: [[-0.12, 0.26, -0.2], [-0.24, 0.18, -0.62], [-0.22, 0.36, -1.05]] },
  // set: on the floor at first; lifted, a jump set.
  set: { head: [0, 1.72, 0.04], neck: [0, 1.53, 0], pelvis: [0, 0.95, -0.03], lift: 0, right: [[0.21, 1.46, 0], [0.33, 1.62, 0.14], [0.1, 1.92, 0.14]],
    legR: [[0.12, 0.94, -0.03], [0.15, 0.5, 0.16], [0.18, 0.06, 0.12]], legL: [[-0.12, 0.94, -0.03], [-0.15, 0.5, 0.04], [-0.18, 0.06, -0.08]] },
  // approach: the last long step before a spike, both arms swung back.
  approach: { head: [0, 1.6, 0.32], neck: [0, 1.42, 0.2], pelvis: [0, 0.88, 0], right: [[0.21, 1.34, 0.16], [0.3, 1.13, -0.08], [0.32, 1.1, -0.38]],
    legR: [[0.12, 0.86, 0], [0.14, 0.6, 0.37], [0.15, 0.08, 0.42]], legL: [[-0.12, 0.86, 0], [-0.13, 0.46, -0.2], [-0.14, 0.14, -0.54]] },
  spike: { head: [0, 1.78, 0.05], neck: [0, 1.58, 0], pelvis: [0, 1, 0], lift: 0.6,
    right: [[0.22, 1.52, -0.03], [0.38, 1.78, -0.2], [0.3, 2.08, -0.12]], left: [[-0.2, 1.52, 0.03], [-0.28, 1.78, 0.22], [-0.2, 2.02, 0.38]],
    legR: [[0.12, 0.98, 0], [0.15, 0.56, 0.12], [0.15, 0.24, -0.25]], legL: [[-0.12, 0.98, 0], [-0.14, 0.58, 0.16], [-0.14, 0.2, -0.18]] },
  // ready: standing at the net with the hands up, before the jump.
  ready: { head: [0, 1.78, 0.02], neck: [0, 1.58, 0], pelvis: [0, 0.98, -0.02], right: [[0.21, 1.5, 0], [0.27, 1.8, 0.08], [0.22, 2.12, 0.14]], legR: [[0.13, 0.96, -0.02], [0.17, 0.52, 0.08], [0.2, 0.06, 0]] },
  block: { head: [0, 1.8, 0.02], neck: [0, 1.6, 0], pelvis: [0, 1.02, -0.02], lift: 0.45, right: [[0.21, 1.52, 0], [0.25, 1.88, 0.1], [0.2, 2.22, 0.2]], legR: [[0.12, 1, -0.02], [0.14, 0.56, 0.08], [0.15, 0.1, -0.02]] },
  serve: { head: [0, 1.78, 0], neck: [0, 1.58, 0], pelvis: [0, 1, 0],
    right: [[0.21, 1.52, -0.02], [0.4, 1.7, -0.18], [0.3, 1.98, -0.2]], left: [[-0.21, 1.52, 0.02], [-0.2, 1.8, 0.18], [-0.12, 2.08, 0.25]],
    legR: [[0.12, 0.98, 0], [0.14, 0.54, -0.1], [0.15, 0.06, -0.3]], legL: [[-0.12, 0.98, 0], [-0.13, 0.54, 0.12], [-0.14, 0.06, 0.25]] },
}
// The poses that jump, and how high they can be set to (metres).
export const LIFT_MOST = 1.2
// A ball: 21 cm across, at first 2 m up (its bottom), up to 4 m.
export const BALL = { r: 0.105, lift: 2, most: 4 }
export const liftMost = (pose: DollPose) => (pose === 'ball' ? BALL.most : LIFT_MOST)
export const jumps = (pose: DollPose) => pose === 'ball' || SHAPES[pose].lift !== undefined
export const liftOf = (d: { pose: DollPose; lift?: number }) => (d.pose === 'ball' ? d.lift ?? BALL.lift : jumps(d.pose) ? d.lift ?? SHAPES[d.pose].lift! : 0)
function joints(pose: DollPose, lift?: number): P3[] {
  if (pose === 'ball') { const c: P3 = [0, (lift ?? BALL.lift) + BALL.r, 0]; return [...Array.from({ length: GROUND }, () => c), [0, 0, 0]] } // every joint the ball's middle
  const s = SHAPES[pose], up = s.lift === undefined ? 0 : lift ?? s.lift
  const list: P3[] = [s.head, s.neck, s.pelvis, ...s.right, ...(s.left ?? mirror(s.right)), ...s.legR, ...(s.legL ?? mirror(s.legR))]
  return [...list.map(([x, y, z]) => [x, y + up, z] as P3), [0, 0, 0]]
}

// Its parts: the trunk (a shape between shoulders and hips), the neck, the head, then the arms' and
// legs' two pieces each. Widths in metres.
export const PARTS: { joints: number[]; width: number }[] = [
  { joints: [3, 6, 12, 9], width: 0 }, { joints: [1, 0], width: 0.08 }, { joints: [0], width: 0.24 },
  { joints: [3, 4], width: 0.1 }, { joints: [4, 5], width: 0.08 }, { joints: [6, 7], width: 0.1 }, { joints: [7, 8], width: 0.08 },
  { joints: [9, 10], width: 0.14 }, { joints: [10, 11], width: 0.11 }, { joints: [12, 13], width: 0.14 }, { joints: [13, 14], width: 0.11 },
]

const WOOD = '#D9B98C', EDGE = '#5B4632'
// Facing the net from either side.
export const facingNet = (along: number) => (along < 9 ? 0 : 180)

// The doll as it is drawn by this camera: its joints on the picture and what drawing them needs. It is
// drawn as big as the court there: zoomed, it grows or shrinks with the court, as everything drawn does.
const SHADE_M = 0.38, BALL_SHADE_M = 0.15 // a ball's shadow is its own size
function placed(cam: CourtCamera, pose: DollPose, face: number, at: [number, number], lift?: number) {
  const r = (face * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
  const world = joints(pose, lift).map(([x, y, z]): P3 => [at[0] + x * c + z * s, y, at[1] - x * s + z * c])
  const g = cam.at([at[0], 0, at[1]]), k = 1
  const pts = world.map(p => { const q = cam.at(p); return [g[0] + (q[0] - g[0]) * k, g[1] + (q[1] - g[1]) * k] as [number, number] })
  // A metre on the floor there, every way round: longest across the look (as a body's thickness is seen,
  // whichever way the court is turned), shortest along it (how flat a circle on the floor is).
  const lens = Array.from({ length: 12 }, (_, i) => {
    const r = (i * Math.PI) / 12, a = cam.at([at[0] - 0.5 * Math.cos(r), 0, at[1] - 0.5 * Math.sin(r)]), b = cam.at([at[0] + 0.5 * Math.cos(r), 0, at[1] + 0.5 * Math.sin(r)])
    return Math.hypot((b[0] - a[0]) * cam.w, (b[1] - a[1]) * cam.h)
  })
  const m = (Math.max(...lens) / cam.h) * k
  const sq = Math.min(1, Math.min(...lens) / (Math.max(...lens) || 1))
  // The shadow: a circle on the floor round its spot, as two half-axes on the picture (across and along).
  const sm = pose === 'ball' ? BALL_SHADE_M : SHADE_M, ax = cam.at([at[0] + sm, 0, at[1]]), al = cam.at([at[0], 0, at[1] + sm])
  const shade: [number, number, number, number] = [(ax[0] - g[0]) * k, (ax[1] - g[1]) * k, (al[0] - g[0]) * k, (al[1] - g[1]) * k]
  const mid = (js: number[]): P3 => [0, 1, 2].map(i => js.reduce((t, j) => t + world[j][i], 0) / js.length) as P3
  const order = pose === 'ball' ? [] : PARTS.map((p, i) => ({ i, d: cam.depth(mid(p.joints)) + (i === 2 ? -0.05 : 0) })).sort((x, y) => y.d - x.d).map(x => x.i)
  const up = jumps(pose) && lift !== undefined ? { lift } : {}
  return { points: pts, doll: { pose, face, at, m, sq, order, shade, ...up } }
}

// A new doll where the picture was clicked; null off the floor.
// Where a doll stands: a court drawing seen some way, or a camera of its own (a chart's court, chartDoll.ts).
export type DollStage = CourtView | CourtCamera
const cameraOf = (s: DollStage): CourtCamera => ('at' in s ? s : courtCamera(s))
export function makeDoll(view: DollStage, pt: [number, number], pose: DollPose, id: string): Annotation | null {
  const cam = cameraOf(view), at = cam.floor(pt)
  return at ? makeDollAt(cam, at, pose, id) : null
}
// A new doll on a spot of the court (metres across and along).
export const makeDollAt = (view: DollStage, at: [number, number], pose: DollPose, id: string, face = facingNet(at[1]), lift?: number): Annotation =>
  ({ id, kind: 'polygon', color: EDGE, width: 2, fill: WOOD, fillOpacity: 1, ...placed(cameraOf(view), pose, ((face % 360) + 360) % 360, at, lift) })
// A doll drawn again by this camera (the one its points were drawn by), posed or turned another way, or
// moved: its floor point is where it was dragged to. Anything else is as it was.
export function redoll(a: Annotation, view: DollStage, change: { pose?: DollPose; face?: number; lift?: number } = {}): Annotation {
  if (a.kind === 'polygon' && a.spots) return 'at' in view ? a : respot(a, courtCorners(view), courtRoof(view))
  if (a.kind !== 'polygon' || !a.doll) return a
  const cam = cameraOf(view)
  const was = placed(cam, a.doll.pose, a.doll.face, a.doll.at, a.doll.lift).points[GROUND], now = a.points[GROUND]
  const moved = now && Math.hypot(now[0] - was[0], now[1] - was[1]) > 1e-6 ? cam.floor(now) : null
  const face = ((change.face ?? a.doll.face) % 360 + 360) % 360
  const lift = change.lift !== undefined ? Math.max(0, Math.min(liftMost(change.pose ?? a.doll.pose), change.lift)) : a.doll.lift
  return { ...a, ...placed(cam, change.pose ?? a.doll.pose, face, moved ?? a.doll.at, lift) }
}
// The dolls seen by another camera: each stands where it stood on the court (its points, drawn by the
// camera before, say nothing of where it is).
export const redollAll = (list: Annotation[], view: CourtView) => {
  const cam = courtCamera(view), corners = courtCorners(view), roof = courtRoof(view)
  return list.map(a => (a.kind === 'polygon' && a.doll ? { ...a, ...placed(cam, a.doll.pose, a.doll.face, a.doll.at, a.doll.lift) } : respot(a, corners, roof)))
}
// The court and what is drawn on it, in the order they are drawn: a player's landings on the floor, the
// floor's lines, then what was drawn in the order it was stacked in (重なり), the net among it just above
// the topmost mannequin beyond it (the net stands in front of them; what was put behind one of them is
// behind the net too). The mannequins keep the places they were stacked in, the farther drawn first.
// An attack's lines pass over the net, so they are drawn on it, under what stands on the near side.
// view: the court's, when known: then a drawing lying wholly on the floor beyond the net (a line, an arrow,
// a shape drawn there) is behind the net as well, as it would be seen.
const PAINT_PART = /^court-paint/ // the painted floor, under everything
const NET_PART = /^court-(net|mesh|post|cable|antenna)/
export function onCourt(lines: Annotation[], list: Annotation[], view?: DollStage): Annotation[] {
  const along = (a: Annotation) => (a.kind === 'polygon' && a.doll ? a.doll.at[1] : null)
  const net = lines.filter(a => NET_PART.test(a.id)), paint = lines.filter(a => PAINT_PART.test(a.id)), floorLines = lines.filter(a => !NET_PART.test(a.id) && !PAINT_PART.test(a.id))
  const spots = list.filter(a => a.kind === 'polygon' && !!a.spots && !a.spots.from), air = list.filter(a => a.kind === 'polygon' && !!a.spots?.from), rest = list.filter(a => !spots.includes(a) && !air.includes(a))
  const dolls = rest.filter(a => along(a) !== null).sort((a, b) => along(b)! - along(a)!)
  let k = 0
  const stacked = rest.map(a => (along(a) !== null ? dolls[k++] : a))
  const cut = net.length ? stacked.reduce((at, a, i) => (along(a)! > 9 ? i + 1 : at), 0) : 0
  const far = net.length && view ? beyondNet(cameraOf(view)) : () => false
  const front = stacked.slice(cut).filter(a => along(a) === null && far(a))
  return [...paint, ...spots, ...floorLines, ...stacked.slice(0, cut), ...front, ...net, ...air, ...stacked.slice(cut).filter(a => !front.includes(a))]
}
// Whether a drawing lies on the floor on the far side of the net, every point of it: the side away from the
// camera. Text by where it stands.
function beyondNet(cam: CourtCamera): (a: Annotation) => boolean {
  const awayFar = cam.depth([4.5, 0, 18]) > cam.depth([4.5, 0, 0])
  return a => {
    const box = (b: { x: number; y: number; w: number; h: number }): [number, number][] => [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]
    const pts: [number, number][] = a.kind === 'text' ? [[a.x, a.y]] : a.kind === 'arrow' ? [[a.x1, a.y1], [a.x2, a.y2]]
      : a.kind === 'circle' || a.kind === 'rect' || a.kind === 'image' ? box(a) : 'points' in a ? a.points : []
    return pts.length > 0 && pts.every(p => { const f = cam.floor(p); return !!f && (awayFar ? f[1] > 9 : f[1] < 9) })
  }
}
export const isDoll = (a: Annotation | undefined): boolean => a?.kind === 'polygon' && !!a.doll

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
// Drawn part by part, far first: each piece a rounded bar with a dark edge, the trunk a shape, the head
// a ball; a soft shadow on the floor under it (apart from it, when it is in the air).
export function drawDoll(ctx: Ctx, pts: [number, number][], d: Doll, fill: string, edge: string, W: number, H: number): void {
  const px = d.m * H, P = (j: number): [number, number] => [pts[j][0] * W, pts[j][1] * H]
  if (pts.length <= GROUND) return
  const [gx, gy] = P(GROUND)
  ctx.save()
  ctx.globalAlpha *= 0.22; ctx.fillStyle = '#0F172A'
  ctx.beginPath()
  if (d.shade) { const [ux, uy, vx, vy] = d.shade; ctx.transform(ux * W, uy * H, vx * W, vy * H, gx, gy); ctx.arc(0, 0, 1, 0, Math.PI * 2) }
  else { const sm = d.pose === 'ball' ? BALL_SHADE_M : SHADE_M; ctx.ellipse(gx, gy, sm * px, Math.max(1, sm * px * d.sq), 0, 0, Math.PI * 2) }
  ctx.fill()
  ctx.restore()
  if (d.pose === 'ball') { drawBall(ctx, P(0), BALL.r * px); return }
  const rim = Math.max(1.5, 0.022 * px)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (const i of d.order) {
    const part = PARTS[i]
    if (!part) continue
    if (part.joints.length === 1) {
      const [x, y] = P(part.joints[0]), r = (part.width / 2) * px
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = rim; ctx.strokeStyle = edge; ctx.stroke()
    } else if (part.width === 0) {
      ctx.beginPath()
      part.joints.forEach((j, k) => { const [x, y] = P(j); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y) })
      ctx.closePath()
      ctx.lineWidth = 0.1 * px + rim * 2; ctx.strokeStyle = edge; ctx.stroke()
      ctx.lineWidth = 0.1 * px; ctx.strokeStyle = fill; ctx.stroke(); ctx.fillStyle = fill; ctx.fill()
    } else {
      const [x1, y1] = P(part.joints[0]), [x2, y2] = P(part.joints[1])
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2)
      ctx.lineWidth = part.width * px + rim * 2; ctx.strokeStyle = edge; ctx.stroke()
      ctx.lineWidth = part.width * px; ctx.strokeStyle = fill; ctx.stroke()
    }
  }
}

// A volleyball in Mikasa's colours (the V200W's yellow and royal blue): a yellow ball with two curved
// blue bands across it, lit from the upper left, a thin navy edge. Never smaller than can be seen.
const BALL_YELLOW = '#FFD200', BALL_BLUE = '#0057B8', BALL_EDGE = '#14306B'
function drawBall(ctx: Ctx, [x, y]: [number, number], r: number): void {
  r = Math.max(3.5, r)
  ctx.save()
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = BALL_YELLOW; ctx.fill()
  ctx.clip()
  ctx.fillStyle = BALL_BLUE
  // Two bands curving the same way, as the panels wrap round the ball.
  for (const k of [-1, 1]) {
    const o = k * r * 0.55
    ctx.beginPath()
    ctx.moveTo(x - r * 1.1, y + o - r * 0.55)
    ctx.bezierCurveTo(x - r * 0.4, y + o - r * 0.05, x + r * 0.4, y + o - r * 0.75, x + r * 1.1, y + o - r * 0.25)
    ctx.lineTo(x + r * 1.1, y + o + r * 0.12)
    ctx.bezierCurveTo(x + r * 0.4, y + o - r * 0.38, x - r * 0.4, y + o + r * 0.32, x - r * 1.1, y + o - r * 0.18)
    ctx.closePath(); ctx.fill()
  }
  const shine = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r)
  shine.addColorStop(0, 'rgba(255,255,255,0.6)'); shine.addColorStop(0.45, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(0,0,40,0.18)')
  ctx.fillStyle = shine; ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  ctx.restore()
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = Math.max(0.8, r * 0.08); ctx.strokeStyle = BALL_EDGE; ctx.stroke()
}
