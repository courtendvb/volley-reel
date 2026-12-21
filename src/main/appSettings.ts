// This computer's settings for the app (settings.json in the user data folder): where the library
// is, the recent projects, the interface language, whether the start record is sent (ping.ts). A self-check never writes them.
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import type { RecentProject } from '../shared/types'
import type { Lang } from '../shared/i18n'
import type { ExportFolders } from '../shared/exportFolders'
import type { Project } from './project'

// exportFolders: where each project last wrote its videos and its documents (shared/exportFolders.ts).
export interface AppSettings { libraryPath?: string; recentProjects?: RecentProject[]; lang?: Lang; exportFolders?: ExportFolders; scanFolders?: string[]; usagePing?: boolean; narration?: boolean; originalSound?: boolean }

const settingsFile = () => join(app.getPath('userData'), 'settings.json')

// The file, else its .bak; null when neither can be read (a half-written or damaged file).
function readStored(): AppSettings | null {
  for (const f of [settingsFile(), `${settingsFile()}.bak`]) {
    try { return JSON.parse(readFileSync(f, 'utf8')) } catch { /* the next one */ }
  }
  return null
}

export function readSettings(): AppSettings {
  return readStored() ?? {}
}

// Written whole to a temp file and renamed into place, the old one kept as .bak: a crash mid-write can't
// leave a half file. A file that exists but can't be read is never written over from nothing (that would
// drop the library's place and every recent project): it is set aside as .broken first.
export function saveSettings(patch: Partial<AppSettings>): void {
  if (process.env.VR_SMOKE) return // smoke runs never touch the user's settings
  const file = settingsFile()
  let stored: AppSettings | null = null
  if (existsSync(file)) {
    const raw = readFileSync(file, 'utf8') // an access error must not be treated as corrupt data
    try { stored = JSON.parse(raw) } catch { /* preserve and recover below */ }
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
      copyFileSync(file, `${file}.bak.tmp`)
      renameSync(`${file}.bak.tmp`, `${file}.bak`)
    } else {
      copyFileSync(file, `${file}.broken`)
      stored = null
    }
  }
  if (!stored && existsSync(`${file}.bak`)) stored = JSON.parse(readFileSync(`${file}.bak`, 'utf8'))
  writeFileSync(`${file}.tmp`, JSON.stringify({ ...stored, ...patch }, null, 2))
  renameSync(`${file}.tmp`, file)
}

// How many projects the list remembers: a project pushed off it is still on disk, but gone from the home screen.
const RECENT_LIMIT = 100

// What is remembered, whether or not the folder is there now: a project on a drive that is unplugged or a
// folder that is syncing comes back when it does, so a save of the list must not drop it.
function storedRecent(): RecentProject[] {
  return readSettings().recentProjects ?? []
}

const hasProject = (dir: string) => existsSync(join(dir, 'project.json')) || existsSync(join(dir, 'project.json.bak'))

// What the home screen lists and the rest of the app looks through: those whose folder is there now.
export function recentProjects(): RecentProject[] {
  return storedRecent().filter(p => hasProject(p.path))
}

// The recent projects as the home screen lists them: each with its target team and how many matches it
// uses, read from its project.json now (a project made from one match of the library is told apart).
export function recentForHome(): RecentProject[] {
  return recentProjects().map(r => {
    try {
      const f = JSON.parse(readFileSync(join(r.path, 'project.json'), 'utf8')) as { matchIds?: unknown; ourTeamCodes?: unknown }
      const code = Array.isArray(f.ourTeamCodes) && typeof f.ourTeamCodes[0] === 'string' ? f.ourTeamCodes[0] : undefined
      return { ...r, ...(code ? { code } : {}), ...(Array.isArray(f.matchIds) ? { matches: f.matchIds.length } : {}) }
    } catch { return r } // unreadable now: listed as before, opening it tells why
  })
}

export function rememberProject(p: Project): void {
  const rest = storedRecent().filter(r => r.path.toLowerCase() !== p.dir.toLowerCase())
  saveSettings({ recentProjects: [{ path: p.dir, name: p.name, openedAt: new Date().toISOString() }, ...rest].slice(0, RECENT_LIMIT) })
}

// A renamed project's new name in the list; the ones not there now keep their place.
export function renameRecent(path: string, name: string): void {
  saveSettings({ recentProjects: storedRecent().map(r => r.path.toLowerCase() === path.toLowerCase() ? { ...r, name } : r) })
}
