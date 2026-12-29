import { describe, it, expect } from 'vitest'
import { aceCount, lineup, mostServes, pickServes, rotation, serveLimit, serveScenes, servers, serves } from './serveSelection'
import { applySelection, restoreSelection } from './attackSelection'
import type { PlayRef } from './filter'
import { addClipsToMarker, newReel } from './reel'
import type { Match } from './types'

function row(id: number, effect = '-', u = .15, tempo = 'Q', player = 1, rotation = 1) {
  return { matchId: 'm', personKey: String(player), teamCode: 'T', name: 'P' + player, tempo, play: { side: '*', id, jersey: player, homeRot: rotation, skill: 'S', effect, code: '*01S' + tempo + effect, fingerprint: 'f' + id, startClick: { u: .2, v: 0 }, endClick: { u, v: .9 } } } as PlayRef
}
describe('representative serves', () => {
  it('preserves frequent routes and ignores faults', () => {
    const pool = serves(Array.from({ length: 20 }, (_, i) => row(i, '-', i < 10 ? .15 : i < 16 ? .5 : .85)).concat(row(21, '=')), {})
    expect(pool.length).toBe(20)
    const picks = pickServes(pool, 5, [], true)
    expect(picks.filter(p => p.r.play.endClick?.u === .15)).toHaveLength(3)
    expect(picks.every((p, i) => !i || p.r.play.endClick?.u !== picks[i - 1].r.play.endClick?.u)).toBe(true)
  })
  it('caps aces, keeps pins, fills with other evaluations and never repeats', () => {
    const pool = serves(['#', '#', '#', '#', '/', '+', '!', '-'].map((g, i) => row(i, g)), {})
    const picks = pickServes(pool, 5, [pool[0]], true)
    expect(aceCount(picks)).toBe(2)
    expect(picks).toContain(pool[0])
    expect(new Set(picks).size).toBe(5)
    expect(pickServes(pool.filter(p => p.kill), 7, [], true)).toHaveLength(2)
  })
  it('favors aces, overpasses and far servers in a route', () => {
    const pool = serves(['#', '/', '+', '!', '-'].map((g, i) => row(i, g)), {})
    expect(pickServes(pool, 2, [], true).map(p => p.r.play.effect)).toEqual(['#', '/'])
    pool[0].r.dir = 'down'; pool[1].r.dir = 'up'
    expect(pickServes(pool.slice(0, 2), 1, [], true)[0]).toBe(pool[0])
  })
  it('takes the newer match over a slightly better old serve, and keeps the share of each course', () => {
    const matches = Object.fromEntries([1, 2, 3, 4].map(d => ['d' + d, { date: '2026-10-0' + d }])) as unknown as Record<string, Match>
    const at = (matchId: string, id: number, effect: string, u = .15) => ({ ...row(id, effect, u), matchId })
    const pool = serves([at('d1', 1, '+'), at('d2', 2, '-'), at('d3', 3, '-'), at('d4', 4, '!')], matches)
    expect(pickServes(pool, 1, [], true)[0].r.matchId).toBe('d4')
    const courses = serves([at('d4', 1, '+'), at('d4', 2, '+'), at('d1', 3, '-', .85), at('d1', 4, '-', .85)], matches)
    expect(pickServes(courses, 2, [], true).map(p => p.r.matchId).sort()).toEqual(['d1', 'd4'])
  })
  it('keeps four serves of five for the matches against the team to be played next', () => {
    const teams = (code: string) => [{ code: 'T' }, { code }]
    const matches = { new: { date: '2026-10-09', teams: teams('C') }, met: { date: '2026-10-05', teams: teams('B') }, before: { date: '2026-10-01', teams: teams('B') } } as unknown as Record<string, Match>
    const at = (matchId: string, id: number, effect = '+') => ({ ...row(id, effect), matchId })
    const list = ['new', 'met', 'before'].flatMap((m, k) => [0, 1, 2, 3, 4, 5].map(i => at(m, 10 * k + i, i < 2 ? '#' : m === 'new' ? '+' : '-')))
    const pool = serves(list, matches), met = (own: string, from = pool, share = 70) => pickServes(from, 5, [], true, own, matches, share).filter(p => p.r.matchId !== 'new').length
    expect(met('')).toBe(0)
    expect(met('B')).toBe(4)
    expect(met('B', pool, 40)).toBe(2)
    expect(met('B', pool, 0)).toBe(0)
    expect(met('X')).toBe(0)
    expect(aceCount(pickServes(pool, 5, [], true, 'B', matches))).toBe(2)
    // Over the ace cap, the older aces go first.
    expect(pickServes(pool, 5, [], true).filter(p => p.kill).map(p => p.r.matchId)).toEqual(['new', 'new'])
    // One serve in those matches: the other matches fill the rest.
    const one = pool.filter(p => p.r.matchId === 'new' || p.r.play.id === 10)
    expect(met('B', one)).toBe(1)
    expect(pickServes(one, 5, [], true, 'B', matches)).toHaveLength(5)
    // The team's own serves are not against it.
    expect(met('T')).toBe(0)
  })
  it('adds a clip for each frequent secondary type up to seven', () => {
    const pool = serves(['Q', 'Q', 'Q', 'Q', 'M', 'M', 'T', 'T'].map((x, i) => row(i, '-', .2, x)), {})
    expect(serveLimit(pool)).toBe(7)
    expect(serveLimit(pool.slice(2))).toBe(6)
    expect(serveLimit(pool.slice(4))).toBe(5)
  })
  it('assigns unique servers without positions and splits reserves by six', () => {
    const list = servers(Array.from({ length: 13 }, (_, i) => row(i, '-', .4, 'Q', i + 1, i % 6 + 1)), {}, {}, () => undefined)
    const main = lineup(list)
    expect(new Set(main).size).toBe(6)
    expect(main.map((s, i) => s?.rot[rotation[i]])).toEqual([1, 1, 1, 1, 1, 1])
    const scenes = serveScenes(main, list.filter(s => !main.includes(s)), true)
    expect(scenes.map(s => Object.keys(s.clips).length)).toEqual([6, 6, 1])
    expect(scenes[0].groupOrder).toEqual([1, 6, 5, 4, 3, 2])
  })
  it('takes a count set by hand, beyond seven and in the order given', () => {
    const list = servers(Array.from({ length: 24 }, (_, i) => row(i, '+', .4, 'Q', i % 2 + 1)), {}, {}, () => undefined)
    const [scene] = serveScenes([], [list[1], list[0]], true, { [list[1].id]: 10 })
    const [first, second] = scene.groupOrder!
    expect(scene.markerNames[first]).toBe(list[1].name)
    expect(scene.groups[first]).toHaveLength(10)
    expect(scene.groups[second]).toHaveLength(3)
    expect(mostServes(list[0].pool)).toBe(12)
  })
  it('prioritizes recorded rallies over serve count for the same role', () => {
    const list = servers([...Array.from({ length: 7 }, (_, i) => row(i, '-', .4, 'Q', i + 1, i % 6 + 1)), row(8, '-', .4, 'Q', 7)], {}, {}, r => ['S', 'OH', 'MB', 'OP', 'OH', 'MB', 'S'][r.play.jersey - 1] as 'S' | 'OH' | 'MB' | 'OP')
    list.forEach(s => s.rallies = s.rows[0].play.jersey === 7 ? 1 : 5)
    expect(lineup(list)[0]?.rows[0].play.jersey).toBe(1)
  })
  it('restores the original marker including faults', () => {
    const rows = [row(0, '='), row(1, '#'), row(2, '-')]
    const scene = addClipsToMarker(newReel('Serve'), rows, 1), pool = serves(rows, {})
    const selected = applySelection(scene, 1, pool, pool, { limit: 5, own: '', far: true }, [], true)
    expect(selected.groups[1]).toHaveLength(2)
    expect(restoreSelection(JSON.parse(JSON.stringify(selected)), 1).groups).toEqual(scene.groups)
  })
})
