import { describe, expect, it } from 'vitest'
import type { Match } from './types'
import { seasonOfMatch, seasonsFromProjects, seasonYear } from './matchSeason'

const match = (id: string, date: string | null, season?: string) => ({ id, date, ...(season === undefined ? {} : { season }) }) as Match
const seasons = [{ id: 'league' }, { id: 'cup' }]

describe('the season of a match', () => {
  it('counts a year from July', () => {
    expect([seasonYear('2026-07-01'), seasonYear('2027-06-30'), seasonYear(null)]).toEqual([2026, 2026, null])
  })
  it('comes from the projects that list it, when they agree', () => {
    const ms = [match('a', '2026-10-01'), match('b', '2026-11-01'), match('c', '2026-12-01')]
    expect(seasonsFromProjects(ms, [{ matchIds: ['a', 'b'], season: 'league' }, { matchIds: ['b', 'c', 'gone'], season: 'cup' }], seasons)).toEqual({ a: 'league', c: 'cup' })
  })
  it('is not guessed for another year, no date or a deleted season', () => {
    const ms = [match('old', '2025-11-01'), match('new', '2026-11-01'), match('undated', null)]
    expect(seasonsFromProjects(ms, [{ matchIds: ['old', 'new', 'undated'], season: 'league' }], seasons)).toEqual({ new: 'league' })
    expect(seasonsFromProjects([match('undated', null)], [{ matchIds: ['undated'], season: 'league' }], seasons)).toEqual({})
    expect(seasonsFromProjects(ms, [{ matchIds: ['new'], season: 'deleted' }], seasons)).toEqual({})
  })
  it('leaves one already set, or set to none by hand; one whose season was deleted is given another', () => {
    const ms = [match('set', '2026-10-01', 'cup'), match('none', '2026-10-01', ''), match('lost', '2026-10-01', 'deleted')]
    expect(seasonsFromProjects(ms, [{ matchIds: ['set', 'none', 'lost'], season: 'league' }], seasons)).toEqual({ lost: 'league' })
    expect([seasonOfMatch(ms[0], seasons)?.id, seasonOfMatch(ms[1], seasons), seasonOfMatch(ms[2], seasons)]).toEqual(['cup', undefined, undefined])
  })
})
