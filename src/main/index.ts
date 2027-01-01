import { CloseGuard } from './closeGuard'
import { CloseQuestion, stopWork } from './closeWork'
import { saveFile } from './saveFile'
import { createReadStream, existsSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { writeJSON } from './store'
import { basename, dirname, extname, join, normalize } from 'node:path'
import { tmpdir } from 'node:os'
import { folderName, uniqueName } from '../shared/folderName'
import { cleanLook, type VideoLook } from '../shared/videoLook'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, app, clipboard, dialog, ipcMain, nativeImage, protocol, safeStorage, shell } from 'electron'
import { APP_NAME } from '../shared/edition'
import { Account, AccountFailure, ENFORCED, LEASE_PUBLIC_KEY } from './account'
import { FREE_MATCHES, WEB_ADMIN_URL, WEB_URL, type PortalResult, type TeamAction } from '../shared/account'
import type { Annotation } from '../shared/annotation'
import type { CourtFit } from '../shared/court'
import type { MarkPatch } from '../shared/serveMark'
import type { CodePatch, ScoutInsert } from '../shared/codeEdit'
import type { RosterEdits } from '../shared/rosterEdits'
import { readManifest, type PackManifest, type PhotoTarget } from '../shared/pack'
import { strToU8, zipSync } from 'fflate'
import type { Reel } from '../shared/reel'
import type { Video } from '../shared/video'
import type { CompareSession, CompareSource } from '../shared/videoCompare'
import { runLength, type CompareExportJob, type CompareExportSide, type CompareRunSide } from '../shared/compareExport'
import type { ExportJob, ImportProgress, Match, ParsedDVW, PickedAsset, ProjectInit, ProjectSettings, ProjectSummary, SlideFile, PlayerRole, Side } from '../shared/types'
import { Exporter } from './export'
import { assertNotInUse, assertSafeOutputs, matchSourcePaths } from './outputSafety'
import { printPdf } from './printPdf'
import { RallyCutter, estimateRallyCut, scoutPathFor } from './rallyCutJob'
import { BlockJob } from '../internal/blockJob'
import { ReceptionJob } from '../internal/receptionJob'
import { SetTempoJob } from '../internal/setTempoJob'
import { EyeJob, type EyeVideo } from '../internal/eyeJob'
import { gridModel } from '../internal/ballDetect'
import { halfOf } from '../internal/modelThread'
import type { TempoEvent } from '../internal/setTempo'
import { holdBackground } from '../internal/modelThread'
import { asUserWork, userWorkRunning } from './userWork'
import type { ReceptionEvent } from '../internal/receptionSpots'
import { rallyCutReportPath, reportSegments, type RallyCutJob } from '../shared/rallyCut'
import { RELEASES_PAGE, checkNow, installUpdate, startUpdates, updateLogPath } from './updater'
import { Library } from './library'
import { ffmpegBin } from './ffmpegPath'
import { modelsRunning, modelsStopping, onModelTrouble, processHost, setModelLauncher, stopModels } from './modelProcess'
import { ballModel, canReadServes, readSides } from './serveSides'
import { CompareStore } from './compare'
import { Project } from './project'
import { readSettings, recentForHome, recentProjects, rememberProject, renameRecent, saveSettings } from './appSettings'
import { readCodeFiles } from './codeTables'
import { defenceAverage } from '../shared/defenceReport'
import { winFactorsAverage } from '../shared/winFactors'
import { lastFolder, rememberFolder, type ExportKind } from '../shared/exportFolders'
import { corruptFirstReel, registerSmokeIpc, runSmoke, type SmokeContext } from './smokeRun'
import { grabFrame, probe, rawFrame, setPlayCheck } from './media'
import { makePlayCheck } from './playCheck'
import { setMacMenu } from './macMenu'
import { DETECT_H, DETECT_W, detectCourt } from '../shared/courtDetect'
import { getLang, setLang, systemLang, t, type Lang } from '../shared/i18n'
import { stripDevEnv } from './devEnv'
import { PING_EVERY_MS, sendPing } from './ping'
import { ErrorLog } from './errorLog'
import { ScreenRecovery } from './screenRecovery'

// An installed copy ignores the development-only variables (devEnv.ts): no self-check mode, no
// accounts switched off, no other lease key, no other page in the window. Nothing reads them before
// this line (the imports above only define things).
if (app.isPackaged) stripDevEnv(process.env)

// media://<matchId>/ streams that match's video with Range support, so <video> can seek.
protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } },
])

// Chromium pauses muted, video-only media when the window is hidden or covered (and Windows
// occlusion tracking counts a window behind another app as hidden). This is an editor: a
// through-play must keep going while the user looks at another window.
app.commandLine.appendSwitch('disable-background-media-suspend')
// The name in package.json stays volley-reel (electron-builder.yml says why), and on Windows nothing
// shows it. A Mac's default menu does ("Quit ..."): fix the settings folder first, as it follows the name.
if (process.platform === 'darwin') { app.setPath('userData', app.getPath('userData')); app.setName(APP_NAME) }
// A self-check keeps its own window state (panel tabs, the court's look), apart from everyday use.
if (process.env.VR_SMOKE) app.setPath('userData', join(tmpdir(), 'volley-reel-smoke'))
// The memory smoke check forces a GC before each heap sample.
if (process.env.VR_SMOKE_MEM) app.commandLine.appendSwitch('js-flags', '--expose-gc')
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

let library: Library | null = null
const startupNotices: string[] = []
let project: Project | null = null
let lastCompareDir: string | null = null
let compares!: CompareStore // set when the app is ready
const exporter = new Exporter()
const rallyCutter = new RallyCutter()
// The model and runtime that find people in the video ship in resources/detector; a development build reads them from a folder.
const detectorDir = () => (app.isPackaged ? join(process.resourcesPath, 'detector') : process.env.VR_BLOCK_DIR || 'C:/video/blocker-spots')
// The ball model beside them; a development build takes the copy npm run detector downloads.
const serveBallModel = () => (app.isPackaged ? ballModel(detectorDir()) : join(app.getAppPath(), 'vendor', 'dl', 'ball.onnx'))
// ブロック位置・レセプション位置 (チーム専用). Reading in the background steps aside while the user's own heavy work runs.
holdBackground(() => userWorkRunning() || exporter.running || rallyCutter.running || eyeJob.running)
const blockJob = new BlockJob(detectorDir, () => lib().dir)
const gridFile = () => (app.isPackaged ? gridModel(detectorDir()) : halfOf(join(app.getAppPath(), 'vendor', 'dl', 'ball-grid.onnx')))
const setTempoJob = new SetTempoJob(detectorDir, gridFile, () => lib().dir)
const eyeJob = new EyeJob(detectorDir, gridFile, blockJob)
const receptionJob = new ReceptionJob(detectorDir, () => lib().dir, m => lib().cutSource(m))
let preparingExport = false // the page is drawing an export's overlays, or is between the videos of a run
let preparingCompare = false // a comparison's videos are being made playable before its export
let updating = false // restarting into a downloaded update (the renderer saved already)
let win: BrowserWindow | null = null
// One installed copy at a time: starting it again (a double click, say) brings the open window forward
// instead. Two copies also fetched the same update into the same folder at once and spoiled each
// other's download. Development runs aren't held to it: they share the settings folder with an
// installed copy and run beside it.
const onlyCopy = !app.isPackaged || app.requestSingleInstanceLock()
if (!onlyCopy) app.exit(0)
else app.on('second-instance', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.focus() })
// What goes wrong goes to error.log (errorLog.ts). A development run, which shares the folder, has its own.
const errors = new ErrorLog(join(app.getPath('logs'), app.isPackaged ? 'error.log' : 'error-dev.log'))
if (onlyCopy) { // the second copy, on its way out, is not a run
  errors.start(`${app.getVersion()} ${process.platform} ${process.getSystemVersion()} ${process.arch}`)
  app.on('quit', () => errors.end())
}
process.on('uncaughtExceptionMonitor', e => errors.write('main', e)) // only listens: what follows (Electron's message) stays as it was
process.on('unhandledRejection', e => { console.error(e); errors.write('main promise', e) })
// The graphics process and the like: Chromium starts them again by itself.
app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') errors.write('process gone', `${d.type} ${d.name ?? ''} ${d.reason} ${d.exitCode}`) })
onModelTrouble(what => { console.warn(`[reading] ${what}`); errors.write('reading', what) })
setModelLauncher(() => processHost(join(__dirname, 'modelHost.js')))
let account: Account // made when the app is ready (it needs the user data folder)
// Exports, imports and new projects ask first (shared/account.ts: gate); a yes until accounts are on.
const mayExport = () => {
  const r = account.refusal('export')
  if (r === 'sign_in') throw new Error(t('書き出すには SyncScout へのログイン（お試し中か契約中）が必要です。ホーム画面右上のボタンか、書き出し画面の案内からログインしてください'))
  if (r === 'plan') throw new Error(t('お試し期間か契約が終わっているため、書き出せません。ホーム画面右上のボタンから契約を確認してください'))
}
const mayImport = (adding: number) => {
  const r = account.refusal('import', library?.info().matches.length ?? 0, adding)
  if (r === 'sign_in') throw new Error(t('ログインしていない間は、倉庫に入れられる試合は {0} 試合までです。ログインすると（初めての方は14日間無料）制限なく取り込めます。ホーム画面右上のボタンからログインしてください', FREE_MATCHES))
  if (r === 'plan') throw new Error(t('お試し期間か契約が終わっているため、試合を追加できません。作ったプロジェクトはこれまでどおり開いて編集できます'))
}
const mayCreateProject = () => {
  if (account.refusal('newProject')) throw new Error(t('お試し期間か契約が終わっているため、新しいプロジェクトは作れません。作ったプロジェクトはこれまでどおり開いて編集できます'))
}
// What a failed account call says to the user.
const accountMessage = (e: unknown): string => {
  const code = e instanceof AccountFailure ? e.code : 'server'
  return ({
    invalid_code: t('コードが違うか、期限が切れています。もう一度送ってください'),
    invalid_device: t('このパソコンのログインが取り消されました。もう一度ログインしてください'),
    licence_expired: t('お試し期間か契約が終わっています'),
    payment_required: t('お支払いが確認できていません。カードの情報を確かめてください'),
    no_access: t('このチームの契約には Video Editor が含まれていません'),
    too_many_attempts: t('試行が多すぎます。少し待ってからもう一度試してください'),
    already_subscribed: t('このチームはすでに有料プランを契約しています。「状態を更新」を押してください'),
    invalid_credentials: t('チームID か合言葉が違います'),
    trial_used: t('このアカウントの無料お試しは使用済みです。チームに参加するか、有料プランをお申し込みください'),
    not_admin: t('契約の管理・解約は、チームの管理者か、支払いをしている人だけができます。管理者に依頼してください'),
    wrong_admin_passcode: t('管理者パスコードが違います'),
    no_customer: t('このチームは有料プランを契約していないため、管理する契約がありません。「状態を更新」を押してください'),
    network: t('サーバーにつながりません。インターネットの接続を確かめてください'),
    server: t('サーバーでエラーが起きました。少し待ってからもう一度試してください'),
  } as Record<string, string>)[code]
}
const withAccount = async <T>(f: () => Promise<T>): Promise<T> => {
  try { return await f() } catch (e) { throw new Error(accountMessage(e)) }
}
const lib = () => { if (!library) throw new Error(t('先に倉庫を選んでください')); return library }
const proj = () => { if (!project) throw new Error(t('プロジェクトが開かれていません')); return project }
const assetsDir = () => join(proj().dir, 'assets')
const smokeContext: SmokeContext = { library: () => library, project: () => project, setProject: p => { project = p }, win: () => win, takeAsset: p => takeAsset(p), takeSlideFile: p => takeSlideFile(p) }
const exportsDir = async () => { const dir = join(proj().dir, 'exports'); await mkdir(dir, { recursive: true }); return dir }
// Where a save dialog starts: the folder this project last wrote that kind of file to, else (videos)
// the project's exports folder, or nothing (documents: the system's choice). remembered: after a save.
const startFolder = async (kind: ExportKind): Promise<string | null> => {
  const last = project ? lastFolder(readSettings().exportFolders, project.dir, kind, existsSync) : null
  return last ?? (kind === 'video' ? exportsDir() : null)
}
const remembered = (kind: ExportKind, dir: string) => {
  if (project) saveSettings({ exportFolders: rememberFolder(readSettings().exportFolders, project.dir, kind, dir) })
}

app.whenReady().then(async () => {
  // The interface language (設定 → Language); the first start follows Windows' display language.
  // (VR_LANG=en|ja picks one for a development run without touching the saved setting.)
  setLang((process.env.VR_LANG as Lang | undefined) ?? readSettings().lang ?? systemLang(app.getLocale()))
  account = new Account({
    dir: app.getPath('userData'),
    appVersion: app.getVersion(),
    // Off in self-checks; VR_ACCOUNTS=1 (+ VR_LEASE_KEY) tries it before the release that turns it on.
    enabled: !process.env.VR_SMOKE && (ENFORCED || process.env.VR_ACCOUNTS === '1'),
    publicKey: process.env.VR_LEASE_KEY || LEASE_PUBLIC_KEY,
    // The addresses the team's own features open for, as hashes (electron.vite.config.ts).
    internalEmail: email => __INTERNAL_EMAIL_HASHES__.includes(createHash('sha256').update(email).digest('hex')),
    ...(safeStorage.isEncryptionAvailable() ? {
      encrypt: (s: string) => safeStorage.encryptString(s).toString('base64'),
      decrypt: (s: string) => safeStorage.decryptString(Buffer.from(s, 'base64')),
    } : {}),
  })
  compares = new CompareStore(join(app.getPath('userData'), 'compare'))
  protocol.handle('media', serveMedia)
  if (process.platform === 'darwin') setMacMenu()
  registerIpc()

  const libPath = process.env.VR_LIBRARY || (process.env.VR_PROJECT ? join(dirname(process.env.VR_PROJECT), 'vr-smoke-library') : readSettings().libraryPath)
  // Packs shipped with the app: resources/packs when installed, vendor/packs in development. A
  // self-check reads them only when given (VR_PACKS_DIR), so its results don't depend on them.
  Library.bundledPacks = process.env.VR_PACKS_DIR || (process.env.VR_SMOKE ? null : app.isPackaged ? join(process.resourcesPath, 'packs') : join(app.getAppPath(), 'vendor', 'packs'))
  if (libPath) {
    try {
      // An unplugged or unsynced library should not prevent startup or be replaced by an empty one.
      if (!process.env.VR_SMOKE && !existsSync(libPath)) throw new Error(t('フォルダが見つかりません'))
      library = await Library.open(libPath)
    } catch (e) {
      if (process.env.VR_SMOKE) throw e
      startupNotices.push(t('前回の倉庫を開けませんでした: {0}（{1}）。接続を確認してから倉庫を選び直してください。', libPath, (e as Error).message))
    }
  }
  const last = process.env.VR_PROJECT
  if (process.env.VR_SMOKE && process.env.VR_SMOKE_CORRUPT && last) corruptFirstReel(last)
  if (process.env.VR_SMOKE) registerSmokeIpc(smokeContext)
  if (last && library && (existsSync(join(last, 'project.json')) || existsSync(join(last, 'project.json.bak')))) project = await Project.open(last, library)
  else if (last && library && process.env.VR_SMOKE) { await mkdir(last, { recursive: true }); project = await Project.create(last, library, { name: 'smoke', ourTeamCodes: ['HTH', 'HTA'], matchIds: [] }) }

  win = new BrowserWindow({
    width: 1500, height: 900, backgroundColor: '#F1F5F9', title: APP_NAME,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true, backgroundThrottling: false },
  })
  // A file dropped on the window would open in place of the app: nothing may lead it away.
  win.webContents.on('will-navigate', (e, url) => { if (url !== win?.webContents.getURL()) e.preventDefault() })
  win.setMenuBarVisibility(false)
  const current = win
  let flushed = false
  const guard = new CloseGuard(
    id => current.webContents.send('app:flush', id),
    () => {
      const answer = dialog.showMessageBoxSync(current, {
        type: 'warning', message: t('変更の保存を確認できませんでした。'),
        detail: t('保存先の空き容量と接続を確認してください。保存せず終了すると、未保存の変更は失われます。'),
        buttons: [t('再試行'), t('編集に戻る'), t('保存せず終了')], defaultId: 1, cancelId: 1, noLink: true,
      })
      return answer === 0 ? 'retry' : answer === 2 ? 'discard' : 'stay'
    },
    () => leave(),
  )
  // Out without asking the page anything: it has saved, or it is gone.
  const leave = () => {
    flushed = true
    void stopWork([{ running: () => exporter.running, cancel: () => exporter.cancel() }, { running: () => rallyCutter.running, cancel: () => rallyCutter.cancel() }, { running: () => eyeJob.running, cancel: () => void eyeJob.cancel() }])
      .then(() => { if (!current.isDestroyed()) current.close() })
  }
  const question = new CloseQuestion(
    () => exporter.running || preparingExport || preparingCompare || rallyCutter.running || eyeJob.running,
    async () => (await dialog.showMessageBox(current, {
      type: 'warning', message: t('書き出し中です。書き出しを中止して終了しますか？'), detail: t('書き出しは最初からやり直しになります。'),
      buttons: [t('書き出しを続ける'), t('中止して終了')], defaultId: 0, cancelId: 0, noLink: true,
    })).response === 1,
    () => guard.request(),
  )
  const onFlushed = (event: Electron.IpcMainEvent, id: number, ok: boolean) => {
    if (event.sender === current.webContents) guard.reply(id, ok)
  }
  ipcMain.on('app:flushed', onFlushed)
  current.once('closed', () => { guard.dispose(); ipcMain.off('app:flushed', onFlushed) })
  current.on('close', e => {
    if (flushed || updating || current.webContents.isDestroyed()) return
    e.preventDefault()
    void question.request()
  })
  const recovery = new ScreenRecovery(
    () => { if (!current.isDestroyed()) current.webContents.reload() },
    async () => (await dialog.showMessageBox(current, {
      type: 'error', message: t('画面が続けて停止しました。'), detail: t('保存された状態から開き直すか、終了してください。続くときは、記録（error.log）を送ってもらえると原因を調べられます。'),
      buttons: [t('開き直す'), t('終了')], defaultId: 0, cancelId: 1, noLink: true,
    })).response === 0 ? 'reload' : 'quit',
    leave,
  )
  current.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit') return
    errors.write('screen gone', `${d.reason} ${d.exitCode}`)
    if (process.env.VR_SMOKE || flushed || updating) return
    preparingExport = false // the page was drawing it
    startupNotices.push(t('画面が停止したため、保存された状態で開き直しました。直前の操作が残っているか確かめてください。'))
    void recovery.gone()
  })
  current.on('session-end', () => errors.end()) // Windows is shutting down or signing out: no quit follows
  current.on('unresponsive', () => errors.write('screen', `not answering at ${new Date().toISOString()}`))
  current.on('responsive', () => errors.write('screen', `answering again at ${new Date().toISOString()}`))
  // ?smoke makes the renderer load its self-check code (smoke.ts); a normal start never does.
  const query = process.env.VR_SMOKE ? '?smoke' : ''
  if (process.env.ELECTRON_RENDERER_URL) await win.loadURL(process.env.ELECTRON_RENDERER_URL + query)
  else await win.loadFile(join(__dirname, '../renderer/index.html'), query ? { search: 'smoke' } : {})

  if (process.env.VR_SMOKE) {
    win.webContents.on('console-message', e => console.log(`[renderer] ${e.message}`))
    if (process.env.VR_SMOKE_MINIMIZE) win.minimize() // reproduces the hidden-window media pause
    if (process.env.VR_SMOKE_WIDTH) win.setContentSize(Number(process.env.VR_SMOKE_WIDTH), win.getContentSize()[1]) // a layout that depends on the window's width
    await runSmoke(smokeContext, win, process.env.VR_SMOKE)
  }
  startUpdates(win)
  // A fresh lease once half of it has run; checked at start and every few hours after.
  void account.refreshIfDue()
  setInterval(() => void account.refreshIfDue(), 6 * 3600 * 1000).unref()
  // The start record (ping.ts): installed copies only, so development runs aren't counted.
  const ping = () => { if (app.isPackaged && readSettings().usagePing !== false) void sendPing({ deviceId: account.deviceId(), appVersion: app.getVersion(), platform: process.platform }) }
  ping()
  setInterval(ping, PING_EVERY_MS).unref()
})

app.on('window-all-closed', () => app.quit())
// The processes that read the video end first, then the app goes: an update can't replace files still in use.
// (The updater, which also acts on will-quit, leaves the held one alone.)
app.on('will-quit', e => {
  if (!modelsRunning() || modelsStopping()) return
  e.preventDefault()
  void stopModels().finally(() => app.quit())
})

function registerIpc(): void {
  // The library shows the open project's season: its logos, colours, positions and rosters.
  const inSeason = async (p: Project) => { await library?.useSeason(p.info().settings.codeTable ?? ''); await matchSeasons(p.dir); return p.info() }
  // Matches take their projects' season (Library.takeSeasons). also: the open project, wherever it is.
  const matchSeasons = async (also?: string) => {
    const l = library
    if (!l?.seasons().length) return
    const dirs = await projectDirs(l), all = also && !dirs.some(d => d.toLowerCase() === also.toLowerCase()) ? [...dirs, also] : dirs
    const files = await Promise.all(all.map(projectFile))
    await l.takeSeasons(files.flatMap(f => (f?.codeTable ? [{ matchIds: f.matchIds ?? [], season: f.codeTable }] : []))).catch(e => console.warn('Could not set match seasons', e))
  }
  // Matches never given one are then put in the season of their year, made if there is none: nothing is asked.
  const placeSeasons = async (l: Library) => { await matchSeasons(); await l.placeInSeasons().catch(e => console.warn('Could not make seasons', e)) }
  let seasonsTaken: Library | null = null // the library whose matches were looked at since it was opened
  ipcMain.handle('project:get', () => (project ? inSeason(project) : null))
  ipcMain.handle('library:get', async () => {
    if (library && seasonsTaken !== library) { seasonsTaken = library; await placeSeasons(library) }
    return library?.info() ?? null
  })

  ipcMain.handle('library:choose', async () => {
    const r = await dialog.showOpenDialog(win!, { title: t('倉庫にするフォルダを選択（空のフォルダか、既存の倉庫）'), properties: ['openDirectory', 'createDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    library = await Library.open(r.filePaths[0])
    project = null
    saveSettings({ libraryPath: library.dir })
    seasonsTaken = library
    await placeSeasons(library)
    return library.info()
  })

  // again: scan the folders picked last time, without asking (new matches dropped in since).
  ipcMain.handle('library:scan', async (_e, again?: boolean) => {
    const l = lib()
    mayImport(1) // before the folders are picked, when not even one more would go in
    const kept = again ? (readSettings().scanFolders ?? []).filter(f => existsSync(f)) : []
    if (kept.length) return l.scan(kept)
    const r = await dialog.showOpenDialog(win!, { title: t('動画と DVW / VSM があるフォルダを選択（複数可）'), properties: ['openDirectory', 'multiSelections'] })
    if (r.canceled || !r.filePaths.length) return null
    saveSettings({ scanFolders: r.filePaths })
    return l.scan(r.filePaths)
  })

  ipcMain.handle('library:importPairs', async (e, pairs: { dvwPath: string; video: string }[]) => {
    const l = lib()
    mayImport(pairs.length)
    return asUserWork(async () => { const r = await importPairs(l, pairs, p => e.sender.send('import:progress', p)); await placeSeasons(l); return r })
  })

  // Video comparison: files with no DVW, and the saved sessions (shared/videoCompare.ts).
  ipcMain.handle('compare:pickVideo', async e => {
    const r = await dialog.showOpenDialog(win!, { title: t('比べる動画を選択'), properties: ['openFile'], filters: [{ name: t('動画'), extensions: ['mp4', 'mov', 'm4v', 'mts', 'm2ts', 'mkv', 'avi', 'webm'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    return asUserWork(() => compares.open(r.filePaths[0], p => e.sender.send('import:progress', p)))
  })
  ipcMain.handle('compare:openVideo', (e, path: string) => asUserWork(() => compares.open(path, p => e.sender.send('import:progress', p))))
  ipcMain.handle('compare:parseMatch', (_e, id: string) => lib().parse(id)) // no project is open in a comparison
  ipcMain.handle('compare:list', () => compares.list())
  ipcMain.handle('compare:save', (_e, s: CompareSession) => compares.save(s))
  ipcMain.handle('compare:remove', (_e, id: string) => compares.remove(id))

  ipcMain.handle('project:recent', () => recentForHome())

  ipcMain.handle('project:create', async (_e, init: ProjectInit) => {
    const l = lib()
    mayCreateProject()
    const name = init.name.trim() || t('{0} プロジェクト', init.ourTeamCodes[0] ?? '').trim()
    let dir: string
    if (init.chooseFolder) {
      const r = await dialog.showOpenDialog(win!, { title: t('プロジェクトを作るフォルダを選択（空のフォルダ）'), properties: ['openDirectory', 'createDirectory'] })
      if (r.canceled || !r.filePaths[0]) return null
      dir = r.filePaths[0]
    } else {
      // No folder to pick: a new one named after the project, next to the library's matches.
      const root = join(l.dir, 'projects')
      dir = join(root, uniqueName(folderName(name), n => existsSync(join(root, n))))
      await mkdir(dir, { recursive: true })
    }
    project = await Project.create(dir, l, { ...init, name })
    rememberProject(project)
    return inSeason(project)
  })

  // One match on its own, from the library's list: the project made for that match and team before
  // (one match, that team ours; in <library>/projects or among the recent ones), else a new one there.
  ipcMain.handle('project:openMatch', async (_e, matchId: string, code: string) => {
    const l = lib()
    const m = l.info().matches.find(x => x.id === matchId)
    if (!m) throw new Error(t('試合が見つかりません: {0}', matchId))
    const root = join(l.dir, 'projects')
    for (const dir of await projectDirs(l)) {
      try {
        const f = JSON.parse(await readFile(join(dir, 'project.json'), 'utf8')) as { matchIds?: string[]; ourTeamCodes?: string[] }
        if (f.matchIds?.length !== 1 || f.matchIds[0] !== matchId || f.ourTeamCodes?.[0]?.toUpperCase() !== code.toUpperCase()) continue
        project = await Project.open(dir, l)
        rememberProject(project)
        return inSeason(project)
      } catch { /* not a project, or unreadable: look on */ }
    }
    mayCreateProject() // its project made before opens above; a new one is a new project
    const opp = m.teams.find(x => x.code.toUpperCase() !== code.toUpperCase())?.code ?? ''
    const name = [code, m.date, opp && `vs ${opp}`].filter(Boolean).join(' ')
    const dir = join(root, uniqueName(folderName(name), n => existsSync(join(root, n))))
    await mkdir(dir, { recursive: true })
    project = await Project.create(dir, l, { name, ourTeamCodes: [code], matchIds: [matchId] })
    rememberProject(project)
    return inSeason(project)
  })

  ipcMain.handle('project:open', async (_e, path?: string) => {
    const l = lib()
    let dir = path
    if (!dir) {
      const r = await dialog.showOpenDialog(win!, { title: t('プロジェクトのフォルダを選択'), properties: ['openDirectory'] })
      if (r.canceled || !r.filePaths[0]) return null
      dir = r.filePaths[0]
    }
    project = await Project.open(dir, l)
    rememberProject(project)
    return inSeason(project)
  })

  ipcMain.handle('project:close', async () => { project = null; await library?.useSeason('') })

  // Other projects, for comparing their target team with this one's: the name, the team, how many matches.
  ipcMain.handle('project:others', async () => {
    const l = lib(), here = project?.dir.toLowerCase()
    const out: ProjectSummary[] = []
    for (const dir of await projectDirs(l)) {
      if (dir.toLowerCase() === here) continue
      const f = await projectFile(dir)
      if (f) out.push({ path: dir, name: f.name || basename(dir), code: f.ourTeamCodes?.[0] ?? '', matches: (f.matchIds ?? []).filter(id => l.getMatch(id)).length })
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  })
  // That project's matches parsed from the library (only read: the project stays as it is).
  ipcMain.handle('project:dvws', async (_e, dir: string) => {
    const l = lib(), f = await projectFile(dir)
    if (!f) throw new Error(t('プロジェクトが見つかりません（project.json がありません）'))
    const dvws: ParsedDVW[] = [], failed: string[] = []
    for (const id of f.matchIds ?? []) {
      if (!l.getMatch(id)) continue
      try { dvws.push(await l.parse(id)) } catch (e) { failed.push((e as Error).message) }
    }
    return { name: f.name || basename(dir), code: f.ourTeamCodes?.[0] ?? '', dvws, failed }
  })

  ipcMain.handle('project:rename', async (_e, name: string) => {
    const p = proj()
    await p.rename(name)
    rememberProject(p)
    return p.info()
  })

  ipcMain.handle('project:setMatches', async (_e, ids: string[]) => {
    const p = proj()
    await p.setMatches(ids)
    return inSeason(p)
  })

  ipcMain.handle('match:import', async e => {
    const l = lib()
    mayImport(1)
    const v = await dialog.showOpenDialog(win!, { title: t('試合の動画を選択'), properties: ['openFile'],
      filters: [videoFilter()] })
    if (v.canceled || !v.filePaths[0]) return null
    const d = await dialog.showOpenDialog(win!, { title: t('スカウトファイル（.dvw / .vsm）を選択'), properties: ['openFile'],
      filters: [dvwFilter] })
    if (d.canceled || !d.filePaths[0]) return null
    return asUserWork(async () => { const m = await l.importMatch(v.filePaths[0], d.filePaths[0], p => e.sender.send('import:progress', p)); await placeSeasons(l); return l.getMatch(m.id) ?? m })
  })

  // When each match's scout file was last written (null: not there), so a file overwritten while the
  // project is open is noticed and read again.
  ipcMain.handle('match:scoutTimes', async (_e, ids: string[]) => {
    const out: Record<string, number | null> = {}
    for (const id of ids) {
      const path = library?.getMatch(id)?.dvwPath
      out[id] = path ? await stat(path).then(s => s.mtimeMs, () => null) : null
    }
    return out
  })
  // replace: another scout file of the match takes the place of one that is still there.
  ipcMain.handle('match:relocate', async (e, id: string, part: 'video' | 'dvw', replace?: boolean) => {
    const l = lib()
    const m = l.getMatch(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    const swap = part === 'dvw' && replace === true
    const r = await dialog.showOpenDialog(win!, part === 'video'
      ? { title: t('{0} の動画を選択（元: {1}）', m.name, basename(m.sourceVideoPath)), properties: ['openFile'], filters: [videoFilter()] }
      : swap
        ? { title: t('{0} の新しいスカウトファイルを選択（今: {1}）', m.name, basename(m.dvwPath)), defaultPath: dirname(m.dvwPath), properties: ['openFile'], filters: [dvwFilter] }
        : { title: t('{0} の DVW / VSM を選択（元: {1}）', m.name, basename(m.dvwPath)), properties: ['openFile'], filters: [dvwFilter] })
    if (r.canceled || !r.filePaths[0]) return null
    const note = await asUserWork(() => l.relocate(id, part, r.filePaths[0], p => e.sender.send('import:progress', p), swap))
    return { library: l.info(), project: project?.info() ?? null, note }
  })

  // Projects that list a match (for the warning before it is deleted).
  ipcMain.handle('match:users', async (_e, id: string) => {
    const out: string[] = []
    for (const dir of await projectDirs(lib())) {
      const f = await projectFile(dir)
      if (f?.matchIds?.includes(id)) out.push(f.name || basename(dir))
    }
    return out
  })
  // What deleting a match with its files would move to the trash (and what it keeps, used by another match).
  ipcMain.handle('match:files', (_e, id: string) => lib().filesOf(id))
  // withFiles: its own files go to the trash too (they can be put back from there); a file that can't
  // go is reported, and the match is off the library all the same.
  ipcMain.handle('match:delete', async (_e, id: string, withFiles?: boolean) => {
    const l = lib()
    const files = withFiles ? l.filesOf(id).own : []
    await l.deleteMatch(id)
    if (project) await project.setMatches(project.info().matchIds.filter(x => x !== id))
    const trashed: string[] = [], failed: string[] = []
    // normalize: the trash takes Windows paths only with backslashes ("Failed to parse path" otherwise)
    for (const f of files) await shell.trashItem(normalize(f)).then(() => trashed.push(f), (e: Error) => failed.push(`${f}（${e.message}）`))
    return { library: l.info(), project: project?.info() ?? null, trashed, failed }
  })
  // A project from the home list renamed in its project.json (its folder keeps its name).
  ipcMain.handle('project:renameAt', async (_e, path: string, name: string) => {
    const n = name.trim()
    if (!n) throw new Error(t('プロジェクト名が空です'))
    if (project && project.dir.toLowerCase() === path.toLowerCase()) { await project.rename(n); rememberProject(project); return recentForHome() }
    const f = await projectFile(path)
    if (!f) throw new Error(t('プロジェクトが見つかりません（project.json がありません）'))
    await writeJSON(join(path, 'project.json'), { ...f, name: n })
    renameRecent(path, n)
    return recentForHome()
  })
  // Undo of match:delete (the notice after it). The open project gets it back too.
  ipcMain.handle('match:restore', async (_e, id: string) => {
    const l = lib()
    if (!await l.restoreMatch(id)) return null
    if (project && !project.info().matchIds.includes(id)) await project.setMatches([...project.info().matchIds, id])
    return { library: l.info(), project: project?.info() ?? null }
  })
  // A project's folder goes to the trash (it can be put back from there); the open one can't go.
  ipcMain.handle('project:delete', async (_e, path: string) => {
    if (project && project.dir.toLowerCase() === path.toLowerCase()) throw new Error(t('開いているプロジェクトは削除できません。先にホームへ戻ってください'))
    if (!existsSync(join(path, 'project.json')) && !existsSync(join(path, 'project.json.bak'))) throw new Error(t('プロジェクトが見つかりません（project.json がありません）'))
    await shell.trashItem(path)
    return recentForHome()
  })

  ipcMain.handle('match:setCourt', async (_e, id: string, court: CourtFit | null) => {
    const l = lib()
    await l.setCourt(id, court)
    return project?.info() ?? null
  })

  ipcMain.handle('match:setSkillShift', async (_e, id: string, shift: Record<string, number> | null) => {
    await lib().setSkillShift(id, shift)
    return project?.info() ?? null
  })
  ipcMain.handle('match:setOffset', async (_e, id: string, offsetSec: number) => {
    await lib().setOffset(id, offsetSec)
    return project?.info() ?? null
  })
  ipcMain.handle('match:setLook', async (_e, id: string, look: VideoLook | null) => {
    await lib().setLook(id, look)
    return project?.info() ?? null
  })
  ipcMain.handle('match:setCodeEdit', async (_e, id: string, line: number, from: string, patch: { to?: string; start?: string | null; end?: string | null }) => {
    await lib().setCodeEdit(id, line, from, patch)
    return project?.info() ?? null
  })
  ipcMain.handle('match:setCodeEdits', async (_e, id: string, list: CodePatch[], marks?: Record<string, MarkPatch>) => {
    await lib().setCodeEdits(id, list, marks)
    return project?.info() ?? null
  })
  ipcMain.handle('match:setInsert', async (_e, id: string, ins: ScoutInsert) => {
    await lib().setInsert(id, ins)
    return project?.info() ?? null
  })
  ipcMain.handle('match:clearScoutEdits', async (_e, id: string) => {
    await lib().clearScoutEdits(id)
    return project?.info() ?? null
  })
  // The corrected scout file, saved where the person picks (next to the original by default, named so it is
  // not mistaken for it). null: cancelled. pick (the library's match list): a .vsm's match may be saved as
  // either kind, told by the name chosen.
  ipcMain.handle('match:exportScout', async (_e, id: string, format: 'dvw' | 'vsm' | 'pick') => {
    mayExport()
    const m = lib().getMatch(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    const fromVsm = extname(m.dvwPath).toLowerCase() === '.vsm'
    const kinds: ('dvw' | 'vsm')[] = format === 'pick' ? (fromVsm ? ['vsm', 'dvw'] : ['dvw']) : [format]
    const stem = basename(m.dvwPath, extname(m.dvwPath))
    const r = await dialog.showSaveDialog(win!, { title: t('直したスカウトファイルを書き出す'), defaultPath: join(dirname(m.dvwPath), `${stem} ${t('修正済み')}.${kinds[0]}`),
      filters: kinds.map(k => ({ name: k.toUpperCase(), extensions: [k] })) })
    if (r.canceled || !r.filePath) return null
    if (r.filePath === m.dvwPath) throw new Error(t('元のスカウトファイルには上書きできません。別の名前にしてください'))
    const kind = format !== 'pick' ? format : fromVsm && extname(r.filePath).toLowerCase() === '.vsm' ? 'vsm' : 'dvw'
    const skipped = await lib().exportScout(id, r.filePath, kind)
    return { path: r.filePath, skipped }
  })
  ipcMain.handle('match:setServeMark', (_e, id: string, fingerprint: string, patch: { hit?: number | null; touch?: number | null }) => lib().setServeMark(id, fingerprint, patch))

  ipcMain.handle('codes:list', () => library?.seasons() ?? [])
  ipcMain.handle('codes:save', (_e, tables: unknown) => lib().setSeasons(tables))
  ipcMain.handle('codes:use', (_e, id: string) => library?.useSeason(id)) // picked in the settings, not yet saved
  ipcMain.handle('codes:copy', (_e, from: string, to: string) => lib().copySeason(from, to))
  ipcMain.handle('match:setSeason', async (_e, ids: string[], season: string) => { await lib().setMatchSeason(ids, season); return lib().info() })
  ipcMain.handle('season:defence', async (_e, season: string) => defenceAverage(await lib().seasonScouts(season)))
  ipcMain.handle('season:winFactors', async (_e, season: string) => winFactorsAverage(await lib().seasonScouts(season)))
  ipcMain.handle('codes:pickFiles', async () => {
    const r = await dialog.showOpenDialog(win!, { title: t('コード表を読み取るスカウトファイルを選択（複数可）'), properties: ['openFile', 'multiSelections'], filters: [{ name: 'DVW / VSM', extensions: ['dvw', 'vsm'] }] })
    return r.canceled || !r.filePaths.length ? null : readCodeFiles(r.filePaths)
  })

  ipcMain.handle('project:saveSettings', async (_e, s: ProjectSettings) => {
    const p = proj()
    await inSeason(p) // what is saved is what the window had, under the project's season so far
    await p.saveSettings(s)
    return inSeason(p) // another season picked: the library shows it from here
  })

  ipcMain.handle('export:choosePath', async (_e, name: string) => {
    mayExport()
    const dir = (await startFolder('video'))!
    const safe = name.replace(/[\/:*?"<>|]/g, '_').trim() || 'reel'
    const r = await dialog.showSaveDialog(win!, { title: t('MP4 に書き出す'), defaultPath: join(dir, `${safe}.mp4`), filters: [{ name: 'MP4', extensions: ['mp4'] }] })
    if (r.canceled || !r.filePath) return null
    remembered('video', dirname(r.filePath))
    await assertNotInUse([r.filePath])
    return r.filePath
  })

  // One MP4 per scene: a folder, then a path in it for each file name (names come safe and unique
  // from sceneFileNames). Returns which of them are already there, so the user can say whether to overwrite.
  ipcMain.handle('export:chooseFolder', async (_e, names: string[]) => {
    mayExport()
    const dir = (await startFolder('video'))!
    const r = await dialog.showOpenDialog(win!, { title: t('シーンごとに書き出すフォルダ'), defaultPath: dir, properties: ['openDirectory', 'createDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    remembered('video', r.filePaths[0])
    const paths = names.map(n => join(r.filePaths[0], `${n}.mp4`))
    const existing = paths.filter(p => existsSync(p))
    await assertNotInUse(existing) // all of them now, not when the run reaches each
    return { paths, existing }
  })

  // Starts in the background and returns at once; progress and the result arrive as export:event.
  ipcMain.handle('export:start', (e, job: ExportJob) => {
    const p = proj()
    if (job.projectPath && normalize(job.projectPath) !== normalize(p.dir)) throw new Error(t('書き出しの準備中にプロジェクトが変更されました。もう一度試してください。'))
    mayExport()
    if (exporter.running) throw new Error(t('書き出し中です。終わるか、キャンセルしてからもう一度試してください'))
    const narrationOf = (f: string) => { const q = join(p.dir, 'narration', basename(f)); return existsSync(q) ? q : undefined }
    const soundOf = (id: string) => { const m = p.getMatch(id); return m?.sourceVideoPath && existsSync(m.sourceVideoPath) ? m.sourceVideoPath : m?.videoPath }
    void exporter.run(job, join(p.dir, 'export-work'), id => p.getMatch(id)?.videoPath, { narration: narrationOf, sound: soundOf }, ev => {
      if (!e.sender.isDestroyed()) e.sender.send('export:event', ev)
    }, () => matchSourcePaths(library?.list() ?? []))
  })
  // A comparison to MP4: each side's source made playable, then one ffmpeg run in the background (export:event, export:cancel).
  // Where a comparison's MP4 goes: no project is open, so the save dialog starts where the last one was saved (first: Videos).
  ipcMain.handle('compare:choosePath', async (_e, name: string) => {
    mayExport()
    const safe = name.replace(/[\/:*?"<>|]/g, '_').trim() || 'compare'
    const dir = lastCompareDir && existsSync(lastCompareDir) ? lastCompareDir : app.getPath('videos')
    const r = await dialog.showSaveDialog(win!, { title: t('MP4 に書き出す'), defaultPath: join(dir, `${safe}.mp4`), filters: [{ name: 'MP4', extensions: ['mp4'] }] })
    if (r.canceled || !r.filePath) return null
    lastCompareDir = dirname(r.filePath)
    await assertNotInUse([r.filePath])
    return r.filePath
  })
  ipcMain.handle('compare:export', async (e, job: CompareExportJob) => {
    mayExport()
    if (exporter.running) throw new Error(t('書き出し中です。終わるか、キャンセルしてからもう一度試してください'))
    const protectedPaths = () => [...matchSourcePaths(library?.list() ?? []), ...[job.left.source, job.right.source].flatMap(s => s.kind === 'file' ? [s.path] : [])]
    await assertSafeOutputs([job.outPath], protectedPaths())
    const side = async (s: CompareExportSide): Promise<CompareRunSide> => {
      const file = await asUserWork(() => compareFile(s.source, p => e.sender.send('import:progress', p)))
      const info = await probe(file)
      const look = s.source.kind === 'match' ? cleanLook(library?.getMatch(s.source.matchId)?.look) : null // as the comparison's preview shows it
      return { file, width: info.width, height: info.height, durationSec: info.durationSec, startSec: Math.max(0, s.startSec), view: s.view, ...(look ? { look } : {}) }
    }
    preparingCompare = true
    const [left, right] = await (async () => [await side(job.left), await side(job.right)])().finally(() => { preparingCompare = false })
    const durationSec = runLength(job.durationSec, left, right)
    if (durationSec < 0.5) throw new Error(t('再生位置から先の長さが足りません。位置を戻してください'))
    void exporter.runCompare({ left, right, layout: job.layout, overlayAlpha: Math.min(1, Math.max(0, job.overlayAlpha)), durationSec, outPath: job.outPath }, ev => {
      if (!e.sender.isDestroyed()) e.sender.send('export:event', ev)
    }, protectedPaths)
  })
  ipcMain.handle('export:cancel', () => exporter.cancel())
  ipcMain.on('export:preparing', (_e, on: boolean) => { preparingExport = on })

  // Make → a video of the rallies only (rallyCutJob.ts): what it would keep; where it goes (the library's
  // folder by default, the scout file beside it under the same name); then the cut in the
  // background (rallycut:event), which can be stopped.
  ipcMain.handle('rallycut:estimate', (_e, id: string, pre: number, post: number) => estimateRallyCut(lib(), id, pre, post))
  ipcMain.handle('rallycut:choosePath', async (_e, id: string) => {
    mayExport()
    const m = lib().getMatch(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    // In the library's folder by default, named after the match: <match name>_only_Rally.mp4.
    const r = await dialog.showSaveDialog(win!, { title: t('ラリーだけの試合動画を保存'), defaultPath: join(lib().dir, `${folderName(m.name, 'match')}_only_Rally.mp4`),
      filters: [{ name: 'MP4', extensions: ['mp4'] }] })
    if (r.canceled || !r.filePath) return null
    const kind = extname(m.dvwPath).toLowerCase() === '.vsm' ? 'vsm' : 'dvw'
    const scoutPath = scoutPathFor(r.filePath, kind), reportPath = rallyCutReportPath(r.filePath)
    await assertSafeOutputs([r.filePath, scoutPath, reportPath], matchSourcePaths(lib().list()))
    await assertNotInUse([r.filePath, scoutPath, reportPath])
    return { path: r.filePath, scoutPath, scoutExists: existsSync(scoutPath), reportExists: existsSync(reportPath) }
  })
  ipcMain.handle('rallycut:start', (e, job: RallyCutJob) => {
    mayExport()
    if (rallyCutter.running) throw new Error(t('作成中です。終わるか、キャンセルしてからもう一度試してください'))
    void rallyCutter.run(job, lib(), ev => {
      // The preview plays the cut through media://: as its match when it was taken in (a playable copy, if one was
      // made), else as the file itself.
      if (ev.kind === 'done') ev = { ...ev, previewId: ev.matchId ?? previewToken(ev.videoPath) }
      if (!e.sender.isDestroyed()) e.sender.send('rallycut:event', ev)
    })
  })
  ipcMain.handle('rallycut:cancel', () => rallyCutter.cancel())
  // A cut match's kept stretches (from the .segments.json beside its video), to move clips onto it.
  ipcMain.handle('rallycut:segments', async (_e, id: string) => {
    const m = lib().getMatch(id)
    if (!m?.rallyCut) throw new Error(t('ラリーだけの試合動画ではありません'))
    const f = rallyCutReportPath(m.sourceVideoPath)
    const segs = existsSync(f) ? reportSegments(JSON.parse(await readFile(f, 'utf8'))) : null
    if (!segs) throw new Error(t('{0} が見つからないか読めません。ラリーだけの動画を作ったときに隣にできたファイルです', basename(f)))
    return segs
  })
  ipcMain.handle('project:notices', () => [...startupNotices.splice(0), ...(project?.takeNotices() ?? library?.notices.splice(0) ?? [])])
  ipcMain.handle('shell:showInFolder', (_e, p: string) => shell.showItemInFolder(p))
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('app:usagePing', () => readSettings().usagePing !== false)
  ipcMain.handle('app:setUsagePing', (_e, on: boolean) => saveSettings({ usagePing: on === true }))
  ipcMain.handle('app:narration', () => readSettings().narration === true) // off until switched on in the settings
  ipcMain.handle('app:setNarration', (_e, on: boolean) => saveSettings({ narration: on === true }))
  ipcMain.handle('app:originalSound', () => readSettings().originalSound === true) // off until switched on in the settings
  ipcMain.handle('app:setOriginalSound', (_e, on: boolean) => saveSettings({ originalSound: on === true }))
  ipcMain.handle('update:check', () => checkNow())
  // VR_SMOKE_PUBLIC: a self-check shows the app as an account not allowed the team's own features.
  ipcMain.handle('account:get', () => ({ enabled: account.enabled, state: account.state(), ...(process.env.VR_SMOKE && process.env.VR_SMOKE_PUBLIC ? { public: true } : {}) }))
  ipcMain.handle('account:sendCode', (_e, email: string) => withAccount(() => account.sendCode(email)))
  ipcMain.handle('account:signIn', (_e, email: string, code: string) => withAccount(() => account.signIn(email, code)))
  ipcMain.handle('account:refresh', (_e, teamId?: number) => withAccount(() => account.refresh(teamId)))
  ipcMain.handle('account:checkout', (_e, plan: 'monthly' | 'annual') => withAccount(async () => { await shell.openExternal(await account.checkoutUrl(plan === 'monthly' ? 'monthly' : 'annual')) }))
  ipcMain.handle('account:portal', (_e, adminPasscode?: string) => withAccount(async (): Promise<PortalResult> => {
    const url = await account.portalUrl(typeof adminPasscode === 'string' ? adminPasscode : undefined)
    if (!url) return 'needs_admin'
    await shell.openExternal(url)
    return 'opened'
  }))
  ipcMain.handle('account:prices', () => account.prices())
  ipcMain.handle('account:web', () => withAccount(() => account.webAccess()))
  ipcMain.handle('account:openWeb', (_e, page: 'view' | 'admin') => shell.openExternal(page === 'admin' ? WEB_ADMIN_URL : `${WEB_URL}/`))
  ipcMain.handle('account:signOut', () => { account.forget(); return account.state() })
  ipcMain.handle('account:team', (_e, a: TeamAction) => withAccount(() => account.teamAction(a)))
  // The preload reads the language synchronously, so the interface's text is right from its first paint.
  ipcMain.on('app:lang', e => { e.returnValue = getLang() })
  ipcMain.handle('app:setLang', (_e, l: Lang) => { setLang(l); saveSettings({ lang: getLang() }) })
  // The renderer has saved: no flush on the way out, straight into the installer.
  ipcMain.handle('update:install', async () => { updating = await installUpdate() })
  // The manual ships with the app (electron-builder extraResources: site/), so it opens without the internet, in the
  // computer's browser, in the interface's language; page: a chapter's file name (05-scene.html), else the index.
  ipcMain.handle('app:manual', (_e, page?: string) => {
    const site = app.isPackaged ? join(process.resourcesPath, 'site') : join(app.getAppPath(), 'site')
    const [, name = 'index.html', hash = ''] = (page ?? '').match(/^([0-9a-z-]+\.html)(#[0-9a-z-]+)?$/) ?? []
    const lang = getLang()
    return shell.openExternal(pathToFileURL(join(site, 'manual', lang, name)).href + hash)
  })
  ipcMain.on('app:error', (_e, kind: string, text: string) => errors.write(kind === 'drawing' ? 'drawing' : 'page', String(text)))
  ipcMain.handle('app:errorLog', () => { errors.touch(); shell.showItemInFolder(errors.file) })
  ipcMain.handle('update:help', (_e, what: 'page' | 'log') => (what === 'page' ? shell.openExternal(RELEASES_PAGE) : shell.showItemInFolder(updateLogPath())))

  ipcMain.handle('palette:get', () => library?.palette() ?? { colors: [], items: [] })
  ipcMain.handle('palette:setColors', (_e, colors: string[]) => lib().setPaletteColors(colors))
  ipcMain.handle('palette:save', (_e, name: string, anns: Annotation[], category: string | null) => lib().savePaletteItem(name, anns, assetsDir(), category))
  ipcMain.handle('palette:addCategory', (_e, name: string) => lib().addPaletteCategory(name))
  ipcMain.handle('palette:renameCategory', (_e, id: string, name: string) => lib().renamePaletteCategory(id, name))
  ipcMain.handle('palette:moveCategory', (_e, id: string, to: number) => lib().movePaletteCategory(id, to))
  ipcMain.handle('palette:removeCategory', (_e, id: string) => lib().removePaletteCategory(id))
  ipcMain.handle('palette:setCategory', (_e, id: string, category: string | null) => lib().setPaletteItemCategory(id, category))
  ipcMain.handle('palette:remove', (_e, id: string) => lib().removePaletteItem(id))
  ipcMain.handle('palette:move', (_e, id: string, to: number) => lib().movePaletteItem(id, to))
  ipcMain.handle('palette:lock', (_e, id: string, locked: boolean) => lib().lockPaletteItem(id, locked))
  ipcMain.handle('palette:use', (_e, id: string) => lib().usePaletteItem(id, assetsDir()))
  ipcMain.handle('teamColor:list', () => library?.teamColors() ?? {})
  ipcMain.handle('teamColor:set', (_e, code: string, color: string | null) => lib().setTeamColor(code, color))
  ipcMain.handle('logo:list', () => library?.logos() ?? {})
  ipcMain.handle('logo:pick', async (_e, code: string) => {
    const l = lib()
    const r = await dialog.showOpenDialog(win!, {
      title: t('{0} のロゴを選ぶ', code), properties: ['openFile'],
      filters: [{ name: t('画像'), extensions: IMAGE_EXT }],
    })
    if (!r.canceled && r.filePaths[0]) await l.setLogo(code, r.filePaths[0])
    return l.logos()
  })
  ipcMain.handle('logo:remove', async (_e, code: string) => { await library?.removeLogo(code); return library?.logos() ?? {} })
  ipcMain.handle('logo:read', (_e, code: string) => library?.readLogo(code) ?? null)
  // A team's logo copied into the project's assets, to put on a card as a picture; null without one.
  ipcMain.handle('logo:use', async (_e, code: string) => {
    const l = lib(), f = (await l.logos())[code.toUpperCase()], data = f ? await l.readLogo(code) : null
    if (!f || !data) return null
    const ext = extname(f.file).slice(1).toLowerCase()
    const { width, height } = nativeImage.createFromBuffer(Buffer.from(data)).getSize()
    return { assetId: await saveAsset(data, ext === 'jpeg' ? 'jpg' : ext), width: width || 1, height: height || 1 }
  })
  // Add-on packs: read from a .vrpack the user picks, kept in the library for every project.
  ipcMain.handle('pack:list', () => library?.packs() ?? [])
  ipcMain.handle('pack:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: t('アドオンのパックを読み込む'), properties: ['openFile'],
      filters: [{ name: t('SyncScout Video Editor パック'), extensions: ['vrpack', 'zip'] }],
    })
    if (!r.canceled && r.filePaths[0]) await lib().importPack(r.filePaths[0])
    return lib().packs()
  })
  // A card as a picture, or the cards as a PDF: to a file the user names; the path, or null.
  ipcMain.handle('card:save', async (_e, name: string, ext: 'png' | 'pdf' | 'pptx' | 'xlsx', data: Uint8Array) => {
    mayExport()
    const file = `${name.replace(/[\\/:*?"<>|]/g, '_')}.${ext}`, dir = await startFolder('docs')
    const r = await dialog.showSaveDialog(win!, { title: ext === 'xlsx' ? t('Excel に書き出す') : t('スライドを書き出す'), defaultPath: dir ? join(dir, file) : file, filters: [{ name: ext === 'pptx' ? 'PowerPoint' : ext === 'xlsx' ? 'Excel' : ext.toUpperCase(), extensions: [ext] }] })
    if (r.canceled || !r.filePath) return null
    remembered('docs', dirname(r.filePath))
    await saveFile(r.filePath, data)
    return r.filePath
  })
  // The match report as an A4 PDF: its page drawn in a hidden window, printed, saved where the user says.
  ipcMain.handle('report:pdf', async (_e, html: string, name: string) => {
    mayExport()
    const file = `${name.replace(/[\\/:*?"<>|]/g, '_')}.pdf`, dir = await startFolder('docs')
    const r = await dialog.showSaveDialog(win!, { title: t('マッチレポートを PDF に書き出す'), defaultPath: dir ? join(dir, file) : file, filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    if (r.canceled || !r.filePath) return null
    remembered('docs', dirname(r.filePath))
    await saveFile(r.filePath, await printPdf(html))
    return r.filePath
  })
  ipcMain.handle('pack:roster', () => lib().roster())
  ipcMain.handle('roster:sheet', () => lib().rosterSheet())
  ipcMain.handle('roster:setEdits', async (_e, edits: RosterEdits) => { await lib().setRosterEdits(edits); return lib().rosterSheet() })
  // A pack made in the app: to a file the user names, or straight into the library. The file name, or
  // null when the save was called off.
  // files: by their path in the pack (photos/…, logos/…).
  ipcMain.handle('pack:save', async (_e, manifest: PackManifest, files: Record<string, Uint8Array>, install: boolean) => {
    const m = readManifest(manifest)
    if (!m || !(m.players.length || m.logos?.length)) throw new Error(t('パックの内容が読めません'))
    const zip = zipSync({ 'manifest.json': strToU8(JSON.stringify(m, null, 1)), ...files }, { level: 0 })
    if (install) { await lib().importPackData(zip); return { saved: m.name, packs: await lib().packs() } }
    const r = await dialog.showSaveDialog(win!, { title: t('パックを書き出す'), defaultPath: `${m.name.replace(/[\\/:*?"<>|]/g, '_')}.vrpack`, filters: [{ name: t('SyncScout Video Editor パック'), extensions: ['vrpack'] }] })
    if (r.canceled || !r.filePath) return { saved: null, packs: await lib().packs() }
    await saveFile(r.filePath, zip)
    return { saved: r.filePath, packs: await lib().packs() }
  })
  ipcMain.handle('pack:remove', async (_e, id: string) => { await lib().removePack(id); return lib().packs() })
  ipcMain.handle('pack:setPhoto', async (_e, tg: PhotoTarget) => {
    const r = await dialog.showOpenDialog(win!, {
      title: t('{0} の写真を選ぶ', tg.label ?? tg.lastName), properties: ['openFile'],
      filters: [{ name: t('写真'), extensions: ['png', 'jpg', 'jpeg'] }],
    })
    if (!r.canceled && r.filePaths[0]) await lib().setPlayerPhoto(tg, r.filePaths[0])
    return lib().packs()
  })
  ipcMain.handle('pack:setCaption', async (_e, tg: PhotoTarget, caption: string | null) => { await lib().setPlayerCaption(tg, caption); return lib().packs() })
  ipcMain.handle('pack:removePhoto', async (_e, tg: PhotoTarget) => { await lib().removePlayerPhoto(tg); return lib().packs() })
  ipcMain.handle('pack:readPhoto', (_e, id: string, photo: string) => lib().readPackPhoto(id, photo))
  ipcMain.handle('pack:usePhoto', async (_e, id: string, photo: string) => {
    const { assetId, path } = await lib().usePackPhoto(id, photo, assetsDir())
    const { width, height } = nativeImage.createFromPath(path).getSize()
    return { assetId, width: width || 3, height: height || 4 } // unreadable size: a portrait frame
  })

  ipcMain.handle('asset:pick', async () => {
    proj() // needs an open project before asking for a file
    const r = await dialog.showOpenDialog(win!, {
      title: t('画像・PDF を挿入'), properties: ['openFile'],
      filters: [{ name: t('画像・PDF'), extensions: [...IMAGE_EXT, 'pdf'] }],
    })
    return r.canceled || !r.filePaths[0] ? null : takeAsset(r.filePaths[0])
  })
  ipcMain.handle('asset:save', (_e, png: Uint8Array) => saveAsset(png, 'png'))
  // Ctrl+V: what the system clipboard holds. Copying objects in the app leaves OBJECTS_MARK there,
  // so whatever was copied last (objects here, or a screenshot / picture elsewhere) is what pastes.
  ipcMain.handle('clipboard:kind', async () => {
    if ((await clipboard.readText().catch(() => '')) === OBJECTS_MARK) return 'objects'
    return (await clipboardPicture()) ? 'image' : 'other'
  })
  ipcMain.handle('clipboard:markObjects', () => clipboard.writeText(OBJECTS_MARK))
  // The clipboard's picture saved into the project's assets as a PNG (like a picked image).
  ipcMain.handle('clipboard:saveImage', async () => {
    const blob = await clipboardPicture()
    if (!blob) return null
    const img = nativeImage.createFromBuffer(Buffer.from(await blob.arrayBuffer()))
    if (img.isEmpty()) return null
    const { width, height } = img.getSize()
    return { assetId: await saveAsset(img.toPNG(), 'png'), width, height }
  })
  ipcMain.handle('asset:read', (_e, id: string) => {
    const dir = assetsDir()
    if (!ASSET_ID.test(id)) throw new Error('bad asset id')
    return readFile(join(dir, id))
  })

  ipcMain.handle('slide:pick', async () => {
    proj() // needs an open project before asking for a file
    const r = await dialog.showOpenDialog(win!, {
      title: t('スライドを読み込む（PDF・画像。複数選べます）'), properties: ['openFile', 'multiSelections'],
      filters: [{ name: t('PDF・画像'), extensions: ['pdf', ...IMAGE_EXT] }],
    })
    // Pictures in name order, numbers by value (スライド2 before スライド10), as exported from PowerPoint.
    const paths = r.canceled ? [] : [...r.filePaths].sort((a, b) => basename(a).localeCompare(basename(b), 'ja', { numeric: true }))
    return Promise.all(paths.map(takeSlideFile))
  })
  // Only files slides already came from are read again (the renderer can't name any other file).
  ipcMain.handle('slide:read', async (_e, path: string) => {
    if (!(await slideSources()).has(path)) throw new Error(t('スライドの元のファイルではありません'))
    return takeSlideFile(path)
  })
  ipcMain.handle('slide:times', async (_e, paths: string[]) => {
    const known = await slideSources()
    const out: Record<string, number | null> = {}
    for (const p of paths) out[p] = known.has(p) ? await stat(p).then(s => s.mtimeMs, () => null) : null
    return out
  })
  ipcMain.handle('slide:frame', async (_e, matchId: string, sec: number) => {
    const file = library?.getMatch(matchId)?.videoPath
    if (!file || !existsSync(file)) throw new Error(t('動画が見つかりません'))
    const dir = assetsDir()
    await mkdir(dir, { recursive: true })
    const id = `${randomUUID()}.png`
    await grabFrame(file, sec, join(dir, id))
    return id
  })

  // Frames spread over the match, so the median of them has no players on the floor.
  ipcMain.handle('court:detect', async (_e, matchId: string) => {
    const m = library?.getMatch(matchId)
    if (!m?.videoPath || !existsSync(m.videoPath)) throw new Error(t('動画が見つかりません'))
    const frames = await Promise.all([0.2, 0.35, 0.5, 0.65, 0.8].map(at => rawFrame(m.videoPath, m.durationSec * at, DETECT_W, DETECT_H)))
    return detectCourt(frames)?.corners ?? null
  })

  // The team near the camera and the change rule, from the serves in the video; null: not settled, or no model here.
  ipcMain.handle('court:sides', async (_e, matchId: string) => {
    const m = library?.getMatch(matchId), dir = detectorDir(), model = serveBallModel()
    if (!m?.videoPath || !existsSync(m.videoPath) || !canReadServes(dir, model)) return null
    const dvw = await lib().parse(matchId)
    return dvw.allHome ? null : readSides(ffmpegBin(), dir, m, dvw, model)
  })

  ipcMain.handle('video:list', () => project?.listVideos() ?? [])
  ipcMain.handle('video:save', (_e, v: Video) => proj().saveVideo(v))
  ipcMain.handle('video:delete', (_e, id: string) => project?.deleteVideo(id))
  ipcMain.handle('reel:list', () => project?.listReels() ?? [])
  ipcMain.handle('reel:save', (_e, r: Reel) => proj().saveReel(r))
  ipcMain.handle('narration:save', (_e, clipId: string, data: ArrayBuffer) => proj().saveNarration(clipId, Buffer.from(data)))
  ipcMain.handle('narration:read', async (_e, file: string) => { const b = await proj().readNarration(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) })
  ipcMain.handle('reel:delete', (_e, id: string) => project?.deleteReel(id))

  ipcMain.handle('match:parse', (_e, id: string) => proj().parse(id))

  const blockMatch = (id: string) => {
    const m = lib().getMatch(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    return m
  }
  ipcMain.handle('blockspots:available', () => blockJob.available())
  ipcMain.handle('blockspots:state', (_e, id: string) => blockJob.state(blockMatch(id)))
  ipcMain.handle('blockspots:start', async (e, id: string, defend: Side | null, roles: Record<string, PlayerRole>) => {
    const m = blockMatch(id), dvw = await lib().parse(id) // any match of the library, a project open or not
    void blockJob.run(m, dvw, roles, defend, ev => { if (!e.sender.isDestroyed()) e.sender.send('blockspots:event', ev) })
      .catch(err => { if (!e.sender.isDestroyed()) e.sender.send('blockspots:event', { kind: 'end', matchId: id, error: (err as Error).message }) })
  })
  ipcMain.handle('blockspots:track', async (e, id: string, fp: string, roles: Record<string, PlayerRole>) => {
    const made = await blockJob.track(blockMatch(id), await proj().parse(id), roles, fp)
    // The report shows the attack as read now.
    if (!e.sender.isDestroyed()) e.sender.send('blockspots:event', { kind: 'read', matchId: id, row: made.row })
    return made
  })
  ipcMain.handle('blockspots:cancel', () => blockJob.cancel())
  ipcMain.handle('blockspots:exclude', (_e, id: string, fp: string, on: boolean) => blockJob.exclude(blockMatch(id), fp, on))
  ipcMain.handle('blockspots:frame', (_e, id: string, time: number) => blockJob.frame(blockMatch(id), time))

  ipcMain.handle('eye:look', (_e, id: string, time: number) => eyeJob.look(blockMatch(id), time))
  ipcMain.handle('eye:hit', async (_e, id: string, fp: string, roles: Record<string, PlayerRole>) => eyeJob.hit(blockMatch(id), await lib().parse(id), roles, fp))
  ipcMain.handle('eye:start', (_e, to: EyeVideo) => { mayExport(); return eyeJob.start(to, matchSourcePaths(library?.list() ?? [])) })
  ipcMain.handle('eye:frame', (_e, jpeg: ArrayBuffer) => eyeJob.frame(new Uint8Array(jpeg)))
  ipcMain.handle('eye:finish', () => eyeJob.finish())
  ipcMain.handle('eye:cancel', () => eyeJob.cancel())

  ipcMain.handle('settempo:available', () => setTempoJob.available())
  ipcMain.handle('settempo:state', (_e, id: string) => setTempoJob.state(blockMatch(id)))
  ipcMain.handle('settempo:start', async (e, id: string) => {
    const m = blockMatch(id), dvw = await lib().parse(id)
    const send = (ev: TempoEvent) => { if (!e.sender.isDestroyed()) e.sender.send('settempo:event', ev) }
    void setTempoJob.run(m, dvw, send).catch(err => send({ kind: 'end', matchId: id, error: (err as Error).message }))
  })
  ipcMain.handle('settempo:cancel', () => setTempoJob.cancel())
  ipcMain.handle('settempo:exclude', (_e, id: string, fp: string, on: boolean) => setTempoJob.exclude(blockMatch(id), fp, on))

  const receptionMatch = (id: string) => {
    const m = lib().getMatch(id)
    if (!m) throw new Error(t('試合が見つかりません: {0}', id))
    return m
  }
  ipcMain.handle('reception:timing', async (_e, id: string, fp: string) => {
    const match = receptionMatch(id)
    return receptionJob.timing(match, await lib().parse(id), fp)
  })
  ipcMain.handle('reception:serve', async (_e, id: string, fp: string) => receptionJob.serve(receptionMatch(id), await lib().parse(id), fp))
  ipcMain.handle('reception:serves', (_e, id: string) => receptionJob.serves(receptionMatch(id)))
  ipcMain.handle('reception:available', () => receptionJob.available())
  ipcMain.handle('reception:state', (_e, id: string) => receptionJob.state(receptionMatch(id)))
  ipcMain.handle('reception:start', async (e, id: string) => {
    const m = receptionMatch(id), dvw = await lib().parse(id) // any match of the library, a project open or not
    const send = (ev: ReceptionEvent) => { if (!e.sender.isDestroyed()) e.sender.send('reception:event', ev) }
    void receptionJob.run(m, dvw, send).catch(err => send({ kind: 'end', matchId: id, error: (err as Error).message }))
  })
  ipcMain.handle('reception:track', async (_e, id: string, fp: string) => receptionJob.track(receptionMatch(id), await lib().parse(id), fp))
  ipcMain.handle('reception:tracked', async (_e, id: string) => receptionJob.tracked(receptionMatch(id), await lib().parse(id)))
  ipcMain.handle('reception:cancel', () => receptionJob.cancel())
}

// The project folders this computer knows: those in <library>/projects and the recent ones.
async function projectDirs(l: Library): Promise<string[]> {
  const root = join(l.dir, 'projects')
  const inRoot = existsSync(root) ? (await readdir(root, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => join(root, d.name)) : []
  const seen = new Set<string>()
  return [...inRoot, ...recentProjects().map(r => r.path)].filter(d => { const k = d.toLowerCase(); return seen.has(k) ? false : (seen.add(k), true) })
}
// A project's project.json as saved, or null when there is none (or it can't be read).
async function projectFile(dir: string): Promise<{ name?: string; ourTeamCodes?: string[]; matchIds?: string[]; codeTable?: string } | null> {
  try { return JSON.parse(await readFile(join(dir, 'project.json'), 'utf8')) } catch { return null }
}

const videoFilter = () => ({ name: t('動画'), extensions: ['mp4', 'MP4', 'mov', 'MOV', 'mts', 'MTS', 'm4v'] })
const dvwFilter = { name: 'DataVolley / VolleyStation', extensions: ['dvw', 'DVW', 'vsm', 'VSM'] }
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']
const ASSET_ID = /^[0-9a-f-]{36}\.(png|jpg|webp|gif|bmp)$/
const OBJECTS_MARK = '[SyncScout Video Editor: objects copied]' // on the system clipboard after copying objects

// The picture on the system clipboard (a screenshot, an image copied in a browser or PowerPoint), or null.
async function clipboardPicture(): Promise<Blob | null> {
  const items = await clipboard.read().catch(() => [])
  for (const it of items) {
    const type = it.types.find(t => t === 'image/png') ?? it.types.find(t => t.startsWith('image/'))
    if (type) return (await it.getType(type)) as Blob
  }
  return null
}

async function takeAsset(path: string): Promise<PickedAsset> {
  const ext = extname(path).slice(1).toLowerCase()
  const data = await readFile(path)
  if (ext === 'pdf') return { kind: 'pdf', data: new Uint8Array(data), name: basename(path) }
  if (!IMAGE_EXT.includes(ext)) throw new Error(t('画像（PNG・JPEG など）か PDF を選んでください'))
  return { kind: 'image', assetId: await saveAsset(data, ext === 'jpeg' ? 'jpg' : ext) }
}

// The files slides were read from: picked in this session, or named by the project's saved scenes.
const pickedSlides = new Set<string>()
async function slideSources(): Promise<Set<string>> {
  const out = new Set(pickedSlides)
  for (const r of (await project?.listReels()) ?? []) for (const s of r.slides ?? []) if (s.bg.kind === 'image' && s.bg.source) out.add(s.bg.source.path)
  return out
}

async function takeSlideFile(path: string): Promise<SlideFile> {
  pickedSlides.add(path)
  const ext = extname(path).slice(1).toLowerCase()
  if (ext !== 'pdf' && !IMAGE_EXT.includes(ext)) throw new Error(t('PDF か画像（PNG・JPEG など）を選んでください'))
  const [data, st] = await Promise.all([readFile(path), stat(path)])
  const base = { path, name: basename(path), mtimeMs: st.mtimeMs }
  if (ext === 'pdf') return { ...base, kind: 'pdf', data: new Uint8Array(data) }
  return { ...base, kind: 'image', assetId: await saveAsset(data, ext === 'jpeg' ? 'jpg' : ext) }
}

// A copy in the project, so the project keeps working if the original file moves.
async function saveAsset(data: Uint8Array, ext: string): Promise<string> {
  const dir = assetsDir()
  await mkdir(dir, { recursive: true })
  const id = `${randomUUID()}.${ext}`
  await writeFile(join(dir, id), data)
  return id
}

// The file <video> plays for a side of a comparison (a library match's, or a chosen file made playable).
async function compareFile(src: CompareSource, progress: (p: ImportProgress) => void): Promise<string> {
  if (src.kind === 'match') {
    const f = library?.getMatch(src.matchId)?.videoPath
    if (!f || !existsSync(f)) throw new Error(t('動画が見つかりません（試合 {0}）', src.matchId))
    return f
  }
  const f = await compares.open(src.path, progress)
  return compares.fileOf(f.token)!
}

// CORS open: the app's own page reads the video's pixels in a canvas (the strobe: frameGrab.ts and the
// player on screen, StrobeLayer), which a cross-origin video would leave unreadable.
const MEDIA_CORS = { 'Access-Control-Allow-Origin': '*' }
// Files shown once in a preview and not in the library (a rally cut not taken in), by a token of their own.
const previews = new Map<string, string>()
const previewToken = (file: string) => { const id = `p${randomUUID().replace(/-/g, '')}`; previews.set(id, file); return id }
// Before a video is copied to make it play, the player is asked whether it shows the file as it is.
setPlayCheck(makePlayCheck(file => { const id = previewToken(file); return { url: `media://${id}/`, release: () => previews.delete(id) } }))

async function serveMedia(req: Request): Promise<Response> {
  const id = new URL(req.url).hostname
  const file = compares?.fileOf(id) ?? previews.get(id) ?? library?.getMatch(id)?.videoPath
  if (!file || !existsSync(file)) return new Response('not found', { status: 404 })
  const size = (await stat(file)).size
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') ?? '')
  if (!m) {
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
      status: 200, headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(size), 'Accept-Ranges': 'bytes', ...MEDIA_CORS },
    })
  }
  let start = m[1] ? +m[1] : size - +m[2]
  let end = m[1] && m[2] ? +m[2] : size - 1
  start = Math.max(0, start); end = Math.min(end, size - 1)
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
    status: 206,
    headers: {
      'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), ...MEDIA_CORS,
    },
  })
}

// Bulk import, step 2: one match at a time (probing is quick; preparing a copy can take minutes).
async function importPairs(lib: Library, pairs: { dvwPath: string; video: string }[], progress: (p: ImportProgress) => void) {
  const imported: Match[] = [], failed: { dvwPath: string; message: string }[] = []
  for (const [i, p] of pairs.entries()) {
    try {
      imported.push(await lib.importMatch(p.video, p.dvwPath, ev => progress({ ...ev, item: i, items: pairs.length, message: `${i + 1} / ${pairs.length}: ${ev.message}` })))
    } catch (e) {
      failed.push({ dvwPath: p.dvwPath, message: (e as Error).message })
    }
  }
  return { imported, failed }
}
