import { describe, expect, it } from 'vitest'
import { backTo, matchesOf, newestFirst, matchAges } from './matchOrder'

describe('newestFirst', () => {
  it('lists the latest date first, a day\'s later match above its earlier one, undated ones last', () => {
    const ms = [
      { id: 'a', date: '2026-09-22' }, { id: 'none', date: null }, { id: 'b1', date: '2026-10-24' },
      { id: 'b2', date: '2026-10-24' }, { id: 'c', date: '2026-10-10' },
    ]
    expect(newestFirst(ms).map(m => m.id)).toEqual(['b2', 'b1', 'c', 'a', 'none'])
    expect(ms[0].id).toBe('a') // the list given is left as it was
  })
})

it('takes the matches the plays come from, newest first, back to the one given', () => {
  const list = matchesOf([{ matchId: 'a' }, { matchId: 'b' }, { matchId: 'c' }, { matchId: 'a' }],
    { a: { date: '2026-09-22' }, b: { date: '2026-10-24' }, c: { date: '2026-10-10' }, unused: { date: '2026-11-01' } })
  expect(list.map(m => m.id)).toEqual(['b', 'c', 'a'])
  expect([...backTo(list, 'c')!]).toEqual(['b', 'c'])
  expect(backTo(list, '')).toBeNull()
  expect(backTo(list, 'gone')).toBeNull()
})

it('counts how many match days newer than its own a match has', () => {
  const matches = { a: { date: '2026-10-01' }, b: { date: '2026-10-05' }, c: { date: '2026-10-05' }, none: { date: null } }
  const rows = ['none', 'a', 'b', 'c', 'b'].map(matchId => ({ matchId }))
  expect(matchAges(rows, matches)).toEqual({ b: 0, c: 0, a: 1, none: 2 })
  expect(matchAges([{ matchId: 'a' }], matches)).toEqual({ a: 0 })
})
