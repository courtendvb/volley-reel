// This computer's settings for the app (settings.json in the user data folder): where the library
// is, the recent projects, the interface language, whether the start record is sent (ping.ts). A self-check never writes them.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import type { RecentProject } from '../shared/types'
import type { Lang } from '../shared/i18n'
import type { ExportFolders } from '../shared/exportFolders'
import type { Project } from './project'

// exportFolders: where each project last wrote its videos and its documents (shared/exportFolders.ts).
export interface AppSettings { libraryPath?: string; recentProjects?: RecentProject[]; lang?: Lang; exportFolders?: ExportFolders; scanFolders?: string[]; usagePing?: boolean; narration?: boolean; originalSound?: boolean }

const settingsFile = () => join(app.getPath('userData'), 'settings.json')

export function readSettings(): AppSettings {
  try { return JSON.parse(readFileSync(settingsFile(), 'utf8')) } catch { return {} }
}

export function saveSettings(patch: Partial<AppSettings>): void {
  if (process.env.VR_SMOKE) return // smoke runs never touch the user's settings
  writeFileSync(settingsFile(), JSON.stringify({ ...readSettings(), ...patch }, null, 2))
}

export function recentProjects(): RecentProject[] {
  return (readSettings().recentProjects ?? []).filter(p => existsSync(join(p.path, 'project.json')))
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
  const rest = recentProjects().filter(r => r.path.toLowerCase() !== p.dir.toLowerCase())
  saveSettings({ recentProjects: [{ path: p.dir, name: p.name, openedAt: new Date().toISOString() }, ...rest].slice(0, 12) })
}
