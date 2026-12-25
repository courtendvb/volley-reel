import { describe, expect, it } from 'vitest'
import type { Match } from './types'
import { mainSeason, seasonFor, seasonName, seasonOfMatch, seasonsFromProjects, seasonYear } from './matchSeason'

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
  it('follows the projects when the app gave it', () => {
    const auto = { ...match('a', '2026-10-01', 'league'), seasonAuto: true } as Match
    expect(seasonsFromProjects([auto], [{ matchIds: ['a'], season: 'cup' }], seasons)).toEqual({ a: 'cup' })
    expect(seasonsFromProjects([auto], [{ matchIds: ['a'], season: 'cup' }, { matchIds: ['a'], season: 'league' }], seasons)).toEqual({})
  })
  it('is found by year and teams', () => {
    const game = (id: string, date: string | null, teams: string, season?: string) => ({ ...match(id, date, season), teams: [...teams].map(code => ({ code, name: '' })) }) as Match
    const named = [{ id: 'm', name: 'Men' }, { id: 'w', name: 'Women' }]
    const ms = [game('1', '2026-10-01', 'AB', 'm'), game('2', '2026-10-02', 'AC', 'm'), game('3', '2026-10-01', 'XY', 'w')]
    expect(['XZ', 'BC', 'QR'].map(x => seasonFor(game('n', '2026-11-01', x), ms, named))).toEqual(['w', 'm', 'm'])
    expect([seasonFor(game('n', '2025-11-01', 'AB'), ms, named), seasonFor(game('n', null, 'AB'), ms, named)]).toEqual([undefined, undefined])
    expect(seasonFor(game('n', '2025-11-01', 'AB'), ms, [...named, { id: 'old', name: '2025/26 Men' }, { id: 'blank', name: 'Season 1' }])).toBe('old')
    expect(seasonFor(game('n', '2025-11-01', 'AB'), ms, [...named, { id: 'blank', name: 'Season 1' }])).toBe('blank')
    expect([seasonName(2026), seasonName(2099)]).toEqual(['2026/27', '2099/00'])
  })
  it('of a project is the one most of its matches are in', () => {
    const ms = [match('a', '2026-10-01', 'league'), match('b', '2026-12-01', 'cup')]
    expect([mainSeason(ms, seasons)?.id, mainSeason([...ms, match('c', '2026-10-02', 'league')], seasons)?.id, mainSeason([match('d', null)], seasons)]).toEqual(['cup', 'league', undefined])
  })
})
