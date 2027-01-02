import type { CodeRows, CodeTable } from './codeTable'
import type { TeamRuns } from './rotationRuns'
import type { SheetLayouts } from './sheetSlots'
import type { TeamCodeCharts } from './attackCodeCharts'
import type { ReportBands } from './reportBands'
import type { ReportContents, ReportTemplate, SavedReport } from './customReport'
import type { ChartLineColors } from './chart'
import type { Lang } from './i18n'
import type { TeamLogo } from './logo'
import type { AccountState, PlanPrices, PortalResult, TeamAction, WebAccess } from './account'
import type { Annotation, HeadlineStyle } from './annotation'
import type { CourtFit, StrikeHeights, TabLook } from './court'
import type { CourtSides } from './serveSide'
import type { CodeEdit, CodePatch, ScoutInsert } from './codeEdit'
import type { DefenceAverage } from './defenceReport'
import type { WinFactorsAverage } from './winFactors'
import type { BlockEvent, BlockRead, BlockState } from '../internal/blockSpots'
import type { TempoEvent, TempoState } from '../internal/setTempo'
import type { EyeLook, EyeMade, EyeVideo } from '../internal/eyeJob'
import type { ReceptionEvent, ReceptionState, ReceptionTrack } from '../internal/receptionSpots'
import type { RallyCutEstimate, RallyCutEvent, RallyCutJob, RallyCutMark, Segment } from './rallyCut'
import type { SavedFilter } from './filter'
import type { SharedGroup, SharedSettings } from './sharedSettings'
// Types shared by main, preload and renderer.
import type { OverlayPatch, OverlayTheme } from './overlay'
import type { PackInfo, PackManifest, PhotoTarget } from './pack'
import type { RosterPlayer } from './packMaker'
import type { RosterEdits, RosterSheet } from './rosterEdits'
import type { RangeDefaults, Reel } from './reel'
import type { Video } from './video'
import type { CompareFile, CompareSession } from './videoCompare'
import type { CompareExportJob } from './compareExport'
import type { ClipTiming } from './timing'
import type { ClipSound, Narration } from './narration'
import type { VideoLook } from './videoLook'
import type { MatchResult } from './matchResult'

export type Side = '*' | 'a'

export interface Team {
  code: string
  name: string
}

export interface Player {
  key: string // DataVolley player ID with the scrimmage "-a" suffix removed; same person across matches
  side: Side
  jersey: number
  lastName: string
  firstName: string
  role?: PlayerRole // from the DVW's roster, when it says
  libero?: boolean // marked L in the roster
  sets?: (number | '*' | null)[] // sets 1–5: the zone they started in, '*' came on, null did not play
}

export type PlayerRole = 'L' | 'OH' | 'OP' | 'MB' | 'S'

// A place on the court seen by the play's team from behind its own end line: u across (0–1), v from
// that end line (0) past the net (0.5) to the far one (1). Outside 0–1 is off the court.
export interface ClickPoint { u: number; v: number }

export interface Play {
  id: number // order of appearance; the skip rule in dvw.ts is fixed so this is stable per file
  fingerprint: string // `${setNum}|${home}-${away}|${code}|${time}` — re-links clips if ids shift (the original code, before any correction)
  code: string
  line?: number // its line among the file's [3SCOUT] lines, which a correction names (codeEdit.ts)
  original?: string // the file's code, when a correction changed it
  inserted?: string // a play put in by hand (codeEdit.ts ScoutInsert id); line is the file line it follows
  moved?: boolean // its clicks were corrected (codeEdit.ts)
  deleted?: boolean // taken out by a correction: only in ParsedDVW.deleted, shown faded in the list when asked
  cells?: { start: string; end: string } // the line's own clicks as written (columns 5 and 7), before any are moved for a reception, dig or set
  time: number // DVW time (offset not applied)
  side: Side
  jersey: number
  playerKey: string
  skill: string
  effect: string
  setNum: number
  setsBefore: { home: number; away: number }
  score: { home: number; away: number } // before the rally
  homeRot: number | null
  awayRot: number | null
  startZone: number | null
  endZone: number | null
  startSub: string | null // A–D within the start zone, from where the scout clicked (not coded)
  endSub: string | null // A–D within the end zone: as coded, else from where the scout clicked
  startClick?: ClickPoint | null // where the scout clicked, or for a reception or dig where the ball came from (dvw.ts)
  endClick?: ClickPoint | null
  setTo?: string // a set: the tempo of the same team's attack right after it (dvw.ts)
  shotCode?: string // a reception or dig: the code of the serve or attack it answers, for the height the ball came from
  rallyId: number | null
  possibility?: boolean // the serve, blocks and first attack of a rally where the serving team got an attack (dvw.ts)
  before: string[] // codes of the last two contacts before this one in the rally, latest first, freeballs included
  after: string[] // the next two after it, in order
  phase: 'r' | 't' | null // reception phase or transition (dvw.ts phaseOf); null for serves
  recEffect?: string // in the reception phase: the evaluation of the reception it came from
  front?: string[] // player keys of both teams' front rows at this play (dvw.ts); missing: the file has no lineups
  back?: string[] // the same for the back rows (P1, P5, P6; liberos are not in the lineups)
}

export interface Rally {
  id: number
  setNum: number
  serveTime: number
  lastActionTime: number // the point line is logged ~10s after this, so clips end here
  pointTime: number | null
  wonBy: Side | null
  court?: { home: number[]; away: number[] } // the jerseys on court (the lineups at the serve; no liberos)
  timeout?: Side // the rally came right after a timeout by this team
}

export interface ParsedDVW {
  date: string | null // 'YYYY-MM-DD' from [3MATCH]
  teams: [Team, Team] // home, away
  players: Record<string, Player> // `${side}${jersey}`
  plays: Play[]
  rallies: Rally[]
  allHome: boolean // every play coded as '*': side can't tell the teams apart
  codeNames: Record<string, string> // attack combinations and setter calls ([3ATTACKCOMBINATION], [3SETTERCALL]): code -> name
  info?: MatchInfo // for the match report; missing on matches read before it was kept
  setScores?: [number, number][] // each set's home–away score at its last point line, as the scout file runs (a set with none: 0–0)
  stale?: { edits: CodeEdit[]; inserts: ScoutInsert[] } // corrections whose line no longer holds the code they were made on (left out)
  deleted?: Play[] // the plays a correction took out, as the file has them (for the list only; nothing else counts them)
  rosterChanges?: number // roster lines that differ from the file (rosterEdits.ts rosterOut), written out with the corrections
}

// The match as the DVW's header tells it: start time, each set's partial scores (at 8, 16, 21), final
// score and minutes, the teams' sets won and staff, and what [3MORE] holds (often empty).
export interface MatchInfo {
  time: string | null
  sets: { partials: string[]; score: string; minutes: number }[]
  staff: [{ coach: string; assistant: string }, { coach: string; assistant: string }]
  setsWon: [number, number]
  more: { referees: string; spectators: string; receipts: string; city: string; hall: string }
}

export interface Match {
  id: string
  name: string
  date: string | null
  sourceVideoPath: string
  videoPath: string // what <video> plays: the source, or a cache file with audio removed
  dvwPath: string
  offsetSec: number // DVW time + offset = video time
  skillShift?: Partial<Record<string, number>> // key time corrections of this match, by skill, over the computer's (skillShift.ts); missing: the computer's only
  fps: number
  fpsStr: string
  durationSec: number
  width: number
  height: number
  teams: [Team, Team]
  allHome: boolean
  warnings: string[]
  importedAt: string
  court?: CourtFit // the court grid fitted to this video (missing: not fitted yet)
  serveMarks?: Record<string, ServeMark> // by play fingerprint: serves' hits and touches marked by hand (serveMark.ts)
  codeEdits?: CodeEdit[] // corrections to the scout file's codes, laid over it when read (codeEdit.ts); the file is not written
  codeInserts?: ScoutInsert[] // plays put in by hand (codeEdit.ts)
  look?: VideoLook // the picture's brightness / contrast / saturation, corrected in the preview and the export (videoLook.ts)
  rallyCut?: RallyCutMark // the video is a rallies-only cut of another (its .segments.json beside it); missing: a full video
  season?: string // the season it is in, by id (matchSeason.ts); '' set to none by hand; missing: not decided yet
  seasonAuto?: true // the season was given by the app: it follows the match's projects until one is picked by hand
  result?: MatchResult // sets won and each set's points (matchResult.ts), kept so the library's rows need not read the scout file
}

// A serve's hit and its reception's touch, video times marked by hand frame by frame.
export interface ServeMark { hit?: number; touch?: number }

export interface ProjectSettings {
  ourTeamCodes: string[] // e.g. ['HTH', 'HTA']: decides 自チーム/相手 per match
  theme?: OverlayTheme // overlay colors for the whole project (scoreboard, captions, title cards); missing = each video's own
  filters?: SavedFilter[] // search conditions saved under a name, in the order they were saved
  headline?: HeadlineStyle // how new headlines look; missing = as they always were
  lineColors?: ChartLineColors // the direction charts' lines by skill and evaluation; missing: the usual
  pointColors?: ChartLineColors // their points the same way
  pointScale?: number // their points' size, 1 = the usual
  tabLook?: TabLook // how the 表示 tab's things look (courtStyle.ts): the last set in any video; missing: each video's own
  rotationRuns?: Record<string, TeamRuns> // the rotation sheet's players and run-ins moved by hand, by team code (shared/rotationRuns.ts)
  sheetLayouts?: SheetLayouts // what the player sheet puts where, for the positions changed by hand (shared/sheetSlots.ts)
  attackCodeCharts?: TeamCodeCharts // the attack sheet split by attack code: the charts chosen by hand, by team code and player key (shared/attackCodeCharts.ts)
  reportTemplates?: ReportTemplate[] // the custom report's forms (shared/customReport.ts): the library's, the same in every project
  reportContent?: ReportContents // what is written into them, by form and opponent
  reportSaved?: SavedReport[] // reports kept as they were made
  reportBands?: ReportBands // the header and footer of every report but the custom ones, which have their own (shared/reportBands.ts)
  strikeHeights?: StrikeHeights // how high serves, attacks and sets are struck on the court's flights, in metres (court.ts); missing: the usual
  roles?: Record<string, PlayerRole> // positions set by hand, by player key (shared/roles.ts): the library's, the same in every project; missing: the DVW roster's
  range?: Partial<RangeDefaults> // the clip seconds (キープレー − / +) while no scene is open; a new scene starts from them
  overlay?: OverlayPatch // the scoreboard, caption and the rest while no video is open (the left list's plays); a new video starts from it
  gridOpacity?: number // the court grid's 濃さ for every video of the project (cleanGridOpacity); missing: the usual (DEFAULT_GRID_STYLE)
  // The shared settings' groups (sharedSettings.ts) this project keeps for itself; the others come from the
  // library and a change to them changes every project's. theme, headline, the chart's colors and overlay
  // above are the ones the project uses, whichever.
  projectOnly?: SharedGroup[]
  codeTable?: string // the attack code table the project reads with (shared/codeTable.ts), by id; missing: none
}

export interface ProjectInfo {
  path: string
  name: string
  matches: Match[] // the project's matches found in the library
  matchIds: string[] // all ids the project refers to, including any missing from the library
  settings: ProjectSettings
  shared: SharedSettings // the library's shared settings, for a group set back to them
  missing: MissingFiles
}

// Matches whose playable video or DVW is no longer where the library points (moved or deleted).
export type MissingPart = 'video' | 'dvw'
export type MissingFiles = Record<string, MissingPart[]>

// v3: the library holds every match; projects pick from it by id.
export interface LibraryInfo {
  path: string
  matches: Match[]
  missing: MissingFiles
}

interface ScanPair {
  dvwPath: string
  date: string | null
  home: string
  away: string
  video: string | null // proposed pairing; the user can change it before importing
  score: number
  note: string
  inLibrary: boolean
}

export interface ScanResult {
  pairs: ScanPair[]
  videos: string[] // every video found, for choosing a different one by hand
  unreadable: string[]
}

export interface RecentProject {
  path: string
  name: string
  openedAt: string
  code?: string // its target team, and how many matches it uses: for the home screen (read from its project.json, never kept)
  matches?: number
}

// Another project, for comparing its target team with this one's (分析 → 相手との比較).
export interface ProjectSummary { path: string; name: string; code: string; matches: number }

export interface ProjectInit {
  name: string
  ourTeamCodes: string[]
  matchIds: string[]
  chooseFolder?: boolean // ask where to put it; otherwise a new folder in the library's projects/
}

export interface ImportProgress {
  stage: 'probe' | 'prepare' | 'save'
  message: string
  ratio?: number
  item?: number // bulk import: which pair (0-based) of how many
  items?: number
}

export interface Api {
  getProject(): Promise<ProjectInfo | null>
  getLibrary(): Promise<LibraryInfo | null>
  chooseLibrary(): Promise<LibraryInfo | null>
  importMatch(): Promise<Match | null> // into the library, choosing a video and a DVW
  matchUsers(id: string): Promise<string[]> // names of the projects that list this match
  deleteMatch(id: string, withFiles?: boolean): Promise<{ library: LibraryInfo; project: ProjectInfo | null; trashed: string[]; failed: string[] }> // off the library (its file moves to matches/deleted/); withFiles: its own video, scout and the like go to the trash too
  matchFiles(id: string): Promise<{ own: string[]; shared: string[] }> // what deleting it with its files would trash, and what another match keeps
  restoreMatch(id: string): Promise<{ library: LibraryInfo; project: ProjectInfo | null } | null> // a match deleted since the app started, back (null: it can't be)
  deleteProject(path: string): Promise<RecentProject[]> // the folder to the trash; the recent list as it is now
  scoutTimes(ids: string[]): Promise<Record<string, number | null>> // when each match's scout file was last written (null: not there)
  relocateMatch(id: string, part: MissingPart, replace?: boolean): Promise<{ library: LibraryInfo; project: ProjectInfo | null; note: string } | null> // choose where the moved file is now (replace: another scout file in place of one still there)
  scanFolders(again?: boolean): Promise<ScanResult | null> // pick folders (again: the ones picked last time), propose DVW ↔ video pairs
  importPairs(pairs: { dvwPath: string; video: string }[]): Promise<{ imported: Match[]; failed: { dvwPath: string; message: string }[] }>
  recentProjects(): Promise<RecentProject[]>
  pickCompareVideo(): Promise<CompareFile | null> // a video file for one side of a comparison (no DVW needed)
  openCompareVideo(path: string): Promise<CompareFile> // the same file again, from a saved comparison
  parseCompareMatch(id: string): Promise<ParsedDVW> // a library match's DVW, with no project open
  listCompares(): Promise<CompareSession[]>
  saveCompare(s: CompareSession): Promise<void>
  removeCompare(id: string): Promise<void>
  chooseCompareExportPath(defaultName: string): Promise<string | null> // the MP4's place; needs no project
  exportCompare(job: CompareExportJob): Promise<void> // in the background; progress and the result arrive as export events
  createProject(init: ProjectInit): Promise<ProjectInfo | null> // in <library>/projects/<name>, or a folder the user picks
  openProject(path?: string): Promise<ProjectInfo | null> // asks for a folder when no path
  openMatchProject(matchId: string, code: string): Promise<ProjectInfo> // one match with that team as ours: its project made before, else a new one
  closeProject(): Promise<void>
  setProjectMatches(ids: string[]): Promise<ProjectInfo>
  renameProjectAt(path: string, name: string): Promise<RecentProject[]> // a project on the home list; the recent list as it is now
  renameProject(name: string): Promise<ProjectInfo> // the project's name (its folder keeps its name)
  parseMatch(id: string): Promise<ParsedDVW>
  otherProjects(): Promise<ProjectSummary[]> // the projects in <library>/projects and the recent ones, but the open one
  projectDvws(path: string): Promise<{ name: string; code: string; dvws: ParsedDVW[]; failed: string[] }> // that project's matches, parsed
  setMatchCourt(id: string, court: CourtFit | null): Promise<ProjectInfo | null> // null: forget the fit
  // A line corrected: its code (to = from: no change; '': the play taken out) and / or its clicks (a cell; null: the file's).
  setCodeEdit(id: string, line: number, from: string, patch: { to?: string; start?: string | null; end?: string | null }): Promise<ProjectInfo | null>
  setCodeEdits(id: string, list: CodePatch[], marks?: Record<string, import('./serveMark').MarkPatch>): Promise<ProjectInfo | null> // several lines at once, and serve marks: all of them, or none
  setInsert(id: string, ins: ScoutInsert): Promise<ProjectInfo | null> // a play put in after a line, changed, or taken off (code '')
  clearScoutEdits(id: string): Promise<ProjectInfo | null> // every correction of the match taken off
  exportScout(id: string, format: 'dvw' | 'vsm' | 'pick'): Promise<{ path: string; skipped: number } | null> // the corrected scout file, saved where picked (pick: the kind by the name chosen)
  setMatchSkillShift(id: string, shift: Partial<Record<string, number>> | null): Promise<ProjectInfo | null> // this match's key time corrections over the settings' (null: take them off)
  setMatchOffset(id: string, offsetSec: number): Promise<ProjectInfo | null> // DVW time + offset = video time, for every play of the match
  setMatchLook(id: string, look: VideoLook | null): Promise<ProjectInfo | null> // null: the video as it is
  setServeMark(id: string, fingerprint: string, patch: { hit?: number | null; touch?: number | null }): Promise<void> // null clears that time
  saveSettings(s: ProjectSettings): Promise<ProjectInfo>
  // This computer's attack code tables, and the codes of scout files picked for one (null: none picked).
  codeTables(): Promise<CodeTable[]>
  saveCodeTables(tables: CodeTable[]): Promise<void>
  useSeason(id: string): Promise<void>
  copySeason(from: string, to: string): Promise<void> // what the library keeps for a season (logos, colours, positions, rosters), for a copy of it
  setMatchSeason(ids: string[], season: string): Promise<LibraryInfo> // '' none
  defenceAverage(season: string): Promise<DefenceAverage> // over the library's matches of the season (shared/defenceReport.ts)
  winFactorsAverage(season: string): Promise<WinFactorsAverage> // the same matches (shared/winFactors.ts)
  pickCodeFiles(): Promise<(CodeRows & { failed: string[] }) | null>
  listReels(): Promise<Reel[]>
  saveReel(r: Reel): Promise<void>
  deleteReel(id: string): Promise<void>
  listVideos(): Promise<Video[]>
  saveVideo(v: Video): Promise<void>
  deleteVideo(id: string): Promise<void>
  chooseExportPath(defaultName: string): Promise<string | null>
  chooseExportFolder(fileNames: string[]): Promise<{ paths: string[]; existing: string[] } | null> // one .mp4 per name
  startExport(job: ExportJob): Promise<void>
  cancelExport(): Promise<void>
  exportPreparing(on: boolean): void // closing the window asks first while one is prepared
  onExportEvent(cb: (e: ExportEvent) => void): () => void
  // Make → a video of the rallies only (shared/rallyCut.ts, main/rallyCutJob.ts)
  rallyCutEstimate(matchId: string, pre: number, post: number): Promise<RallyCutEstimate>
  rallyCutChoosePath(matchId: string): Promise<{ path: string; scoutPath: string; scoutExists: boolean; reportExists: boolean } | null>
  rallyCutStart(job: RallyCutJob): Promise<void> // starts in the background: progress and the result arrive as onRallyCutEvent
  rallyCutCancel(): Promise<void>
  rallyCutSegments(matchId: string): Promise<Segment[]> // a cut match's kept stretches, to move clips onto it (moveToCut.ts)
  onRallyCutEvent(cb: (e: RallyCutEvent) => void): () => void
  // ブロック位置 (チーム専用; internal/blockJob.ts)
  blockSpotsAvailable(): Promise<boolean> // false: the model and runtime are not on this computer
  blockSpotsState(matchId: string): Promise<BlockState>
  blockSpotsStart(matchId: string, defend: Side | null, roles: Record<string, PlayerRole>): Promise<void> // in the background: onBlockSpotsEvent
  blockSpotsTrack(matchId: string, fp: string, roles: Record<string, PlayerRole>): Promise<BlockRead> // the frames round one attack
  blockSpotsCancel(): Promise<void>
  blockSpotsExclude(matchId: string, fp: string, on: boolean): Promise<void>
  blockSpotsFrame(matchId: string, time: number): Promise<string> // a data: URL of a JPEG
  onBlockSpotsEvent(cb: (e: BlockEvent) => void): () => void
  // 打つ瞬間の目線 (internal/eyeJob.ts)
  eyeHit(matchId: string, fp: string, roles: Record<string, PlayerRole>): Promise<number | null> // when an attack was hit, read from the video
  eyeLook(matchId: string, time: number): Promise<EyeLook> // who and what is in the frame of the hit
  eyeStart(to: EyeVideo): Promise<void> // one video at a time: its frames as JPEGs, in order, then eyeFinish
  eyeFrame(jpeg: ArrayBuffer): Promise<void>
  eyeFinish(): Promise<EyeMade>
  eyeCancel(): Promise<void>
  setTempoAvailable(): Promise<boolean> // false: the model and runtime are not on this computer
  setTempoState(matchId: string): Promise<TempoState>
  setTempoStart(matchId: string): Promise<void> // in the background: onSetTempoEvent
  setTempoCancel(): Promise<void>
  setTempoExclude(matchId: string, fp: string, on: boolean): Promise<void>
  onSetTempoEvent(cb: (e: TempoEvent) => void): () => void
  // レセプション位置 (チーム専用; internal/receptionJob.ts)
  receptionTiming(matchId: string, fp: string): Promise<import('../internal/serveTiming').TimingHint | null>
  receptionServe(matchId: string, fp: string): Promise<import('../internal/serveRead').ServeRead | null | undefined> // undefined: not reached yet
  receptionServes(matchId: string): Promise<Record<string, import('../internal/serveRead').ServeRead | null>> // those read so far
  receptionAvailable(): Promise<boolean> // false: the model and runtime are not on this computer
  receptionState(matchId: string): Promise<ReceptionState>
  receptionStart(matchId: string): Promise<void> // in the background: onReceptionEvent
  receptionTrack(matchId: string, fp: string): Promise<ReceptionTrack> // the movement round one serve
  receptionTracked(matchId: string): Promise<string[]> // the serves whose movement is kept
  receptionCancel(): Promise<void>
  onReceptionEvent(cb: (e: ReceptionEvent) => void): () => void
  onUpdateEvent(cb: (e: UpdateEvent) => void): () => void
  checkUpdate(): Promise<UpdateCheck> // look for a newer version now
  installUpdate(): Promise<void> // after saving: restart into the downloaded version
  logError(kind: 'page' | 'drawing', text: string): void // into error.log on this computer (main/errorLog.ts)
  showErrorLog(): Promise<void> // error.log in its folder
  updateHelp(what: 'page' | 'log'): Promise<void> // the releases page in the browser, or update.log in its folder
  openManual(page?: string): Promise<void> // the manual shipped with the app, in the browser (a chapter's file name with an optional #section, or the index)
  appVersion(): Promise<string>
  usagePing(): Promise<boolean> // whether this computer sends the start record (main/ping.ts)
  setUsagePing(on: boolean): Promise<void>
  narrationOn(): Promise<boolean> // whether this computer shows the voice-over (off until switched on in the settings)
  setNarrationOn(on: boolean): Promise<void>
  originalSoundOn(): Promise<boolean> // whether this computer shows the clips' own sound (off until switched on in the settings)
  setOriginalSoundOn(on: boolean): Promise<void>
  saveNarration(clipId: string, data: ArrayBuffer): Promise<string> // a clip's recorded take, into the project's narration/; its file name
  readNarration(file: string): Promise<ArrayBuffer>
  // The SyncScout account (shared/account.ts). enabled: false until the release that asks for one.
  account(): Promise<{ enabled: boolean; state: AccountState; public?: true }>
  accountSendCode(email: string): Promise<void> // mails a one-time code
  accountSignIn(email: string, code: string): Promise<AccountState>
  accountRefresh(teamId?: number): Promise<AccountState> // a team id: switch to that team
  accountCheckout(plan: 'monthly' | 'annual'): Promise<void> // the payment page in the browser
  // The team's Stripe Customer Portal in the browser: cancel, card, invoices. 'needs_admin': the account is
  // a member who doesn't pay, and may try again with the team's admin passcode.
  accountPortal(adminPasscode?: string): Promise<PortalResult>
  accountPrices(): Promise<PlanPrices | null> // what the plan buttons say; null offline
  accountWeb(): Promise<WebAccess> // the team ID (and, for an admin, the passcodes) for SyncScout Web
  accountOpenWeb(page: 'view' | 'admin'): Promise<void> // SyncScout Web in the browser
  accountSignOut(): Promise<AccountState>
  accountTeam(a: TeamAction): Promise<AccountState> // join a team, take a suggested one, start the trial, or leave
  lang: Lang // the interface language, read once when the window loads
  setLanguage(l: Lang): Promise<void> // kept for the next start; the window reloads to show it
  showInFolder(path: string): Promise<void>
  takeNotices(): Promise<string[]>
  // Images for annotations, kept in the project's assets/ folder. Picking an image copies it there;
  // picking a PDF returns its bytes, and the renderer saves page 1 as a PNG.
  pickAsset(): Promise<PickedAsset | null>
  saveAsset(png: Uint8Array): Promise<string>
  // Ctrl+V: what was copied last (objects in the app, a picture elsewhere), and the picture saved as an asset.
  clipboardKind(): Promise<'objects' | 'image' | 'other'>
  markObjectsCopied(): Promise<void>
  saveClipboardImage(): Promise<{ assetId: string; width: number; height: number } | null>
  readAsset(id: string): Promise<Uint8Array>
  smokePickAsset?: (path: string) => Promise<PickedAsset | null>
  // Slides: files picked as slides (several at once), read again by path when one changes, their
  // modified times (null: gone), and a frame of a match's video saved as a picture.
  pickSlides(): Promise<SlideFile[]>
  readSlideFile(path: string): Promise<SlideFile>
  slideFileTimes(paths: string[]): Promise<Record<string, number | null>>
  grabFrame(matchId: string, sec: number): Promise<string>
  detectCourt(matchId: string): Promise<CourtCorners | null> // the court found in the video
  courtSides(matchId: string): Promise<CourtSides | null> // the near team and the change rule, read from the serves; null when they don't settle it
  smokePickSlides?: (paths: string[]) => Promise<SlideFile[]> // copies them into the project first
  smokeTouch?: (path: string) => Promise<void> // a file in the project: marked as just changed
  // Team logos (library, by team code) for title cards. Each returns the codes that have one.
  // The palette (library, every project): my colors and saved objects. Pictures in saved objects
  // are copied into the library, and into the project again when the object is used.
  getPalette(): Promise<Palette>
  setPaletteColors(colors: string[]): Promise<Palette>
  savePaletteItem(name: string, annotations: Annotation[], category?: string | null): Promise<Palette>
  addPaletteCategory(name: string): Promise<Palette>
  renamePaletteCategory(id: string, name: string): Promise<Palette>
  movePaletteCategory(id: string, to: number): Promise<Palette> // `to` counted among the other tabs
  removePaletteCategory(id: string): Promise<Palette> // only an empty one
  setPaletteItemCategory(id: string, category: string | null): Promise<Palette>
  removePaletteItem(id: string): Promise<Palette> // a locked item is kept
  movePaletteItem(id: string, to: number): Promise<Palette>
  lockPaletteItem(id: string, locked: boolean): Promise<Palette>
  usePaletteItem(id: string): Promise<Annotation[]> // its objects, with their pictures now in the project
  listTeamColors(): Promise<Record<string, string>> // library: #RRGGBB by team code, for the rotation lineup
  setTeamColor(code: string, color: string | null): Promise<Record<string, string>>
  listLogos(): Promise<Record<string, TeamLogo>>
  pickLogo(code: string): Promise<Record<string, TeamLogo>>
  removeLogo(code: string): Promise<Record<string, TeamLogo>>
  readLogo(code: string): Promise<Uint8Array | null>
  useLogo(code: string): Promise<{ assetId: string; width: number; height: number } | null> // copied into the project
  listPacks(): Promise<PackInfo[]>
  importPack(): Promise<PackInfo[]> // asks for a .vrpack; the packs after
  removePack(id: string): Promise<PackInfo[]>
  packRoster(): Promise<RosterPlayer[]> // everyone in the library's matches
  rosterSheet(): Promise<RosterSheet> // the library's players as the files have them, and the fixes by hand
  setRosterEdits(edits: RosterEdits): Promise<RosterSheet> // saves the fixes; the sheet after
  saveCard(name: string, ext: 'png' | 'pdf' | 'pptx' | 'xlsx', data: Uint8Array): Promise<string | null> // asks where; the path (xlsx: the serve scouting sheet, src/internal)
  saveReportPdf(html: string, name: string): Promise<string | null> // the match report as an A4 PDF; asks where; the path
  savePack(manifest: PackManifest, files: Record<string, Uint8Array>, install: boolean): Promise<{ saved: string | null; packs: PackInfo[] }>
  readPackPhoto(id: string, photo: string): Promise<Uint8Array>
  setPlayerPhoto(target: PhotoTarget): Promise<PackInfo[]> // asks for a picture; kept in the local pack
  removePlayerPhoto(target: PhotoTarget): Promise<PackInfo[]> // only a photo set in the app
  setPlayerCaption(target: PhotoTarget, caption: string | null): Promise<PackInfo[]> // the player's caption name in every video; kept in the local pack
  usePackPhoto(id: string, photo: string): Promise<{ assetId: string; width: number; height: number }> // copied into the project
  smokeImportPack?: (path: string) => Promise<PackInfo[]>
  smokeSetPhoto?: (target: PhotoTarget, path: string) => Promise<PackInfo[]>
  smokeRelocate?: (id: string, part: MissingPart, path: string) => Promise<{ library: LibraryInfo; project: ProjectInfo | null; note: string }>
  smokeSetLogo?: (code: string, path: string) => Promise<Record<string, TeamLogo>>
  smokeClipboardImage?: (path: string) => Promise<void>
  smokeShot?: (path: string) => Promise<void>
  smokeDrag?: (points: [number, number][]) => Promise<void> // real mouse: press, move through, release
  smokeRightClick?: (x: number, y: number) => Promise<void> // real mouse: a right click
  smokeKey?: (key: string) => Promise<void> // a real key press
  // Closing the window: the main process asks for pending saves to be written, then closes.
  onFlushRequest(cb: () => Promise<boolean>): () => void
  // Dev smoke check only: edit a match's DVW copy (adds a point, deletes one play line).
  smokeEditDvw?: (matchId: string, deleteCode: string, deleteTime: number, to?: string) => Promise<{ path: string; note: string }>
  smokeNextOpen?: (path: string) => Promise<void> // the next open-file dialog answers with this path
  smokeNextSave?: (path: string) => Promise<void> // the next save dialog answers with this path
  // Dev smoke check only: the dialog-free versions of scanning folders and creating a project.
  smokeScan?: (folders: string[]) => Promise<ScanResult>
  smokeCreateProject?: (dir: string, init: ProjectInit) => Promise<ProjectInfo>
  onImportProgress(cb: (p: ImportProgress) => void): () => void
}

interface PaletteItem { id: string; name: string; createdAt: string; annotations: Annotation[]; locked?: boolean; category?: string } // locked: can't be removed
interface PaletteCategory { id: string; name: string }
export interface Palette { colors: string[]; items: PaletteItem[]; categories?: PaletteCategory[] } // categories: the tabs, in order

// A picture is copied into assets/ right away; a PDF's pages are rendered by the renderer.
export type SlideFile = { path: string; name: string; mtimeMs: number } & ({ kind: 'image'; assetId: string } | { kind: 'pdf'; data: Uint8Array })

export type PickedAsset = { kind: 'image'; assetId: string } | { kind: 'pdf'; data: Uint8Array; name: string }

// ---- export (design §3.8) --------------------------------------------------------------------
// The renderer draws every overlay to PNG with the same functions as the preview; the main
// process trims, overlays, encodes and concatenates with ffmpeg.
export interface ExportLayer {
  png: Uint8Array // transparent PNG: the full frame at the output size, unless x and y place a smaller one
  from?: number // seconds from the clip's IN; omitted = the whole clip
  to?: number
  fadeIn?: number // seconds the layer fades in from `from` (0 / missing: none)
  fadeOut?: number // seconds the layer fades out before `to`
  // Shown only part of each period inside its window (a pulsing object: one layer per moment of a
  // swell): from `at` for `len` seconds of every `period`, counted from `from`.
  every?: { period: number; at: number; len: number }
  screen?: boolean // on the screen, not the picture: over the clip's zoom and not zoomed with it (the scoreboard, captions)
  x?: number; y?: number // where its top left goes, for a picture smaller than the video's
}

// セットの軌道 on a clip (strobe.ts): the floor without the ball and the tube (opaque, full frame), and each copy
// (a transparent full frame) with its window; from / to: when the picture on screen is laid back over the copies.
export interface ExportStrobe { bg: Uint8Array; area: Uint8Array; stamps: { png: Uint8Array; from: number; to: number }[]; from: number; to: number }

// オート・ズーム on a clip (autoZoom.ts): where the player shows (0..1), the four keys in seconds into the clip as played, how far in.
export interface ExportZoom { at: { x: number; y: number }; keys: number[]; scale: number }

export type ExportItem =
  | { kind: 'clip'; matchId: string; in: number; out: number; layers: ExportLayer[]; timing?: ClipTiming; look?: VideoLook; zoom?: ExportZoom; strobe?: ExportStrobe; narration?: Narration; sound?: ClipSound } // narration: its voice starts with the clip, and the picture repeats until it ends; layers' from / to: seconds into the clip as played (with its slows and holds); look: the match's picture correction; zoom: the picture and its layers close in, the screen layers over it; strobe: the set's ball along its path laid over the picture, under every layer
  | { kind: 'card'; png: Uint8Array; durationSec: number; layers?: ExportLayer[] } // layers' from / to: seconds into the card

export interface ExportJob {
  projectPath?: string // the project that prepared this job; main rejects if it changed
  outPath: string
  width: number
  height: number
  fpsStr: string // e.g. '30000/1001'
  items: ExportItem[]
  fadeSec?: number // fade in and out of black on every item (clips and cards)
  chapters?: { item: number; title: string }[] // chapters starting at these items, written into the MP4 (VLC lists them)
  chaptersText?: boolean // and as YouTube's list, a .txt next to the MP4
}

type CourtCorners = [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }]

// A newer version for an installed copy: found, downloading, then ready to restart into.
export type UpdateEvent = { type: 'available'; version: string } | { type: 'progress'; ratio: number } | { type: 'ready'; version: string }
  | { type: 'manual'; version: string } // a newer version to get from the download page (Mac)
  | { type: 'error'; message: string } // the update couldn't be installed (the download page still works)

// off: this copy doesn't look for updates (a development run).
export type UpdateCheck = { state: 'off' | 'latest' | 'failed' } | { state: 'found'; version?: string }

export type ExportEvent =
  | { type: 'progress'; ratio: number; item: number; items: number; elapsedSec: number }
  | { type: 'done'; outPath: string; elapsedSec: number; footageSec: number; sizeBytes: number
      inUse?: string // the file asked for, open in another program: outPath is the free name used instead
      chaptersPath?: string; chapterCount?: number; shortChapters?: string[] } // the chapter list written, how many, those under 10 s
  | { type: 'error'; message: string }
  | { type: 'cancelled' }
