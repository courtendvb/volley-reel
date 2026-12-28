import { describe, expect, it } from 'vitest'
import { DEFAULT_CORNERS } from '../shared/courtGeometry'
import { serveMotion, WIDTH, HEIGHT } from './serveMotion'
import { suggestServeTiming } from './serveTiming'

describe('serve motion', () => {
  it('recovers a far-side toss outside the recorded origin when the opposite side has a continuous track', async () => {
    const frames = new Uint8Array(WIDTH * HEIGHT * 3 * 40)
    const hit = 20
    for (let i = 0; i < 40; i++) {
      const x = 155 + Math.max(0, i - hit) * 2
      const y = 16 - Math.max(0, hit - i) * 2 - Math.max(0, i - hit)
      for (let row = Math.max(0, y); row < y + 5; row++) {
        for (let col = x; col < x + 5; col++) {
          frames.set([20, 195, 230], ((i * HEIGHT + row) * WIDTH + col) * 3)
        }
      }
    }
    const corners: typeof DEFAULT_CORNERS = [
      { x: 0.25, y: 0.34 }, { x: 0.75, y: 0.34 }, DEFAULT_CORNERS[2], DEFAULT_CORNERS[3],
    ]
    const motion = await serveMotion(frames, 9.5, request, { court: { ...view.court, corners }, start: 0.03, end: 0.25 })
    const hint = suggestServeTiming(request, undefined, motion)
    expect(hint?.source).toBe('video')
    expect(hint?.hit).toBeCloseTo(9.5 + hit / 30, 1)
  })

  const request = { scout: 10, type: 'Q', near: true }
  const view = { court: { corners: DEFAULT_CORNERS, nearSet1: '*' as const }, start: 0.5, end: 0.5 }
  const video = (moving: boolean) => {
    const frames = new Uint8Array(WIDTH * HEIGHT * 3 * 35)
    for (let i = 0; i < 35; i++) {
      const y = moving ? 12 + (i < 17 ? i - 17 : (i - 17) * 4) : 12
      for (let row = Math.max(0, y); row < y + 5; row++) {
        for (let x = 238; x < 243; x++) {
          const j = ((i * HEIGHT + row) * WIDTH + x) * 3
          frames.set([20, 195, 230], j)
        }
      }
    }
    return frames
  }
  it('recognizes a far-side toss that changes direction into a shallow flight', async () => {
    const frames = new Uint8Array(WIDTH * HEIGHT * 3 * 35)
    for (let i = 0; i < 35; i++) {
      const x = 240 + Math.max(0, i - 20) * 2
      const y = 22 - (i < 20 ? (20 - i) * 3 : (i - 20) * 2)
      for (let row = Math.max(0, y); row < y + 5; row++) {
        for (let col = x; col < x + 5; col++) {
          frames.set([20, 195, 230], ((i * HEIGHT + row) * WIDTH + col) * 3)
        }
      }
    }
    const motion = await serveMotion(frames, 9.5, request, { ...view, end: 0.25 })
    expect(motion.some(p => Math.abs(p.time - (9.5 + 20 / 30)) < 0.05 && p.score >= 4)).toBe(true)
  })

  it('suppresses stationary markings and locates a moving ball', async () => {
    expect(await serveMotion(video(false), 9.5, request, view)).toEqual([])
    const motion = await serveMotion(video(true), 9.5, request, view)
    expect(motion.some(p => Math.abs(p.time - 10.1) < 0.15 && p.score >= 2)).toBe(true)
  })

  it('finds a near-side contact before a whole-second scout entry', async () => {
    const frames = new Uint8Array(WIDTH * HEIGHT * 3 * 35)
    const hit = 17
    for (let i = 0; i < 35; i++) {
      const y = 100 - (i < hit ? (hit - i) * 3 : (i - hit) * 5)
      for (let row = y; row < y + 5; row++) {
        for (let col = 238; col < 243; col++) {
          frames.set([20, 195, 230], ((i * HEIGHT + row) * WIDTH + col) * 3)
        }
      }
    }
    const coarse = { ...request, near: false, scoutIntervals: [1, 1, 1, 0, 1], setDelay: 2, receptionTime: 11 }
    const motion = await serveMotion(frames, 9, coarse, view)
    const hint = suggestServeTiming(coarse, undefined, motion)
    expect(hint?.source).toBe('video')
    expect(hint?.hit).toBeCloseTo(9 + hit / 30, 1)
  })

  it('recovers a dim ball from the same frames when the normal mask misses it', async () => {
    const frames = new Uint8Array(WIDTH * HEIGHT * 3 * 40)
    const hit = 18
    for (let i = 0; i < 40; i++) {
      const y = 100 - (i < hit ? (hit - i) * 4 : (i - hit) * 5)
      for (let row = y; row < y + 6; row++) {
        for (let col = 237; col < 243; col++) {
          frames.set([65, 92, 95], ((i * HEIGHT + row) * WIDTH + col) * 3)
        }
      }
    }
    const coarse = { ...request, near: false, scoutIntervals: [1, 1, 1, 1, 1], setDelay: 3, receptionTime: 11 }
    const motion = await serveMotion(frames, 9.5, coarse, view)
    const hint = suggestServeTiming(coarse, undefined, motion)
    expect(hint?.source).toBe('video')
    expect(hint?.hit).toBeCloseTo(9.5 + hit / 30, 1)
  })

  it('recovers a desaturated far-side ball only with a supported change in flight', async () => {
    const frames = new Uint8Array(WIDTH * HEIGHT * 3 * 40)
    const hit = 18
    for (let i = 0; i < 40; i++) {
      const x = 240 + Math.max(0, i - hit) * 2
      const y = 14 - Math.max(0, hit - i) * 2
      for (let row = Math.max(0, y); row < y + 5; row++) {
        for (let col = x; col < x + 5; col++) {
          frames.set([100, 100, 100], ((i * HEIGHT + row) * WIDTH + col) * 3)
        }
      }
    }
    const coarse = { ...request, scoutIntervals: [1, 1, 1, 1, 1], setDelay: 2, receptionTime: 11 }
    const motion = await serveMotion(frames, 9.5, coarse, { ...view, end: 0.25 })
    const hint = suggestServeTiming(coarse, undefined, motion)
    expect(hint?.source).toBe('video')
    expect(hint?.hit).toBeCloseTo(9.5 + hit / 30, 1)
  })
})
