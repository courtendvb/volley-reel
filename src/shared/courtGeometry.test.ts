import { describe, expect, it } from 'vitest'
import { firstServe, nearFromServe, nearSide, DEFAULT_CORNERS } from './courtGeometry'
import type { Play } from './types'

const play = (o: Partial<Play>) => ({ skill: 'A', setNum: 1, side: '*', ...o }) as Play

describe('near team from the first serve', () => {
  it('finds the first serve of set 1', () => {
    const plays = [play({ skill: 'S', setNum: 2, side: 'a' }), play({ skill: 'A' }), play({ skill: 'S', side: 'a' }), play({ skill: 'S', side: '*' })]
    expect(firstServe(plays)).toBe(plays[2])
    expect(firstServe([play({ skill: 'A' })])).toBeNull()
  })
  it('puts the server near when served from the near end, else the other team', () => {
    expect(nearFromServe('a', true)).toBe('a')
    expect(nearFromServe('a', false)).toBe('*')
    expect(nearFromServe('*', false)).toBe('a')
  })
  it('the answer makes that serve near or far as seen', () => {
    const serve = play({ skill: 'S', side: 'a', score: { home: 0, away: 0 } } as Partial<Play>)
    for (const near of [true, false]) {
      const fit = { corners: DEFAULT_CORNERS, nearSet1: nearFromServe(serve.side, near) }
      expect(nearSide(fit, serve) === serve.side).toBe(near)
    }
  })
})
