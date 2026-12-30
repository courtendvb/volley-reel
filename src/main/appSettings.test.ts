import { afterEach, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const state = vi.hoisted(() => ({ dir: '' }))
vi.mock('electron', () => ({ app: { getPath: () => state.dir } }))
import { readSettings, saveSettings } from './appSettings'

afterEach(async () => { if (state.dir) await rm(state.dir, { recursive: true, force: true }); state.dir = ''; vi.unstubAllEnvs() })

it('does not overwrite a valid settings backup with a corrupt primary', async () => {
  vi.stubEnv('VR_SMOKE', '')
  state.dir = await mkdtemp(join(tmpdir(), 'vr-settings-'))
  const file = join(state.dir, 'settings.json'), saved = { libraryPath: 'test-library', recentProjects: [] }
  await writeFile(file, 'broken')
  await writeFile(`${file}.bak`, JSON.stringify(saved))
  saveSettings({ lang: 'en' })
  expect(readSettings()).toEqual({ ...saved, lang: 'en' })
  expect(JSON.parse(await readFile(`${file}.bak`, 'utf8'))).toEqual(saved)
  expect(await readFile(`${file}.broken`, 'utf8')).toBe('broken')
})

async function fixture(primary: unknown, backup: unknown) {
  vi.stubEnv('VR_SMOKE', '')
  state.dir = await mkdtemp(join(tmpdir(), 'vr-settings-'))
  const file = join(state.dir, 'settings.json')
  await writeFile(file, JSON.stringify(primary))
  await writeFile(file + '.bak', JSON.stringify(backup))
  return file
}

it.each(['null', '[]', '42'])('recovers from a non-object settings file (%s)', async raw => {
  const backup = { libraryPath: 'saved' }
  const file = await fixture(JSON.parse(raw), backup)
  expect(readSettings()).toEqual(backup)
  saveSettings({ lang: 'ja' })
  expect(readSettings()).toEqual({ ...backup, lang: 'ja' })
  expect(await readFile(file + '.broken', 'utf8')).toBe(raw)
})

it('keeps newer settings and usable recent projects when some entries are damaged', async () => {
  const item = { path: 'offline', name: 'Season', openedAt: '2026-01-01' }
  const backup = { libraryPath: 'saved', lang: 'en', usagePing: true, scanFolders: ['old'] }
  const file = await fixture({ libraryPath: 3, lang: 'ja', usagePing: false, recentProjects: [null, item, { path: 1 }] }, backup)
  const expected = { libraryPath: 'saved', lang: 'ja', usagePing: false, recentProjects: [item] }
  expect(readSettings()).toEqual(expected)
  saveSettings({ narration: true })
  expect(readSettings()).toEqual({ ...expected, narration: true })
  expect(JSON.parse(await readFile(file + '.bak', 'utf8'))).toEqual(backup)
})

it('never returns invalid lists from a damaged backup', async () => {
  await fixture({ recentProjects: {}, scanFolders: [1, 'ok'] }, { recentProjects: [null], scanFolders: 3 })
  expect(readSettings()).toEqual({ scanFolders: ['ok'] })
})

it('keeps a valid primary and its backup when replacement fails', async () => {
  const file = await fixture({ lang: 'it' }, {})
  await mkdir(file + '.tmp')
  expect(() => saveSettings({ lang: 'ja' })).toThrow()
  expect(readSettings()).toEqual({ lang: 'it' })
  expect(JSON.parse(await readFile(file + '.bak', 'utf8'))).toEqual({ lang: 'it' })
})
