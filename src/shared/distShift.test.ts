import { describe, expect, it } from 'vitest'
import { chiP, chiSquare, conditionShift, distShift, repeatOf } from './distShift'

const K = ['OH4', 'MB', 'OPP', 'BIC'] as const
const base = { OH4: 35, MB: 25, OPP: 25, BIC: 15 }
const w10 = { OH4: 36, MB: 24, OPP: 26, BIC: 14 }
const w11 = { OH4: 52, MB: 14, OPP: 24, BIC: 10 }

describe('distShift', () => {
  it('measures a nearly fixed distribution', () => {
    const s = distShift(K, w10, base, { n: 84 })!
    expect(Math.round(s.tvd! * 100)).toBe(2)
    expect(s.repeat).toBe('high')
    expect(s.hhi).toBeCloseTo(0.2744, 4) // the brief's "≈ 0.34" does not follow from these shares
    expect(s.focus).toBe('normal')
    expect(s.small).toBe(false)
  })
  it('measures a changed one and lists the biggest moves', () => {
    const s = distShift(K, w11, base, { n: 92 })!
    expect(s.tvd).toBeCloseTo(0.17, 10)
    expect(s.repeat).toBe('low')
    expect(s.hhi).toBeCloseTo(0.3576, 4)
    expect(s.focus).toBe('concentrated')
    expect(s.deltas.map(d => [d.key, Math.round(d.delta * 100)])).toEqual([['OH4', 17], ['MB', -11]])
    expect(s.top1.key).toBe('OH4')
  })
  it('flags a concentrated target with the thresholds given', () => {
    expect(distShift(K, { OH4: 60, MB: 20, OPP: 10, BIC: 10 }, base)!.focus).toBe('concentrated')
    expect(distShift(K, w11, base, { thresholds: { concentratedMin: 0.4 } })!.focus).toBe('normal')
    expect(distShift(K, { OH4: 25, MB: 25, OPP: 25, BIC: 25 }, base)!.focus).toBe('normal')
    expect(distShift(K, { OH4: 20, MB: 20, OPP: 20, BIC: 20, }, base)!.focus).toBe('normal')
  })
  it('gives null with no data, and a reference badge for a small n', () => {
    expect(distShift(K, { OH4: 0, MB: 0, OPP: 0, BIC: 0 }, base)).toBeNull()
    expect(distShift(K, { OH4: 5, MB: 3, OPP: 2, BIC: 1 }, base)!.small).toBe(true)
    expect(distShift(K, w10, base, { n: 14 })!.small).toBe(true)
  })
  it('has no TVD without a baseline', () => {
    const s = distShift(K, w10, null)!
    expect(s.tvd).toBeNull(); expect(s.repeat).toBeNull(); expect(s.deltas).toEqual([])
  })
  it('labels by the rounded percent', () => {
    expect([0.05, 0.054, 0.056, 0.12, 0.124, 0.126].map(v => repeatOf(v))).toEqual(['high', 'high', 'mid', 'mid', 'mid', 'low'])
  })
  it('compares one condition with another', () => {
    const rows = [...Array(6).fill('OH4'), ...Array(4).fill('MB'), ...Array(2).fill('OH4'), ...Array(8).fill('MB')].map((choice, i) => ({ choice, good: i < 10 }))
    const s = conditionShift(K, rows, r => r.good, r => !r.good)!
    expect(s.tvd).toBeCloseTo(0.4, 10) // 60/40 against 20/80
  })
})

describe('chi-square', () => {
  it('knows the textbook tail probabilities', () => {
    expect(chiP(3.841, 1)).toBeCloseTo(0.05, 3)
    expect(chiP(5.991, 2)).toBeCloseTo(0.05, 3)
    expect(chiP(9.488, 4)).toBeCloseTo(0.05, 3)
    expect(chiP(13.277, 4)).toBeCloseTo(0.01, 3)
    expect(chiP(0, 3)).toBe(1); expect(chiP(5, 0)).toBe(1)
  })
  it('measures a split against a whole', () => {
    const k = ['a', 'b'] as const
    const r = chiSquare(k, { a: 60, b: 40 }, { a: 50, b: 50 })
    expect(r.df).toBe(1); expect(r.x).toBeCloseTo(4, 10)
    expect(chiSquare(k, { a: 0, b: 0 }, { a: 1, b: 1 })).toEqual({ x: 0, df: 0 })
  })
})
