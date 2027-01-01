import { describe, expect, it } from 'vitest'
import { courtCamera, type CourtFit, type Pt } from '../shared/courtGeometry'
import { camOnWay, camRound, followHit, lookAt, matchCam, onPlane, shown, turned, V, type V3 } from './eyeCam'
import { ballAtHit, ballSpin, BLOCK_Y, blockersOf, clear, eyeFrame, eyeFrames, eyeScene, flightSeen, handPairs, hitDepth, LEAD, speedTo, topspin, vivid, type Figure, type ShotInput } from './eyeShot'

it('turns the panels continuously through the hit and block, stopping at reception', () => {
  const dig = { touch: 0.08, sec: 0.45 }
  expect(ballSpin(0)).toBe(0)
  expect(ballSpin(0.04)).toBeCloseTo(1.6)
  for (const t of [0, dig.touch, dig.sec]) {
    expect(Math.abs(ballSpin(t + 1e-6, dig) - ballSpin(t - 1e-6, dig))).toBeLessThan(0.0001)
  }
  expect(ballSpin(0, dig) - ballSpin(-0.1, dig)).toBeCloseTo(0.7)
  expect(ballSpin(dig.touch, dig) - ballSpin(0, dig)).toBeCloseTo(3.2)
  expect(ballSpin(0.6, dig)).toBe(0)
  expect(ballSpin(0, { ...dig, touch: 0 })).toBeCloseTo(-0.45 * 19)
})

it('turns the ball over the way it flies, as topspin does', () => {
  for (const to of [[0, -8, -2], [3, -6, -1], [-4, 5, 0]] as V3[]) {
    const w = topspin([4, 10, 3], V.add([4, 10, 3], to)), top: V3 = [w[1], -w[0], 0] // how the top of it moves: the axis x up
    expect(V.len(w)).toBeCloseTo(1)
    expect(V.dot(top, V.norm([to[0], to[1], 0]))).toBeCloseTo(1)
  }
  expect(V.len(topspin([4, 10, 3], [4, 10, 1]))).toBe(1)
})

it('follows the outgoing ball without snapping back when the flight ends', () => {
  const cam = lookAt([4, 10, 3], [4, 9, 3], 0.5)
  const flight = (t: number): V3 | null => t < 0.25 ? [6, 5, 2] : null
  expect(followHit(cam, flight, 0)).toBe(cam)
  expect(followHit(cam, () => null, 0.3)).toBe(cam)
  const end = followHit(cam, flight, 0.248)
  expect(end.F[0]).toBeGreaterThan(0)
  expect(end.F[2]).toBeLessThan(0)
  expect(followHit(cam, flight, 0.5)).toEqual(end)
})

const corners: CourtFit['corners'] = [{ x: 0.31719, y: 0.34444 }, { x: 0.68958, y: 0.34815 }, { x: 0.21946, y: 0.91630 }, { x: 0.79231, y: 0.92273 }]
const A = 16 / 9, px = (x: number, y: number): Pt => ({ x: x / 1280, y: y / 720 })
// The same people in every frame round the hit, moving a little; the shirt blue first, as the detector has it.
const around = (people: { box: [number, number, number, number]; shirt: string }[]) => ({
  hit: 5, step: 0.1, frames: Array.from({ length: 9 }, (_, f) => people.map(p => ({ box: (f === 5 ? p.box : p.box.map((v, i) => (i % 2 ? v : v + (f - 5) * 0.001))) as [number, number, number, number], color: [5, 3, 1].map(i => parseInt(p.shirt.slice(i, i + 2), 16)) }))),
})
const like = (a: string, b: string) => { for (const i of [1, 3, 5]) expect(Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))).toBeLessThan(16) }
const close = (a: V3, b: V3, by = 0.02) => a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(by))
// One real attack from the camera's side, its hands and ball marked by eye (the ball 1.1 m off the net).
const shot: ShotInput = {
  corners, aspect: A, near: true, net: 2.43, depth: 1.1, touched: false, people: [], end: { x: 0.49, y: 0.11, z: 0.7 },
  hands: [px(452, 226), px(407.6, 229), px(473.6, 227), px(428.4, 230)], ball: px(380, 226),
}

describe('the camera of the match', () => {
  it('shows every point where the court camera does', () => {
    const cam = matchCam(corners, A, true)!, old = courtCamera(corners.map(c => ({ x: c.x * 1280, y: c.y * 720 })) as [Pt, Pt, Pt, Pt], 1280, 720)!
    for (const [x, y, z] of [[0, 0, 0], [9, 18, 0], [4, 9, 2.43], [1, 8.7, 3]]) {
      const p = shown(cam, [x, y, z], A)!, q = old(x / 9, y / 18, z)
      expect(p.x * 1280).toBeCloseTo(q.x, 3)
      expect(p.y * 720).toBeCloseTo(q.y, 3)
    }
  })
  it('goes from the picture back to the same place, from either side', () => {
    for (const near of [true, false]) {
      const cam = matchCam(corners, A, near)!, p: V3 = [1.3, 8.75, 2.9]
      close(onPlane(cam, shown(cam, p, A)!, A, 1, 8.75)!, p, 1e-6)
      close(onPlane(cam, shown(cam, [2, 14, 0], A)!, A, 2, 0)!, [2, 14, 0], 1e-6)
    }
  })
  it('sees one place alike however the court is turned', () => {
    const p: V3 = [1.3, 7, 2.2], a = shown(matchCam(corners, A, true)!, p, A)!, b = shown(matchCam(corners, A, false)!, turned(p), A)!
    expect(a.x).toBeCloseTo(b.x, 9)
    expect(a.y).toBeCloseTo(b.y, 9)
  })
  it('comes from where the match was filmed to the eyes, without a jump on the way', () => {
    for (const near of [true, false]) {
      const cam = matchCam(corners, A, near)!, eye: V3 = [0.1, 10.7, 2.77], look: V3 = [1.34, 8.72, 3.03]
      close(camOnWay(cam, eye, look, 0.46, 0).C, cam.C, 1e-9)
      const end = camOnWay(cam, eye, look, 0.46, 1)
      close(end.C, eye, 1e-6)
      expect(V.dot(end.F, V.norm(V.sub(look, eye)))).toBeCloseTo(1, 6)
      let last = cam
      for (let k = 0.01; k <= 1.0001; k += 0.01) {
        const c = camOnWay(cam, eye, look, 0.46, Math.min(1, k))
        expect(V.dot(c.F, last.F)).toBeGreaterThan(0.95)
        expect(c.D[2]).toBeLessThan(0.01) // never upside down
        last = c
      }
    }
  })
})

describe('the scene', () => {
  it('puts the hands where they were measured, two to a blocker whatever the order of the clicks', () => {
    const s = eyeScene(shot)!
    expect(s.blockers).toHaveLength(2)
    close(s.blockers[0].hands[0], [0.844, BLOCK_Y, 2.867])
    close(s.blockers[0].hands[1], [1.162, BLOCK_Y, 2.853])
    close(s.blockers[1].hands[0], [1.525, BLOCK_Y, 2.918])
    close(s.ball, [0.561, 10.1, 3.295])
    expect(s.gap!.x0).toBeCloseTo(1.217, 1)
    expect(s.gap!.x1).toBeCloseTo(1.47, 1)
  })
  it('leans a blocker towards the head marked, the hands staying where they were measured', () => {
    const s = eyeScene(shot)!, b = s.blockers[1], pair = b.pair, head = b.figure.head
    const lean = (by: number) => eyeScene({ ...shot, heads: [0, 1].map(i => (i === pair ? shown(s.cam, [head[0] + by, head[1], head[2] + 0.03], A) : null)) })!
    for (const by of [-0.35, 0.35]) {
      const t = lean(by), l = t.blockers[1]
      expect(l.pair).toBe(pair)
      close(l.figure.head, [head[0] + by, head[1], head[2] + 0.03], 0.03)
      l.hands.forEach((h, i) => close(h, b.hands[i], 1e-9))
      close(t.blockers[0].figure.head, s.blockers[0].figure.head, 1e-9)
      expect(t.gap).toEqual(s.gap)
    }
  })
  it('hits with the right hand unless told', () => {
    const right = eyeScene(shot)!, left = eyeScene({ ...shot, hand: -1 })!
    expect([right.hand, left.hand]).toEqual([1, -1])
    expect(right.eye[0]).toBeLessThan(right.ball[0]) // the ball over the shoulder of the hitting hand
    expect(left.eye[0]).toBeGreaterThan(left.ball[0])
  })
  it('shows no way through a closed block or one blocker', () => {
    expect(eyeScene({ ...shot, hands: [px(407, 229), px(428, 230), px(436, 226), px(458, 227)] })!.gap).toBeNull()
    expect(eyeScene({ ...shot, hands: shot.hands.slice(0, 2) })!.gap).toBeNull()
  })
  it('looks round the whole of the other court and comes back to the block', () => {
    for (const x of [0.3, 4.5, 8.8]) {
      const eye: V3 = [x, 10.4, 2.7], look: V3 = [x + (x > 4.5 ? -0.8 : 0.8), 8.72, 3], f = 0.46
      const start = camRound(eye, look, f, 0), end = camRound(eye, look, f, 1), to = V.norm(V.sub(look, eye))
      close(start.F, to, 1e-6); close(end.F, to, 1e-6)
      const seen = (p: V3) => Array.from({ length: 55 }, (_, i) => shown(camRound(eye, look, f, i / 54), p, A)).some(q => q && q.x > 0.02 && q.x < 0.98 && q.y > 0 && q.y < 1)
      for (const p of [[0, 0, 0], [9, 0, 0], [0, 6, 0], [9, 6, 0], [4.5, 3, 0]] as V3[]) expect(seen(p)).toBe(true)
    }
  })
  it('mirrors an attack hit towards the camera', () => {
    const near = matchCam(corners, A, true)!, at = (p: V3) => shown(near, turned(p), A)!
    const s = eyeScene({ ...shot, near: false, hands: [at([0.9, 8.75, 2.9]), at([1.2, 8.75, 2.9])], ball: at([0.5, 10.1, 3.3]) })!
    close(s.blockers[0].hands[0], [0.9, 8.75, 2.9])
    close(s.ball, [0.5, 10.1, 3.3])
  })
  it('tells the people in the frame apart: the hitter, a blocker, and those on the floor', () => {
    const cam = matchCam(corners, A, true)!
    const person = (x: number, y: number, foot: number, top: number, shirt: string) => {
      const a = shown(cam, [x - 0.3, y, top], A)!, b = shown(cam, [x + 0.3, y, foot], A)!
      return { box: [a.x, a.y, b.x, b.y] as [number, number, number, number], shirt, shorts: '#222222' }
    }
    const people = [person(1, 8.42, 0.6, 2.9, '#ee8800'), person(1, 3, 0, 1.4, '#ee8811'), person(0.45, 10.6, 1.05, 3.2, '#eeeeee'), person(6, 12, 0, 1.7, '#eeeeef'), person(-0.9, 9, 0, 1.8, '#ff0000')], s = eyeScene({ ...shot, people, around: around(people) })!
    like(s.blockers[0].figure.shirt, '#f59511')
    expect(s.far.length).toBe(1); like(s.far[0].shirt, '#f59511')
    expect(s.mates.length).toBe(1); like(s.mates[0].shirt, '#f5f5f5')
    like(s.shirt, '#f5f5f5')
    expect(s.hand).toBe(1)
  })
  it('has those who defend ready to dig, however tall they look, and the hitter\'s own as they stand', () => {
    const cam = matchCam(corners, A, true)!
    const person = (x: number, y: number, top: number, shirt: string) => {
      const a = shown(cam, [x - 0.3, y, top], A)!, b = shown(cam, [x + 0.3, y, 0], A)!
      return { box: [a.x, a.y, b.x, b.y] as [number, number, number, number], shirt, shorts: '#222222' }
    }
    const people = [person(3, 3, 1.85, '#ee8811'), person(6, 12, 1.85, '#eeeeef')], s = eyeScene({ ...shot, people, around: around(people) })!
    const [f] = s.far, [m] = s.mates, ahead = (o: Figure, p: V3) => V.dot(V.sub(p, o.hip), o.front!), apart = (a: V3, b: V3) => V.len(V.sub(a, b))
    expect(f.head[2]).toBeLessThan(1.5); expect(m.head[2]).toBeGreaterThan(1.6)
    expect(apart(f.feet[0], f.feet[1])).toBeGreaterThan(0.7)
    expect(ahead(f, f.neck)).toBeGreaterThan(0.25)
    for (const h of f.hands) { expect(ahead(f, h)).toBeGreaterThan(0.5); expect(h[2]).toBeLessThan(0.85) }
    expect(apart(f.hands[0], f.hands[1])).toBeLessThan(0.4)
  })
  it('dresses those at the net as those of their team standing clear, not as who is in front of them', () => {
    const cam = matchCam(corners, A, true)!
    const person = (x: number, y: number, foot: number, top: number, shirt: string) => {
      const a = shown(cam, [x - 0.3, y, top], A)!, b = shown(cam, [x + 0.3, y, foot], A)!
      return { box: [a.x, a.y, b.x, b.y] as [number, number, number, number], shirt, shorts: '#222222' }
    }
    // The hitter found under the blockers' hands, and a blocker under the ball.
    const people = [person(1, 8.42, 0.6, 2.9, '#ee0000'), person(0.45, 10.6, 1.05, 3.2, '#0000ee'), person(2, 3, 0, 1.6, '#0000ee'), person(5, 4, 0, 1.6, '#0000ee'), person(6, 12, 0, 1.7, '#ee0000'), person(4, 14, 0, 1.7, '#ee0000')], s = eyeScene({ ...shot, people, around: around(people) })!
    for (const b of s.blockers) like(b.figure.shirt, '#0000f5')
    like(s.shirt, '#f50000')
  })
  it('gives a dull shirt its colour back, and leaves white, grey and black', () => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(vivid('#a07850').slice(i, i + 2), 16))
    expect((r - b) / r).toBeGreaterThan(0.7)
    expect(g).toBeGreaterThan(b)
    expect(['#eeeeee', '#8c9096', '#141416', '#000000'].map(vivid)).toEqual(['#eeeeee', '#8c9096', '#141416', '#000000'])
  })
  it('finds the ball in the frame of the hit, or just beside when a hand hides it', () => {
    const at = (x: number, sure = 0.9) => [{ x, y: 0.3, sure }], near = { x: 0.3, y: 0.3 }
    expect(ballAtHit([{ sec: -1 / 29.97, at: at(0.31) }, { sec: 0, at: [...at(0.33, 0.5), ...at(0.32)] }], near)!.x).toBe(0.32)
    expect(ballAtHit([{ sec: -1 / 29.97, at: at(0.31) }, { sec: 0, at: at(0.9) }, { sec: 1 / 29.97, at: at(0.35) }], near)!.x).toBe(0.31)
    expect(ballAtHit([{ sec: 0, at: at(0.3, 0.1) }], near)).toBeNull()
  })
  it('names the blockers from the front row, their left at the hitter\'s right', () => {
    expect(blockersOf([10, 11, 6], [1, 1.8])).toEqual([6, 11])
    expect(blockersOf([10, 11, 6], [7, 7.9])).toEqual([11, 10])
    expect(blockersOf([10, 11, 6], [3.2, 4.2], [[1, 6.5, 0], [5, 2, 0]])).toEqual([11, 10]) // the third waits on the left
    expect(blockersOf([10, 11, 6], [3.2, 4.2], [[7.5, 6.5, 0], [1, 2, 0]])).toEqual([6, 11])
    expect([blockersOf([10, 11, 6], [4.4]), blockersOf([10, 11, 6], [3, 4, 5]), blockersOf(null, [4])]).toEqual([[11], [6, 11, 10], []])
  })
  it('blocks with straight arms, whatever the hands and the head', () => {
    const bend = (f: Figure) => f.hands.map((h, i) => { // how far the elbow is off the line from shoulder to wrist
      const s = V.add(f.neck, V.add(V.mul(f.wide!, (i ? 1 : -1) * 0.18), [0, 0, -0.05])), d = V.len(V.sub(h, s)), long = f.arm![i]
      expect(long).toBeGreaterThan(0.59); expect(long).toBeLessThan(0.74)
      expect(d).toBeLessThan(long + 0.01)
      return Math.sqrt(Math.max(0, long ** 2 - d ** 2)) / 2
    })
    const [a, b, c, d] = shot.hands, uneven = { ...shot, hands: [a, { x: b.x, y: b.y + 0.02 }, { x: c.x, y: c.y + 0.015 }, { x: d.x + 0.02, y: d.y }] }
    for (const o of [shot, uneven]) {
      const s = eyeScene(o)!
      for (const t of s.blockers) for (const k of bend(t.figure)) expect(k).toBeLessThan(0.035)
      for (const [x, z] of [[-0.35, -0.1], [0.35, -0.1], [0, 0.25], [0.1, 0.1]]) {
        const heads = [0, 1].map(i => { const h = s.blockers.find(t => t.pair === i)!.figure.head; return shown(s.cam, [h[0] + x, h[1], h[2] + z], A) })
        for (const t of eyeScene({ ...o, heads })!.blockers) for (const k of bend(t.figure)) expect(k).toBeLessThan(0.035)
      }
    }
  })
})

describe('the ball', () => {
  const from: V3 = [0.56, 10.1, 3.3]
  it('clears the net and comes down where it should', () => {
    for (const end of [[4, 2, 0.6], [1, 7.6, 0.12], [8.5, 0.5, 0.12]] as V3[]) {
      const v = speedTo(from, end, 2.43), over = (9 - 10.1) / v[1], T = (end[1] - from[1]) / v[1]
      expect(from[2] + v[2] * over - 4.905 * over ** 2).toBeGreaterThan(2.5)
      close([from[0] + v[0] * T, end[1], from[2] + v[2] * T - 4.905 * T * T], end, 1e-6)
    }
  })
  it('is drawn through the places seen, not through what else looked like a ball', () => {
    const cam = matchCam(corners, A, true)!, v: V3 = [11, -21, -5], P = (s: number): V3 => [from[0] + v[0] * s, from[1] + v[1] * s, from[2] + v[2] * s - 4.905 * s * s]
    const path = [2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ sec: n / 30, at: [px(900, 100), shown(cam, P(n / 30), A)!] }))
    const got = flightSeen(cam, A, from, speedTo(from, [4.6, 2, 0.6], 2.43), path)!
    const a = shown(cam, [from[0] + got[0] * 0.2, from[1] + got[1] * 0.2, from[2] + got[2] * 0.2 - 4.905 * 0.04], A)!, b = shown(cam, P(0.2), A)!
    expect(Math.hypot(a.x - b.x, a.y - b.y) * 1280).toBeLessThan(3)
    expect(flightSeen(cam, A, from, v, path.slice(0, 3))).toBeNull()
  })
  it('goes by a hand the scout saw no touch of, and stops at one with a touch', () => {
    const v = clear([10, -20, -4], from, [[1.235, BLOCK_Y, 3]]), T = 1.35 / 20
    expect(Math.abs(from[0] + v[0] * T - 1.235)).toBeGreaterThan(0.155)
    const s = eyeScene({ ...shot, touched: true })!
    expect(s.flight(0.02)).not.toBeNull()
    expect(s.flight(0.3)).toBeNull()
  })
})

describe('the video', () => {
  it('stops at the hit and takes the match up again just before it', () => {
    for (const near of [true, false]) {
      const n = eyeFrames(near), all = Array.from({ length: n }, (_, i) => eyeFrame(i, near, 30))
      expect(all[LEAD]).toEqual({ kind: 'real', at: 0 })
      const back = all.slice(LEAD + 1).find(f => f.kind === 'real')!
      expect(back).toEqual({ kind: 'real', at: -10 / 30 })
      expect(all.filter(f => f.kind === 'fly').at(-1)).toEqual({ kind: 'fly', k: 1 })
      expect(all.at(-1)!.kind).toBe('real')
    }
  })
  it('knows a quick, a pin and a back-row attack apart, and pairs hands', () => {
    expect([hitDepth('Q', 3), hitDepth('H', 4), hitDepth('H', 6), hitDepth('H', 8), hitDepth('H', 9)]).toEqual([0.75, 1.1, 2.2, 2.2, 2.2])
    expect(handPairs([{ x: 0.5, y: 0 }, { x: 0.1, y: 0 }, { x: 0.4, y: 0 }, { x: 0.2, y: 0 }])).toEqual([[1, 3], [2, 0]])
  })
})
