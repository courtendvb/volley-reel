import { describe, expect, it } from 'vitest'
import { matchResult, sameResult, setOver, setsText } from './matchResult'
import { parseDVW } from './dvw'
import type { MatchInfo } from './types'

const info = (scores: string[]): MatchInfo => ({
  time: null, sets: scores.map(score => ({ partials: [], score, minutes: 0 })),
  staff: [{ coach: '', assistant: '' }, { coach: '', assistant: '' }], setsWon: [0, 0],
  more: { referees: '', spectators: '', receipts: '', city: '', hall: '' },
})

describe('setOver', () => {
  it('needs 25 with two clear, 15 in the fifth', () => {
    expect(setOver([25, 23], 0)).toBe(true)
    expect(setOver([25, 24], 0)).toBe(false)
    expect(setOver([26, 28], 2)).toBe(true)
    expect(setOver([15, 13], 4)).toBe(true)
    expect(setOver([15, 13], 3)).toBe(false)
  })
})

describe('matchResult', () => {
  it('takes the header when every set there has a score', () => {
    const r = matchResult({ info: info(['25-18', '25-20', '25-21']), setScores: [[25, 18], [10, 4]] })
    expect(r).toEqual({ sets: [[25, 18], [25, 20], [25, 21]], won: [3, 0] })
    expect(setsText(r!)).toBe('25-18,25-20,25-21')
  })

  it('falls back to the point lines, counting finished sets only', () => {
    expect(matchResult({ info: info([]), setScores: [[23, 25], [25, 22], [12, 9]] }))
      .toEqual({ sets: [[23, 25], [25, 22], [12, 9]], won: [1, 1] })
  })

  it('drops trailing sets without a point and gives null when nothing is scored', () => {
    expect(matchResult({ setScores: [[25, 20], [0, 0]] })).toEqual({ sets: [[25, 20]], won: [1, 0] })
    expect(matchResult({ setScores: [] })).toBeNull()
    expect(matchResult({})).toBeNull()
  })

  it('compares results', () => {
    expect(sameResult({ sets: [[25, 20]], won: [1, 0] }, { sets: [[25, 20]], won: [1, 0] })).toBe(true)
    expect(sameResult(undefined, null)).toBe(true)
    expect(sameResult({ sets: [[25, 20]], won: [1, 0] }, null)).toBe(false)
  })
})

describe('dvw setScores', () => {
  it('keeps each set\'s last point score', () => {
    const line = (code: string, time: number) => `${code};;;;;;;;;;;;${time};1;1;1;0;;;`
    const text = ['[3SCOUT]',
      line('*p01:00', 10), line('ap01:01', 20), line('*p25:23', 30), line('**1set', 31),
      line('ap00:01', 40), line('ap03:05', 50)].join('\n')
    expect(parseDVW(text).setScores).toEqual([[25, 23], [3, 5]])
  })
})
