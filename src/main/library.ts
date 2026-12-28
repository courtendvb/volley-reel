// The library (v3): every match the app knows, in one folder — library.json, matches/<id>.json,
// cache/ for prepared copies. Videos and DVWs stay where they are and are referenced by path, so a
// scout fix in the DVW shows up on the next read. Projects pick matches from here by id.
import { distinctMatches } from '../shared/projectSelection'
import { readCodeFiles } from './codeTables'
import { newestFirst } from '../shared/matchOrder'
import { seasonFor, seasonName, seasonsFromProjects, seasonYear, type SeasonProject } from '../shared/matchSeason'
import { cleanSeasonRoles, cleanSeasonRoster, rolesDiff, rosterDiff, seasonRoles, seasonRoster, type SeasonRoles, type SeasonRoster } from '../shared/seasonEdits'
import { cleanCodeTables, type CodeTable } from '../shared/codeTable'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { basename, extname, join, resolve } from 'node:path'
import { isVsm, parseScout, scoutDvwText, vsmWithEdits, vsmWithRoster, type Vsm } from '../shared/vsm'
import { applyScoutEdits, editCount, validCode, withInsert, withLineEdit, type CodePatch, type ScoutEdits, type ScoutInsert } from '../shared/codeEdit'
import { rallyCutMark, rallyCutReportPath, reportSegments, samePath, type RallyCutMark, type Segment } from '../shared/rallyCut'
import { serveMarksToCut } from '../shared/moveToCut'

const scoutEditsOf = (m: Match): ScoutEdits => ({ edits: m.codeEdits, inserts: m.codeInserts })
import { decodeScout } from '../shared/scoutText'

import type { TeamLogo } from '../shared/logo'
import { rosterOf, type RosterPlayer } from '../shared/packMaker'
import { LOCAL_PACK, PACK_ID, PACK_PHOTO, isFor, localEntry, localName, readManifest, type PackInfo, type PackManifest, type PhotoTarget } from '../shared/pack'
import { VIDEO_EXTENSIONS, alreadyHeld, matchDate, pairFiles, repairedDate, type DvwInfo } from '../shared/pairing'
import type { Annotation } from '../shared/annotation'
import { CHANGE_RULES, type CourtFit } from '../shared/court'
import type { ImportProgress, LibraryInfo, Match, MissingFiles, MissingPart, Palette, ParsedDVW, PlayerRole, ScanResult } from '../shared/types'
import { saveFile } from './saveFile'
import { needsPrepare, prepare, probe } from './media'
import { archiveJSON, fmt, liveNames, readJSON, safeId, writeJSON } from './store'
import { t } from '../shared/i18n'
import { withServeMark, type MarkPatch } from '../shared/serveMark'
import { playerIndex, unifyPlayers } from '../shared/players'
import { cleanLook, type VideoLook } from '../shared/videoLook'
import { cleanMatchShift } from '../shared/skillShift'
import { SKILL_CODES } from '../shared/labels'
import { cleanShared, type SharedSettings } from '../shared/sharedSettings'
import { cleanRoles } from '../shared/roles'
import { readTemplates, type ReportTemplate } from '../shared/customReport'
import { applyRosterEdits, cleanRosterEdits, dvwWithRoster, rosterOut, rosterOutCount, rosterSheet, withAdded, type RosterEdits, type RosterSheet } from '../shared/rosterEdits'
import { cleanSavedFilters, sameFilter, type SavedFilter } from '../shared/filter'
import { matchResult, sameResult } from '../shared/matchResult'

// A scout file: a DataVolley .dvw (Windows-1252 or UTF-8 text) or a VolleyStation .vsm (JSON, UTF-8), read alike.
export const SCOUT_EXTENSIONS = ['dvw', 'vsm']
const readScout = async (path: string, edits?: ScoutEdits): Promise<ParsedDVW> => parseScout(decodeScout(await readFile(path)).text, edits)
const scoutStem = (path: string) => basename(path, extname(path))

const LOGO_EXT = ['png', 'jpg', 'webp', 'gif', 'bmp']
const cleanCode = (code: string) => {
  const c = code.trim().toUpperCase()
  if (!/^[A-Z0-9]{1,8}$/.test(c)) throw new Error(t('チームコードが不正です: {0}', code))
  return c
}

// The mark of a rallies-only cut (shared/rallyCut.ts), from the report beside its video; null for a full video.
async function rallyCutOf(videoPath: string): Promise<RallyCutMark | null> {
  const f = rallyCutReportPath(videoPath)
  if (!existsSync(f)) return null
  try { return rallyCutMark(JSON.parse(await readFile(f, 'utf8'))) } catch { return null }
}

export class Library {
  private matches = new Map<string, Match>()
  private deleted = new Map<string, string>() // match id → its file in matches/deleted/, for undo
  private scouts = new Map<string, { mtime: number; dvw: ParsedDVW }>() // by DVW path, read again when the file changes
  notices: string[] = []
  private shared: SharedSettings = {} // shared-defaults.json: the settings every project uses unless it keeps its own

  private constructor(readonly dir: string) {}

  sharedSettings(): SharedSettings { return this.shared }

  // Saved search conditions without players (filters.json), for every project (filter.ts splitSavedFilters).
  private filterList: SavedFilter[] = []
  savedFilters(): SavedFilter[] { return this.filterList }

  async setSavedFilters(list: SavedFilter[]): Promise<void> {
    this.filterList = cleanSavedFilters(list)
    await writeJSON(join(this.dir, 'filters.json'), this.filterList)
  }

  // A project's conditions from before they were shared: those the library doesn't have (by id, or by
  // name with the same conditions) are added after its own.
  async adoptFilters(list: SavedFilter[]): Promise<void> {
    const add = list.filter(s => !this.filterList.some(x => x.id === s.id || (x.name === s.name && sameFilter(x.filter, s.filter))))
    if (add.length) await this.setSavedFilters([...this.filterList, ...add])
  }

  // The seasons (seasons.json; codeTable.ts): each one's code table, colours and type rules. A self-check
  // never writes them.
  private seasonList: CodeTable[] = []
  seasons(): CodeTable[] { return this.seasonList }

  async setSeasons(list: unknown): Promise<void> {
    const next = cleanCodeTables(list)
    // A later import must not assign matches to a season that never made it to disk.
    if (!process.env.VR_SMOKE) await writeJSON(join(this.dir, 'seasons.json'), next)
    this.seasonList = next
    if (this.season && !this.seasonList.some(x => x.id === this.season)) await this.useSeason('')
  }

  // The season of the open project ('' none). Its logos, team colours, positions and roster fixes are
  // kept in seasons/<id>/ over the library's own, which stay as they are: a logo or a colour is the
  // season's one by one; positions and who is on a roster are kept as their differences (seasonEdits.ts),
  // and a player's name is the same in every season.
  private season = ''
  private roleDiff: SeasonRoles | null = null
  private rosterChanges: SeasonRoster | null = null
  private seasonDir(): string { return join(this.dir, 'seasons', safeId(this.season)) }

  // id: '' for none; one that has been deleted is none too.
  async useSeason(wanted: string): Promise<void> {
    const id = this.seasonList.some(x => x.id === wanted) ? wanted : ''
    const read = async <T>(name: string, clean: (v: unknown) => T): Promise<T | null> => {
      const f = join(this.seasonDir(), name)
      if (!existsSync(f) && !existsSync(`${f}.bak`)) return null
      try { return clean((await readJSON<unknown>(f)).data) } catch { return null }
    }
    this.season = id
    this.roleDiff = id ? await read('roles.json', cleanSeasonRoles) : null
    this.rosterChanges = id ? await read('roster-edits.json', cleanSeasonRoster) : null
  }

  private async writeSeason(name: string, data: unknown): Promise<void> {
    await mkdir(this.seasonDir(), { recursive: true })
    await writeJSON(join(this.seasonDir(), name), data)
  }

  // What is kept for a season, copied for a new one made from it (its code table is copied by the window).
  async copySeason(from: string, to: string): Promise<void> {
    const src = join(this.dir, 'seasons', safeId(from)), dest = join(this.dir, 'seasons', safeId(to))
    if (existsSync(src) && !existsSync(dest)) await cp(src, dest, { recursive: true })
  }

  // The season of some matches ('' none). auto: given by the app, not picked by hand.
  async setMatchSeason(ids: string[], season: string, auto = false): Promise<void> {
    if (season && !this.seasonList.some(x => x.id === season)) throw new Error(t('シーズンが見つかりません'))
    for (const id of ids) {
      const m = this.matches.get(id)
      if (!m || (m.season === season && !!m.seasonAuto === auto)) continue
      const { seasonAuto: _was, ...rest } = m
      const next: Match = { ...rest, season, ...(auto ? { seasonAuto: true } : {}) }
      await writeJSON(join(this.dir, 'matches', `${safeId(id)}.json`), next) // the result does not hang on it: the scout file is not read
      this.matches.set(id, next)
    }
  }

  // Matches with none picked by hand get the season of the projects that list them (matchSeason.ts).
  async takeSeasons(projects: SeasonProject[]): Promise<void> {
    for (const [id, season] of Object.entries(seasonsFromProjects(this.list(), projects, this.seasonList))) await this.setMatchSeason([id], season, true)
  }

  // Matches never given a season get the one of their year; the first match of a year with none makes it,
  // named after the year and with the codes of its scout file. One whose season was deleted is left alone.
  async placeInSeasons(): Promise<void> {
    for (const m of newestFirst(this.list())) {
      const year = seasonYear(m.date)
      if (m.season !== undefined || year === null) continue
      let season = seasonFor(m, this.list(), this.seasonList)
      if (!season) {
        season = randomUUID()
        const { attacks, calls } = readCodeFiles([m.dvwPath])
        await this.setSeasons([...this.seasonList, { id: season, name: seasonName(year), attacks, calls }])
      }
      await this.setMatchSeason([m.id], season, true)
    }
  }

  // The scouts of a season's matches, a match and its rallies-only cut once. One that can't be read is left out.
  async seasonScouts(season: string): Promise<ParsedDVW[]> {
    const own = season ? this.list().filter(m => m.season === season) : [], out: ParsedDVW[] = []
    const read = new Set<string>() // a match taken into the library twice has one scout file: it counts once
    for (const m of distinctMatches(own, this.missing(own))) {
      const file = resolve(m.dvwPath).toLowerCase()
      if (read.has(file)) continue
      read.add(file)
      const d = await this.scout(m.dvwPath, scoutEditsOf(m)).catch(() => null)
      if (d) out.push(d)
    }
    return out
  }

  // Positions set by hand (roles.json), by player key: the player's, so every project sees the same.
  private roleMap: Record<string, PlayerRole> = {}
  roles(): Record<string, PlayerRole> { return this.roleDiff ? seasonRoles(this.roleMap, this.roleDiff) : this.roleMap }

  async setRoles(roles: Record<string, PlayerRole>): Promise<void> {
    if (!this.season) return this.setOwnRoles(roles)
    this.roleDiff = rolesDiff(this.roleMap, cleanRoles(roles) ?? {})
    await this.writeSeason('roles.json', this.roleDiff)
  }

  private async setOwnRoles(roles: Record<string, PlayerRole>): Promise<void> {
    this.roleMap = cleanRoles(roles) ?? {}
    await writeJSON(join(this.dir, 'roles.json'), this.roleMap)
  }

  // The custom report's forms (report-templates.json), for every project.
  private templateList: ReportTemplate[] = []
  reportTemplates(): ReportTemplate[] { return this.templateList }

  async setReportTemplates(list: ReportTemplate[]): Promise<void> {
    this.templateList = readTemplates(list)
    await writeJSON(join(this.dir, 'report-templates.json'), this.templateList)
  }

  // The rosters as fixed by hand (roster-edits.json; rosterEdits.ts): names, added and removed players.
  private rosterEditMap: RosterEdits = {}
  rosterEdits(): RosterEdits { return this.rosterChanges ? seasonRoster(this.rosterEditMap, this.rosterChanges) : this.rosterEditMap }

  async setRosterEdits(edits: RosterEdits): Promise<void> {
    const next = cleanRosterEdits(edits), diff = this.season ? rosterDiff(this.rosterEditMap, next) : null
    this.rosterEditMap = diff ? diff.own : next
    await writeJSON(join(this.dir, 'roster-edits.json'), this.rosterEditMap)
    if (!diff) return
    this.rosterChanges = diff.season
    await this.writeSeason('roster-edits.json', diff.season)
  }

  // What the roster editor lists: the library's players as the files have them, and the edits.
  async rosterSheet(): Promise<RosterSheet> {
    const all = (await Promise.all(this.list().map(m => this.scout(m.dvwPath, scoutEditsOf(m)).catch(() => null)))).filter(d => d !== null)
    const index = playerIndex(all)
    return rosterSheet(all.map(d => unifyPlayers(d, index)), this.rosterEdits())
  }

  // A project's positions from before they were kept here: those the library has no position for
  // are added. Returns the players set otherwise here (the library's position stays).
  async adoptRoles(roles: Record<string, PlayerRole>): Promise<number> {
    const add = Object.entries(roles).filter(([k]) => !this.roleMap[k])
    const differ = Object.entries(roles).filter(([k, r]) => this.roleMap[k] && this.roleMap[k] !== r).length
    if (add.length) await this.setOwnRoles({ ...this.roleMap, ...Object.fromEntries(add) })
    return differ
  }

  // patch: the keys to change; a key set to undefined goes back to the usual.
  async setShared(patch: SharedSettings): Promise<void> {
    const next: Record<string, unknown> = { ...this.shared }
    for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete next[k]; else next[k] = v }
    this.shared = cleanShared(next)
    await writeJSON(join(this.dir, 'shared-defaults.json'), this.shared)
  }

  // The palette: palette.json (my colors, saved objects) and palette-assets/ (their pictures).
  async palette(): Promise<Palette> {
    const f = join(this.dir, 'palette.json')
    if (!existsSync(f)) return { colors: [], items: [] }
    const { data } = await readJSON<Partial<Palette>>(f)
    return { colors: Array.isArray(data.colors) ? data.colors : [], items: Array.isArray(data.items) ? data.items : [],
      categories: Array.isArray(data.categories) ? data.categories : [] }
  }

  private async savePalette(p: Palette): Promise<Palette> {
    await writeJSON(join(this.dir, 'palette.json'), p)
    return p
  }

  async setPaletteColors(colors: string[]): Promise<Palette> {
    const clean = [...new Set(colors.filter(c => /^#[0-9A-F]{6}$/i.test(c)).map(c => c.toUpperCase()))].slice(0, 16)
    return this.savePalette({ ...(await this.palette()), colors: clean })
  }

  // Saves objects; pictures are copied from the project's assets so other projects can use them.
  async savePaletteItem(name: string, annotations: Annotation[], projectAssets: string, category: string | null = null): Promise<Palette> {
    const dir = join(this.dir, 'palette-assets')
    await mkdir(dir, { recursive: true })
    await copyPictures(annotations, projectAssets, dir)
    const p = await this.palette()
    const known = category && p.categories?.some(c => c.id === category) ? category : null
    const item = { id: randomUUID(), name: name.trim() || t('オブジェクト'), createdAt: new Date().toISOString(), annotations, ...(known ? { category: known } : {}) }
    return this.savePalette({ ...p, items: [item, ...p.items] })
  }

  // A locked item stays until it is unlocked.
  async removePaletteItem(id: string): Promise<Palette> {
    const p = await this.palette()
    return this.savePalette({ ...p, items: p.items.filter(i => i.id !== id || i.locked) })
  }

  // Puts an item at `to` (counted among the others), for the order the palette shows.
  async movePaletteItem(id: string, to: number): Promise<Palette> {
    const p = await this.palette()
    const item = p.items.find(i => i.id === id)
    if (!item) return p
    const rest = p.items.filter(i => i.id !== id)
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, item)
    return this.savePalette({ ...p, items: rest })
  }

  // Categories: the palette's tabs. Items without one show only under すべて.
  async addPaletteCategory(name: string): Promise<Palette> {
    const p = await this.palette()
    return this.savePalette({ ...p, categories: [...(p.categories ?? []), { id: randomUUID(), name: name.trim() || t('カテゴリ') }] })
  }

  async renamePaletteCategory(id: string, name: string): Promise<Palette> {
    const p = await this.palette()
    if (!name.trim()) return p
    return this.savePalette({ ...p, categories: (p.categories ?? []).map(c => (c.id === id ? { ...c, name: name.trim() } : c)) })
  }

  // Puts a category at `to` (counted among the others), for the order of the tabs.
  async movePaletteCategory(id: string, to: number): Promise<Palette> {
    const p = await this.palette()
    const cat = p.categories?.find(c => c.id === id)
    if (!cat) return p
    const rest = (p.categories ?? []).filter(c => c.id !== id)
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, cat)
    return this.savePalette({ ...p, categories: rest })
  }

  // Only an empty category goes, so removing a tab never takes items with it.
  async removePaletteCategory(id: string): Promise<Palette> {
    const p = await this.palette()
    if (p.items.some(i => i.category === id)) return p
    return this.savePalette({ ...p, categories: (p.categories ?? []).filter(c => c.id !== id) })
  }

  // null: no category (under すべて only).
  async setPaletteItemCategory(id: string, category: string | null): Promise<Palette> {
    const p = await this.palette()
    if (category && !p.categories?.some(c => c.id === category)) return p
    const items = p.items.map(i => {
      if (i.id !== id) return i
      const { category: _, ...rest } = i
      return category ? { ...rest, category } : rest
    })
    return this.savePalette({ ...p, items })
  }

  async lockPaletteItem(id: string, locked: boolean): Promise<Palette> {
    const p = await this.palette()
    const items = p.items.map(i => {
      if (i.id !== id) return i
      const { locked: _, ...rest } = i
      return locked ? { ...rest, locked: true } : rest
    })
    return this.savePalette({ ...p, items })
  }

  // The item's objects for a project: their pictures copied into its assets/ when missing.
  async usePaletteItem(id: string, projectAssets: string): Promise<Annotation[]> {
    const item = (await this.palette()).items.find(i => i.id === id)
    if (!item) throw new Error(t('パレットに見つかりません'))
    await mkdir(projectAssets, { recursive: true })
    await copyPictures(item.annotations, join(this.dir, 'palette-assets'), projectAssets)
    return item.annotations
  }

  // Team colors (the rotation lineup's discs): team-colors.json, #RRGGBB by team code, shared by every project.
  async teamColors(): Promise<Record<string, string>> {
    const own = await this.colorsIn(this.dir)
    return this.season ? { ...own, ...await this.colorsIn(this.seasonDir()) } : own
  }

  private async colorsIn(dir: string): Promise<Record<string, string>> {
    const f = join(dir, 'team-colors.json')
    if (!existsSync(f)) return {}
    const { data } = await readJSON<Record<string, unknown>>(f)
    return Object.fromEntries(Object.entries(data).filter(([k, v]) => /^[A-Z0-9]{1,8}$/.test(k) && typeof v === 'string' && /^#[0-9A-F]{6}$/i.test(v)).map(([k, v]) => [k, (v as string).toUpperCase()]))
  }

  async setTeamColor(code: string, color: string | null): Promise<Record<string, string>> {
    const dir = this.season ? this.seasonDir() : this.dir
    const c = cleanCode(code), all = await this.colorsIn(dir)
    if (color === null) delete all[c]
    else if (/^#[0-9A-F]{6}$/i.test(color)) all[c] = color.toUpperCase()
    else throw new Error(t('色が不正です: {0}', color))
    await mkdir(dir, { recursive: true })
    await writeJSON(join(dir, 'team-colors.json'), all)
    return this.teamColors()
  }

  // Team logos for title cards, one per team code, shared by every project: one chosen by hand
  // (logos/<CODE>.<ext>) wins; a team without one takes an add-on pack's, which goes with the pack.
  // Packs are taken in name order, a team's own code before the other codes a pack lists for it.
  async logos(): Promise<Record<string, TeamLogo>> {
    const out: Record<string, TeamLogo> = Object.fromEntries(Object.entries(await this.ownLogos()).map(([code, f]) => [code, { file: f }]))
    const packs = await this.packs()
    for (const other of [false, true]) {
      for (const pk of packs) {
        for (const l of pk.logos ?? []) {
          const path = this.packFile(pk.id, 'logos', l.file)
          if (!path) continue
          for (const code of other ? l.teams ?? [] : [l.team]) out[code] ??= { file: path, pack: pk.name }
        }
      }
    }
    return out
  }

  // The logos chosen by hand: code -> file name in logos/.
  // The season's own go over the library's; its file names are from logos/ too.
  private async ownLogos(): Promise<Record<string, string>> {
    const own = await this.logosIn(join(this.dir, 'logos'))
    if (!this.season) return own
    const season = Object.entries(await this.logosIn(join(this.seasonDir(), 'logos')))
    return { ...own, ...Object.fromEntries(season.map(([code, f]) => [code, join('..', 'seasons', safeId(this.season), 'logos', f)])) }
  }

  private async logosIn(dir: string): Promise<Record<string, string>> {
    if (!existsSync(dir)) return {}
    const out: Record<string, string> = {}
    for (const f of await readdir(dir)) {
      const m = /^([A-Z0-9]{1,8})\.(png|jpg|webp|gif|bmp)$/i.exec(f)
      if (m) out[m[1].toUpperCase()] = f
    }
    return out
  }

  async setLogo(code: string, file: string): Promise<void> {
    const ext = extname(file).slice(1).toLowerCase().replace('jpeg', 'jpg')
    if (!LOGO_EXT.includes(ext)) throw new Error(t('ロゴは画像（PNG・JPEG・WebP など）を選んでください'))
    await this.removeLogo(code)
    const dir = join(this.season ? this.seasonDir() : this.dir, 'logos')
    await mkdir(dir, { recursive: true })
    await copyFile(file, join(dir, `${cleanCode(code)}.${ext}`))
  }

  async removeLogo(code: string): Promise<void> {
    // With a season, its own logo only: the library's then shows again.
    const dir = join(this.season ? this.seasonDir() : this.dir, 'logos')
    const f = (await this.logosIn(dir))[cleanCode(code)]
    if (f) await rm(join(dir, f), { force: true })
  }

  async readLogo(code: string): Promise<Uint8Array | null> {
    const logo = (await this.logos())[cleanCode(code)]
    if (!logo) return null
    return new Uint8Array(await readFile(logo.pack === undefined ? join(this.dir, 'logos', logo.file) : logo.file))
  }

  // Packs shipped with the app (resources/packs, or vendor/packs in development): set once at start.
  static bundledPacks: string | null = null

  // Add-on packs (shared/pack.ts): addons/<id>/manifest.json and photos/, one folder per pack, and
  // the packs shipped with the app, unless the library has one of the same id (read in later).
  async packs(): Promise<PackInfo[]> {
    const own = await readPacks(join(this.dir, 'addons'))
    const shipped = Library.bundledPacks ? (await readPacks(Library.bundledPacks)).filter(b => !own.some(o => o.id === b.id)).map(b => ({ ...b, bundled: true as const })) : []
    return [...own, ...shipped].sort((a, b) => a.name.localeCompare(b.name))
  }

  // Reads a .vrpack (a zip) into addons/<id>/, replacing a pack with the same id. Only manifest.json
  // and the photos and logos it names are taken; the manifest may sit in one top folder (a zipped folder).
  async importPack(file: string): Promise<PackInfo> {
    return this.importPackData(new Uint8Array(await readFile(file)))
  }

  async importPackData(data: Uint8Array): Promise<PackInfo> {
    let zip: Record<string, Uint8Array>
    try { zip = unzipSync(data) } catch { throw new Error(t('パックを開けませんでした（.vrpack ではないようです）')) }
    const at = Object.keys(zip).find(k => /^([^/]+\/)?manifest\.json$/.test(k))
    if (!at) throw new Error(t('パックに manifest.json がありません'))
    const root = at.slice(0, -'manifest.json'.length)
    let m: PackManifest | null = null
    try { m = readManifest(JSON.parse(strFromU8(zip[at]))) } catch { /* reported below */ }
    if (!m) throw new Error(t('パックの manifest.json が読めません（形式・バージョン・id を確かめてください）'))
    if (m.id === LOCAL_PACK) throw new Error(t('id「{0}」はアプリが使うため、パックには使えません', LOCAL_PACK))
    const players = m.players.filter(p => zip[`${root}photos/${p.photo}`])
    const logos = (m.logos ?? []).filter(l => zip[`${root}logos/${l.file}`])
    if (!players.length && !m.names?.length && !logos.length) throw new Error(t('パックに使える写真もロゴもありません'))
    const tmp = join(this.dir, 'addons', `.${m.id}-${randomUUID()}`), to = join(this.dir, 'addons', m.id)
    await mkdir(join(tmp, 'photos'), { recursive: true })
    for (const photo of new Set(players.map(p => p.photo))) await writeFile(join(tmp, 'photos', photo), zip[`${root}photos/${photo}`])
    if (logos.length) await mkdir(join(tmp, 'logos'))
    for (const file of new Set(logos.map(l => l.file))) await writeFile(join(tmp, 'logos', file), zip[`${root}logos/${file}`])
    await writeJSON(join(tmp, 'manifest.json'), { ...m, players, logos: logos.length ? logos : undefined })
    await rm(to, { recursive: true, force: true })
    await rename(tmp, to)
    return { id: m.id, name: m.name, players, ...(m.names ? { names: m.names } : {}), ...(logos.length ? { logos } : {}) }
  }

  // Photos and caption names set in the app: kept in addons/local/ (shared/pack.ts LOCAL_PACK), one
  // of each per player; a new photo replaces the player's old one, file and all.
  private async local(): Promise<{ players: PackInfo['players']; names: NonNullable<PackInfo['names']> }> {
    const pk = (await this.packs()).find(p => p.id === LOCAL_PACK)
    return { players: pk?.players ?? [], names: pk?.names ?? [] }
  }

  private async localPlayers(): Promise<PackInfo['players']> {
    return (await this.local()).players
  }

  private async saveLocal(players: PackInfo['players'], names?: PackInfo['names']): Promise<void> {
    const dir = join(this.dir, 'addons', LOCAL_PACK)
    const keep = names ?? (await this.local()).names
    if (!players.length && !keep.length) { await rm(dir, { recursive: true, force: true }); return }
    await mkdir(dir, { recursive: true })
    await writeJSON(join(dir, 'manifest.json'), { format: 'volley-reel-pack', version: 1, id: LOCAL_PACK, name: LOCAL_PACK, players, ...(keep.length ? { names: keep } : {}) })
  }

  // The player's name on the caption in every video; null takes it away (the DVW's name again).
  async setPlayerCaption(tg: PhotoTarget, caption: string | null): Promise<void> {
    const { players, names } = await this.local()
    const n = caption?.trim()
    await this.saveLocal(players, [...names.filter(x => !isFor(x, tg)), ...(n ? [localName(tg, n)] : [])])
  }

  async setPlayerPhoto(tg: PhotoTarget, file: string): Promise<void> {
    const ext = extname(file).slice(1).toLowerCase().replace('jpeg', 'jpg')
    if (ext !== 'png' && ext !== 'jpg') throw new Error(t('写真は PNG か JPEG を選んでください'))
    const dir = join(this.dir, 'addons', LOCAL_PACK, 'photos')
    await mkdir(dir, { recursive: true })
    const photo = `${randomUUID()}.${ext}`
    await copyFile(file, join(dir, photo))
    const old = await this.localPlayers()
    await this.saveLocal([...old.filter(pp => !isFor(pp, tg)), localEntry(tg, photo)])
    for (const pp of old.filter(pp => isFor(pp, tg))) await rm(join(dir, pp.photo), { force: true })
  }

  async removePlayerPhoto(tg: PhotoTarget): Promise<void> {
    const old = await this.localPlayers()
    await this.saveLocal(old.filter(pp => !isFor(pp, tg)))
    for (const pp of old.filter(pp => isFor(pp, tg))) await rm(join(this.dir, 'addons', LOCAL_PACK, 'photos', pp.photo), { force: true })
  }

  async removePack(id: string): Promise<void> {
    if (!PACK_ID.test(id)) return
    await rm(join(this.dir, 'addons', id), { recursive: true, force: true })
  }

  private packPhotoPath(id: string, photo: string): string {
    const f = this.packFile(id, 'photos', photo)
    if (f) return f
    throw new Error(t('写真が見つかりません'))
  }

  // A file of a pack read in, or of one shipped with the app; null when there is none.
  private packFile(id: string, folder: 'photos' | 'logos', file: string): string | null {
    if (!PACK_ID.test(id) || !PACK_PHOTO.test(file)) return null
    const own = join(this.dir, 'addons', id), f = join(own, folder, file)
    if (existsSync(f)) return f
    const shipped = Library.bundledPacks && !existsSync(join(own, 'manifest.json')) ? join(Library.bundledPacks, id, folder, file) : null
    return shipped && existsSync(shipped) ? shipped : null
  }

  async readPackPhoto(id: string, photo: string): Promise<Uint8Array> {
    return new Uint8Array(await readFile(this.packPhotoPath(id, photo)))
  }

  // The photo copied into the project's assets (a project keeps its own pictures); its asset id.
  async usePackPhoto(id: string, photo: string, projectAssets: string): Promise<{ assetId: string; path: string }> {
    const from = this.packPhotoPath(id, photo)
    const assetId = `${randomUUID()}.${extname(photo).slice(1).toLowerCase().replace('jpeg', 'jpg')}`
    await mkdir(projectAssets, { recursive: true })
    await copyFile(from, join(projectAssets, assetId))
    return { assetId, path: from }
  }

  static async open(dir: string): Promise<Library> {
    const lib = new Library(dir)
    await mkdir(join(dir, 'matches'), { recursive: true })
    await mkdir(join(dir, 'cache'), { recursive: true })
    if (!existsSync(join(dir, 'library.json'))) await writeJSON(join(dir, 'library.json'), { version: 1, createdAt: new Date().toISOString() })
    const filtersFile = join(dir, 'filters.json')
    if (existsSync(filtersFile) || existsSync(`${filtersFile}.bak`)) {
      try {
        lib.filterList = cleanSavedFilters((await readJSON<unknown>(filtersFile)).data)
      } catch {
        lib.notices.push(t('全プロジェクト共通の保存条件が読めませんでした'))
      }
    }
    const rolesFile = join(dir, 'roles.json')
    if (existsSync(rolesFile) || existsSync(`${rolesFile}.bak`)) {
      try {
        lib.roleMap = cleanRoles((await readJSON<unknown>(rolesFile)).data) ?? {}
      } catch {
        lib.notices.push(t('選手のポジションのファイルが読めませんでした（DVW / VSM の選手表のポジションを使います）'))
      }
    }
    const templatesFile = join(dir, 'report-templates.json')
    if (existsSync(templatesFile) || existsSync(`${templatesFile}.bak`)) {
      try {
        lib.templateList = readTemplates((await readJSON<unknown>(templatesFile)).data)
      } catch {
        lib.notices.push(t('レポートのひな形のファイルが読めませんでした'))
      }
    }
    const rosterFile = join(dir, 'roster-edits.json')
    if (existsSync(rosterFile) || existsSync(`${rosterFile}.bak`)) {
      try {
        lib.rosterEditMap = cleanRosterEdits((await readJSON<unknown>(rosterFile)).data)
      } catch {
        lib.notices.push(t('選手表の修正のファイルが読めませんでした（スカウトファイルの選手表を使います）'))
      }
    }
    const seasonsFile = join(dir, 'seasons.json')
    if (existsSync(seasonsFile) || existsSync(`${seasonsFile}.bak`)) {
      try {
        lib.seasonList = cleanCodeTables((await readJSON<unknown>(seasonsFile)).data)
      } catch {
        lib.notices.push(t('シーズンのファイルが読めませんでした'))
      }
    }
    const sharedFile = join(dir, 'shared-defaults.json')
    if (existsSync(sharedFile) || existsSync(`${sharedFile}.bak`)) {
      try {
        lib.shared = cleanShared((await readJSON<Record<string, unknown>>(sharedFile)).data)
      } catch {
        lib.notices.push(t('全プロジェクト共通の設定が読めませんでした（アプリの標準を使います）'))
      }
    }
    for (const f of await liveNames(join(dir, 'matches'))) {
      try {
        const { data: m, fromBackup } = await readJSON<Match>(join(dir, 'matches', f))
        if (fromBackup) lib.notices.push(t('試合「{0}」のファイルが読めなかったため、1つ前の保存から復元しました', m.name))
        lib.matches.set(m.id, repairedDate(m))
      } catch {
        lib.notices.push(t('試合のファイル {0} が読めませんでした（ファイルはそのまま残しています）', f))
      }
    }
    // Matches saved before the result was kept get it now, once (a scout file that can't be read: next time).
    for (const m of lib.list()) if (!m.result && existsSync(m.dvwPath)) await lib.saveMatch(m).catch(() => {})
    // A rallies-only cut taken in before the library knew them (or made by the command line): marked once.
    for (const m of lib.list()) {
      if (m.rallyCut) continue
      const cut = await rallyCutOf(m.sourceVideoPath)
      if (cut) await lib.saveMatch({ ...m, rallyCut: cut }).catch(() => {})
    }
    // A cut made before serve marks came over with it: they come now, once, from its full match (in the
    // library or taken off it).
    let gone: Match[] | null = null // read once, when a cut first needs it
    for (const cut of lib.list()) {
      if (!cut.rallyCut || cut.serveMarks) continue
      const full = lib.list().find(o => samePath(o.sourceVideoPath, cut.rallyCut!.sourceVideo)) ?? (gone ??= await lib.deletedMatches()).find(o => samePath(o.sourceVideoPath, cut.rallyCut!.sourceVideo))
      if (!full?.serveMarks || !Object.keys(full.serveMarks).length) continue
      const report = rallyCutReportPath(cut.sourceVideoPath)
      const segs = existsSync(report) ? reportSegments(JSON.parse(await readFile(report, 'utf8'))) : null
      if (segs) await lib.takeServeMarks(cut.id, full, segs).catch(() => {})
    }
    return lib
  }

  info(): LibraryInfo {
    return { path: this.dir, matches: this.list(), missing: this.missing(this.list()) }
  }

  missing(ms: Match[]): MissingFiles {
    const out: MissingFiles = {}
    for (const m of ms) {
      const parts: MissingPart[] = []
      if (!existsSync(m.videoPath)) parts.push('video')
      if (!existsSync(m.dvwPath)) parts.push('dvw')
      if (parts.length) out[m.id] = parts
    }
    return out
  }

  // Points a match at its video or DVW after the file moved. A video is checked like on import
  // (and prepared again when it needs it); a DVW must parse and have plays. Returns a note for the user.
  // replace: the DVW is still there and another scout file of the same match takes its place (a
  // staff member's corrections merged into a new file); the scenes' clips find their plays again
  // when the project is read again (reel.ts relink).
  async relocate(id: string, part: MissingPart, path: string, progress: (p: ImportProgress) => void, replace = false): Promise<string> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    let next: Match, note: string
    if (part === 'dvw') {
      const dvw = await readScout(path)
      if (!dvw.plays.length) throw new Error(t('{0} にプレーがありません', basename(path)))
      const codes = dvw.teams.map(t => t.code).join('-'), was = m.teams.map(t => t.code).join('-')
      next = { ...m, dvwPath: path }
      note = replace
        ? (codes === was ? t('{0}: スカウトファイルを {1} に差し替えました', m.name, basename(path)) : t('{0}: スカウトファイルを {1} に差し替えました（チームが {2} から {3} に変わっています。別の試合でないか確認してください）', m.name, basename(path), was, codes))
        : (codes === was ? t('{0}: DVW / VSM の場所を更新しました', m.name) : t('{0}: DVW / VSM の場所を更新しました（チームが {1} から {2} に変わっています。別の試合でないか確認してください）', m.name, was, codes))
    } else {
      progress({ stage: 'probe', message: t('{0} を確認しています', basename(path)) })
      const info = await probe(path)
      const reason = await needsPrepare(path, info)
      let playable = path
      if (reason) {
        playable = join(this.dir, 'cache', `${safeId(id)}.mp4`)
        const what = reason === 'reencode' ? t('再生できる形式に変換') : t('音声トラックを除去')
        progress({ stage: 'prepare', message: t('{0}しています', what), ratio: 0 })
        await prepare(path, playable, reason, info.durationSec, ratio => progress({ stage: 'prepare', message: t('{0}しています', what), ratio }))
      }
      next = { ...m, sourceVideoPath: path, videoPath: playable, fps: info.fps, fpsStr: info.fpsStr, durationSec: info.durationSec, width: info.width, height: info.height }
      note = Math.abs(info.durationSec - m.durationSec) > 2
        ? t('{0}: 動画の場所を更新しました（長さが {1} から {2} に変わっています。別の動画でないか確認してください）', m.name, fmt(m.durationSec), fmt(info.durationSec))
        : t('{0}: 動画の場所を更新しました', m.name)
    }
    progress({ stage: 'save', message: t('保存しています') })
    await this.saveMatch(next)
    return note
  }

  async setCourt(id: string, court: CourtFit | null): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    if (court && !(court.corners?.length === 4 && court.corners.every(p => Number.isFinite(p?.x) && Number.isFinite(p?.y)) && (court.nearSet1 === '*' || court.nearSet1 === 'a') && (court.changeRule === undefined || CHANGE_RULES.includes(court.changeRule)) && (court.noSet5Change === undefined || typeof court.noSet5Change === 'boolean') && (court.set5Start === undefined || court.set5Start === 'same-as-set4' || court.set5Start === 'same-as-set1') && (court.set3Change === undefined || court.set3Change === 'same-as-set1' || court.set3Change === 'same-as-set2')))
      throw new Error(t('コートの四隅が不正です'))
    const { court: _old, ...rest } = m
    const next: Match = court ? { ...rest, court } : rest
    await this.saveMatch(next)
  }

  // How far the DVW's times sit from the video's (DVW time + offset = video time): set when the scout file's
  // times are off for this video, so every play of the match moves by the same amount.
  async setOffset(id: string, offsetSec: number): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    if (!Number.isFinite(offsetSec) || Math.abs(offsetSec) > Math.max(m.durationSec, 1)) throw new Error(t('ずれの秒数が不正です'))
    await this.saveMatch({ ...m, offsetSec: Math.round(offsetSec * 1000) / 1000 })
  }

  // This match's key time corrections by skill (skillShift.ts), over the settings'; null or none left: taken off.
  async setSkillShift(id: string, shift: Record<string, number> | null): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    const { skillShift: _old, ...rest } = m
    const clean = cleanMatchShift(shift, SKILL_CODES)
    await this.saveMatch(Object.keys(clean).length ? { ...rest, skillShift: clean } : rest)
  }

  // The picture's correction (videoLook.ts), for the preview and the export; null or all zeros: none.
  async setLook(id: string, look: VideoLook | null): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    const { look: _old, ...rest } = m
    const clean = cleanLook(look)
    await this.saveMatch(clean ? { ...rest, look: clean } : rest)
  }

  // A correction to one play's code (codeEdit.ts): the line, the file's code there, and the new one (the file's
  // code again takes the correction off). The scout file itself is never written.
  async setCodeEdit(id: string, line: number, from: string, patch: { to?: string; start?: string | null; end?: string | null }): Promise<void> {
    await this.setCodeEdits(id, [{ line, from, ...patch }])
  }

  // Several at once, and serve marks with them: saved together, or, when one is not in order, none.
  async setCodeEdits(id: string, list: CodePatch[], marks: Record<string, MarkPatch> = {}): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    let edits = m.codeEdits ?? []
    for (const { line, from, ...patch } of list) {
      const to = patch.to
      if (!Number.isInteger(line) || line < 0 || (to !== undefined && to !== from && to !== '' && !validCode(to))) throw new Error(t('コードの形が正しくありません: {0}', to ?? ''))
      if ([patch.start, patch.end].some(c => typeof c === 'string' && !/^(\d{4})?$/.test(c))) throw new Error(t('座標が正しくありません'))
      edits = withLineEdit(edits, line, from, patch)
    }
    const marked = Object.entries(marks).reduce((o, [fp, mark]) => withServeMark(o, fp, mark), m)
    const { codeEdits: _old, ...rest } = marked
    await this.saveMatch(edits.length ? { ...rest, codeEdits: edits } : rest)
  }

  // A play put in by hand after a file line, changed (same id) or taken off (code ''): codeEdit.ts ScoutInsert.
  async setInsert(id: string, ins: ScoutInsert): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    if (!ins.id || !Number.isInteger(ins.after) || ins.after < 0 || !Number.isFinite(ins.time) || (ins.code !== '' && !validCode(ins.code))
      || [ins.start, ins.end].some(c => c !== undefined && !/^(\d{4})?$/.test(c)))
      throw new Error(t('コードの形が正しくありません: {0}', ins.code))
    const inserts = withInsert(m.codeInserts, ins)
    const { codeInserts: _old, ...rest } = m
    await this.saveMatch(inserts.length ? { ...rest, codeInserts: inserts } : rest)
  }

  // Takes every correction off a match (the file is as it was all along).
  async clearScoutEdits(id: string): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    const { codeEdits: _e, codeInserts: _i, ...rest } = m
    await this.saveMatch(rest)
  }

  // The scout file with its corrections and the roster as the app shows it (rosterEdits.ts rosterOut) laid in,
  // written to a new file: a .dvw (from either kind, in the file's own text encoding, or UTF-8 when a name
  // needs it) or a .vsm (only from a .vsm). Returns how many corrections could not be placed.
  async exportScout(id: string, outPath: string, format: 'dvw' | 'vsm'): Promise<number> {
    const r = await this.correctedScout(id, format)
    await saveFile(outPath, Buffer.from(r.text, r.encoding))
    return r.skipped
  }

  // The scout file's text with its corrections and the roster laid in, as exportScout writes it: a .vsm stays
  // a .vsm unless a .dvw is asked for. encoding: how to write the text (latin1 keeps a code-page file's bytes).
  async correctedScout(id: string, format?: 'dvw' | 'vsm'): Promise<{ text: string; kind: 'dvw' | 'vsm'; encoding: 'latin1' | 'utf8'; skipped: number }> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    if (!existsSync(m.dvwPath)) throw new Error(t('{0}: DVW / VSM が見つかりません（{1}）', m.name, m.dvwPath))
    const { text, encoding } = decodeScout(await readFile(m.dvwPath))
    const edits = scoutEditsOf(m)
    const roster = rosterOut(await this.scout(m.dvwPath, edits), await this.parse(id))
    const kind = format ?? (isVsm(text) ? 'vsm' : 'dvw')
    if (kind === 'vsm') {
      if (!isVsm(text)) throw new Error(t('VSM で書き出せるのは、VolleyStation のファイル（.vsm）から取り込んだ試合だけです'))
      const r = vsmWithEdits(JSON.parse(text) as Vsm, edits)
      return { text: JSON.stringify(vsmWithRoster(r.vsm, roster)), kind, encoding: 'utf8', skipped: r.skipped }
    }
    const r = applyScoutEdits(scoutDvwText(text), edits)
    const out = dvwWithRoster(r.text, roster)
    // eslint-disable-next-line no-control-regex
    const latin1 = encoding !== 'utf8' && !/[^\u0000-ÿ]/.test(out)
    return { text: out, kind, encoding: latin1 ? 'latin1' : 'utf8', skipped: r.stale.edits.length + r.stale.inserts.length }
  }

  // A match made from another one's video (a rally cut, rallyCutJob.ts): its name, and the other's court grid,
  // picture correction and key time corrections, which hold for the same camera, and its season.
  // segs: the kept stretches, to bring the serves' hit and touch marks over too.
  async adoptFrom(id: string, from: Match, name: string, segs?: Segment[]): Promise<Match> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    const next: Match = { ...m, name, ...(from.court ? { court: from.court } : {}), ...(from.look ? { look: from.look } : {}), ...(from.skillShift ? { skillShift: from.skillShift } : {}), ...(from.season !== undefined ? { season: from.season, ...(from.seasonAuto ? { seasonAuto: true as const } : {}) } : {}) }
    await this.saveMatch(next)
    if (segs) await this.takeServeMarks(id, from, segs).catch(() => {})
    return this.matches.get(id) ?? next
  }

  // The serves' hit and touch marks of a full match, put on its rallies-only cut (moveToCut.ts), beside any
  // the cut has. Its serveMarks is left set (empty if none came over), so this is tried once.
  private async takeServeMarks(cutId: string, full: Match, segs: Segment[]): Promise<void> {
    const cut = this.matches.get(cutId)
    if (!cut) return
    const marks = full.serveMarks && Object.keys(full.serveMarks).length
      ? serveMarksToCut(full.serveMarks, { id: full.id, offsetSec: full.offsetSec, dvw: (await this.scoutOf(full)) ?? { plays: [] } }, { id: cut.id, offsetSec: cut.offsetSec, dvw: await this.parse(cut.id) }, segs).marks
      : {}
    await this.saveMatch({ ...this.matches.get(cutId) ?? cut, serveMarks: { ...marks, ...cut.serveMarks } })
  }

  // What a rallies-only cut was made from: the full match (also one since taken off the library), its scout,
  // and the stretches kept. null when the match is not a cut, or those can't be had.
  async cutSource(cut: Match): Promise<{ match: Match; dvw: Pick<ParsedDVW, 'plays'>; segs: Segment[] } | null> {
    if (!cut.rallyCut) return null
    const of = (m: Match) => m.id !== cut.id && samePath(m.sourceVideoPath, cut.rallyCut!.sourceVideo)
    const match = this.list().find(of) ?? (await this.deletedMatches()).find(of)
    const report = rallyCutReportPath(cut.sourceVideoPath)
    const segs = match && existsSync(report) ? reportSegments(JSON.parse(await readFile(report, 'utf8'))) : null
    return match && segs ? { match, dvw: (await this.scoutOf(match)) ?? { plays: [] }, segs } : null
  }

  // A match's scout as read with its corrections (also a match taken off the library), or null when its file
  // is gone or can't be read.
  async scoutOf(m: Match): Promise<ParsedDVW | null> {
    return existsSync(m.dvwPath) ? this.scout(m.dvwPath, scoutEditsOf(m)).catch(() => null) : null
  }

  // A serve's hit or touch on a match (serveMark.ts); null clears it.
  async setServeMark(id: string, fingerprint: string, patch: { hit?: number | null; touch?: number | null }): Promise<void> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    const next = withServeMark(m, fingerprint, patch)
    this.matches.set(id, next) // before the write, so a mark set right after builds on this one
    await this.saveMatch(next)
  }

  // Takes a match off the library: its file moves to matches/deleted/ (the video and the DVW are never
  // touched). Projects that list it stop searching it; scenes with its clips keep them, unplayable.
  // A match's own files on disk, for deleting them with it: its video, its scout file, the report beside a
  // rallies-only cut, and the library's playable copy. shared: those another match in the library also uses
  // (kept). Only files that are there.
  filesOf(id: string): { own: string[]; shared: string[] } {
    const m = this.matches.get(id)
    if (!m) return { own: [], shared: [] }
    const report = rallyCutReportPath(m.sourceVideoPath)
    // The scout file is not among them: it is small, and the original is wanted again (a league, another team).
    const list = [m.sourceVideoPath, ...(existsSync(report) ? [report] : []), ...(samePath(m.videoPath, m.sourceVideoPath) ? [] : [m.videoPath])]
      .filter((p, i, a) => existsSync(p) && a.findIndex(q => samePath(q, p)) === i)
    const others = [...this.matches.values()].filter(o => o.id !== id).flatMap(o => [o.sourceVideoPath, o.dvwPath, o.videoPath])
    const usedElsewhere = (p: string) => others.some(o => samePath(o, p))
    return { own: list.filter(p => !usedElsewhere(p)), shared: list.filter(usedElsewhere) }
  }

  async deleteMatch(id: string): Promise<void> {
    if (!this.matches.has(id)) return
    const f = join(this.dir, 'matches', `${safeId(id)}.json`)
    await mkdir(join(this.dir, 'matches', 'deleted'), { recursive: true })
    const gone = join(this.dir, 'matches', 'deleted', `${safeId(id)}-${Date.now()}.json`)
    if (await archiveJSON(f, gone)) this.deleted.set(id, gone)
    this.matches.delete(id)
  }

  // Every match taken off the library, as it was (each id's latest file in matches/deleted/).
  async deletedMatches(): Promise<Match[]> {
    const dir = join(this.dir, 'matches', 'deleted')
    if (!existsSync(dir)) return []
    const out = new Map<string, { m: Match; at: number }>()
    for (const f of (await readdir(dir)).filter(f => /-\d+\.json$/.test(f))) {
      const at = +f.slice(0, -5).split('-').pop()!
      try {
        const m = (await readJSON<Match>(join(dir, f))).data
        if (m?.id && (out.get(m.id)?.at ?? -1) < at) out.set(m.id, { m, at })
      } catch { /* left out */ }
    }
    return [...out.values()].map(x => x.m)
  }

  // A match taken off the library, as it was (its latest file in matches/deleted/), or undefined.
  async deletedMatch(id: string): Promise<Match | undefined> {
    const dir = join(this.dir, 'matches', 'deleted')
    if (!existsSync(dir)) return undefined
    const own = (await readdir(dir)).filter(f => f.startsWith(`${safeId(id)}-`) && /-\d+\.json$/.test(f)).sort((a, b) => +b.slice(0, -5).split('-').pop()! - +a.slice(0, -5).split('-').pop()!)
    for (const f of own) {
      try { return (await readJSON<Match>(join(dir, f))).data } catch { /* the next older one */ }
    }
    return undefined
  }

  // The library's rallies-only cut of a match's video (rallyCut.ts), if there is one.
  rallyCutFor(full: Match): Match | undefined {
    return [...this.matches.values()].find(m => m.id !== full.id && m.rallyCut && samePath(m.rallyCut.sourceVideo, full.sourceVideoPath))
  }

  // A match deleted since the app started, back in the library (its file moved back from deleted/).
  // False when it can't be: not deleted here, its file gone from deleted/, or a match of that id is back.
  async restoreMatch(id: string): Promise<boolean> {
    const gone = this.deleted.get(id), f = join(this.dir, 'matches', `${safeId(id)}.json`)
    if (!gone || !existsSync(gone) || this.matches.has(id) || existsSync(f)) return false
    await rename(gone, f)
    this.deleted.delete(id)
    this.matches.set(id, repairedDate((await readJSON<Match>(f)).data))
    return true
  }

  // Every save works the result out again (the scout file is read once and kept until it changes), so a
  // correction or another scout file shows on the library's row.
  private async saveMatch(m: Match): Promise<void> {
    const next = await this.withResult(m)
    await writeJSON(join(this.dir, 'matches', `${safeId(next.id)}.json`), next)
    this.matches.set(next.id, next)
  }

  // The match with its result as its scout file and corrections give it now; the one it had when the file can't be read.
  private async withResult(m: Match): Promise<Match> {
    let r
    try { r = matchResult(await this.scout(m.dvwPath, scoutEditsOf(m))) } catch { return m }
    const { result: _old, ...rest } = m
    return r ? { ...rest, result: r } : rest
  }

  list(): Match[] {
    return [...this.matches.values()].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.name.localeCompare(b.name))
  }

  getMatch(id: string): Match | undefined {
    return this.matches.get(id)
  }

  findBySources(videoPath: string, dvwPath: string): Match | undefined {
    return this.list().find(m => same(m.sourceVideoPath, videoPath) && same(m.dvwPath, dvwPath))
  }

  // Everyone in the library's matches, for making a pack. A DVW that can't be read is left out.
  async roster(): Promise<RosterPlayer[]> {
    const dvws = await Promise.all([...this.matches.keys()].map(id => this.parse(id).catch(() => null)))
    return rosterOf(dvws.filter(d => d !== null))
  }

  // Read from the DVW (plays are never saved, design §6), with each player under one key for the whole
  // library: the same team and jersey is the same person in every match (players.ts); then the
  // roster's fixes by hand (rosterEdits.ts).
  async parse(id: string): Promise<ParsedDVW> {
    const m = this.matches.get(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    if (!existsSync(m.dvwPath)) throw new Error(t('{0}: DVW / VSM が見つかりません（{1}）', m.name, m.dvwPath))
    const dvw = await this.scout(m.dvwPath, scoutEditsOf(m))
    // The file was written again under the same name: the row's result follows it.
    if (!sameResult(m.result, matchResult(dvw))) await this.saveMatch(this.matches.get(id) ?? m).catch(() => {})
    const all = await Promise.all(this.list().map(o => o.id === id ? dvw : this.scout(o.dvwPath, scoutEditsOf(o)).catch(() => null)))
    const edits = this.rosterEdits()
    const shown = applyRosterEdits(unifyPlayers(dvw, withAdded(playerIndex(all.filter(d => d !== null)), edits)), edits)
    const changes = rosterOutCount(rosterOut(dvw, shown))
    return changes ? { ...shown, rosterChanges: changes } : shown
  }

  private async scout(path: string, edits?: ScoutEdits): Promise<ParsedDVW> {
    const mtime = (await stat(path)).mtimeMs
    const key = edits && editCount(edits) ? `${path}|${JSON.stringify(edits)}` : path // a correction reads the file again
    const had = this.scouts.get(key)
    if (had?.mtime === mtime) return had.dvw
    const dvw = await readScout(path, edits)
    this.scouts.set(key, { mtime, dvw })
    return dvw
  }

  // Takes over a match from a pre-v3 project. Returns the library id to use: the same id, or the
  // id of a match already in the library with the same video and DVW (no duplicates).
  async adopt(m: Match): Promise<string> {
    if (this.matches.has(m.id)) return m.id
    const same = this.findBySources(m.sourceVideoPath, m.dvwPath)
    if (same) return same.id
    await this.saveMatch(m)
    return m.id
  }

  async importMatch(videoPath: string, dvwPath: string, progress: (p: ImportProgress) => void): Promise<Match> {
    const existing = this.findBySources(videoPath, dvwPath)
    if (existing) return existing
    const dvw = await readScout(dvwPath)
    if (!dvw.plays.length) throw new Error(t('{0} にプレーがありません', basename(dvwPath)))

    progress({ stage: 'probe', message: t('{0} を確認しています', basename(videoPath)) })
    const info = await probe(videoPath)
    const id = randomUUID()
    const reason = await needsPrepare(videoPath, info)
    let playable = videoPath
    if (reason) {
      playable = join(this.dir, 'cache', `${id}.mp4`)
      const what = reason === 'reencode' ? t('再生できる形式に変換') : t('音声トラックを除去')
      progress({ stage: 'prepare', message: t('{0}しています（{1}/{2}, audio={3}）', what, info.codec, info.pixFmt, info.audio.join(',') || 'none'), ratio: 0 })
      await prepare(videoPath, playable, reason, info.durationSec, ratio => progress({ stage: 'prepare', message: t('{0}しています', what), ratio }))
    }

    const warnings: string[] = []
    const first = dvw.plays[0].time, last = dvw.plays[dvw.plays.length - 1].time
    if (last > info.durationSec) {
      warnings.push(t('DVW / VSM の時刻（{0}〜{1}）が動画の長さ（{2}）を超えています。別の動画かオフセットのずれの可能性があります', fmt(first), fmt(last), fmt(info.durationSec)))
    }
    if (dvw.allHome) warnings.push(t('全プレーがホーム側で入力されています（全部ホーム入力）。チームの区別はできません'))

    const [home, away] = dvw.teams
    const date = matchDate(dvw.date, dvwPath)
    const cut = await rallyCutOf(videoPath)
    const match: Match = {
      id,
      name: `${date ?? scoutStem(dvwPath)} ${home.code}-${away.code}`,
      date,
      sourceVideoPath: videoPath,
      videoPath: playable,
      dvwPath,
      offsetSec: 0,
      fps: info.fps,
      fpsStr: info.fpsStr,
      durationSec: info.durationSec,
      width: info.width,
      height: info.height,
      teams: dvw.teams,
      allHome: dvw.allHome,
      warnings,
      importedAt: new Date().toISOString(),
      ...(cut ? { rallyCut: cut } : {}),
    }
    progress({ stage: 'save', message: t('保存しています') })
    await this.saveMatch(match)
    return match
  }

  // Bulk import, step 1: find DVWs and videos under the folders and propose pairs. Matches already
  // in the library are listed but marked, so a second scan of the same folders is harmless.
  async scan(folders: string[]): Promise<ScanResult> {
    const dvwPaths: string[] = [], videos: string[] = []
    for (const f of folders) await walk(f, 3, p => {
      const ext = extname(p).slice(1).toLowerCase()
      if (SCOUT_EXTENSIONS.includes(ext)) dvwPaths.push(p)
      else if (VIDEO_EXTENSIONS.includes(ext)) videos.push(p)
    })
    const infos: DvwInfo[] = []
    const unreadable: string[] = []
    for (const p of dvwPaths) {
      try {
        const d = await readScout(p)
        infos.push({ path: p, date: matchDate(d.date, p), home: d.teams[0].code, away: d.teams[1].code })
      } catch {
        unreadable.push(p)
      }
    }
    // The same match as a .dvw and a .vsm (VolleyStation writes both): the .vsm only.
    const key = (i: DvwInfo) => `${i.date}|${i.home}|${i.away}`
    const vsmKeys = new Set(infos.filter(i => extname(i.path).toLowerCase() === '.vsm').map(key))
    for (let k = infos.length - 1; k >= 0; k--) if (extname(infos[k].path).toLowerCase() === '.dvw' && vsmKeys.has(key(infos[k]))) infos.splice(k, 1)
    const held = this.list()
    const heldFiles = new Set(held.map(m => norm(m.dvwPath)))
    const pairs = pairFiles(infos, videos).map(p => ({
      dvwPath: p.dvw.path, date: p.dvw.date, home: p.dvw.home, away: p.dvw.away,
      video: p.video, score: p.score, note: p.note, inLibrary: heldFiles.has(norm(p.dvw.path))
        || alreadyHeld({ date: p.dvw.date, home: p.dvw.home, away: p.dvw.away, video: p.video }, held),
    }))
    return { pairs, videos, unreadable }
  }
}

// The objects' pictures from one assets folder to another, unless they are there already.
async function copyPictures(annotations: Annotation[], fromDir: string, toDir: string): Promise<void> {
  for (const a of annotations) {
    if (a.kind !== 'image' || !/^[0-9a-f-]{36}\.(png|jpg|webp|gif|bmp)$/.test(a.assetId)) continue
    const from = join(fromDir, a.assetId), to = join(toDir, a.assetId)
    if (existsSync(from) && !existsSync(to)) await copyFile(from, to)
  }
}

async function walk(dir: string, depth: number, visit: (p: string) => void): Promise<void> {
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return }
  for (const e of entries) {
    const p = join(dir, e.name)
    if (e.isDirectory()) { if (depth > 0 && !e.name.startsWith('.')) await walk(p, depth - 1, visit) }
    else visit(p)
  }
}

// Paths compare case-insensitively, with either slash, and however the system spells 濁点 (a Mac's
// file names can decompose them).
const norm = (p: string) => p.normalize('NFC').replace(/\\/g, '/').toLowerCase()
const same = (a: string, b: string) => norm(a) === norm(b)

// The packs in a folder: <id>/manifest.json (with its photos/ beside it); unreadable ones are left out.
async function readPacks(dir: string): Promise<PackInfo[]> {
  if (!existsSync(dir)) return []
  const out: PackInfo[] = []
  for (const id of await readdir(dir)) {
    const f = join(dir, id, 'manifest.json')
    if (!existsSync(f)) continue
    try {
      const m = readManifest(JSON.parse(await readFile(f, 'utf8')))
      if (m && m.id === id) out.push({ id: m.id, name: m.name, players: m.players, ...(m.names ? { names: m.names } : {}), ...(m.logos ? { logos: m.logos } : {}) })
    } catch { /* an unreadable pack is left out */ }
  }
  return out
}
