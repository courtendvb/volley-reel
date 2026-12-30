// This computer's settings for the app (settings.json in the user data folder): where the library
// is, the recent projects, the interface language, whether the start record is sent (ping.ts). A self-check never writes them.
import { existsSync, readFileSync } from 'node:fs'
import { readFileNow, replaceFileNow } from './safeFile'
import { join } from 'node:path'
import { app } from 'electron'
import type { RecentProject } from '../shared/types'
import type { Lang } from '../shared/i18n'
import type { ExportFolders } from '../shared/exportFolders'
import type { Project } from './project'

// exportFolders: where each project last wrote its videos and its documents (shared/exportFolders.ts).
export interface AppSettings { libraryPath?: string; recentProjects?: RecentProject[]; lang?: Lang; exportFolders?: ExportFolders; scanFolders?: string[]; usagePing?: boolean; narration?: boolean; originalSound?: boolean }

const settingsFile = () => join(app.getPath('userData'), 'settings.json')

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string'
const recent = (v: unknown): v is RecentProject => object(v) && text(v.path) && !!v.path.trim() && text(v.name) && text(v.openedAt)

// Keep unknown keys for other versions. Only damaged fields may inherit older values.
function decode(raw: string, fallback: AppSettings = {}) {
  let value: unknown
  try { value = JSON.parse(raw) } catch { /* damaged */ }
  if (!object(value)) return { settings: fallback, damaged: true }
  const settings = { ...value }
  let damaged = false
  function repair(key: keyof AppSettings, salvaged?: unknown) {
    damaged = true
    const replacement = salvaged ?? fallback[key]
    if (replacement === undefined) delete settings[key]
    else settings[key] = replacement
  }
  for (const key of ['libraryPath', 'lang'] as const) {
    if (key in value && !text(value[key])) repair(key)
  }
  for (const key of ['usagePing', 'narration', 'originalSound'] as const) {
    if (key in value && typeof value[key] !== 'boolean') repair(key)
  }
  for (const key of ['recentProjects', 'scanFolders'] as const) {
    const list = value[key]
    if (!(key in value)) continue
    if (!Array.isArray(list)) { repair(key); continue }
    const valid = list.filter(key === 'recentProjects' ? recent : text)
    if (valid.length !== list.length) repair(key, valid.length ? valid : undefined)
  }
  const folders = value.exportFolders
  if ('exportFolders' in value && (!object(folders) || !Object.values(folders).every(f =>
    object(f) && (!('video' in f) || text(f.video)) && (!('docs' in f) || text(f.docs))
  ))) repair('exportFolders')
  return { settings: settings as AppSettings, damaged }
}

function optionalFile(path: string): string | undefined {
  try { return readFileNow(path) } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
  }
}

function load(file: string, saving: boolean): AppSettings {
  let raw: string | undefined
  try { raw = optionalFile(file) } catch (e) { if (saving) throw e }
  if (raw !== undefined) {
    const result = decode(raw)
    if (!result.damaged) {
      if (saving) replaceFileNow(file + '.bak', raw)
      return result.settings
    }
  }
  let backup: string | undefined
  try { backup = optionalFile(file + '.bak') } catch (e) { if (saving) throw e }
  const fallback = backup === undefined ? {} : decode(backup).settings
  if (raw === undefined) return fallback
  if (saving) replaceFileNow(file + '.broken', raw)
  return decode(raw, fallback).settings
}

export function readSettings(): AppSettings {
  try { return load(settingsFile(), false) } catch { return {} }
}

export function saveSettings(patch: Partial<AppSettings>): void {
  if (process.env.VR_SMOKE) return
  const file = settingsFile()
  replaceFileNow(file, JSON.stringify({ ...load(file, true), ...patch }, null, 2))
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
