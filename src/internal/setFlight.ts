// セットのタイミング (チーム専用): how far off the net a set was made, told by the ball's flight alone. Gravity is the
// same everywhere, so how fast a flight bends in the picture says how far from the camera it is. The flight in and
// the flight out start from one point, the set; the attack at the other end is met about as high as attacks are,
// near the net. No one has to be seen, which helps on the far side, where the net hides the setter's feet.
import { courtCamera, type CourtFit, type Pt } from '../shared/courtGeometry.ts'

const W = 1280, H = 720
export interface Seen { t: number; x: number; y: number } // seconds from the set; pixels of a picture W wide
export interface Depth { off: number; sd: number } // metres off the net into the setting team's half; sd: how surely
type Vec = number[]

const G = 9.81
const DRAG = 0.034 // per metre: a volleyball in air. Left out, every flight would seem some 2 m too near the camera
const PIXELS = 1.5 // how far off a detection usually is
const HIT = { high: 3.1, give: 0.25, front: [0.9, 0.6], back: [2.2, 1] } // metres: where attacks are met; [off the net, give or take]
const FEWEST = 5 // detections a flight needs
const TURNS = 12

// The camera as a 3 × 4 matrix over metres: across from the picture's left, along from the far end line, up.
function cameraMatrix(corners: CourtFit['corners']): Vec[] | null {
  const show = courtCamera(corners.map(c => ({ x: c.x * W, y: c.y * H })) as [Pt, Pt, Pt, Pt], W, H)
  if (!show) return null
  // Eight known points say it all: least squares with the last number 1.
  const M = Array.from({ length: 11 }, () => new Array<number>(11).fill(0)), b = new Array<number>(11).fill(0)
  for (const x of [0, 9]) for (const y of [0, 18]) for (const z of [0, 3]) {
    const p = show(x / 9, y / 18, z), px = (p.x - W / 2) / W, py = (p.y - H / 2) / W
    for (const [row, q] of [[[x, y, z, 1, 0, 0, 0, 0, -px * x, -px * y, -px * z], px], [[0, 0, 0, 0, x, y, z, 1, -py * x, -py * y, -py * z], py]] as [Vec, number][]) {
      for (let i = 0; i < 11; i++) { b[i] += row[i] * q; for (let j = 0; j < 11; j++) M[i][j] += row[i] * row[j] }
    }
  }
  const c = solve(M, b)
  return c && [c.slice(0, 4).map(v => v * W), c.slice(4, 8).map(v => v * W), [...c.slice(8), 1]]
}

function solve(A: Vec[], b: Vec): Vec | null {
  const n = b.length, M = A.map((r, i) => [...r, b[i]])
  for (let i = 0; i < n; i++) {
    let p = i
    for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j
    ;[M[i], M[p]] = [M[p], M[i]]
    if (Math.abs(M[i][i]) < 1e-14) return null
    for (let j = 0; j < n; j++) if (j !== i) { const k = M[j][i] / M[i][i]; for (let q = i; q <= n; q++) M[j][q] -= k * M[i][q] }
  }
  return M.map((r, i) => r[n] / r[i])
}

// How far gravity and the air take the ball from its straight line in t seconds (before the set: t < 0).
function bend(v: Vec, t: number): Vec {
  const n = Math.max(1, Math.ceil(Math.abs(t) / 0.02)), h = t / n
  let p = [0, 0, 0], w = [...v]
  for (let i = 0; i < n; i++) {
    const s = DRAG * Math.hypot(...w), a = [-s * w[0], -s * w[1], -G - s * w[2]]
    p = p.map((x, j) => x + w[j] * h + a[j] * h * h / 2)
    w = w.map((x, j) => x + a[j] * h)
  }
  return p.map((x, j) => x - v[j] * t)
}

// A parabola through one of the picture's directions: [c, b, a] of c + bt + at².
function parabola(seen: Seen[], k: 'x' | 'y'): Vec | null {
  const s = [0, 0, 0, 0, 0], y = [0, 0, 0]
  for (const o of seen) { for (let i = 0; i < 5; i++) s[i] += o.t ** i; for (let i = 0; i < 3; i++) y[i] += o[k] * o.t ** i }
  return solve([[s[0], s[1], s[2]], [s[1], s[2], s[3]], [s[2], s[3], s[4]]], y)
}

// The longest stretch before the set that is one flight: further back, someone else touched the ball.
export function flightIn(before: Seen[]): Seen[] {
  let best: Seen[] = []
  for (let k = 2; k <= 16; k++) {
    const a = before.filter(o => o.t > -k / 10)
    if (a.length < 6) continue
    const x = parabola(a, 'x'), y = parabola(a, 'y')
    if (!x || !y) continue
    const off = a.map(o => Math.hypot(x[0] + x[1] * o.t + x[2] * o.t * o.t - o.x, y[0] + y[1] * o.t + y[2] * o.t * o.t - o.y)).sort((p, q) => p - q)
    if (off[Math.floor(0.85 * off.length)] < 3.5) best = a
    else if (best.length) break
  }
  return best
}

// out: the ball between the set and the hit; before: in the seconds before the set; hit: seconds from the set to it;
// back: hit from the back row. null: too little seen of either flight, or they are not two flights from one point.
export function flightDepth(corners: CourtFit['corners'], near: boolean, out: Seen[], before: Seen[], hit: number, back: boolean): Depth | null {
  const P = cameraMatrix(corners), way = near ? 1 : -1
  if (!P) return null
  const flights = [out, flightIn(before)].filter(f => f.length >= FEWEST)
  if (!flights.length) return null
  const toHit = out.length >= FEWEST, [off, give] = back ? HIT.back : HIT.front
  const holds = toHit ? [{ j: 2, at: HIT.high, sd: HIT.give }, { j: 1, at: 9 + way * off, sd: give }] : []
  // Unknown: the set's point, then each flight's speed there. Straight equations but for the air and for how much a
  // pixel is worth at that distance: solved over and over, each time with those of the last.
  const N = 3 + 3 * flights.length, weights = flights.map(f => f.map(() => 1))
  let at = [4.5, 9, 2.3], speed = flights.map(() => [0, 0, 0]), found: Depth & { rms: number } | null = null
  for (let turn = 0; turn < TURNS; turn++) {
    const M = Array.from({ length: N }, () => new Array<number>(N).fill(0)), B = new Array<number>(N).fill(0)
    const bent = (f: number, t: number) => (turn ? bend(speed[f], t) : [0, 0, -G * t * t / 2])
    const add = (row: Vec, value: number, w: number) => { for (let i = 0; i < N; i++) if (row[i]) { B[i] += w * row[i] * value; for (let j = 0; j < N; j++) M[i][j] += w * row[i] * row[j] } }
    flights.forEach((f, fi) => f.forEach((o, oi) => {
      const d = bent(fi, o.t), X = at.map((x, j) => x + speed[fi][j] * o.t + d[j]), depth = turn ? P[2][0] * X[0] + P[2][1] * X[1] + P[2][2] * X[2] + P[2][3] : P[2][0] * 4.5 + P[2][1] * 9 + P[2][3]
      for (const [r, q] of [[0, o.x - W / 2], [1, o.y - H / 2]]) {
        const c = [0, 1, 2].map(j => (P[r][j] - q * P[2][j]) / depth), row = new Array<number>(N).fill(0)
        for (let j = 0; j < 3; j++) { row[j] = c[j]; row[3 + fi * 3 + j] = c[j] * o.t }
        add(row, -(P[r][3] - q * P[2][3]) / depth - c.reduce((s, x, j) => s + x * d[j], 0), weights[fi][oi])
      }
    }))
    for (const h of holds) {
      const row = new Array<number>(N).fill(0)
      row[h.j] = 1; row[3 + h.j] = hit
      add(row, h.at - bent(0, hit)[h.j], (PIXELS / h.sd) ** 2)
    }
    ;[[4.5, 6], [9, 9], [2.3, 3]].forEach(([mid, sd], i) => { const w = (PIXELS / sd) ** 2; M[i][i] += w; B[i] += w * mid }) // somewhere on the court, at no wild speed
    for (let i = 3; i < N; i++) M[i][i] += (PIXELS / 12) ** 2
    const z = solve(M, B), spread = solve(M, M.map((_, i) => (i === 1 ? 1 : 0)))
    if (!z || !spread) return null
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
    at = [clamp(z[0], -8, 17), clamp(z[1], -8, 26), clamp(z[2], 0, 9)]
    speed = flights.map((_, i) => z.slice(3 + i * 3, 6 + i * 3).map(v => clamp(v, -20, 20)))
    let sum = 0, n = 0
    flights.forEach((f, fi) => f.forEach((o, oi) => {
      const d = bend(speed[fi], o.t), X = [...at.map((x, j) => x + speed[fi][j] * o.t + d[j]), 1], [x, y, w] = P.map(r => r.reduce((s, v, j) => s + v * X[j], 0))
      const e = Math.hypot(x / w - (o.x - W / 2), y / w - (o.y - H / 2))
      weights[fi][oi] = 1 / (1 + (e / (2 * PIXELS)) ** 2) ** 2 // one far off counts for little
      if (e < 3 * PIXELS) { sum += e * e; n++ }
    }))
    found = { off: (at[1] - 9) * way, sd: Math.sqrt(Math.max(0, spread[1])) * PIXELS, rms: Math.sqrt(sum / Math.max(1, 2 * n)) }
  }
  return found && Number.isFinite(found.off) && Number.isFinite(found.sd) && found.rms < 3 ? { off: found.off, sd: found.sd } : null
}
