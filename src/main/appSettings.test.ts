import { afterEach, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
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
