import { mkdtemp, rm, writeFile } from 'node:fs/promises'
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
})
