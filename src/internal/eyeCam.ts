// 打つ瞬間の目線 (チーム専用): the match's camera as a place in the hall, and the way back from the picture to the
// court. Everything is seen from the hitter's side: X across the court and Y along it in metres, the hitter's half
// from the net (9) to 18, Z up. For an attack from the far side the court is turned half round, camera and all.
import { courtPose, type CourtFit, type Pt } from '../shared/courtGeometry.ts'

export type V3 = [number, number, number]
export const V = {
  add: (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a: V3): number => Math.hypot(a[0], a[1], a[2]),
  norm: (a: V3): V3 => V.mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1)),
  mix: (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
}

// C: where it is; R, D, F: its right, down and ahead; f: its focal length, in widths of the picture.
export interface Cam { C: V3; R: V3; D: V3; F: V3; f: number }

// What p must be for a·p, b·p and c·p to be the three of v.
function solve(a: V3, b: V3, c: V3, v: V3): V3 {
  const det = V.dot(a, V.cross(b, c))
  return V.mul(V.add(V.add(V.mul(V.cross(b, c), v[0]), V.mul(V.cross(c, a), v[1])), V.mul(V.cross(a, b), v[2])), 1 / det)
}

export const turned = (p: V3): V3 => [9 - p[0], 18 - p[1], p[2]]

// aspect: the picture's width over its height. near: the hitter is on the camera's side. Null when the corners don't tell it.
export function matchCam(corners: CourtFit['corners'], aspect: number, near: boolean): Cam | null {
  const pose = courtPose(corners.map(c => ({ x: c.x, y: c.y / aspect })) as [Pt, Pt, Pt, Pt], 1, 1 / aspect)
  if (!pose) return null
  const row = (i: number): V3 => [pose.r1[i], pose.r2[i], pose.r3[i]]
  const R = row(0), D = row(1), F = row(2), C = solve(R, D, F, [-pose.t[0], -pose.t[1], -pose.t[2]])
  const half = (d: V3): V3 => (near ? d : [-d[0], -d[1], d[2]])
  return { C: near ? C : turned(C), R: half(R), D: half(D), F: half(F), f: pose.f }
}

// Where a point shows in the picture (0..1 across and down); null behind the camera.
export function shown(cam: Cam, p: V3, aspect: number): Pt | null {
  const q = V.sub(p, cam.C), z = V.dot(q, cam.F)
  return z > 0.01 ? { x: 0.5 + V.dot(q, cam.R) / z * cam.f, y: 0.5 + V.dot(q, cam.D) / z * cam.f * aspect } : null
}

// The point of the plane (axis 1: that far along the court; axis 2: that high) under a point of the picture; null where
// the plane is not before the camera there.
export function onPlane(cam: Cam, p: Pt, aspect: number, axis: 1 | 2, at: number): V3 | null {
  const ray = solve(cam.R, cam.D, cam.F, [(p.x - 0.5) / cam.f, (p.y - 0.5) / cam.f / aspect, 1])
  const k = (at - cam.C[axis]) / ray[axis]
  return k > 0 && isFinite(k) ? V.add(cam.C, V.mul(ray, k)) : null
}

// A camera at C looking at `to`. The court's axes are left-handed (X to the camera's right, Y towards it, Z up).
export function lookAt(C: V3, to: V3, f: number): Cam {
  const F = V.norm(V.sub(to, C)), R = V.norm([-F[1], F[0], 0]), d = V.norm(V.cross(R, F))
  return { C, F, R, D: d[2] > 0 ? V.mul(d, -1) : d, f }
}

export const ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

// Follow a clean spike with a short delay. Hold the new heading after the ball disappears.
export function followHit(cam: Cam, flight: (t: number) => V3 | null, sec: number): Cam {
  const k = ease((sec - 0.035) / 0.21)
  if (!k) return cam
  const p = flight(0.21) ?? flight(0.14) ?? flight(0.09)
  if (!p) return cam
  const dir = V.norm(V.sub(p, cam.C))
  return lookAt(cam.C, V.add(cam.C, V.mix(cam.F, dir, k * 0.58)), cam.f * (1 - k * 0.09))
}

// A look round from the eyes: from `look` to the nearer sideline of the other side, right across to the far one, and
// back (k 0 to 1). It is the head that turns, so by angles, and down enough to have the floor in it.
export function camRound(eye: V3, look: V3, f: number, k: number): Cam {
  const way = (p: V3) => Math.atan2(p[0] - eye[0], eye[1] - p[1]), at = V.sub(look, eye), from = way(look), up = Math.atan2(at[2], Math.hypot(at[0], at[1])), down = -0.2
  const [a, b] = [way([0, 5, 0]), way([9, 5, 0])].sort((p, q) => Math.abs(p - from) - Math.abs(q - from))
  const stops: [number, number, number][] = [[0, from, up], [0.2, a, down], [0.68, b, down], [1, from, up]]
  const i = k < stops[1][0] ? 0 : k < stops[2][0] ? 1 : 2, [k0, w0, u0] = stops[i], [k1, w1, u1] = stops[i + 1], e = ease((k - k0) / (k1 - k0))
  const w = w0 + (w1 - w0) * e, u = u0 + (u1 - u0) * e
  return lookAt(eye, V.add(eye, [Math.sin(w) * Math.cos(u), -Math.cos(w) * Math.cos(u), Math.sin(u)]), f)
}

// The flight from the match's camera (k 0) to the eyes (k 1): round the spot by the net where the block is, so that it
// also comes round to an attack that was hit towards the camera.
export function camOnWay(from: Cam, eye: V3, look: V3, f: number, k: number): Cam {
  if (k <= 0) return from
  const round = (p: V3) => ({ a: Math.atan2(p[1] - look[1], p[0] - look[0]), r: Math.hypot(p[0] - look[0], p[1] - look[1]) })
  const a = round(from.C), b = round(eye), left = (1 - k) ** 2.2
  let by = b.a - a.a
  by -= Math.round(by / (2 * Math.PI)) * 2 * Math.PI
  const at = a.a + by * ease(k), r = b.r + (a.r - b.r) * left
  const C: V3 = [look[0] + Math.cos(at) * r, look[1] + Math.sin(at) * r, eye[2] + (from.C[2] - eye[2]) * left + Math.sin(Math.PI * k) * 0.9]
  const ahead = V.add(from.C, V.mul(from.F, V.len(V.sub(from.C, [4.5, 9, 1]))))
  const c = lookAt(C, V.mix(ahead, look, ease(k / 0.8)), Math.exp(Math.log(from.f) + (Math.log(f) - Math.log(from.f)) * k ** 0.8))
  const w = ease(k * 6)
  return w < 1 ? { ...c, R: V.norm(V.mix(from.R, c.R, w)), D: V.norm(V.mix(from.D, c.D, w)), F: V.norm(V.mix(from.F, c.F, w)) } : c
}
