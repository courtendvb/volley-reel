import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Library } from './library'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), getAppPath: () => tmpdir() } }))

let dir = ''
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'vr-season-')) })
afterEach(async () => { await rm(dir, { recursive: true, force: true }) })

describe('a season in the library', () => {
  it('starts as the library, keeps its own changes apart and shares names', async () => {
    const lib = await Library.open(dir), logo = join(dir, 'a.png')
    await writeFile(logo, 'x')
    await lib.setRoles({ 'HTH-01': 'OH' })
    await lib.setTeamColor('HTH', '#111111')
    await lib.setLogo('HTH', logo)

    const season = { id: 's1', name: 'a', attacks: [], calls: [] }
    await lib.setSeasons([season])
    await lib.useSeason('s1')
    expect([lib.roles(), await lib.teamColors(), Object.keys(await lib.logos())]).toEqual([{ 'HTH-01': 'OH' }, { HTH: '#111111' }, ['HTH']])
    await lib.setRoles({ 'HTH-01': 'MB' })
    await lib.setRosterEdits({ names: { p: { lastName: 'New', firstName: '' } }, removed: ['HTH-02'] })
    await lib.setTeamColor('HTH', '#222222')
    await lib.setLogo('VCN', logo)
    expect((await lib.readLogo('VCN'))?.length).toBe(1)

    await lib.useSeason('')
    expect([lib.roles(), lib.rosterEdits(), await lib.teamColors(), Object.keys(await lib.logos())]).toEqual([{ 'HTH-01': 'OH' }, { names: { p: { lastName: 'New', firstName: '' } } }, { HTH: '#111111' }, ['HTH']])
    const again = await Library.open(dir)
    await again.useSeason('s1')
    expect([again.roles(), again.rosterEdits(), await again.teamColors(), Object.keys(await again.logos()).sort()]).toEqual([{ 'HTH-01': 'MB' }, { names: { p: { lastName: 'New', firstName: '' } }, removed: ['HTH-02'] }, { HTH: '#222222' }, ['HTH', 'VCN']])

    // Deleted: its own no longer apply.
    await again.setSeasons([])
    expect([again.roles(), await again.teamColors()]).toEqual([{ 'HTH-01': 'OH' }, { HTH: '#111111' }])
    await again.useSeason('s1')
    expect(again.rosterEdits()).toEqual({ names: { p: { lastName: 'New', firstName: '' } } })
  })

  const match = (id: string, date: string | null, more = {}) => ({
    id, name: id, date, dvwPath: join(dir, `${id}.dvw`), sourceVideoPath: join(dir, `${id}.mp4`),
    teams: [{ code: 'A', name: '' }, { code: 'B', name: '' }], result: { won: [3, 0], sets: [] }, ...more,
  })

  it('keeps the season of each match, taken from its projects or picked by hand', async () => {
    await Library.open(dir) // makes the folders
    for (const m of [match('a', '2026-10-01'), match('b', '2026-11-01'), match('old', '2024-11-01')]) await writeFile(join(dir, 'matches', `${m.id}.json`), JSON.stringify(m))
    const lib = await Library.open(dir)
    await lib.setSeasons([{ id: 'league', name: 'L', attacks: [], calls: [] }, { id: 'cup', name: 'C', attacks: [], calls: [] }])
    await lib.takeSeasons([{ matchIds: ['a', 'b', 'old'], season: 'league' }])
    await lib.setMatchSeason(['b'], 'cup')
    await lib.setMatchSeason(['a'], '')
    await lib.takeSeasons([{ matchIds: ['a', 'b', 'old'], season: 'league' }]) // what was picked by hand stays
    const seasons = async () => Object.fromEntries((await Library.open(dir)).list().map(m => [m.id, m.season]))
    expect(await seasons()).toEqual({ a: '', b: 'cup', old: undefined })
    await expect(lib.setMatchSeason(['a'], 'gone')).rejects.toThrow()
    expect(await lib.seasonScouts('cup')).toEqual([]) // its scout file is not there: left out
  })

  it('reads a scout file once when its match is in the library twice', async () => {
    await Library.open(dir)
    await writeFile(join(dir, 'a.dvw'), '[3TEAMS]\nA;A;0;\nB;B;0;\n[3SCOUT]\n')
    const season = { season: 'league' }
    for (const m of [match('a', '2026-10-01', season), match('again', '2026-10-01', { ...season, dvwPath: join(dir, 'a.dvw') })]) await writeFile(join(dir, 'matches', `${m.id}.json`), JSON.stringify(m))
    const lib = await Library.open(dir)
    await lib.setSeasons([{ id: 'league', name: 'L', attacks: [], calls: [] }])
    expect(lib.list()).toHaveLength(2)
    expect(await lib.seasonScouts('league')).toHaveLength(1)
  })

  it('keeps the old season on a failed save and writes the same choice on retry', async () => {
    const file = join(dir, 'matches', 'a.json')
    const lib = await Library.open(dir)
    await lib.setSeasons(['league', 'cup'].map(id => ({ id, name: id, attacks: [], calls: [] })))
    await writeFile(file, JSON.stringify(match('a', '2026-10-01', { season: 'league', seasonAuto: true })))
    const open = await Library.open(dir)
    await mkdir(`${file}.tmp`) // block the temporary file without relying on platform-specific locks
    await expect(open.setMatchSeason(['a'], 'cup')).rejects.toThrow()
    expect(open.getMatch('a')).toMatchObject({ season: 'league', seasonAuto: true })

    await rm(`${file}.tmp`, { recursive: true })
    await open.setMatchSeason(['a'], 'cup')
    const saved = (await Library.open(dir)).getMatch('a')
    expect(saved?.season).toBe('cup')
    expect(saved?.seasonAuto).toBeUndefined()
  })

  it('copies what is kept for a season', async () => {
    const lib = await Library.open(dir), season = (id: string) => ({ id, name: id, attacks: [], calls: [] })
    await lib.setSeasons([season('s1'), season('s2')])
    await lib.useSeason('s1')
    await lib.setRoles({ 'HTH-01': 'MB' })
    await lib.copySeason('s1', 's2')
    await lib.useSeason('s2')
    expect(lib.roles()).toEqual({ 'HTH-01': 'MB' })
    await lib.setRoles({ 'HTH-01': 'OH' })
    await lib.useSeason('s1')
    expect(lib.roles()).toEqual({ 'HTH-01': 'MB' })
  })

  it('persists an automatically created season before assigning a match on retry', async () => {
    await Library.open(dir)
    await writeFile(join(dir, 'matches', 'a.json'), JSON.stringify(match('a', '2026-07-01')))
    const lib = await Library.open(dir)
    const blocked = join(dir, 'seasons.json.tmp')
    await mkdir(blocked)
    await expect(lib.placeInSeasons()).rejects.toThrow()
    expect(lib.seasons()).toEqual([])
    expect(lib.getMatch('a')?.season).toBeUndefined()
    await rm(blocked, { recursive: true })
    await lib.placeInSeasons()
    const reopened = await Library.open(dir)
    expect(reopened.seasons()).toHaveLength(1)
    expect(reopened.getMatch('a')?.season).toBe(reopened.seasons()[0].id)
  })

  it('makes a season of each year from its matches, without asking', async () => {
    await Library.open(dir) // makes the folders
    for (const m of [match('a', '2026-10-01'), match('b', '2026-11-01'), match('old', '2025-11-01'), match('undated', null), match('none', '2026-10-01', { season: '' }), match('lost', '2026-10-01', { season: 'deleted' })]) await writeFile(join(dir, 'matches', `${m.id}.json`), JSON.stringify(m))
    await writeFile(join(dir, 'b.dvw'), '[3ATTACKCOMBINATION]\nX5;4;L;T;Left high;;255;;;;\n[3SETTERCALL]\n')
    const lib = await Library.open(dir)
    await lib.placeInSeasons()
    await lib.placeInSeasons() // nothing more to do
    const [now, before] = lib.seasons(), of = Object.fromEntries((await Library.open(dir)).list().map(m => [m.id, m.season]))
    expect(lib.seasons().map(s => s.name)).toEqual(['2026/27', '2025/26'])
    expect(now.attacks.map(a => [a.code, a.name])).toEqual([['X5', 'Left high']]) // the newest match's codes
    expect(of).toEqual({ a: now.id, b: now.id, old: before.id, undated: undefined, none: '', lost: 'deleted' })
    await lib.setMatchSeason(['a'], now.id) // the same one, now by hand
    expect(lib.getMatch('a')?.seasonAuto).toBeUndefined()
  })
})
