// Project folder (v3): project.json (name, our team codes, which library matches it
// uses) and reels/. Matches live in the library and are referenced by id. A pre-v3 project (with
// its own matches/) is migrated on open: its matches move into the library under the same ids.
import { mainSeason } from '../shared/matchSeason'
import { readTeamRuns } from '../shared/rotationRuns'
import { readCodeCharts } from '../shared/attackCodeCharts'
import { readLayouts } from '../shared/sheetSlots'
import { readContents, readSavedReports } from '../shared/customReport'
import { readBands, type ReportBands } from '../shared/reportBands'
import { cleanLineColors, cleanPointScale, type ChartLineColors } from '../shared/chart'
import { cleanGridOpacity, cleanStrikeHeights, cleanTabLook, type StrikeHeights, type TabLook } from '../shared/court'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { cleanSavedFilters, splitSavedFilters, type SavedFilter } from '../shared/filter'
import { cleanHeadline, type HeadlineStyle } from '../shared/annotation'
import { overlaySettings, type OverlayPatch, type OverlayTheme } from '../shared/overlay'
import { cleanRange, withAllMarkers, type RangeDefaults, type Reel } from '../shared/reel'
import { moveClipsToCut } from '../shared/moveToCut'
import { rallyCutReportPath, reportSegments } from '../shared/rallyCut'
import { newVideo, type Video } from '../shared/video'
import type { Match, ParsedDVW, PlayerRole, ProjectInfo, ProjectSettings } from '../shared/types'
import { cleanRoles } from '../shared/roles'
import type { Library } from './library'
import { SHARED_GROUPS, SHARED_GROUP_NAMES, cleanGroups, cleanShared, groupsWithValues, resolveShared, splitShared, validTheme, type SharedGroup } from '../shared/sharedSettings'
import { archiveJSON, liveNames, readJSON, safeId, writeJSON } from './store'
import { t } from '../shared/i18n'

// A scene's or video's file into deleted/, its .bak first: a list read at the same moment then finds
// no backup to bring the deleted file back from (readJSON restores a missing file from its .bak).
async function moveToDeleted(dir: string, id: string): Promise<void> {
  const f = join(dir, `${safeId(id)}.json`), to = join(dir, 'deleted', `${safeId(id)}-${Date.now()}.json`)
  await archiveJSON(f, to)
}

const DEFAULT_SETTINGS: ProjectSettings = { ourTeamCodes: ['HTH'] }

interface ProjectFile {
  version: 2
  name: string
  ourTeamCodes: string[]
  playerAliases: Record<string, string> // the old 名寄せ table: no longer used, kept as saved
  theme?: OverlayTheme
  filters?: SavedFilter[] // the conditions naming players; the others are the library's (filter.ts splitSavedFilters)
  headline?: HeadlineStyle
  lineColors?: ChartLineColors
  pointColors?: ChartLineColors
  pointScale?: number
  tabLook?: TabLook
  gridOpacity?: number
  strikeHeights?: StrikeHeights
  rotationRuns?: ProjectSettings['rotationRuns']
  sheetLayouts?: ProjectSettings['sheetLayouts']
  attackCodeCharts?: ProjectSettings['attackCodeCharts']
  reportContent?: ProjectSettings['reportContent']
  reportSaved?: ProjectSettings['reportSaved']
  reportBands?: ProjectSettings['reportBands']
  roles?: Record<string, PlayerRole> // only in projects from before positions were kept in the library: moved there on open
  overlay?: OverlayPatch
  range?: Partial<RangeDefaults>
  projectOnly: SharedGroup[] // the shared settings' groups kept here; the others are the library's
  codeTable?: string // the attack code table's id (this computer's, shared/codeTable.ts)
  matchIds: string[]
  scenesVersion?: number // 1 = videos exist (v3 step 2); older projects get one video per reel
}

export class Project {
  private file: ProjectFile = { version: 2, name: '', ...DEFAULT_SETTINGS, playerAliases: {}, projectOnly: [], matchIds: [] }
  // Problems found while loading (recovered or unreadable files), shown once by the renderer.
  notices: string[] = []

  private constructor(readonly dir: string, private library: Library) {}

  static async create(dir: string, library: Library, init: { name: string; ourTeamCodes: string[]; matchIds: string[] }): Promise<Project> {
    if (existsSync(join(dir, 'project.json')) || existsSync(join(dir, 'project.json.bak'))) throw new Error(t('このフォルダにはすでにプロジェクトがあります。「開く」で開いてください'))
    const p = new Project(dir, library)
    await makeFolders(dir)
    p.file = { version: 2, name: init.name.trim() || basename(dir), ourTeamCodes: cleanCodes(init.ourTeamCodes).slice(0, 1), playerAliases: {}, projectOnly: [], matchIds: [...new Set(init.matchIds)], scenesVersion: 1 }
    p.file.codeTable = mainSeason(p.file.matchIds.flatMap(id => library.getMatch(id) ?? []), library.seasons())?.id // its matches' season
    await p.save()
    return p
  }

  static async open(dir: string, library: Library): Promise<Project> {
    const p = new Project(dir, library)
    const file = join(dir, 'project.json')
    if (!existsSync(file) && !existsSync(`${file}.bak`)) throw new Error(t('プロジェクトが見つかりません（project.json がありません）'))
    await makeFolders(dir)
    const { data: saved, fromBackup } = await readJSON<Partial<ProjectFile> & { version?: number }>(file)
    if (fromBackup) p.notices.push(t('プロジェクトの設定ファイルが読めなかったため、1つ前の保存から復元しました'))
    p.file = {
      version: 2,
      name: saved.name || basename(dir),
      // One target team per project: older projects with several codes keep the first.
      ourTeamCodes: Array.isArray(saved.ourTeamCodes) && saved.ourTeamCodes.length ? saved.ourTeamCodes.slice(0, 1) : DEFAULT_SETTINGS.ourTeamCodes,
      playerAliases: saved.playerAliases && typeof saved.playerAliases === 'object' ? saved.playerAliases : {},
      ...(validTheme(saved.theme) ? { theme: saved.theme } : {}),
      filters: cleanSavedFilters(saved.filters),
      headline: cleanHeadline(saved.headline),
      lineColors: cleanLineColors(saved.lineColors),
      pointColors: cleanLineColors(saved.pointColors),
      pointScale: cleanPointScale(saved.pointScale),
      tabLook: cleanTabLook(saved.tabLook),
      gridOpacity: cleanGridOpacity(saved.gridOpacity),
      strikeHeights: cleanStrikeHeights(saved.strikeHeights),
      rotationRuns: readTeamRuns(saved.rotationRuns),
      ...(typeof saved.codeTable === 'string' && saved.codeTable ? { codeTable: saved.codeTable } : {}),
      sheetLayouts: readLayouts(saved.sheetLayouts),
      attackCodeCharts: readCodeCharts(saved.attackCodeCharts),
      reportContent: readContents(saved.reportContent),
      reportSaved: readSavedReports(saved.reportSaved),
      reportBands: keptBands(saved.reportBands),
      roles: cleanRoles(saved.roles),
      ...(saved.overlay && typeof saved.overlay === 'object' ? { overlay: overlaySettings(saved.overlay) } : {}),
      ...(Object.keys(cleanRange(saved.range)).length ? { range: cleanRange(saved.range) } : {}),
      // Before shared settings a project kept every one itself: those it has stay its own, so it looks as it did.
      projectOnly: cleanGroups(saved.projectOnly) ?? groupsWithValues(cleanShared(saved as Record<string, unknown>)),
      matchIds: Array.isArray(saved.matchIds) ? saved.matchIds : [],
      scenesVersion: saved.scenesVersion,
    }
    if ((saved.version ?? 1) < 2) await p.migrateV1()
    if (!p.file.scenesVersion) await p.migrateToVideos()
    // Saved conditions without players are shared, kept in the library: a project's own move there.
    const { shared: sharedFilters, own: ownFilters } = splitSavedFilters(p.file.filters ?? [])
    if (sharedFilters.length) {
      await library.adoptFilters(sharedFilters)
      p.file.filters = ownFilters
      await p.save()
    }
    // Positions are the player's, kept in the library: a project's own move there.
    if (p.file.roles) {
      const differ = await library.adoptRoles(p.file.roles)
      if (differ) p.notices.push(t('このプロジェクトで選んだポジションのうち {0} 人は、ほかのプロジェクトで別のポジションが選ばれていたため、そちらを使います', differ))
      p.file.roles = undefined
      await p.save()
    }
    await p.followRallyCuts()
    const missing = p.file.matchIds.filter(id => !library.getMatch(id))
    if (missing.length) p.notices.push(t('倉庫に見つからない試合が {0} 件あります（倉庫を変えた可能性があります）', missing.length))
    return p
  }

  // A match this project lists that was taken off the library after a rallies-only cut of it was made (the
  // full video deleted to save room): the project uses the cut instead, and its scenes' clips move onto it
  // (moveToCut.ts; the full scout may be gone too, so the clips' fingerprints find the plays). Before
  // anything is written, project.json and the scenes are copied to backup/<time>/.
  private async followRallyCuts(): Promise<void> {
    const swaps: { from: Match; to: Match }[] = []
    for (const id of this.file.matchIds) {
      if (this.library.getMatch(id)) continue
      const from = await this.library.deletedMatch(id)
      const to = from && this.library.rallyCutFor(from)
      if (from && to) swaps.push({ from, to })
    }
    if (!swaps.length) return
    const backup = join(this.dir, 'backup', new Date().toISOString().replace(/[:.]/g, '-'))
    await mkdir(join(backup, 'reels'), { recursive: true })
    if (existsSync(join(this.dir, 'project.json'))) await copyFile(join(this.dir, 'project.json'), join(backup, 'project.json'))
    for (const f of (await readdir(join(this.dir, 'reels'))).filter(f => f.endsWith('.json'))) await copyFile(join(this.dir, 'reels', f), join(backup, 'reels', f))

    let reels = await this.listReels(), moved = 0, left = 0
    const unmoved: string[] = []
    for (const { from, to } of swaps) {
      const report = rallyCutReportPath(to.sourceVideoPath)
      const segs = existsSync(report) ? reportSegments(JSON.parse(await readFile(report, 'utf8'))) : null
      if (segs && reels.some(r => Object.values(r.clips).some(c => c.matchId === from.id))) {
        // The full scout, if it is still on disk, knows plays put in or corrected by hand; without it the clips' fingerprints stand in.
        const r = moveClipsToCut(reels, { id: from.id, offsetSec: from.offsetSec, dvw: (await this.library.scoutOf(from)) ?? { plays: [] } }, { id: to.id, offsetSec: to.offsetSec, dvw: await this.library.parse(to.id) }, segs)
        for (const n of r.changed) await this.saveReel(n)
        reels = r.reels
        moved += r.moved
        left += r.problems.filter(x => x.kind === 'noPlay').length
      } else if (!segs) unmoved.push(to.name)
      this.file.matchIds = this.file.matchIds.flatMap(id => id !== from.id ? [id] : this.file.matchIds.includes(to.id) ? [] : [to.id])
    }
    await this.save()
    this.notices.push(t('倉庫から消したフル動画の試合 {0} 件を、ラリー版に差し替えました: {1}。シーンのクリップ {2} 本をラリー版に移しました（前の状態は backup フォルダに控えてあります）', swaps.length, swaps.map(s => s.to.name).join('、'), moved))
    if (left) this.notices.push(t('ラリー版のスカウトに同じプレーが見つからなかったクリップが {0} 本あります。消したフル動画のまま（再生できません）です', left))
    if (unmoved.length) this.notices.push(t('{0} は、ラリーだけの動画を作ったときの .segments.json が見つからないため、クリップを移せませんでした', unmoved.join('、')))
  }

  // v1 projects kept matches/<id>.json themselves. Hand them to the library, keep the old folder
  // renamed (never deleted), and remember the ids. A match the library already has (same video and
  // DVW) is not duplicated: the project's reels are re-pointed to the library's id instead.
  private async migrateV1(): Promise<void> {
    const old = join(this.dir, 'matches')
    if (existsSync(old)) {
      const remap = new Map<string, string>()
      for (const f of await readdir(old)) {
        if (!f.endsWith('.json')) continue
        try {
          const { data } = await readJSON<Match>(join(old, f))
          const id = await this.library.adopt(data)
          if (id !== data.id) remap.set(data.id, id)
          if (!this.file.matchIds.includes(id)) this.file.matchIds.push(id)
        } catch {
          this.notices.push(t('古い形式の試合ファイル {0} を移せませんでした', f))
        }
      }
      if (remap.size) {
        for (const r of await this.listReels()) {
          let changed = false
          for (const c of Object.values(r.clips)) { const to = remap.get(c.matchId); if (to) { c.matchId = to; changed = true } }
          if (changed) await this.saveReel(r)
        }
      }
      await rename(old, join(this.dir, `matches.v1-${Date.now()}`))
      this.notices.push(t('古い形式のプロジェクトでした。試合 {0} 件を倉庫に移しました', this.file.matchIds.length))
    }
    await this.save()
  }

  // Before videos existed, each reel was exported on its own. Keep that: one video per reel, with
  // the reel's overlay look (now a video setting). Reels themselves become scenes unchanged.
  private async migrateToVideos(): Promise<void> {
    const reels = await this.listReels()
    for (const r of reels) {
      const legacy = (r as Reel & { overlay?: Video['overlay'] }).overlay
      await this.saveVideo(newVideo(r.name, [r.id], { ...(legacy ?? {}), titleCard: { sceneCards: false, ...(legacy?.titleCard ?? {}) } }))
    }
    if (reels.length) this.notices.push(t('リールはシーンになりました。これまでどおり書き出せるよう、リール1本ごとに同じ名前の動画を作りました（{0} 本）', reels.length))
    this.file.scenesVersion = 1
    await this.save()
  }

  async listVideos(): Promise<Video[]> {
    const out: Video[] = []
    for (const f of await liveNames(join(this.dir, 'videos'))) {
      try {
        const { data, fromBackup } = await readJSON<Video>(join(this.dir, 'videos', f))
        if (fromBackup) this.notices.push(t('動画「{0}」のファイルが読めなかったため、1つ前の保存から復元しました', data.name))
        out.push(data)
      } catch {
        if (!existsSync(join(this.dir, 'videos', f)) && !existsSync(join(this.dir, 'videos', `${f}.bak`))) continue // deleted while the list was read
        this.notices.push(t('動画のファイル {0} が読めませんでした（ファイルはそのまま残しています）', f))
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }

  async saveVideo(v: Video): Promise<void> {
    await writeJSON(join(this.dir, 'videos', `${safeId(v.id)}.json`), v)
  }

  async deleteVideo(id: string): Promise<void> {
    await moveToDeleted(join(this.dir, 'videos'), id)
  }

  get name(): string { return this.file.name }

  info(): ProjectInfo {
    const matches = this.file.matchIds.map(id => this.library.getMatch(id)).filter((m): m is Match => !!m)
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.name.localeCompare(b.name))
    return {
      path: this.dir, name: this.file.name, matches, matchIds: [...this.file.matchIds],
      settings: { ourTeamCodes: this.file.ourTeamCodes, ...(this.file.gridOpacity ? { gridOpacity: this.file.gridOpacity } : {}),...(this.file.strikeHeights ? { strikeHeights: this.file.strikeHeights } : {}), ...(this.file.rotationRuns ? { rotationRuns: this.file.rotationRuns } : {}), ...(this.file.codeTable ? { codeTable: this.file.codeTable } : {}), ...(this.file.sheetLayouts ? { sheetLayouts: this.file.sheetLayouts } : {}), ...(this.file.attackCodeCharts ? { attackCodeCharts: this.file.attackCodeCharts } : {}), ...(this.file.reportContent ? { reportContent: this.file.reportContent } : {}), ...(this.file.reportSaved ? { reportSaved: this.file.reportSaved } : {}), ...(this.file.reportBands ? { reportBands: this.file.reportBands } : {}), ...(this.library.reportTemplates().length ? { reportTemplates: this.library.reportTemplates() } : {}), ...(Object.keys(this.library.roles()).length ? { roles: this.library.roles() } : {}), filters: [...this.library.savedFilters(), ...(this.file.filters ?? [])], ...(this.file.range ? { range: this.file.range } : {}),
        ...resolveShared(cleanShared(this.file as unknown as Record<string, unknown>), this.file.projectOnly, this.library.sharedSettings()), projectOnly: [...this.file.projectOnly] },
      shared: this.library.sharedSettings(),
      missing: this.library.missing(matches),
    }
  }

  // Any match in the library, not only the target ones: a scene's clips keep their match (and play,
  // export, caption) when it is taken off the project's list, which is only what the list searches.
  getMatch(id: string): Match | undefined {
    return this.library.getMatch(id)
  }

  parse(id: string): Promise<ParsedDVW> {
    if (!this.library.getMatch(id)) throw new Error(t('この試合は倉庫にありません: {0}', id))
    return this.library.parse(id)
  }

  async rename(name: string): Promise<void> {
    const n = name.trim()
    if (!n) throw new Error(t('プロジェクト名が空です'))
    this.file.name = n
    await this.save()
  }

  async setMatches(ids: string[]): Promise<void> {
    this.file.matchIds = [...new Set(ids)].filter(id => this.library.getMatch(id))
    await this.save()
  }

  async saveSettings(s: ProjectSettings): Promise<void> {
    this.file.ourTeamCodes = cleanCodes(s.ourTeamCodes).slice(0, 1)
    if (s.filters) {
      const { shared, own } = splitSavedFilters(cleanSavedFilters(s.filters))
      this.file.filters = own
      if (JSON.stringify(shared) !== JSON.stringify(this.library.savedFilters())) await this.library.setSavedFilters(shared)
    }
    // The shared settings: the project's own groups here, a change to the others in the library.
    // A project that keeps no theme of its own and has none shared keeps the one it is given here.
    const projectOnly = cleanGroups(s.projectOnly) ?? this.file.projectOnly
    const { own, sharedPatch } = splitShared(cleanShared(s as unknown as Record<string, unknown>), projectOnly, this.library.sharedSettings())
    this.file.projectOnly = projectOnly
    for (const g of SHARED_GROUP_NAMES) for (const k of SHARED_GROUPS[g]) (this.file as unknown as Record<string, unknown>)[k] = own[k]
    if (sharedPatch) await this.library.setShared(sharedPatch)
    this.file.gridOpacity = cleanGridOpacity(s.gridOpacity)
    this.file.strikeHeights = cleanStrikeHeights(s.strikeHeights)
    this.file.rotationRuns = readTeamRuns(s.rotationRuns)
    this.file.codeTable = typeof s.codeTable === 'string' && s.codeTable ? s.codeTable : undefined
    this.file.sheetLayouts = readLayouts(s.sheetLayouts)
    this.file.attackCodeCharts = readCodeCharts(s.attackCodeCharts)
    this.file.reportContent = readContents(s.reportContent)
    this.file.reportSaved = readSavedReports(s.reportSaved)
    this.file.reportBands = keptBands(s.reportBands)
    if (s.reportTemplates && JSON.stringify(s.reportTemplates) !== JSON.stringify(this.library.reportTemplates())) await this.library.setReportTemplates(s.reportTemplates)
    const roles = cleanRoles(s.roles) ?? {}
    if (JSON.stringify(roles) !== JSON.stringify(this.library.roles())) await this.library.setRoles(roles)
    const range = cleanRange(s.range)
    this.file.range = Object.keys(range).length ? range : undefined
    await this.save()
  }

  // One file per reel (design §5), so a bad write can only ever cost one reel.
  async listReels(): Promise<Reel[]> {
    const out: Reel[] = []
    for (const f of await liveNames(join(this.dir, 'reels'))) {
      try {
        const { data, fromBackup } = await readJSON<Reel>(join(this.dir, 'reels', f))
        if (fromBackup) this.notices.push(t('シーン「{0}」のファイルが読めなかったため、1つ前の保存から復元しました', data.name))
        out.push(withAllMarkers(data))
      } catch {
        if (!existsSync(join(this.dir, 'reels', f)) && !existsSync(join(this.dir, 'reels', `${f}.bak`))) continue // deleted while the list was read
        this.notices.push(t('シーンのファイル {0} が読めませんでした（ファイルはそのまま残しています）', f))
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }

  takeNotices(): string[] {
    return [...this.library.notices.splice(0), ...this.notices.splice(0)]
  }

  async saveReel(r: Reel): Promise<void> {
    await writeJSON(join(this.dir, 'reels', `${safeId(r.id)}.json`), r)
  }

  // A clip's voice-over (narration/<clip id>-<time>.webm). A new take is a new file, so undoing back to
  // the old one still finds it; the folder is the project's own.
  async saveNarration(clipId: string, data: Buffer): Promise<string> {
    const file = `${safeId(clipId)}-${Date.now()}.webm`
    await mkdir(join(this.dir, 'narration'), { recursive: true })
    await writeFile(join(this.dir, 'narration', file), data)
    return file
  }

  async readNarration(file: string): Promise<Buffer> {
    if (basename(file) !== file) throw new Error(`invalid narration file: ${file}`)
    return readFile(join(this.dir, 'narration', file))
  }

  // Deleting moves the file to reels/deleted/ rather than erasing it.
  async deleteReel(id: string): Promise<void> {
    await moveToDeleted(join(this.dir, 'reels'), id)
  }

  private save(): Promise<void> {
    return writeJSON(join(this.dir, 'project.json'), this.file)
  }
}

async function makeFolders(dir: string): Promise<void> {
  await mkdir(join(dir, 'reels', 'deleted'), { recursive: true })
  await mkdir(join(dir, 'videos', 'deleted'), { recursive: true })
}


function keptBands(v: unknown): ReportBands | undefined {
  const bands = readBands(v)
  return Object.keys(bands).length ? bands : undefined
}

function cleanCodes(codes: string[]): string[] {
  return [...new Set(codes.map(c => c.trim().toUpperCase()).filter(Boolean))]
}
