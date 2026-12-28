import { describe, expect, it } from 'vitest'
import { RATE, serveWindow, suggestServeTiming } from './serveTiming'
import { serveDelay } from './receptionSpots'

const request = { scout: 10, type: 'Q', near: true }

function impacts(...times: number[]) {
  const samples = new Int16Array(RATE * 5)
  for (const time of times) {
    const index = Math.round((time - serveWindow(request.scout)) * RATE)
    for (let i = 0; i < 180; i++) samples[index + i] = Math.round(22000 * Math.sin(i * i * 0.17))
  }
  return samples
}

describe('serve timing suggestions', () => {
  it('uses a short track near the serve when a shared timestamp rules out a later turn', () => {
    const paired = { ...request, near: false, setDelay: 1, receptionTime: 10, scoutIntervals: [0, 0, 0, 0, 0] }
    const motion = [{ time: 10.17, score: 0, brief: 8.8 }, { time: 12.97, score: 0, impact: 9.5 }]
    expect(suggestServeTiming(paired, undefined, motion)?.hit).toBe(10.17)
    expect(suggestServeTiming({ ...paired, mark: { hit: 10.3 } }, undefined, motion)?.hit).toBe(10.3)
  })

  it('uses a supported turn outside the local estimate for a whole-second scout', () => {
    const coarse = { ...request, scoutIntervals: [1, 1, 1, 0, 1], setDelay: 2, receptionTime: 10 }
    const local = { time: 10.1, score: 7.5 }
    const turn = { time: 11.15, score: 0, impact: 5.8 }
    expect(suggestServeTiming(coarse, undefined, [local, turn])?.hit).toBe(10.05)
    const next = { time: 11.2, score: 0, impact: 5.5 }
    expect(suggestServeTiming(coarse, undefined, [local, turn, next])?.hit).toBe(11.175)
  })

  it('prefers a continuous toss and flight over later movement, unless a manual mark is present', () => {
    const motion = [
      { time: 9.7, score: 0, impact: 5.2 },
      { time: 9.8, score: 0, impact: 5.1 },
      { time: 12.1, score: 4, brief: 10 },
    ]
    expect(suggestServeTiming(request, undefined, motion)?.hit).toBe(9.75)
    expect(suggestServeTiming({ ...request, mark: { hit: 11.2 } }, undefined, motion)?.hit).toBe(11.2)
    const ambiguous = [...motion, { time: 12.1, score: 0, impact: 5 }]
    expect(suggestServeTiming(request, undefined, ambiguous)?.hit).toBe(12.1)
  })

  it('accepts a single weak near-side track only without competing timing evidence', () => {
    const separate = { ...request, near: false, scoutIntervals: [2, 2, 2, 2, 2] }
    const motion = [{ time: 12.4, score: 0.8 }]
    expect(suggestServeTiming(separate, undefined, motion)?.hit).toBe(12.4)
    expect(suggestServeTiming(separate, undefined, [...motion, { time: 11, score: 0.6 }])?.source).toBe('scout')
    expect(suggestServeTiming({ ...separate, delay: 1.2 }, undefined, motion)?.hit).toBe(11.2)
    expect(suggestServeTiming(separate, impacts(11.79, 12.46), motion)?.source).toBe('audio')
  })

  it('pairs two transient sounds in flight order and adjusts for the microphone side', () => {
    const hint = suggestServeTiming(request, impacts(11.74, 12.51))
    expect(hint?.source).toBe('audio')
    expect(hint?.hit).toBeCloseTo(11.7, 1)
    expect(hint?.touch).toBeCloseTo(12.42, 1)
  })

  it('uses calibrated scout time and serve type without a useful sound pair', () => {
    expect(suggestServeTiming({ ...request, type: 'M', delay: 1.4 }, impacts(11.74))).toEqual({
      hit: 11.4, touch: 12.42, source: 'scout',
    })
    expect(suggestServeTiming(request, new Int16Array(100))?.source).toBe('scout')
  })

  it('uses a consistent early hit even when it is close to the old default', () => {
    expect(serveDelay([0.4, 0.6], 1.7)).toBe(0.5)
    expect(serveDelay([0.4], 1.7)).toBe(1.7)
  })

  it('uses the early window when S and R share the scout time throughout a match', () => {
    const scoutIntervals = [0, 0, 0, 0, 0, 0.2]
    const hint = suggestServeTiming({ ...request, scoutIntervals, receptionTime: 10 }, impacts(10.44, 11.21, 12.4, 13.17))
    expect(hint?.hit).toBeCloseTo(10.4, 1)
    expect(hint?.touch).toBeCloseTo(11.12, 1)
    expect(suggestServeTiming({ ...request, scoutIntervals: [0] })?.hit).toBe(11.7)
  })

  it('uses a separate late reception as a fallback only with a consistent match history', () => {
    const scoutIntervals = [2.1, 2.4, 2.8, 1.5, 1.6]
    const withReception = { ...request, scoutIntervals, receptionTime: 12.8 }
    expect(suggestServeTiming(withReception)).toEqual({ hit: 12.38, touch: 13.1, source: 'scout' })
    expect(suggestServeTiming({ ...withReception, delay: 1.4 })?.hit).toBe(11.4)
    expect(suggestServeTiming({ ...withReception, mark: { hit: 11.2 } })?.touch).toBe(11.92)
    expect(suggestServeTiming({ ...withReception, scoutIntervals: [0.3, 0.6, 0.5, 0.6, 0.6] })?.hit).toBe(11.7)
  })

  it('preserves either confirmed mark and skips completely marked plays', () => {
    expect(suggestServeTiming({ ...request, mark: { hit: 11.5 } })?.hit).toBe(11.5)
    expect(suggestServeTiming({ ...request, mark: { touch: 12.1 } })?.touch).toBe(12.1)
    expect(suggestServeTiming({ ...request, mark: { hit: 11.5, touch: 12.1 } })).toBeNull()
  })

  it('does not suggest a time beyond the video or before its start', () => {
    expect(suggestServeTiming({ ...request, duration: 11 })).toBeNull()
    expect(suggestServeTiming({ ...request, scout: 0, mark: { touch: 0.1 } })).toBeNull()
    expect(serveWindow(0.25)).toBe(0)
  })
})

describe('serve impact from video', () => {
  it('uses a clear visual flight on silent clips and rejects competing paths', () => {
    const hint = suggestServeTiming(request, undefined, [{ time: 11.2, score: 3 }])
    expect(hint).toEqual({ hit: 11.2, touch: 11.92, source: 'video' })
    expect(suggestServeTiming(request, undefined, [{ time: 11.2, score: 3 }, { time: 12.2, score: 3 }])?.source).toBe('scout')
  })

  it('does not move a manual impact or put a candidate after a manual reception', () => {
    const motion = [{ time: 12.4, score: 5 }]
    expect(suggestServeTiming({ ...request, mark: { hit: 11 } }, undefined, motion)?.hit).toBe(11)
    expect(suggestServeTiming({ ...request, mark: { touch: 12 } }, undefined, motion)?.hit).toBe(11.28)
  })

  it('rejects later movement when a match uses the same time for S and R', () => {
    const hint = suggestServeTiming({ ...request, scoutIntervals: [0, 0, 0, 0, 0] }, undefined, [{ time: 12, score: 4 }])
    expect(hint?.hit).toBe(10.4)
  })

  it('uses the supported far-side contact ahead of the later flight', () => {
    const coarse = { ...request, scoutIntervals: [2, 2, 2, 2, 2], setDelay: 4, receptionTime: 12 }
    const motion = [{ time: 11.8, score: 0, impact: 4.5 }, { time: 11.84, score: 0, impact: 4 }, { time: 12.3, score: 7 }]
    expect(suggestServeTiming(coarse, undefined, motion)?.hit).toBeCloseTo(11.82)
  })

  it('keeps a flight candidate with its own strong contact evidence', () => {
    const coarse = { ...request, scoutIntervals: [2, 2, 2, 2, 2], setDelay: 3, receptionTime: 12 }
    const motion = [{ time: 11.45, score: 0, impact: 6 }, { time: 11.52, score: 0, impact: 5.6 },
      { time: 11.15, score: 0, impact: 5.7 }, { time: 11.08, score: 9.5 }]
    expect(suggestServeTiming(coarse, undefined, motion)?.hit).toBeCloseTo(11.04)
  })
})

describe('match-specific serve timing', () => {
  it('distinguishes early and late shared scout timestamps by the typical time to the set', () => {
    const common = { ...request, scoutIntervals: [0, 0, 0, 0, 0] }
    expect(suggestServeTiming({ ...common, setDelay: 4 })?.hit).toBe(11.5)
    expect(suggestServeTiming({ ...common, setDelay: 2.7 })?.hit).toBe(10.4)
    expect(suggestServeTiming({ ...common, setDelay: 4, delay: 0.8 })?.hit).toBe(10.8)
  })

  it('allows a clear change of direction to move the impact outside a narrow scout window', () => {
    const common = { ...request, scoutIntervals: [0, 0, 0, 0, 0], setDelay: 3 }
    expect(suggestServeTiming(common, undefined, [{ time: 10.15, score: 4.5 }])?.hit).toBe(10.15)
    expect(suggestServeTiming(common, undefined, [{ time: 10.15, score: 2.5 }])?.hit).toBe(10.5)
  })

  it('uses short scout intervals only when the match is consistent', () => {
    const short = { ...request, scoutIntervals: [0.7, 0.8, 0.8, 0.9, 1] }
    expect(suggestServeTiming(short)?.hit).toBe(11.05)
    expect(suggestServeTiming({ ...short, type: 'O' })?.hit).toBe(10.3)
    expect(suggestServeTiming({ ...short, mark: { touch: 12 } })?.hit).toBe(11.28)
  })

  it('accepts a nearby corroborated short track for a near-side serve', () => {
    const short = { ...request, near: false, type: 'M', scoutIntervals: [0.5, 0.7, 0.8, 0.8, 0.9] }
    const motion = [{ time: 10.4, score: 0, impact: 3.3 }, { time: 10.66, score: 2.6, brief: 10.3 },
      { time: 10.63, score: 0, brief: 9.9 }]
    expect(suggestServeTiming(short, undefined, motion)?.hit).toBe(10.66)
  })

  it('keeps a strong contact when a short track occurs later', () => {
    const short = { ...request, near: false, scoutIntervals: [0.5, 0.7, 0.8, 0.8, 0.9] }
    const motion = [{ time: 11.05, score: 0, impact: 8.9 }, { time: 11.45, score: 3.6, brief: 10.9 },
      { time: 11.48, score: 0, brief: 9.9 }]
    expect(suggestServeTiming(short, undefined, motion)?.hit).toBe(11.05)
  })
})
