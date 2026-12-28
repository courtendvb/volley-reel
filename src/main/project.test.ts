import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Project } from './project'
import { Library } from './library'
import { EMPTY_FILTER } from '../shared/filter'

const library = { getMatch: () => undefined, seasons: () => [], missing: () => ({ videos: [], dvws: [] }), sharedSettings: () => ({}), setShared: async () => {}, reportTemplates: () => [], setReportTemplates: async () => {}, roles: () => ({}), setRoles: async () => {}, adoptRoles: async () => 0, savedFilters: () => [], setSavedFilters: async () => {}, adoptFilters: async () => {} } as unknown as Library
let dir = ''
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'vr-project-')) })
afterEach(async () => { await rm(dir, { recursive: true, force: true }) })

describe('Project settings', () => {
  it('reads back what was saved: the grid 濃さ, the overlay and the clip seconds', async () => {
    const p = await Project.create(dir, library, { name: 'P', ourTeamCodes: ['HTH'], matchIds: [] })
    const saved = p.info().settings
    await p.saveSettings({ ...saved, gridOpacity: 0.4, overlay: { scoreboard: { show: false } } as never, range: { keyBefore: 2 }, projectOnly: ['overlay'] })
    const again = (await Project.open(dir, library)).info().settings
    expect(again.gridOpacity).toBe(0.4)
    expect(again.range).toEqual({ keyBefore: 2 })
    expect(again.overlay).toEqual(p.info().settings.overlay)
    expect(again.overlay).toBeTruthy()
  })
})

describe('Shared settings', () => {
  const RED = { base: '#111111', accent: '#C8102E' }, NAVY = { base: '#0B1F3A', accent: '#C9A227' }
  const open = async () => Library.open(join(dir, 'lib'))

  it("keeps a new project's look in the library, for every project that shares it", async () => {
    const lib = await open()
    const a = await Project.create(join(dir, 'a'), lib, { name: 'A', ourTeamCodes: ['HTH'], matchIds: [] })
    const b = await Project.create(join(dir, 'b'), lib, { name: 'B', ourTeamCodes: ['SAK'], matchIds: [] })
    await a.saveSettings({ ...a.info().settings, theme: RED, pointScale: 1.5 })
    expect(b.info().settings).toMatchObject({ theme: RED, pointScale: 1.5, projectOnly: [] })
    expect((await open()).sharedSettings()).toMatchObject({ theme: RED, pointScale: 1.5 }) // read back from the library
  })

  it('keeps a group the project keeps for itself out of the library', async () => {
    const lib = await open()
    const a = await Project.create(join(dir, 'a'), lib, { name: 'A', ourTeamCodes: ['HTH'], matchIds: [] })
    const b = await Project.create(join(dir, 'b'), lib, { name: 'B', ourTeamCodes: ['SAK'], matchIds: [] })
    await a.saveSettings({ ...a.info().settings, theme: RED })
    await b.saveSettings({ ...b.info().settings, theme: NAVY, projectOnly: ['theme'] })
    expect(a.info().settings.theme).toEqual(RED)
    expect(b.info().settings.theme).toEqual(NAVY)
    expect((await Project.open(join(dir, 'b'), lib)).info().settings).toMatchObject({ theme: NAVY, projectOnly: ['theme'] })
    // Back to the shared one: the project takes the library's again.
    await b.saveSettings({ ...b.info().settings, theme: RED, projectOnly: [] })
    expect(b.info().settings.theme).toEqual(RED)
    expect(lib.sharedSettings().theme).toEqual(RED)
  })

  it("keeps an older project's own settings as its own, so it looks as it did", async () => {
    const lib = await open()
    await lib.setShared({ theme: RED })
    const pdir = join(dir, 'old')
    const p = await Project.create(pdir, lib, { name: 'Old', ourTeamCodes: ['HTH'], matchIds: [] })
    await p.saveSettings({ ...p.info().settings, projectOnly: [] })
    await writeFile(join(pdir, 'project.json'), JSON.stringify({ version: 2, name: 'Old', ourTeamCodes: ['HTH'], theme: NAVY, matchIds: [], scenesVersion: 1 }))
    const again = (await Project.open(pdir, lib)).info().settings
    expect(again.theme).toEqual(NAVY)
    expect(again.projectOnly).toEqual(['theme'])
    expect(again.headline).toBeUndefined() // shared, and the library has none
  })
})

describe('Positions', () => {
  const open = async () => Library.open(join(dir, 'lib'))

  it('keeps a position in the library, so every project sees it', async () => {
    const lib = await open()
    const a = await Project.create(join(dir, 'a'), lib, { name: 'A', ourTeamCodes: ['HTH'], matchIds: [] })
    const b = await Project.create(join(dir, 'b'), lib, { name: 'B', ourTeamCodes: ['SAK'], matchIds: [] })
    await a.saveSettings({ ...a.info().settings, roles: { 'SAK-07': 'MB' } })
    expect(b.info().settings.roles).toEqual({ 'SAK-07': 'MB' })
    expect((await open()).roles()).toEqual({ 'SAK-07': 'MB' })
    await b.saveSettings({ ...b.info().settings, roles: {} })
    expect(a.info().settings.roles).toBeUndefined()
  })

  it('moves an older project’s positions into the library, keeping the library’s where they differ', async () => {
    const lib = await open()
    await lib.setRoles({ 'SAK-07': 'OP' })
    const pdir = join(dir, 'old')
    await Project.create(pdir, lib, { name: 'Old', ourTeamCodes: ['HTH'], matchIds: [] })
    await writeFile(join(pdir, 'project.json'), JSON.stringify({ version: 2, name: 'Old', ourTeamCodes: ['HTH'], roles: { 'SAK-07': 'MB', 'HTH-01': 'S' }, matchIds: [], scenesVersion: 1 }))
    const p = await Project.open(pdir, lib)
    expect(p.info().settings.roles).toEqual({ 'SAK-07': 'OP', 'HTH-01': 'S' })
    expect(p.notices.some(n => n.includes('1'))).toBe(true)
    expect(JSON.parse(await readFile(join(pdir, 'project.json'), 'utf-8')).roles).toBeUndefined() // moved out
  })
})

describe('Saved conditions', () => {
  const open = async () => Library.open(join(dir, 'lib'))
  const serves = { id: 's', name: 'Serves', filter: { ...EMPTY_FILTER, skills: ['S'] } }
  const sato = { id: 'p', name: 'Sato', filter: { ...EMPTY_FILTER, persons: ['HTH-07'] } }

  it('shares conditions without players with every project, and keeps those naming players in their project', async () => {
    const lib = await open()
    const a = await Project.create(join(dir, 'a'), lib, { name: 'A', ourTeamCodes: ['HTH'], matchIds: [] })
    const b = await Project.create(join(dir, 'b'), lib, { name: 'B', ourTeamCodes: ['SAK'], matchIds: [] })
    await a.saveSettings({ ...a.info().settings, filters: [serves, sato] })
    expect(a.info().settings.filters?.map(f => f.id)).toEqual(['s', 'p'])
    expect(b.info().settings.filters?.map(f => f.id)).toEqual(['s'])
    expect((await open()).savedFilters().map(f => f.id)).toEqual(['s'])
    await b.saveSettings({ ...b.info().settings, filters: [] }) // taken off in one project: off in every one
    expect(a.info().settings.filters?.map(f => f.id)).toEqual(['p'])
  })

  it('moves an older project’s conditions without players into the library', async () => {
    const lib = await open()
    const pdir = join(dir, 'old')
    await Project.create(pdir, lib, { name: 'Old', ourTeamCodes: ['HTH'], matchIds: [] })
    await writeFile(join(pdir, 'project.json'), JSON.stringify({ version: 2, name: 'Old', ourTeamCodes: ['HTH'], filters: [serves, sato], matchIds: [], scenesVersion: 1 }))
    const p = await Project.open(pdir, lib)
    expect(lib.savedFilters().map(f => f.id)).toEqual(['s'])
    expect(p.info().settings.filters?.map(f => f.id)).toEqual(['s', 'p'])
    expect(JSON.parse(await readFile(join(pdir, 'project.json'), 'utf-8')).filters.map((f: { id: string }) => f.id)).toEqual(['p'])
    await Project.open(pdir, lib) // opened again: nothing added twice
    expect(lib.savedFilters()).toHaveLength(1)
  })
})

describe('Deleting, and undoing it', () => {
  it('recovers a missing match but does not resurrect legacy deleted matches with leftover backups', async () => {
    const libDir = join(dir, 'lib'), matches = join(libDir, 'matches'), deleted = join(matches, 'deleted')
    await Library.open(libDir)
    const m = { id: 'm1', name: 'HTH-OKB', date: '2026-09-30', teams: [{ code: 'HTH', name: 'H' }, { code: 'OKB', name: 'O' }], sourceVideoPath: 'v.mp4', videoPath: 'v.mp4', dvwPath: 'a.dvw', warnings: [] }
    await writeFile(join(matches, 'm1.json.bak'), JSON.stringify(m))
    await writeFile(join(matches, 'm2.json.bak'), JSON.stringify({ ...m, id: 'm2' }))
    await mkdir(deleted)
    await writeFile(join(deleted, `m2-${Date.now() + 1000}.json`), JSON.stringify({ ...m, id: 'm2' }))
    const lib = await Library.open(libDir)
    expect(lib.list().map(x => x.id)).toEqual(['m1'])
    expect(existsSync(join(matches, 'm1.json'))).toBe(true)
    await lib.deleteMatch('m1')
    expect((await Library.open(libDir)).list()).toEqual([])
  })
  it('puts a deleted match back in the library, once', async () => {
    const libDir = join(dir, 'lib')
    await Library.open(libDir)
    const m = { id: 'm1', name: 'HTH-OKB', date: '2026-09-30', teams: [{ code: 'HTH', name: 'H' }, { code: 'OKB', name: 'O' }], sourceVideoPath: 'v.mp4', dvwPath: 'a.dvw', warnings: [] }
    await writeFile(join(libDir, 'matches', 'm1.json'), JSON.stringify(m))
    const lib = await Library.open(libDir)
    await lib.deleteMatch('m1')
    expect(lib.list()).toEqual([])
    expect(await lib.restoreMatch('m1')).toBe(true)
    expect(lib.list().map(x => x.id)).toEqual(['m1'])
    expect((await Library.open(libDir)).list().map(x => x.id)).toEqual(['m1']) // its file is back too
    expect(await lib.restoreMatch('m1')).toBe(false) // nothing left to put back
  })

  it('sends the video to the trash with the match, but keeps its scout file', async () => {
    const libDir = join(dir, 'lib')
    await Library.open(libDir)
    const video = join(dir, 'm.mp4'), scout = join(dir, 'm.dvw')
    await writeFile(video, 'v'); await writeFile(scout, 's')
    const m = { id: 'm1', name: 'HTH-OKB', date: '2026-09-30', teams: [{ code: 'HTH', name: 'H' }, { code: 'OKB', name: 'O' }], sourceVideoPath: video, videoPath: video, dvwPath: scout, warnings: [], result: { sets: [0, 0], points: [] } }
    await writeFile(join(libDir, 'matches', 'm1.json'), JSON.stringify(m))
    const lib = await Library.open(libDir)
    expect(lib.filesOf('m1')).toEqual({ own: [video], shared: [] })
  })

  it("doesn't bring a deleted video back from its backup", async () => {
    const p = await Project.create(dir, library, { name: 'P', ourTeamCodes: ['HTH'], matchIds: [] })
    const v = (await p.listVideos())[0] ?? { id: 'v1', name: 'V', sceneIds: [] }
    await p.saveVideo(v as never)
    await p.saveVideo({ ...v, name: 'V2' } as never) // now with a .bak
    await p.deleteVideo(v.id)
    // A list read as it was deleted would restore it from a .bak left behind (readJSON's fallback).
    expect(existsSync(join(dir, 'videos', `${v.id}.json.bak`))).toBe(false)
    expect((await p.listVideos()).map(x => x.id)).not.toContain(v.id)
  })

  it("doesn't bring back scenes and videos an older version deleted, leaving their backups", async () => {
    const p = await Project.create(dir, library, { name: 'P', ourTeamCodes: ['HTH'], matchIds: [] })
    for (const kind of ['reels', 'videos']) {
      await mkdir(join(dir, kind, 'deleted'), { recursive: true })
      await writeFile(join(dir, kind, 'old.json.bak'), JSON.stringify({ id: 'old', name: 'Old', sceneIds: [] }))
      await writeFile(join(dir, kind, 'deleted', `old-${Date.now() + 1000}.json`), JSON.stringify({ id: 'old', name: 'Old', sceneIds: [] }))
    }
    expect((await p.listReels()).map(x => x.id)).not.toContain('old')
    expect((await p.listVideos()).map(x => x.id)).not.toContain('old')
    expect(existsSync(join(dir, 'reels', 'old.json'))).toBe(false)
    expect(p.notices).toEqual([])
  })

  it('finds a video when only its backup remains', async () => {
    const p = await Project.create(dir, library, { name: 'P', ourTeamCodes: ['HTH'], matchIds: [] })
    const v = { id: 'v1', name: 'Original', sceneIds: [] } as never
    await p.saveVideo(v)
    await p.saveVideo({ id: 'v1', name: 'Later', sceneIds: [] } as never)
    await rm(join(dir, 'videos', 'v1.json'))
    expect((await p.listVideos()).find(x => x.id === 'v1')?.name).toBe('Original')
    expect(p.notices.join()).toContain('復元')
  })
})

describe('A project whose full video was deleted after a rallies-only cut', () => {
  it('switches to the cut, moves its clips, keeps a backup and says so', async () => {
    // Full match "full" (offset 2) was taken off the library; "cut" is its rallies-only cut: two rallies kept,
    // 100–130 s of the full video (0–30 of the cut) and 200–240 s (30–70).
    const cutVideo = join(dir, 'm_only_Rally.mp4')
    await writeFile(join(dir, 'm_only_Rally.segments.json'), JSON.stringify({ segments: [{ srcStart: 100, srcEnd: 130, outStart: 0, outEnd: 30 }, { srcStart: 200, srcEnd: 240, outStart: 30, outEnd: 70 }] }))
    const full = { id: 'full', name: 'HTH-OKB', offsetSec: 2, sourceVideoPath: 'C:/video/full.mp4' }
    const cut = { id: 'cut', name: 'HTH-OKB ラリーのみ', offsetSec: 0, sourceVideoPath: cutVideo, rallyCut: { sourceVideo: 'C:\\video\\FULL.mp4', sourceSec: 300, pre: 5, post: 7 } }
    const plays = [{ id: 0, code: '*13SM-', setNum: 1, score: { home: 1, away: 0 }, time: 35, fingerprint: '1|1-0|*13SM-|35' }]
    const lib = { ...library, notices: [], getMatch: (id: string) => (id === 'cut' ? cut : undefined), deletedMatch: async (id: string) => (id === 'full' ? full : undefined),
      rallyCutFor: () => cut, scoutOf: async () => null, parse: async () => ({ plays }) } as unknown as Library
    const pdir = join(dir, 'p')
    const p0 = await Project.create(pdir, lib, { name: 'P', ourTeamCodes: ['HTH'], matchIds: [] })
    const pf = JSON.parse(await readFile(join(pdir, 'project.json'), 'utf8'))
    await writeFile(join(pdir, 'project.json'), JSON.stringify({ ...pf, matchIds: ['other', 'full'] }))
    const clip = { id: 'c1', matchId: 'full', playId: 7, fingerprint: '1|1-0|*13SM-|201', inSec: 202, outSec: 212, annotations: [] }
    await p0.saveReel({ id: 's1', name: 'S', clips: { c1: clip }, groups: { 1: ['c1'], 2: [], 3: [], 4: [], 5: [], 6: [], none: [] } } as never)

    const p = await Project.open(pdir, lib)
    expect(p.info().matchIds).toEqual(['other', 'cut'])
    expect((await p.listReels())[0].clips.c1).toMatchObject({ matchId: 'cut', playId: 0, fingerprint: '1|1-0|*13SM-|35', inSec: 32, outSec: 42 })
    const notes = p.takeNotices()
    expect(notes[0]).toContain('HTH-OKB ラリーのみ')
    expect(notes.join()).toContain('倉庫に見つからない試合が 1 件') // "other" only: "full" is the cut now
    const backups = await import('node:fs/promises').then(f => f.readdir(join(pdir, 'backup')))
    expect(backups).toHaveLength(1)
    expect(JSON.parse(await readFile(join(pdir, 'backup', backups[0], 'reels', 's1.json'), 'utf8')).clips.c1.matchId).toBe('full')

    // Opened again: nothing left to switch, no second backup.
    const again = await Project.open(pdir, lib)
    expect(again.takeNotices().join()).not.toContain('ラリー版に差し替えました')
  })
})
