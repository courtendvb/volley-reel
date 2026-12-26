import { describe, expect, it } from 'vitest'
import { nearSide, type CourtFit } from './courtGeometry'
import { ballPaths, serveFeatures, servesToRead, settled, sidesFromServes, SERVES_READ, type CourtSides, type Seen } from './serveSide'
import clips from './serveSide.fixture.json'
import { serveLean } from './serveSideModel'
import type { Side } from './types'

// Where the ball was seen round two real serves (the places only).
const near = clips.near as Seen[][], far = clips.far as Seen[][]

const plays = (sets: number, each = 24) => Array.from({ length: sets }, (_, s) => Array.from({ length: each }, (_, n) => (
  { skill: 'S' as const, setNum: s + 1, score: { home: n >> 1, away: n - (n >> 1) }, side: (n % 3 ? '*' : 'a') as Side, time: s * 1000 + n * 30 }))).flat()
const reads = (truth: CourtSides, sets: number, wrong: (n: number) => boolean = () => false, lean = 2) =>
  servesToRead(plays(sets)).flat().map((play, n) => ({ play, lean: (nearSide(truth as CourtFit, play) === play.side) !== wrong(n) ? lean : -lean }))

// A best of three at one set each: the home team takes sets 1 and 3, the visitors set 2.
const school = [1, 2, 3].flatMap(setNum => Array.from({ length: 40 }, (_, n) => {
  const win = Math.ceil(n * 0.6), lose = n - win
  return { skill: 'S' as const, setNum, score: setNum === 2 ? { home: lose, away: win } : { home: win, away: lose }, side: (n % 3 ? '*' : 'a') as Side, time: setNum * 1000 + n * 30 }
}))

describe('ballPaths', () => {
  it('follows the ball through stray places', () => {
    const longest = ballPaths(near).sort((a, b) => b.length - a.length)[0]
    expect(longest.length).toBeGreaterThan(30)
  })
  it('has nothing where nothing is seen', () => expect(ballPaths(Array.from({ length: 50 }, () => []))).toEqual([]))
})

describe('serveLean', () => {
  it('tells the near end from the far one', () => {
    expect(serveLean(serveFeatures(ballPaths(near)))).toBeGreaterThan(0.5)
    expect(serveLean(serveFeatures(ballPaths(far)))).toBeLessThan(-0.5)
  })
})

describe('servesToRead', () => {
  it('takes the first of each set, and in set 5 again from 8 points', () => {
    const got = servesToRead(plays(5)).flat()
    expect(got.length).toBe(6 * SERVES_READ)
    expect(got.filter(p => p.setNum === 5 && Math.max(p.score.home, p.score.away) >= 8)).toHaveLength(SERVES_READ)
    expect(servesToRead(plays(3, 4)).flat()).toHaveLength(12)
    expect(servesToRead(plays(3))[0].map(p => p.setNum)).toEqual([1, 2, 3])
  })
})

describe('servesToRead in a best of three', () => {
  const late = (plays: typeof school) => servesToRead(plays).flat().filter(p => p.setNum === 3 && Math.max(p.score.home, p.score.away) >= 13).length
  it('reads set 3 again from 13 points where it decides the match', () => {
    expect(late(school)).toBe(SERVES_READ)
    expect(late(school.map(p => (p.setNum === 2 ? { ...p, score: { home: p.score.away, away: p.score.home } } : p)))).toBe(0) // 2-0 already
    expect(late([...school, { ...school[0], setNum: 4 }])).toBe(0) // a best of five
  })
})

describe('sidesFromServes', () => {
  it('finds the team near in set 1', () => {
    for (const nearSet1 of ['*', 'a'] as const) expect(sidesFromServes(reads({ nearSet1 }, 3))).toEqual({ nearSet1 })
  })
  it('stands some serves read wrong', () => {
    expect(sidesFromServes(reads({ nearSet1: 'a' }, 4, n => n % 5 === 0))).toEqual({ nearSet1: 'a' })
  })
  it('finds a change rule other than the usual', () => {
    const rules: CourtSides[] = [{ nearSet1: '*', changeRule: 'after-set2' }, { nearSet1: 'a', set5Start: 'same-as-set1' }, { nearSet1: '*', noSet5Change: true }, { nearSet1: 'a', changeRule: 'never' }]
    for (const r of rules) {
      const got = sidesFromServes(reads(r, 5))!
      for (const p of plays(5)) expect(nearSide(got as CourtFit, p)).toBe(nearSide(r as CourtFit, p))
    }
  })
  it('finds the change at 13 in set 3 of a best of three, and only where there is one', () => {
    const rules: CourtSides[] = [{ nearSet1: 'a' }, { nearSet1: 'a', set3Change: 'same-as-set1' }, { nearSet1: '*', set3Change: 'same-as-set2' }]
    for (const r of rules) {
      const seen = servesToRead(school).flat().map(play => ({ play, lean: nearSide(r as CourtFit, play) === play.side ? 2 : -2 }))
      expect(sidesFromServes(seen)).toEqual(r)
    }
  })
  it('leaves it open when the serves do not settle it', () => {
    expect(sidesFromServes([])).toBeNull()
    expect(sidesFromServes(reads({ nearSet1: 'a' }, 3, n => n % 2 === 0))).toBeNull()
    expect(sidesFromServes(reads({ nearSet1: 'a' }, 3, undefined, 0))).toBeNull()
  })
})

describe('settled', () => {
  it('is reached once every set speaks clearly', () => {
    const all = reads({ nearSet1: 'a' }, 3)
    expect(settled(all.slice(0, 3))).toBe(false)
    expect(settled(all.slice(0, 6))).toBe(true)
    expect(settled(all.map(r => (r.play.setNum === 2 ? { ...r, lean: 0 } : r)))).toBe(false)
  })
})
