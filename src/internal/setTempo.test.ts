import { describe, expect, it } from 'vitest'
import type { CourtFit } from '../shared/courtGeometry'
import type { Play } from '../shared/types'
import { FPS, fitPoly, frameOf, loneSets, measure, rallyFrames, readPlays, readRally, tempoLines, tempoRallies, tempoRows, tempoSetters, withUnscouted, type Contact, type TempoRow } from './setTempo'

const court: CourtFit = { corners: [{ x: 0.36, y: 0.4 }, { x: 0.64, y: 0.4 }, { x: 0.2, y: 0.95 }, { x: 0.8, y: 0.95 }], nearSet1: '*' }
const play = (id: number, skill: string, side: '*' | 'a', time: number, rallyId: number, code: string): Play =>
  ({ id, fingerprint: `f${id}`, code, time, side, jersey: id % 20 + 1, skill, effect: '+', setNum: 1, score: { home: 0, away: 0 }, rallyId } as Play)

// A rally as the ball flies it: a parabola from each contact to the next, in metres in the net's plane.
const TRUE: [at: number, x: number, y: number][] = [[0, 3, 2.5], [1.3, -1, 0.6], [2.6, 0.5, 2.3], [3.65, -4, 3.1], [4.1, 1, 0.3]]
function placesOf(from: number, count: number, start: number): Float32Array {
  const f = frameOf(court.corners), out = new Float32Array(count * 9)
  for (let i = 0; i < count; i++) {
    const t = (from + i) / FPS - start, k = TRUE.findIndex((c, j) => t >= c[0] && t < (TRUE[j + 1]?.[0] ?? -1))
    if (k < 0) continue
    const [t0, x0, y0] = TRUE[k], [t1, x1, y1] = TRUE[k + 1], u = (t - t0) / (t1 - t0), d = t1 - t0
    const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + 4.9 * d * d * u * (1 - u)
    out.set([(f.cx + x * f.mm) / 1280, (f.cy - y * f.mm) / 720, 0.9], i * 9)
  }
  return out
}

describe('セットのタイミング', () => {
  it('names the plays of the rallies read so far', () => {
    const plays = [play(1, 'S', '*', 0, 1, '*01SH+'), play(2, 'E', 'a', 1, 1, 'a02EH+'), play(3, 'S', '*', 9, 2, '*01SH+'), play(4, 'E', 'a', 10, 2, 'a02EH+')]
    const rallies = tempoRallies({ plays }, court, 0)
    expect([...readPlays({ plays }, rallies, 1)]).toEqual(['f1', 'f2'])
    expect(readPlays({ plays }, rallies, 0).size).toBe(0)
  })

  it('finds the set and the hit from the flight, though the scout is late', () => {
    const plays = Array.from({ length: 3 }, (_, r) => {
      const s = 10 + r * 30, id = r * 5
      return [play(id, 'S', 'a', s + 0.8, r, 'a01SM+'), play(id + 1, 'R', '*', s + 2, r, '*02RM+'), play(id + 2, 'E', '*', s + 3.5, r, '*03EM+'),
        play(id + 3, 'A', '*', s + 4.6, r, '*04AM#X5~4'), play(id + 4, 'D', 'a', s + 5, r, 'a05DM=')]
    }).flat()
    const rallies = tempoRallies({ plays }, court, 0), f = frameOf(court.corners)
    const found = measure(rallies.map((r, i) => { const { from, count } = rallyFrames(r); return readRally(r, placesOf(from, count, 10 + i * 30), from, f) }), f)
    const rows = tempoRows({ plays }, found)
    expect(rows).toHaveLength(3)
    rows.forEach((r, i) => {
      expect(Math.abs(r.set - (10 + i * 30 + 2.6))).toBeLessThan(0.05)
      expect(Math.abs(r.attack - r.set - 1.05)).toBeLessThan(0.08)
      expect(r).toMatchObject({ combo: 'X5', hit: 'M', side: '*', sure: true })
      expect(r.along).toBeCloseTo(5, 0) // half a metre right of the middle, from the near side
    })
  })

  it('tells how far off the net a far-side set was by its flight, and leaves the near side to the feet', () => {
    const plays = Array.from({ length: 3 }, (_, r) => {
      const s = 10 + r * 30, id = r * 5
      return [play(id, 'S', 'a', s + 0.8, r, 'a01SM+'), play(id + 1, 'R', '*', s + 2, r, '*02RM+'), play(id + 2, 'E', '*', s + 3.5, r, '*03EM+'),
        play(id + 3, 'A', '*', s + 4.6, r, '*04AM#X5~4'), play(id + 4, 'D', 'a', s + 5, r, 'a05DM=')]
    }).flat()
    const rows = (nearSet1: '*' | 'a') => {
      const c = { ...court, nearSet1 }, f = frameOf(c.corners)
      return tempoRows({ plays }, measure(tempoRallies({ plays }, c, 0).map((r, i) => { const { from, count } = rallyFrames(r); return readRally(r, placesOf(from, count, 10 + i * 30), from, f) }), f, c.corners))
    }
    const far = rows('a')
    expect(far).toHaveLength(3)
    // drawn in the net's plane: at the net, give or take what the air does to a flight
    for (const r of far) { expect(r.flight).toBeDefined(); expect(Math.abs(r.flight!.off)).toBeLessThan(2.5) }
    expect(rows('*').every(r => r.flight === undefined)).toBe(true)
  })

  it('finds a set no attack followed too', () => {
    const plays = Array.from({ length: 3 }, (_, r) => {
      const s = 10 + r * 30, id = r * 5
      return [play(id, 'S', 'a', s + 0.8, r, 'a01SM+'), play(id + 1, 'R', '*', s + 2, r, '*02RM+'), play(id + 2, 'E', '*', s + 3.5, r, '*03EM+'),
        ...(r < 2 ? [play(id + 3, 'A', '*', s + 4.6, r, '*04AM#X5~4')] : []), play(id + 4, 'D', 'a', s + 5, r, 'a05DM=')]
    }).flat()
    const f = frameOf(court.corners)
    const found = measure(tempoRallies({ plays }, court, 0).map((r, i) => { const { from, count } = rallyFrames(r); return readRally(r, placesOf(from, count, 10 + i * 30), from, f) }), f)
    const lone = loneSets({ plays }, found)
    expect(tempoRows({ plays }, found)).toHaveLength(2)
    expect(lone.map(r => r.setFp)).toEqual(['f12'])
    expect(Math.abs(lone[0].set - 72.6)).toBeLessThan(0.05)
    expect(lone[0].along).toBeCloseTo(5, 0)
  })

  it('leaves out rallies with no set, and plays outside a rally', () => {
    const plays = [play(0, 'S', '*', 1, 0, 'S'), play(1, 'R', 'a', 2, 0, 'R'), play(2, 'S', '*', 9, 1, 'S'), play(3, 'E', 'a', 10, 1, 'E'), play(4, 'A', 'a', 11, 1, 'aXXAQ'), { ...play(5, 'E', '*', 20, 1, 'E'), rallyId: null }]
    expect(tempoRallies({ plays }, court, 3).map(r => r.contacts.map(c => [c.skill, c.t]))).toEqual([[['S', 12], ['E', 13], ['A', 14]]])
  })

  it('puts in the touches nobody scouted', () => {
    const c = (skill: string, side: '*' | 'a', t: number): Contact => ({ skill, side, t, near: true, hit: '', code: '', at: 0 })
    const s = (l: Contact[]) => withUnscouted(l).map(x => x.skill).join('')
    expect(s([c('S', 'a', 0), c('R', '*', 1), c('E', '*', 2), c('A', '*', 3)])).toBe('SREA')
    expect(s([c('A', 'a', 0), c('B', '*', 0.1), c('E', '*', 2), c('A', '*', 3)])).toBe('ABXEA') // no dig before the set
    expect(s([c('D', 'a', 0), c('E', 'a', 1), c('D', '*', 3)])).toBe('DEYD') // sent over by nobody
  })

  it('fits a parabola', () => {
    const t = [5, 5.1, 5.2, 5.4]
    const p = fitPoly(t, t.map(u => -4.9 * u * u + 3 * u + 1), 2)
    expect(p[0]).toBeCloseTo(-4.9, 5)
    expect(p[1]).toBeCloseTo(3, 4)
    expect(fitPoly(t, t.map(u => 2 * u - 1), 1)[1]).toBeCloseTo(2, 8)
  })

  it('puts those who only now and then set together', () => {
    const rows = [...Array(9).fill(21), 10, 20].map((setter, i) => ({ fp: String(i), setter } as TempoRow))
    expect(tempoSetters(rows).map(s => [s.jersey, s.rows.length])).toEqual([[21, 9], [null, 2]])
    expect(tempoSetters([])).toEqual([])
  })

  it('sums up by kind, the quickest first, and by combination', () => {
    const r = (hit: string, combo: string, s: number): TempoRow => ({ fp: `${combo}${s}`, hit, combo, set: 0, attack: s, along: 6 } as TempoRow)
    const lines = tempoLines([r('M', 'X5', 1), r('M', 'X5', 1.2), r('M', 'X6', 1.1), r('Q', 'X1', 0.5)])
    expect(lines.map(l => [l.kind, l.combo, l.rows.length])).toEqual([['Q', null, 1], ['Q', 'X1', 1], ['M', null, 3], ['M', 'X5', 2], ['M', 'X6', 1]])
    expect(lines[2].mid).toBeCloseTo(1.1)
  })
})
