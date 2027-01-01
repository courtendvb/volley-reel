import { distinctMatches } from '../../shared/projectSelection'
import { mainSeason } from '../../shared/matchSeason'
import { loadSeasons, refreshSeasons, setCurrentSeason, useSeasons } from './seasons'
import { overChart, setSeason } from '../../shared/seasonColors'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { packPhotoImage } from './assets'
import { lookTheme } from '../../shared/overlay'
import { contactSpot, winBook, winOverlay, winRally, type WinOverlay } from '../../shared/winProb'
import { clearHeadline, restoreHeadline } from '../../shared/headline'
import { clipParts, drawParts, type Box } from '../../shared/overlayDraw'
import { clipRangeSource } from '../../shared/markRange'
import { EMPTY_FILTER, type PlayFilter, type PlayRef } from '../../shared/filter'
import type { Pin } from '../../shared/analysisPick'
import { effectName, playLabel, shortEffectName, shortSkillName } from '../../shared/labels'
import {
  DEFAULT_RANGE, addClips, clipRange, copyClipTo, copySlideTo, removeClip, removeSlide, defaultRange, findClip, findOverlaps, groupOf, groupRows, markersOf, playOrder, rangeDefaults, setClipCourt, setMarkerCourt, markerCourt, setOverlayOverride, setServeSpeed, setSkillTime, setSetSpan, setSlide, soleSkillSec, withKeySec, setTag, setTiming, spotAt, toggleMarker, trimClip,
  type Clip, type ClipMode, type Group, type Marker, type Reel, type Slide,
} from '../../shared/reel'
import type { ImportProgress, Match, ParsedDVW, Play, ProjectInfo, ProjectSettings } from '../../shared/types'
import { SlidePickDialog } from './components/SlidePickDialog'
import { CheckPicker } from './components/CheckPicker'
import { ShotPick, type ShotRow } from './components/ShotPick'
import { FilterPanel } from './components/FilterPanel'
import { PlayList, type PlayKey } from './components/PlayList'
import { ReelPanel, type ClipInfo } from './components/ReelPanel'
import { SettingsDialog } from './components/SettingsDialog'
import { NarrationBar } from './components/NarrationBar'
import { ensureNarration, narrationEnabled, narrationItem, setNarrationEnabled, setSoundEnabled, soundEnabled } from './narration'
import { hasNarration } from '../../shared/narration'
import { MARKERS, addClipsToMarker, nameByCard, newReel, setNarration, setSound } from '../../shared/reel'
import { receptionAreas, receptionOpacity, setStopRecs, setStopSec, skillSec, withSetStop, skillShift, typeRules } from './keys'
import { mergeSkillShift, shiftPlays, type SkillShift } from '../../shared/skillShift'
import { TrimBar } from './components/TrimBar'
import { RIGHT_TABS, RightStrip, RightTabs, type RightTab } from './components/RightTabs'
import { AnnotationLayer, type AnnStyle, type Tool } from './components/AnnotationLayer'
import { AnnotationTools, KIND_LABEL } from './components/AnnotationTools'
import { HeadlineBar } from './components/HeadlineBar'
import { ObjectTimeline } from './components/ObjectTimeline'
import { mergeScoped, scopeOf, type ScopedAnnotations } from '../../shared/annotationScope'
import { captionData, captionWant, closeScore, followAt, followLead, followWindows, pulseOn, overlaySettings, playTeamColor, telopTeamColors, scoreboardData, withTeamColors, type FollowWindow, type CaptionData, type OverlaySettings, type ScoreboardData, type SpeedData } from '../../shared/overlay'
import { FORECAST_AHEAD_SEC, courtWindows, setFreezes, type CourtWindow } from '../../shared/courtFollow'
import { OverlayLayer } from './components/OverlayLayer'
import { OverlayDialog } from './components/OverlayDialog'
import { SHARED_GROUPS, type SharedGroup } from '../../shared/sharedSettings'
import { SETS_SPAN_ID } from './components/TrimBar'
import { ReceptionLayer } from './components/ReceptionLayer'
import { autoReception } from '../../shared/reception'
import { ClipOverlayRow, ReceptionCheck, LineupCheck, ListOverlayChecks, ServeSpeedCheck, TitleCardGear, WinProbCheck } from './components/ClipOverlayRow'
import { addScene, groupCount, newVideo, planScene, planVideo, playPlaces, type Card, type PlanItem } from '../../shared/video'
import { assetImage, forgetLogos, packAssetId } from './assets'
import { discPair, fitZones, isReception, isZoneDark, isZonePaint, type Annotation, type ImageLookup } from '../../shared/annotation'
import { CardEditBar, CardEditor, BoardEditBar, SlideEditBar, type CardInserts, type SlideMark } from './components/CardEditor'
import { cardPlayers, cardTeams, fillPlanFrames, topPhoto } from '../../shared/cardPeople'
import { cardClips, cardStats, fillPlanStats, shownStats, type CardStats } from '../../shared/cardStats'
import { FadeLayer } from './components/FadeLayer'
import { PaletteButton, PalettePanel } from './components/PalettePanel'
import { PlayerPhotos } from './components/PlayerPhotos'
import { ExportPanel, type ExportTarget } from './components/ExportPanel'
import { VideoPanel } from './components/VideoPanel'
import { ShortcutsDialog } from './components/ShortcutsDialog'
import { ServeRoster } from './components/ServeRoster'
import { AttackDialog } from './components/AttackDialog'
import { AttackRoster } from './components/AttackRoster'
import { PresetDialog } from './components/PresetDialog'
import { RallyCutDialog } from './components/RallyCutDialog'
import { rallyBoards } from './rallyBoards'
import { moveClipsToCut, type MoveProblem } from '../../shared/moveToCut'
import { InsightDialog } from './components/InsightDialog'
import { useLeague } from './app/useLeague'
import type { League } from '../../shared/insights'
import { usePresetVideos } from './app/usePresetVideos'
import { Home, MissingNote, ReplaceScoutButton } from './components/Home'
import { CompareView } from './components/CompareView'
import { CompareMenu } from './components/CompareMenu'
import { TopMenu } from './components/TopMenu'
import { TopIcon } from './components/TopIcons'
import { useCompare } from './app/useCompare'
import { ScanDialog } from './components/ScanDialog'
import { cleanError } from './format'
import { MatchPicker } from './components/MatchPicker'
import { VideoPane, type PaneRange } from './components/VideoPane'
import { CourtLayer } from './components/CourtLayer'
import { CourtBar } from './components/CourtBar'
import { CourtRuleDialog } from './components/CourtRuleDialog'
import { MatchReportDialog } from './components/MatchReportDialog'
import { SaveState } from './components/SaveState'
import { ServeScoutDialog } from './components/ServeScoutDialog'
import { AnalysisDialog } from './components/AnalysisDialog'
import { RotationDialog } from './components/RotationDialog'
import { DEFAULT_CHART, chartName, setChartColors } from '../../shared/chart'
import { setterCall } from '../../shared/setChart'
import { BoardDialog } from './components/BoardDialog'
import { canMake, slideCourt } from '../../shared/board'
import { onCourt, redoll, type DollPose } from '../../shared/courtDoll'
import { courtCorners } from '../../shared/reportBoard'
import { APP_NAME } from '../../shared/edition'
import { useInternal } from './account'
import { BlockSpotsMarks } from '../../internal/BlockSpotsMarks'
import type { CodeFix } from '../../internal/setPlace'
import { TrackingPage } from '../../internal/TrackingPage'
import type { TrackedBoard } from '../../internal/toBoard'
import { BlockMarkSettings } from '../../internal/BlockMarkSettings'
import { ReceptionSpotsMarks } from '../../internal/ReceptionSpotsMarks'
import { ReceptionMarkSettings } from '../../internal/ReceptionMarkSettings'
import { useAutoRead } from '../../internal/useAutoRead'
import { ReadProgress } from '../../internal/ReadProgress'
import { ZOOM_SCALE, zoomKeys, zoomShot } from '../../shared/autoZoom'
import { StrobeLayer } from './components/StrobeLayer'
import { setPathShot } from '../../shared/strobe'
import { DEFAULT_CORNERS, DEFAULT_GRID_STYLE, withoutPlayerMarks, cleanGridStyle, tabLookOf, withTabLook, withoutTabLook, clipCourtStyle, pinClipStyle, splitClipStyle, markerCourtStyle, pinMarkerStyle, splitMarkerStyle, markStyle, marksBySkill, floorAt, homography, nearestShots, project as onPicture, serveSpeed, measuredSpeed, flightTiming, setStrikeHeights, clickHeights, nearSide, firstServe, nearFromServe, hasSetMarks, playMarks, playerMarks, zoneAt, zoneOfCell, type CourtFit, type GridStyle, type Pt } from '../../shared/court'
import type { SmokeHost } from './smoke'
import { playback, type SequenceItem } from './playback'
import { t } from '../../shared/i18n'
import { captionPhoto, findPhoto, nameChoices, packCaption, playTarget } from '../../shared/pack'
import { setPlayerCaption, usePacks } from './packs'
import { clipPlayedSec } from '../../shared/timing'
import { markerFor, missingOf, overlaySample, type AppLatest } from './app/appState'
import { SAVE_DELAY_MS } from './app/useAutosave'
import { useUpdates } from './app/useUpdates'
import { useSceneStore } from './app/useSceneStore'
import { useCardEdit } from './app/useCardEdit'
import { useObjects } from './app/useObjects'
import { useSlides } from './app/useSlides'
import { useProjectFlow } from './app/useProjectFlow'
import { usePlaySearch } from './app/usePlaySearch'
import { useSlideFiles } from './app/useSlideFiles'
import { useExport } from './app/useExport'
import { useShortcuts } from './app/useShortcuts'
import { nextCorrectedPlay, planQuickAdvance, type QuickAdvance } from './app/quickAdvance'
import { displaySearchRows } from './app/displaySearchRows'
import { Banners } from './app/Banners'
import { STAGE_PANELS, StageTabs, type StagePanel } from './components/StageTabs'
import { AskHost } from './components/AskDialog'
import { ExportConfirmHost } from './components/ExportConfirm'
import { GridQuick } from './components/GridQuick'
import { ServeMarkBar } from './components/ServeMarkBar'
import { ScoutCheckPanel } from './components/ScoutCheckPanel'
import { OffsetBar } from './components/OffsetBar'
import { cleanLook, type VideoLook } from '../../shared/videoLook'
import { CodeEditDialog } from './components/CodeEditDialog'
import { ScoutEditsDialog } from './components/ScoutEditsDialog'
import { QuickCodeInput } from './components/QuickCodeInput'
import { CourtFixPanel } from './components/CourtFixPanel'
import { AnalysisCourt } from './components/AnalysisCourt'
import { anyOff, mainSkill, passesToggles, playInArea, pressed, pointKinds, pointsOf, toggleGroups, type Area, type AreaPoint, type PointKind, type ToggleOff } from '../../shared/subCourtAnalysis'
import { codeParts, codeWithClickZones } from '../../shared/codeEdit'

const zonePair = (c: string) => { const z = codeParts(c); return `${z.startZone || '—'} → ${z.endZone || '—'}${z.endSub}` }
import { ClickFixLayer } from './components/ClickFixLayer'
import { playTimes, serveMarkOf, withServeMark, type MarkPatch } from '../../shared/serveMark'
import { Chevron, UiIcon } from './components/UiIcon'

const api = window.api
const SPEED_LIST_SEC = 4 // how long the serve speed plate stays after the touch on a play picked in the list
// The main process loads the page with ?smoke when it runs a self-check (VR_SMOKE).
const SMOKE = new URLSearchParams(location.search).has('smoke')
const PREROLL_SEC = 2 // jump a little before the contact so the play is seen building up
const SUB_ZOOM_MIN = 1, SUB_ZOOM_MAX = 3, SUB_ZOOM_STEP = 0.25 // the analysis court's size inside its frame
const LIST_RALLY_LINGER_SEC = 2 // 通し in the list: how much longer than the scene's 終わりの余白 a rally stays up before the next one



const NOTICE_SEC = 10
export function App() {
  const internal = useInternal() // the team's own features, for an account allowed them (src/internal/README.md)
  const [project, setProject] = useState<ProjectInfo | null>(null)
  // Every loaded match: the project's targets and the ones its scenes still use (sceneMatches).
  // As the files have them; dvws below has each skill's key time corrected (the settings' スキル別の長さ).
  const [rawDvws, setDvws] = useState<Record<string, ParsedDVW>>({})
  const [shift, setShift] = useState(skillShift)
  const [sceneMatches, setSceneMatches] = useState<Match[]>([])
  // Each match's own corrections over the settings' (Match.skillShift), as text so the plays are only moved again when they change.
  const matchShiftKey = JSON.stringify(Object.fromEntries([...(project?.matches ?? []), ...sceneMatches].filter(m => m.skillShift).map(m => [m.id, m.skillShift])))
  const dvws = useMemo(() => {
    const own = JSON.parse(matchShiftKey) as Record<string, Record<string, number>>
    return Object.fromEntries(Object.entries(rawDvws).map(([id, d]) => [id, shiftPlays(d, mergeSkillShift(shift, own[id]))]))
  }, [rawDvws, shift, matchShiftKey])
  const [matchId, setMatchId] = useState<string | null>(null)
  const [shotPick, setShotPick] = useState<{ at: Pt; rows: ShotRow[]; zone: number | null } | null>(null) // a click on the heatmap
  const [fromSearch, setFromSearch] = useState<Match[] | null>(null)
  const [matchIds, setMatchIds] = useState<string[]>([]) // the matches the list shows; none picked: all of the project's
  // How plays added from the search are cut: around the key play, or from it to the end of the rally.
  const [extract, setExtract] = useState<ClipMode>(() => { try { return localStorage.getItem('vr.extract') === 'toEnd' ? 'toEnd' : 'keyplay' } catch { return 'keyplay' } })
  // 通し: the list plays rally by rally: a play picked plays its whole rally (serve to its end) once, the
  // list staying on it, then the next rally with a play in the list; only serves, receptions and
  // attacks get a caption on the way (the display follows them).
  const [listThrough, setListThroughState] = useState(() => { try { return localStorage.getItem('vr.listThrough') === '1' } catch { return false } })
  const listThroughRef = useRef(listThrough)
  listThroughRef.current = listThrough
  const setListThrough = (v: boolean) => { setListThroughState(v); try { localStorage.setItem('vr.listThrough', v ? '1' : '0') } catch { /* kept for this run only */ } }
  useEffect(() => { try { localStorage.setItem('vr.extract', extract) } catch { /* not kept */ } }, [extract])
  const extractRef = useRef(extract)
  extractRef.current = extract
  // With all matches listed: the order of the matches (each keeps its plays in time order). Each project
  // opens with the newest match first; 古い試合から holds until another project is opened.
  const [matchOrder, setMatchOrder] = useState<'old' | 'new'>('new')
  useEffect(() => setMatchOrder('new'), [project?.path])
  useEffect(() => { setCourtFix(false); setFilterModal(false) }, [project?.path]) // a project opens with the plain list
  const [filter, setFilter] = useState<PlayFilter>(EMPTY_FILTER)
  // The settings' seconds for the one skill the search picks, if it has them: the list plays and adds its plays that long.
  const [skillSecs, setSkillSecs] = useState(skillSec)
  const soleSec = soleSkillSec(filter.skills, skillSecs)
  const soleSecRef = useRef(soleSec)
  soleSecRef.current = soleSec
  // A number of the 分析 window that names its plays: the list shows just those, until the filter is changed (a new filter object) or it is lifted.
  const [pinned, setPinned] = useState<{ pin?: Pin; label: string; filter: PlayFilter } | null>(null)
  const pin = pinned && pinned.filter === filter ? pinned : null
  const packs = usePacks() // player photos, for the caption's photo
  const packsRef = useRef(packs)
  packsRef.current = packs
  const [selected, setSelected] = useState<PlayKey | null>(null)
  const [activeClipId, setActiveClipId] = useState<string | null>(null)
  // The marker group the open clip was opened from (a clip can be in several); null = its first.
  const [activeGroup, setActiveGroup] = useState<Group | null>(null)
  const [playingClipId, setPlayingClipId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [annTool, setAnnTool] = useState<Tool>('select')
  // Edit Points mode belongs to one selection; picking another object leaves it.
  const [editPoints, setEditPoints] = useState(false)
  const [annStyle, setAnnStyle] = useState<AnnStyle>({ color: '#EF4444', width: 6, size: 36 }) // red by default
  const [selectedAnn, setSelectedAnn] = useState<string | null>(null)
  const [cropping, setCropping] = useState(false) // the selected picture is being cropped
  // More objects picked with Shift+click: moved, deleted and grouped with the selected one.
  const [extraSel, setExtraSel] = useState<string[]>([])
  const extraSelRef = useRef(extraSel)
  const stageBox = useRef({ w: 0, h: 0 }) // the video picture on screen (set as it is drawn): texts laid on the floor are measured in it
  extraSelRef.current = extraSel
  const selectAnn = useCallback((id: string | null) => { setSelectedAnn(id); setExtraSel([]) }, [])
  const toggleExtra = useCallback((id: string) => setExtraSel(xs => (xs.includes(id) ? xs.filter(x => x !== id) : [...xs, id])), [])
  useEffect(() => { setEditPoints(false); setCropping(false) }, [selectedAnn])
  const [overlayOpen, setOverlayOpen] = useState(false)
  // The teams' colors (library, by team code): the rotation lineup's discs.
  const [teamColors, setTeamColors] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const [error, setShownError] = useState<string | null>(null)
  const setError = useCallback((message: string | null) => setShownError(message && cleanError(message)), [])
  const [notice, setNotice] = useState<string | null>(null)
  // A notice says what just happened; it goes by itself after 10 seconds (a click closes it sooner).
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(null), NOTICE_SEC * 1000); return () => clearTimeout(id) }, [notice])
  // A notice with an action (bring back a deleted play, match the zones): 10 seconds, like the others.
  // fromHistory: its undo is the top step of the undo history, so Ctrl+Z goes to the history as always.
  const [actionNotice, setActionNotice] = useState<{ text: string; undo?: () => void; fromHistory?: boolean; action?: { label: string; run: () => void } } | null>(null)
  useEffect(() => { if (!actionNotice) return; const id = setTimeout(() => setActionNotice(null), 10_000); return () => clearTimeout(id) }, [actionNotice])
  const actionRef = useRef(actionNotice)
  actionRef.current = actionNotice
  // The latest state for callbacks and steps in the same tick; filled in on every render below.
  const latest = useRef<AppLatest>({ overlayData: null, exportState: null, notice: null, dvwsRef: null, library: null, projectPath: null, activeGroup: null } as AppLatest)
  const {
    reels, setReels, reelId, setReelId, videos, setVideos, videoId, setVideoId, reel, video,
    matchWrites, saveState, flushAll, markSaved, record, undoRedo, clearHistory, undoTop,
    putScene, putVideo, addScenes, addVideo, showScene, removeScenes, sceneSnap, videoSnap,
    updateReel, updateVideo, updateScene, withReel, makeScene, makeSlideScene, deleteReel, createVideo, scenesOnlyIn, selectVideo, deleteVideo,
  } = useSceneStore({ latest, setActiveClipId, setProject, setError })
  const { staleSlides, checkSlideFiles, laterSlides, reloadSlideFiles } = useSlideFiles(() => latest.current.reels, updateReel, setProgress, setNotice)
  const {
    setMatchSeason, library, setLibrary, recent, scan, setScan, picker, setPicker, loadProject,
    openProject, openMatch, goHome, chooseLibrary, scanFolders, importPairs, relocate, importOne, deleteMatch, deleteProject, pickerDone, projectTeams, libraryTeams, saveSettings, renameProject, renameRecent,
  } = useProjectFlow({
    latest, project, setProject, setDvws, setSceneMatches, setMatchId, setMatchIds, setFilter, setSelected, setActiveClipId, setReels, setReelId, setVideos, setVideoId,
    setError, setNotice, setProgress, markSaved, clearHistory, flushAll, record, checkSlideFiles,
    onUndoable: (text, undo) => setActionNotice({ text, undo }),
  })
  // Make → a video of the rallies only: the dialog, and the match it made added to the project (with offset 0:
  // its scout's times are the cut video's).
  useEffect(() => { if (!picker) setFromSearch(null) }, [picker])
  const [rallyCutOpen, setRallyCutOpen] = useState(false)
  const [rallyCutLib, setRallyCutLib] = useState<string | null>(null) // opened from a library row: that match
  const refreshLibrary = useCallback(async () => { setLibrary(await api.getLibrary()) }, [setLibrary])
  const noClips = useCallback(() => Promise.resolve({ moved: 0, problems: [] as MoveProblem[] }), [])
  const addRallyCutMatch = useCallback(async (id: string) => {
    const ids = project?.matchIds ?? []
    if (!ids.includes(id)) await loadProject(await api.setProjectMatches([...ids, id]))
  }, [project, loadProject])
  // The project's clips on a match's full video, moved onto its rallies-only cut (moveToCut.ts): one undo step.
  const moveClipsToRallyCut = useCallback(async (fromId: string, toId: string): Promise<{ moved: number; problems: MoveProblem[] }> => {
    const from = project?.matches.find(m => m.id === fromId), to = project?.matches.find(m => m.id === toId)
    if (!from || !to) throw new Error(t('試合が見つかりません: {0}', from ? toId : fromId))
    const [segs, fromDvw, toDvw] = await Promise.all([api.rallyCutSegments(toId), api.parseMatch(fromId), api.parseMatch(toId)])
    const before = latest.current.reels
    const r = moveClipsToCut(before, { id: fromId, offsetSec: from.offsetSec, dvw: fromDvw }, { id: toId, offsetSec: to.offsetSec, dvw: toDvw }, segs)
    if (r.changed.length) {
      record(r.changed.map(n => ({ kind: 'scene' as const, id: n.id, value: before.find(x => x.id === n.id)! })))
      for (const n of r.changed) putScene(n)
    }
    return { moved: r.moved, problems: r.problems }
  }, [project, record, putScene])
  // Deleting a scene or a video asks nothing (only which, when a video has scenes of its own): the
  // notice after it undoes it, as Ctrl+Z does. Its 元に戻す acts only while the delete is still the
  // last step, so a later edit is never the one taken back.
  const undoableNotice = (text: string) => {
    const step = undoTop()
    setActionNotice({ text, fromHistory: true, undo: () => { if (undoTop() === step) undoRedo('undo') } })
  }
  const deleteSceneUndoable = (id: string) => {
    const r = latest.current.reels.find(x => x.id === id)
    if (!r) return
    const users = latest.current.videos.filter(v => v.sceneIds.includes(id)).length
    deleteReel(id)
    undoableNotice(users ? t('シーン「{0}」を削除しました（{1} 本の動画から外しました）', r.name, users) : t('シーン「{0}」を削除しました', r.name))
  }
  const deleteVideoUndoable = (id: string, withScenes: boolean) => {
    const v = latest.current.videos.find(x => x.id === id)
    if (!v) return
    const own = withScenes ? scenesOnlyIn(v).length : 0
    deleteVideo(id, withScenes)
    undoableNotice(own ? t('動画「{0}」とシーン {1} 個を削除しました', v.name, own) : t('動画「{0}」を削除しました', v.name))
  }
  const cmp = useCompare(setError)
  useEffect(() => { if (library) loadSeasons() }, [library?.path])
  useEffect(() => { if (library) refreshSeasons() }, [library])
  // The library shows the open project's season (main/index.ts): its logos, colours and rosters are read
  // again when the project or its season changes.
  const seen = useRef<{ path?: string; season?: string }>({})
  useEffect(() => {
    if (!library) return
    const now = { path: project?.path, season: project?.settings.codeTable }, was = seen.current
    seen.current = now
    forgetLogos()
    void api.listTeamColors().then(setTeamColors).catch(() => undefined)
    if (was.path === now.path && was.season !== now.season) void reparseAll()
  }, [!!library, project?.path, project?.settings.codeTable])
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  // The 表示 tab (the grid's look, zones, the player's marks) belongs to the open video (Video.court); the
  // corners belong to each match. With no video open, or a video not yet set, it is this computer's.
  const [localGridStyle, setLocalGridStyle] = useState<GridStyle>(() => { try { return cleanGridStyle(JSON.parse(localStorage.getItem('vr.courtGrid') ?? '{}')) } catch { return marksBySkill(DEFAULT_GRID_STYLE) } })
  useEffect(() => { try { localStorage.setItem('vr.courtGrid', JSON.stringify(localGridStyle)) } catch { /* not kept */ } }, [localGridStyle])
  const [renamingProject, setRenamingProject] = useState(false)
  // The grid's 濃さ alone is the project's (ProjectSettings.gridOpacity), the same in every video; until it
  // is set there, the usual one: a video's own or this computer's may just be an earlier default kept.
  const videoCourt = video?.court
  const projectGridOpacity = project?.settings.gridOpacity
  const localGridStyleRef = useRef(localGridStyle)
  localGridStyleRef.current = localGridStyle
  // How its things look (the effect's colour, the charts' place…) is the user's, the last set in any video
  // (ProjectSettings.tabLook, shared by the projects): it is laid over the video's own.
  const tabLook = project?.settings.tabLook
  const ownGridStyle = useMemo(() => withTabLook(videoCourt ? cleanGridStyle(videoCourt) : localGridStyle, tabLook), [videoCourt, localGridStyle, tabLook])
  const hasProject = !!project?.settings
  const gridStyle = useMemo(() => (hasProject ? { ...ownGridStyle, opacity: projectGridOpacity ?? DEFAULT_GRID_STYLE.opacity } : ownGridStyle), [ownGridStyle, hasProject, projectGridOpacity])
  const setGridStyle = useCallback((next: GridStyle) => {
    const v = latest.current.video, st = latest.current.settings, cur = gridStyleRef.current
    const stored = v?.court ? cleanGridStyle(v.court) : localGridStyleRef.current
    let own = next
    const patch: Partial<ProjectSettings> = {}
    if (st && next.opacity !== cur.opacity) {
      patch.gridOpacity = next.opacity
      own = { ...next, opacity: stored.opacity } // the video's own is left as it was
    }
    // The look goes to the user's settings, for every video; what is shown stays the video's.
    if (st) {
      const look = tabLookOf(own, st.tabLook)
      if (JSON.stringify(look) !== JSON.stringify(st.tabLook ?? null)) patch.tabLook = look
      if (Object.keys(patch).length) void saveSettings({ ...st, ...patch })
      const shown = (s: GridStyle) => JSON.stringify(withoutTabLook({ ...s, opacity: 0 }))
      if (shown(own) === shown(stored)) return // only the 濃さ or the look changed
    }
    if (v) updateVideo({ ...v, court: own, updatedAt: new Date().toISOString() })
    else setLocalGridStyle(own)
  }, [updateVideo, saveSettings])
  const [courtFitting, setCourtFitting] = useState(false)
  const [playingNow, setPlayingNow] = useState<PaneRange['now']>(null) // the through-play running, for the transport
  // The right column's tab, kept on this computer.
  const [rightTab, setRightTab] = useState<RightTab>(() => { try { const r = localStorage.getItem('vr.rightTab'); return RIGHT_TABS.find(x => x === r) ?? 'scene' } catch { return 'scene' } })
  useEffect(() => { try { localStorage.setItem('vr.rightTab', rightTab) } catch { /* not kept */ } }, [rightTab])
  // The right column folded to a thin strip, for a bigger video; kept on this computer.
  const [rightFolded, setRightFolded] = useState(() => { try { return localStorage.getItem('vr.rightFolded') === '1' } catch { return false } })
  useEffect(() => { try { localStorage.setItem('vr.rightFolded', rightFolded ? '1' : '0') } catch { /* not kept */ } }, [rightFolded])
  // The one panel under the video (StageTabs), or none for the biggest video; kept on this computer.
  const [viewCourt, setViewCourt] = useState(true)
  const [stagePanel, setStagePanel] = useState<StagePanel | null>(() => { try { const v = localStorage.getItem('vr.stagePanel'); return v === 'none' ? null : (STAGE_PANELS as readonly string[]).includes(v ?? '') ? v as StagePanel : v === 'display' || v === 'court' ? 'view' : 'edit' } catch { return 'edit' } })
  useEffect(() => { try { localStorage.setItem('vr.stagePanel', stagePanel ?? 'none') } catch { /* not kept */ } }, [stagePanel])
  // An object picked on the video (or a headline's 書式) opens the objects panel, unless the trim panel is up (its lanes show the object's times).
  const showObjects = () => setStagePanel('objects')
  const gridStyleRef = useRef(gridStyle)
  gridStyleRef.current = gridStyle

  const matches = useMemo(() => Object.fromEntries([...(project?.matches ?? []), ...sceneMatches].map(m => [m.id, m])), [project, sceneMatches])
  // The target matches only: what figures over "all matches" count (charts, codes, data slides), as the
  // list searches them; a match only a scene still uses is played but not counted.
  const analysisMatches = useMemo(() => distinctMatches(
    (project?.matches ?? []).filter(m => dvws[m.id]), project?.missing
  ), [project, dvws])
  const targetDvws = useMemo(() => Object.fromEntries(analysisMatches.map(m => [m.id, dvws[m.id]])), [dvws, analysisMatches])
  const projectMatchIds = useMemo(() => (project?.matches ?? []).map(m => m.id), [project]) // oldest first
  const match = matchId ? matches[matchId] ?? null : null
  // Shown at once, then saved to the match in the library.
  // The court found in the video, left open for the corners to be finished by hand.
  const autoFit = async (id: string) => {
    try {
      const corners = await api.detectCourt(id)
      if (!corners) { setNotice(t('コートを見つけられませんでした。四隅を手で合わせてください')); return }
      const old = matches[id]?.court
      setCourt(id, { corners, nearSet1: old?.nearSet1 ?? '*', ...(old?.changeRule ? { changeRule: old.changeRule } : {}), ...(old?.noSet5Change ? { noSet5Change: true } : {}), ...(old?.set5Start ? { set5Start: old.set5Start } : {}), ...(old?.set3Change ? { set3Change: old.set3Change } : {}) })
      if (courtGuidesRef.current[id]) setGuide(id, { status: 'found' })
      setCourtFitting(true)
      setNotice(t('コートの候補を置きました。線に合っているか確かめて、ずれていれば四隅を直してください'))
    } catch (e) {
      setError(String(e))
    }
  }
  // A match on screen without a court grid, the first time this computer shows it: the court is looked for
  // in the video and, when found, left in fitting mode with a bar asking to check it; when not, the bar
  // offers to fit it by hand. Which team is near is read from the first serves of each set meanwhile; where
  // they don't settle it, it is asked by the first serve of set 1 played on the video, once the corners are done. Each match keeps its own step, so moving to another match and back
  // goes on where it was; a match counts as asked (vr.courtAsked) only once its steps are done or put
  // off with あとで, so "later" stays later. Started but not done: vr.courtPending, kept over a restart.
  // fit: being fitted by hand.
  type CourtGuide = { status: 'finding' | 'found' | 'fit' | 'missing' | 'reading' | 'near'; serve?: Play }
  const [courtGuides, setCourtGuides] = useState<Record<string, CourtGuide>>({})
  const courtGuidesRef = useRef(courtGuides)
  courtGuidesRef.current = courtGuides
  const [ruleOpen, setRuleOpen] = useState(false)
  const courtGuide = matchId ? courtGuides[matchId] ?? null : null
  const setGuide = (id: string, g: CourtGuide | null) => {
    const put = (all: Record<string, CourtGuide>) => { const { [id]: _, ...rest } = all; return g ? { ...rest, [id]: g } : rest }
    courtGuidesRef.current = put(courtGuidesRef.current) // at once, for what reads it before the next render
    setCourtGuides(put)
  }
  const storedIds = (key: string): string[] => { try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
  const storeIds = (key: string, ids: string[]) => { try { localStorage.setItem(key, JSON.stringify(ids.slice(-500))) } catch { /* not kept */ } }
  const [courtPending, setCourtPending] = useState<string[]>(() => storedIds('vr.courtPending'))
  const pend = (id: string, on: boolean) => {
    const ids = storedIds('vr.courtPending').filter(x => x !== id), next = on ? [...ids, id] : ids
    storeIds('vr.courtPending', next); setCourtPending(next)
  }
  const finishGuide = (id: string) => {
    setGuide(id, null); pend(id, false)
    const asked = storedIds('vr.courtAsked')
    if (!asked.includes(id)) storeIds('vr.courtAsked', [...asked, id])
  }
  const shownMatch = useRef<string | null>(null)
  shownMatch.current = matchId
  const isFitStep = (g: CourtGuide | null | undefined) => g?.status === 'found' || g?.status === 'fit'
  // Another match on screen: fitting stops, unless that match is at its corners step.
  useEffect(() => setCourtFitting(isFitStep(matchId ? courtGuidesRef.current[matchId] : null)), [matchId])
  useEffect(() => {
    if (SMOKE || !match || project?.missing[match.id]?.includes('video')) return
    const id = match.id
    if (courtGuidesRef.current[id] || storedIds('vr.courtAsked').includes(id)) return
    const pending = storedIds('vr.courtPending').includes(id)
    if (match.court && !pending) return // fitted before, not by this guide
    // Begun before a restart with the corners found: on from checking them.
    if (match.court) {
      const byHand = match.court.corners.every((c, i) => c.x === DEFAULT_CORNERS[i].x && c.y === DEFAULT_CORNERS[i].y)
      setGuide(id, { status: byHand ? 'fit' : 'found' }); setCourtFitting(true); return
    }
    pend(id, true)
    setGuide(id, { status: 'finding' })
    api.courtSides(id).catch(() => {}) // begun now, wanted after the corners (settleNear)
    api.detectCourt(id).then(corners => {
      if (!corners) { setGuide(id, { status: 'missing' }); return }
      setCourt(id, { corners, nearSet1: '*' })
      if (shownMatch.current === id) setCourtFitting(true)
      setGuide(id, { status: 'found' })
    }).catch(() => setGuide(id, { status: 'missing' }))
  }, [match?.id, !!match?.court])
  const fitByHand = (id: string) => { setCourt(id, { corners: DEFAULT_CORNERS, nearSet1: '*' }); setGuide(id, { status: 'fit' }); setCourtFitting(true) }
  // The first serve of set 1 played, and the question whether it came from the near or the far end;
  // nothing to ask without a serve or a video.
  // fromGuide: the match's first run through the court steps, which asks the change rule once before the near team.
  const askNear = (id: string, fromGuide = false) => {
    if (fromGuide) setRuleOpen(true)
    const serve = firstServe(latest.current.dvwsRef?.[id]?.plays ?? [])
    if (!serve || project?.missing[id]?.includes('video')) { finishGuide(id); return }
    setGuide(id, { status: 'near', serve })
    jumpRef.current({ matchId: id, play: serve })
  }
  const answerNear = (id: string, serve: Play, servedNear: boolean) => {
    const fit = latest.current.matches[id]?.court
    if (fit) setCourt(id, { ...fit, nearSet1: nearFromServe(serve.side, servedNear) })
    finishGuide(id)
  }
  // After the corners: the near team and the change rule as the serves in the video show them, else the question.
  const settleNear = async (id: string) => {
    setGuide(id, { status: 'reading' })
    const sides = await api.courtSides(id).catch(() => null)
    if (courtGuidesRef.current[id]?.status !== 'reading') return // answered by hand meanwhile
    const fit = latest.current.matches[id]?.court, d = latest.current.dvwsRef?.[id]
    if (!sides || !fit || !d) {
      // Asking plays the serve, so not while another match is on screen: back to the corners step until this one is.
      if (shownMatch.current === id) askNear(id, true); else setGuide(id, { status: 'found' })
      return
    }
    setCourt(id, { ...fit, ...sides })
    finishGuide(id)
    const team = d.teams[sides.nearSet1 === '*' ? 0 : 1]
    setNotice(t('動画のサーブから判定しました。第1セットの手前は {0} です。違うときは「コートの準備」の「サーブで確かめる」で直せます', team.name || team.code))
  }
  // 完了 on the corners (the bar's or the court tab's): a match at its corners step goes on to the near team.
  const endFitting = (id: string) => {
    setCourtFitting(false)
    if (isFitStep(courtGuidesRef.current[id])) void settleNear(id)
  }
  // The project's other matches with a step left, to be opened from the bar.
  const guidesLeft = (project?.matches ?? []).filter(m => m.id !== matchId && (courtGuides[m.id] || courtPending.includes(m.id)) && !project?.missing[m.id]?.includes('video'))
  // レセプション位置 (チーム専用): read by itself, the open match first, then the library's others.
  useAutoRead(internal, match && dvws[match.id] && !courtGuide && !courtFitting && !courtPending.includes(match.id) && !project?.missing[match.id]?.includes('video') ? { match, dvw: dvws[match.id] } : null, project?.settings.roles)
  const openMatch1 = (id: string) => { const p = latest.current.dvwsRef?.[id]?.plays[0]; if (p) jumpRef.current({ matchId: id, play: p }) }

  // A serve's hit or touch (serveMark.ts): shown at once, saved with the match a moment after the last
  // change, so dragging a line doesn't write the match on every move.
  const setServeMark = (matchId: string, fingerprint: string, patch: { hit?: number | null; touch?: number | null }) => {
    setProject(p => p && { ...p, matches: p.matches.map(m => (m.id !== matchId ? m : withServeMark(m, fingerprint, patch))) })
    for (const field of ['hit', 'touch'] as const) {
      const value = patch[field]
      if (value !== undefined) matchWrites.schedule(JSON.stringify([matchId, fingerprint, field]), 200,
        () => api.setServeMark(matchId, fingerprint, { [field]: value }))
    }
  }
  const setCourt = (id: string, court: CourtFit | null) => {
    if (!court) finishGuide(id) // the grid taken off: nothing left to guide (and not looked for again)
    setProject(p => p && { ...p, matches: p.matches.map(m => (m.id !== id ? m : court ? { ...m, court } : (({ court: _c, ...rest }) => rest)(m))) })
    void api.setMatchCourt(id, court).then(p => p && setProject(p)).catch(err => setError(String(err)))
  }
  // A scout file's corrections (codeEdit.ts): a play's code changed, a play taken out or put in. Saved beside the
  // match, then the match read again so every list, report and court shows them.
  const [codeEditing, setCodeEditing] = useState<{ ref: PlayRef; mode: 'edit' | 'insert'; time?: number } | null>(null)
  const [quickCode, setQuickCode] = useState<PlayRef | null>(null) // Enter in the list: the code alone, on one line
  // The one-line window goes on through the list: after a save, the play to open next (found again once the match
  // is read again, since ids shift when plays are added or taken out).
  // court: the sub-court panel's run (only the selection moves on; the panel shows the selected play).
  const quickNext = useRef<QuickAdvance | null>(null)
  const quickMove = (from: PlayRef, dir: 1 | -1, court = false) => {
    const rows = latest.current.listRefs ?? latest.current.results
    const n = nextCorrectedPlay(rows, planQuickAdvance(rows, from, dir, court))
    if (n && n.play.line !== undefined) { jump(n); if (!court) setQuickCode(n) }
  }
  // The selected play's clicks on a court from above, play after play (CourtFixPanel), and whether its zones follow.
  const [courtFix, setCourtFix] = useState(false)
  // The small court's mode: 'normal' corrects the selected play's clicks; 'analysis' puts the searched plays'
  // points on it, and a box drawn there keeps the list to the plays inside.
  const [subMode, setSubMode] = useState<'normal' | 'analysis'>('normal')
  const [subKind, setSubKind] = useState<PointKind>('end')
  const [subArea, setSubArea] = useState<Area | null>(null)
  const [subFlip, setSubFlip] = useState(false) // the analysis court turned half a turn
  const [subLines, setSubLines] = useState(0) // how strong the lines from start to end are (0: none)
  const [subSetLines, setSubSetLines] = useState(0.6) // the same in an attack's set view, where a box brings up the directions
  const [subOff, setSubOff] = useState<ToggleOff>({}) // values switched off beside the analysis court, by group
  // How large the analysis court is drawn inside its frame (the frame keeps its size; past 1 it scrolls).
  const [subZoom, setSubZoom] = useState(() => { try { const v = Number(localStorage.getItem('vr.subZoom')); return v >= SUB_ZOOM_MIN && v <= SUB_ZOOM_MAX ? v : 1 } catch { return 1 } })
  const [courtFixZones, setCourtFixZones] = useState(false)
  const [filterModal, setFilterModal] = useState(false) // while the small court is open the filter lives in a modal
  // The representative clips dialog: for the search's results, added to a marker, or for a marker's own clips.
  const [picking, setPicking] = useState<{ mode: 'search' | Marker; marker: Marker; serve: boolean } | null>(null)
  useEffect(() => setPicking(null), [project?.path])
  const [resultMarker, setResultMarker] = useState<Marker | null>(null)
  useEffect(() => setResultMarker(null), [project?.path])
  const [clickFixing, setClickFixing] = useState(false) // dragging on the video's court to correct the selected play's clicks
  const [scoutEditsOf, setScoutEditsOf] = useState<string | null>(null) // the match whose corrections are listed
  const [scoutBusy, setScoutBusy] = useState(false)
  const insertOf = (matchId: string, id: string | undefined) => (id ? matches[matchId]?.codeInserts?.find(i => i.id === id) : undefined)
  const scoutChange = async (matchId: string, run: () => Promise<ProjectInfo | null>) => {
    setScoutBusy(true)
    try {
      const info = await run()
      if (info) setProject(info)
      const d = await api.parseMatch(matchId)
      if (quickNext.current) quickNext.current.read = true // the list it waits for is the one this reading makes
      setDvws(prev => ({ ...prev, [matchId]: d }))
      setCodeEditing(null); setQuickCode(null)
    } catch (err) { quickNext.current = null; setError(String(err)) } finally { setScoutBusy(false) }
  }
  // The rosters were fixed by hand: every match read so far is read again with the new names.
  const reparseAll = async () => {
    const ids = Object.keys(latest.current.dvwsRef ?? dvws)
    const fresh: Record<string, ParsedDVW> = {}
    for (const id of ids) { try { fresh[id] = await api.parseMatch(id) } catch { /* a match that can't be read keeps what it had */ } }
    setDvws(prev => ({ ...prev, ...fresh }))
  }
  const saveCode = (r: PlayRef, to: string, mode: 'edit' | 'insert', extra: { time?: number; start?: string | null; end?: string | null } = {}) => {
    const p = r.play, ins = insertOf(r.matchId, p.inserted)
    if (p.line === undefined) return
    const cells = { ...(extra.start !== undefined ? { start: extra.start } : {}), ...(extra.end !== undefined ? { end: extra.end } : {}) }
    const own = (c: string | null | undefined) => (c === null ? undefined : c) // an insert's clicks are its own: null clears them
    if (mode === 'insert') {
      const from = ins ? ins.from : p.original ?? p.code
      void scoutChange(r.matchId, () => api.setInsert(r.matchId, { id: crypto.randomUUID(), after: p.line!, from, code: to, time: extra.time ?? p.time,
        ...(own(extra.start) ? { start: own(extra.start) } : {}), ...(own(extra.end) ? { end: own(extra.end) } : {}) }))
    } else if (ins) {
      const next = { ...ins, code: to }
      if (extra.start !== undefined) { if (own(extra.start)) next.start = own(extra.start); else delete next.start }
      if (extra.end !== undefined) { if (own(extra.end)) next.end = own(extra.end); else delete next.end }
      void scoutChange(r.matchId, () => api.setInsert(r.matchId, next))
    } else void scoutChange(r.matchId, () => api.setCodeEdit(r.matchId, p.line!, p.original ?? p.code, { to, ...cells }))
  }
  // Several codes of a match at once (「トラッキング」), taken back together from the notice. false: not written.
  // marks: serve marks written with them, by the serve's fingerprint; count: what the notice says was written.
  const fixCodes = async (matchId: string, fixes: CodeFix[], marks: Record<string, MarkPatch> = {}, count = fixes.length): Promise<boolean> => {
    let written = false
    const edit = (marks: Record<string, MarkPatch>, list: { play: Play; to: string; start?: string | null; end?: string | null }[], done?: () => void) => scoutChange(matchId, async () => {
      const info = await api.setCodeEdits(matchId, list.map(({ play: p, ...patch }) => ({ line: p.line!, from: p.original ?? p.code, ...patch })), marks)
      done?.()
      return info
    })
    const before = fixes.map(({ play }) => {
      const was = matches[matchId]?.codeEdits?.find(e => e.line === play.line)
      return { play, to: was?.to ?? play.original ?? play.code, start: was?.start ?? null, end: was?.end ?? null }
    })
    const were = Object.fromEntries(Object.entries(marks).map(([fp, mark]) => {
      const was = matches[matchId]?.serveMarks?.[fp]
      return [fp, { ...(mark.hit !== undefined ? { hit: was?.hit ?? null } : {}), ...(mark.touch !== undefined ? { touch: was?.touch ?? null } : {}) }]
    }))
    await edit(marks, fixes, () => { written = true; setActionNotice({ text: Object.keys(marks).length ? t('{0} 本のサーブを書き込みました', count) : t('{0} 本のコードを書き換えました', count), undo: () => void edit(were, before) }) })
    return written
  }
  // A play taken out, put back (right-click on its faded row).
  const restorePlay = (r: PlayRef) => {
    const p = r.play
    if (p.line !== undefined) void scoutChange(r.matchId, () => api.setCodeEdit(r.matchId, p.line!, p.code, { to: p.code }))
  }
  // A play taken out at once, with a notice to bring it back (also Ctrl+Z while the notice shows).
  const deletePlay = (r: PlayRef) => {
    const p = r.play, ins = insertOf(r.matchId, p.inserted)
    if (p.line === undefined) return
    const label = `S${p.setNum} ${p.score.home}-${p.score.away} #${p.jersey} ${r.name}`
    if (ins) {
      void scoutChange(r.matchId, () => api.setInsert(r.matchId, { ...ins, code: '' }))
      setActionNotice({ text: t('削除しました: {0}', label), undo: () => void scoutChange(r.matchId, () => api.setInsert(r.matchId, ins)) })
    } else {
      const was = matches[r.matchId]?.codeEdits?.find(e => e.line === p.line)
      void scoutChange(r.matchId, () => api.setCodeEdit(r.matchId, p.line!, p.original ?? p.code, { to: '' }))
      setActionNotice({ text: t('削除しました: {0}', label), undo: () => void scoutChange(r.matchId, () => api.setCodeEdit(r.matchId, p.line!, p.original ?? p.code,
        { to: was?.to && was.to !== '' ? was.to : p.original ?? p.code, start: was?.start ?? null, end: was?.end ?? null })) })
    }
  }
  const exportScout = async (matchId: string, format: 'dvw' | 'vsm' | 'pick') => {
    setScoutBusy(true)
    try {
      const r = await api.exportScout(matchId, format)
      if (r) setNotice(r.skipped ? t('書き出しました: {0}（使えなかった修正 {1} 件は入っていません）', r.path, r.skipped) : t('書き出しました: {0}', r.path))
    } catch (err) { setError(String(err)) } finally { setScoutBusy(false) }
  }
  const setOffset = (id: string, offsetSec: number) => {
    setProject(p => p && { ...p, matches: p.matches.map(m => (m.id !== id ? m : { ...m, offsetSec })) })
    void api.setMatchOffset(id, offsetSec).then(p => p && setProject(p)).catch(err => setError(String(err)))
  }
  const setMatchShift = (id: string, own: SkillShift | null) => {
    setProject(p => p && { ...p, matches: p.matches.map(m => { if (m.id !== id) return m; const { skillShift: _old, ...rest } = m; return own && Object.keys(own).length ? { ...rest, skillShift: own } : rest }) })
    void api.setMatchSkillShift(id, own).then(p => p && setProject(p)).catch(err => setError(String(err)))
  }
  // The picture's correction: shown at once as the slider moves, saved when it rests (a slider sends many changes).
  const setLook = (id: string, look: VideoLook | null) => {
    const clean = cleanLook(look)
    setProject(p => p && { ...p, matches: p.matches.map(m => { if (m.id !== id) return m; const { look: _old, ...rest } = m; return clean ? { ...rest, look: clean } : rest }) })
    matchWrites.schedule('look:' + id, 400, () => api.setMatchLook(id, clean))
  }
  const seasons = useSeasons()
  const season = seasons.find(x => x.id === project?.settings.codeTable)
  setSeason(season) // the season's colours, over the project's
  setCurrentSeason(project?.settings.codeTable ?? '') // and its type rules (keys.ts)
  const chartColors = { lines: overChart(project?.settings.lineColors, 'lines'), points: overChart(project?.settings.pointColors, 'points'), pointScale: season?.colors?.pointScale ?? project?.settings.pointScale }
  setChartColors(chartColors) // before anything below draws a chart
  const strikeHeights = { ...project?.settings.strikeHeights, ...season?.heights } // the season's over the project's
  setStrikeHeights(strikeHeights) // and the court's flights
  const lineKey = JSON.stringify([chartColors, strikeHeights, season?.colors]) // charts and flights already drawn are drawn again
  const selectedPlay = match && selected?.matchId === match.id ? dvws[match.id]?.plays[selected.playId] ?? null : null
  // The play the court's marks on the video are drawn for: the selected one, or while 通し plays a
  // rally, the serve, reception or attack on screen (the list staying on the play picked).
  const [followPlay, setFollowPlay] = useState<(PlayKey & { shares?: boolean }) | null>(null) // shares: the set distribution, over the stop before a set
  const courtPlay = (match && followPlay?.matchId === match.id ? dvws[match.id]?.plays[followPlay.playId] : null) ?? selectedPlay
  const nextPlay = courtPlay && match ? dvws[match.id]?.plays[courtPlay.id + 1] ?? null : null

  const settings = project?.settings
  // The setter calls coded in the matches (K1, KA...), with their names, for the set filter on the 表示 tab.
  const setterCalls = useMemo(() => {
    const names: Record<string, string> = Object.assign({}, ...Object.values(targetDvws).map(d => d.codeNames))
    const codes = new Set(Object.values(targetDvws).flatMap(d => d.plays.filter(p => p.skill === 'E').map(setterCall)).filter(Boolean))
    return [...codes].sort().map(code => ({ code, ...(names[code] ? { name: names[code] } : {}) }))
  }, [targetDvws])
  const { refsByMatch, scopeRefs, results, deletedResults, people, details, teamFilterLimited, dirUnknown, matchRank, matchLabels } = usePlaySearch(project, dvws, matchIds, matchOrder, filter, sceneMatches, pin?.pin ?? null)
  // The analysis mode's points: the searched plays of the skill it shows, each with its point of the kind picked.
  const analysing = courtFix && subMode === 'analysis'
  const subSkill = useMemo(() => (analysing ? mainSkill(filter.skills, results.map(r => r.play)) : null), [analysing, filter.skills, results])
  const subKinds = subSkill ? pointKinds(subSkill) : []
  const subKindNow = subKinds.includes(subKind) ? subKind : subKinds[0] ?? 'path'
  const subPoints = useMemo(() => {
    if (!subSkill) return []
    const out: { ref: PlayRef; points: AreaPoint[]; path: AreaPoint[] }[] = []
    for (const r of results) {
      if (r.play.skill !== subSkill) continue
      const plays = () => dvws[r.matchId]?.plays ?? []
      const points = pointsOf(r.play, subKindNow, plays)
      if (points.length) out.push({ ref: r, points, path: subKindNow === 'set' ? pointsOf(r.play, 'path', plays) : [] })
    }
    return out
  }, [subSkill, subKindNow, results, dvws])
  useEffect(() => { setSubArea(null); setSubOff({}) }, [courtFix, subMode, subSkill])
  // The switches beside the court (type; an attack's combination; a set's phase and reception), and the plays they leave.
  const subGroups = useMemo(() => (subSkill ? toggleGroups(subSkill, subPoints.map(x => x.ref), subOff) : []), [subSkill, subPoints, subOff])
  const subShown = useMemo(() => (subSkill && anyOff(subOff) ? subPoints.filter(x => passesToggles(subSkill, x.ref, subOff)) : subPoints), [subSkill, subPoints, subOff])
  const areaOn = analysing && subArea && subArea.kind === subKindNow ? subArea : null
  const listRefs = useMemo(() => {
    const kept = areaOn ? subShown.filter(x => playInArea(x.points, areaOn)) : analysing && anyOff(subOff) ? subShown : null
    const inside = kept ? new Set(kept.map(x => x.ref)) : null
    return inside ? results.filter(r => inside.has(r)) : results
  }, [results, areaOn, subShown, analysing, subOff])
  const displayRefs = useMemo(() => listRefs === results && !analysing ? displaySearchRows(listRefs, deletedResults, matchRank) : listRefs, [listRefs, results, analysing, deletedResults, matchRank])
  // The scene and marker group of the clip on screen (while 通し plays, the one playing), for the 範囲 of the marks.
  const rangeScene = (playingClipId ? reels.find(r => r.clips[playingClipId]) : null) ?? reel ?? null
  const rangeGroup = rangeScene && playingClipId && rangeScene.clips[playingClipId] ? groupOf(rangeScene, playingClipId) : activeGroup
  // A clip can leave the player's marks off (自動表示's 分析表示): the clip on screen, or while 通し plays, the one playing.
  const courtClip = (playingClipId ? rangeScene?.clips[playingClipId] : null) ?? (reel && activeClipId ? reel.clips[activeClipId] : null) ?? null
  const hideMarks = !!courtClip?.overlayOverride?.courtMarks?.hidden
  const sharesNow = !!followPlay?.shares
  // The clip's own court look, when it pins one (the clip on screen, or while 通し plays, the one playing).
  const clipCourt = courtClip?.overlayOverride?.court
  const clipMarkerCourt = markerCourt(rangeScene, courtClip && rangeScene ? groupOf(rangeScene, courtClip.id) : null)
  const courtStyle = useMemo(() => {
    const pinned = clipCourtStyle(markerCourtStyle(gridStyle, clipMarkerCourt), courtPlay?.skill, clipCourt)
    const base = hideMarks ? withoutPlayerMarks(pinned) : pinned
    // The stop before a set after a good reception (通し): that setter's set distribution in the rotation.
    return sharesNow ? withSetStop(base) : base
  }, [hideMarks, gridStyle, sharesNow, clipCourt, clipMarkerCourt, courtPlay?.skill, settingsOpen]) // settingsOpen: the stop's look is read again once the settings close
  const courtZones = useMemo(() => (match?.court && courtPlay
    ? playMarks(courtPlay, match.court, nextPlay, courtStyle, () => Object.values(targetDvws).flatMap(d => d.plays), { filtered: () => results.map(r => r.play), name: chartName(dvws[match.id], courtPlay), setterName: set => chartName(dvws[match.id], set), ranges: clipRangeSource(rangeScene, rangeGroup, match.id, dvws), matchPlays: dvws[match.id]?.plays })
    : null), [match?.court, courtPlay, nextPlay, rangeScene, rangeGroup, courtStyle, gridStyle.bySkill, gridStyle.coneColor, lineKey, Object.values(courtStyle.bySkill ?? {}).some(m => m?.chart?.scope === 'filter') ? results : null, dvws, targetDvws])

  const missing = useMemo(() => (reel ? missingOf(reel, dvws) : new Set<string>()), [reel, dvws])
  // How many of the scenes' clips come from each match (the match picker says so), and whether a
  // match is one the project searches (a clip of another is marked 対象外).
  const sceneClips = useMemo(() => {
    const n: Record<string, number> = {}
    for (const r of reels) for (const c of Object.values(r.clips)) n[c.matchId] = (n[c.matchId] ?? 0) + 1
    return n
  }, [reels])
  const offTarget = useCallback((matchId: string) => !!project && !project.matchIds.includes(matchId), [project])
  // The list's clip seconds: the open scene's, or the project's while no scene is open (a new match).
  const rangeOf = (r: Reel | null, st: ProjectSettings | undefined) => (r ? rangeDefaults(r) : { ...DEFAULT_RANGE, ...(st?.range ?? {}) })
  const listRange = useMemo(() => rangeOf(reel, settings), [reel, settings])
  // A clip's range uses its own scene's length defaults, so a video mixing scenes stays right.
  const infoFor = useCallback((c: Clip, scene: Reel | null): ClipInfo => {
    const m = matches[c.matchId], d = dvws[c.matchId], play = d?.plays[c.playId]
    const defaults = scene ? rangeDefaults(scene) : undefined
    return {
      ref: refsByMatch[c.matchId]?.[c.playId],
      range: d && m ? clipRange(c, d, m.offsetSec, defaults) : null,
      def: d && m && play ? defaultRange(d, play, m.offsetSec, withKeySec(defaults ?? DEFAULT_RANGE, c.keySec), c.mode) : null,
      matchLabel: matchLabels[c.matchId] ?? '?',
      matchKey: matchRank[c.matchId] ?? '9999',
    }
  }, [matches, dvws, refsByMatch, matchLabels, matchRank])
  const clipInfo = useCallback((c: Clip): ClipInfo => infoFor(c, reel), [infoFor, reel])
  // A scene's clips in play order (its scope), leaving out clips that can't be played.
  // A scene's play order and stats are asked for many times per render (the scene editor, the
  // video's scene list, the plan, the export choices); scenes are immutable, so each result is kept
  // per scene object (and dropped with it) until the DVWs or the matches change.
  // A clip's [match in list order, IN time] in a scene: where a newly marked clip goes in its group.
  const whenIn = (s: Reel) => (c: Clip): [string, number] => { const i = latest.current.infoFor(c, s); return [i.matchKey, i.range?.in ?? 0] }
  // A clip's right-click: the clip into another scene with its markers and edits, moved (out of this
  // one) or copied. One undo step covers both scenes.
  const clipToScene = (clipId: string, toId: string, move: boolean) => {
    const { reel: from, reels: rs } = latest.current
    const to = rs.find(r => r.id === toId), c = from?.clips[clipId]
    if (!from || !to || !c) return
    const { reel: next, existed } = copyClipTo(c, to, markersOf(from, clipId), whenIn(to))
    record([sceneSnap(from.id), sceneSnap(to.id)], false)
    putScene(next)
    if (move) { putScene(removeClip(from, clipId)); if (latest.current.activeClipId === clipId) setActiveClipId(null) }
    setNotice(existed ? (move ? t('「{0}」には同じプレーがあるため、そのクリップにマーカーを付け、ここからは外しました', to.name) : t('「{0}」には同じプレーがあるため、そのクリップにマーカーだけ付けました', to.name))
      : move ? t('「{0}」へ移動しました', to.name) : t('「{0}」へコピーしました', to.name))
  }
  // A slide's right-click: the slide into another scene, in the same group (behind the same play
  // when that scene has it), moved or copied. One undo step covers both scenes.
  const slideToScene = (slideId: string, toId: string, move: boolean) => {
    const { reel: from, reels: rs } = latest.current
    const to = rs.find(r => r.id === toId), s = from?.slides?.find(x => x.id === slideId)
    if (!from || !to || !s) return
    record([sceneSnap(from.id), sceneSnap(to.id)], false)
    putScene(copySlideTo(s, from, to, whenIn(to)))
    if (move) putScene(removeSlide(from, slideId))
    setNotice(move ? t('「{0}」へ移動しました', to.name) : t('「{0}」へコピーしました', to.name))
  }
  const orderMemo = useMemo(() => new WeakMap<Reel, Clip[]>(), [dvws, infoFor])
  const orderOf = useCallback((s: Reel): Clip[] => {
    const hit = orderMemo.get(s)
    if (hit) return hit
    const miss = missingOf(s, dvws)
    const o = playOrder(s, c => { const i = infoFor(c, s); return [i.matchKey, i.range?.in ?? 0] }).filter(c => !miss.has(c.id) && infoFor(c, s).range)
    orderMemo.set(s, o)
    return o
  }, [dvws, infoFor, orderMemo])
  const statsMemo = useMemo(() => new WeakMap<Reel, { clips: number; sec: number }>(), [orderOf])
  const sceneStats = useCallback((s: Reel) => {
    const hit = statsMemo.get(s)
    if (hit) return hit
    const o = orderOf(s)
    const st = { clips: o.length, sec: o.reduce((t, c) => { return t + clipPlayedSec(infoFor(c, s).range!, c.timing) }, 0) }
    statsMemo.set(s, st)
    return st
  }, [orderOf, infoFor, statsMemo])
  const order = useMemo(() => {
    if (!reel) return []
    return playOrder(reel, c => { const i = clipInfo(c); return [i.matchKey, i.range?.in ?? 0] })
      .filter(c => !missing.has(c.id) && clipInfo(c).range)
  }, [reel, clipInfo, missing])
  const orderSec = useMemo(() => order.reduce((s, c) => s + clipPlayedSec(clipInfo(c).range!, c.timing), 0), [order, clipInfo])
  // Clips of one match whose ranges overlap (e.g. two plays of the same rally): warned, both kept.
  const overlaps = useMemo(() => {
    if (!reel) return new Map<string, string[]>()
    return findOverlaps(Object.values(reel.clips).flatMap(c => {
      const r = clipInfo(c).range
      return r ? [{ id: c.id, matchId: c.matchId, ...r }] : []
    }))
  }, [reel, clipInfo])

  const overlapsRef = useRef(overlaps)
  overlapsRef.current = overlaps

  // Plays in the current scene -> their markers as "1,3" ('' = in the scene without a marker).
  const reelGroups = useMemo(() => {
    const out = new Map<string, string>()
    if (reel) for (const c of Object.values(reel.clips)) out.set(`${c.matchId}:${c.playId}`, markersOf(reel, c.id).join(','))
    return out
  }, [reel])

  // Plays in any scene of the project, whichever is open on the right -> the line naming where.
  const usedIn = useMemo(() => {
    const out = new Map<string, string>()
    for (const [key, places] of playPlaces(reels, videos)) {
      const names = places.slice(0, 5).map(p => (p.videos.length ? t('{0}（動画: {1}）', p.scene, p.videos.join(t('、'))) : p.scene))
      if (places.length > 5) names.push(t('ほか {0} シーン', places.length - 5))
      out.set(key, t('入っているシーン: {0}', names.join(t('、'))))
    }
    return out
  }, [reels, videos])

  const resultRefs = listRefs.filter(x => !x.play.deleted)
  const openResultDialog = () => {
    setFilterModal(false)
    setResultMarker(typeof activeGroup === 'number' ? activeGroup : 1)
  }
  const addResultsToMarker = (marker: Marker) => {
    if (!resultRefs.length) return
    withReel(r => addClipsToMarker(r, resultRefs, marker, extractRef.current, soleSecRef.current))
    setResultMarker(null)
    setRightTab('scene')
  }
  const makeResultVideo = () => {
    if (!pin || !resultRefs.length) return
    const name = pin.label
    const { reel: scene } = addClips({
      ...newReel(name, settings?.range),
      sceneCard: true,
      cardTitle: name.split(' — ').join('\n'),
      markerCards: { 1: false },
    }, resultRefs, 1, extractRef.current, soleSecRef.current)
    const v = newVideo(name, [scene.id], { ...settings?.overlay, titleCard: { ...settings?.overlay?.titleCard, videoCard: false } })
    closeCard()
    record([{ kind: 'video', id: v.id, value: null }, { kind: 'scene', id: scene.id, value: null }], false)
    addScenes([scene]); addVideo(v); showScene(scene.id)
    setResultMarker(null)
    setRightTab('scene')
  }
  // The court's marks on a slide: taken from the play selected in the list, and fixed there.
  const slideTarget = selectedPlay && match?.court ? `#${selectedPlay.jersey} ${playLabel(selectedPlay.skill, selectedPlay.effect)}` : null
  const markSlide = (s: Slide, mark: SlideMark, on: boolean) => {
    const r = latest.current.reel
    if (!r) return
    if (!on) { const { [mark]: _gone, ...rest } = s; updateReel(setSlide(r, rest as Slide)); return }
    const fit = match?.court
    if (!selectedPlay || !fit) return
    const all = () => Object.values(targetDvws).flatMap(d => d.plays)
    const shots = playerMarks(selectedPlay, fit, { ...DEFAULT_GRID_STYLE, heat: true, landings: true, serveFlights: true, cones: true, coneColor: gridStyle.coneColor, chart: markStyle(gridStyle, selectedPlay.skill).chart ?? DEFAULT_CHART }, all, { filtered: () => latest.current.results.map(r => r.play), name: chartName(dvws[match!.id], selectedPlay) })
    const add: Partial<Slide> | null = mark === 'zones' ? { zones: { fit, zones: playMarks(selectedPlay, fit, nextPlay), detail: gridStyle.detail } }
      : mark === 'heat' && shots?.heat ? { heat: { fit, points: shots.heat.points, ...(shots.heat.rough ? { rough: shots.heat.rough } : {}) } }
      : mark === 'landings' && shots?.landings ? { landings: { fit, points: shots.landings.points, ...(shots.landings.rough ? { rough: shots.landings.rough } : {}) } }
      : mark === 'flights' && shots?.flights ? { flights: shots.flights }
      : mark === 'cones' && shots?.cones ? { cones: shots.cones }
      : mark === 'chart' && shots?.chart ? { chart: shots.chart }
      : null
    if (add) updateReel(setSlide(r, { ...s, ...add }))
    else setNotice(mark === 'flights' ? t('サーブ軌道はサーブを選ぶと載せられます') : mark === 'cones' ? t('コーンはアタックを選ぶと載せられます') : t('サーブかアタックを選ぶと載せられます'))
  }
  // A shot on the court: the row it has in the list of its match.
  // A play's code opened from データ修正, whether the list's search shows the play or not.
  const editPlay = (id: string, p: Play) => { const r = refsByMatch[id]?.[p.id]; if (r) setCodeEditing({ ref: r, mode: 'edit' }) }
  const goToShot = (p: Play) => {
    setShotPick(null)
    for (const id of Object.keys(dvws)) if (dvws[id].plays[p.id] === p) { const r = refsByMatch[id]?.[p.id]; if (r) jump(r); return }
  }
  // A click on the court tab's marks: a landing point goes to that shot; the heatmap offers the
  // shots nearest to the click. Anything else is left to the layers above.
  const courtClick = (at: Pt) => {
    const marks = courtZones?.player, fit = match?.court
    setShotPick(null)
    if (!marks || !fit) return false
    if (marks.landings) {
      const H = homography(fit.corners), w = match!.width, h = match!.height
      const away = marks.landings.points.map(p => { const q = onPicture(H, p.x, p.y); return Math.hypot((q.x - at.x) * w, (q.y - at.y) * h) })
      const i = away.indexOf(Math.min(...away))
      if (away[i] < w / 80) { goToShot(marks.landings.plays[i]); return true }
    }
    const floor = marks.heat && marks.heat.points.length ? floorAt(fit, at) : null
    if (!floor || floor.x < -0.15 || floor.x > 1.15 || floor.y < -0.15 || floor.y > 1.15) return false
    const heat = marks.heat!
    const rows = nearestShots(heat.points, floor, 5).map(i => {
      const p = heat.plays[i], id = Object.keys(dvws).find(m => dvws[m].plays[p.id] === p)
      return { play: p, label: `${id ? matchLabels[id] ?? '' : ''} S${p.setNum} ${p.score.home}-${p.score.away} ${effectName(p.skill, p.effect)}` }
    })
    setShotPick({ at, rows, zone: zoneAt(floor) })
    return true
  }
  // Everything of this player's that landed in the zone clicked, in the list.
  const zoneList = () => {
    const p = shotPick?.rows[0]?.play
    if (!p || shotPick?.zone === null) return
    setMatchIds([])
    setFilter({ ...EMPTY_FILTER, skills: [p.skill], persons: [p.playerKey], endZones: [shotPick!.zone!] })
    setShotPick(null)
  }
  // The 1–6 buttons on a list row: add the play to the scene with that marker (again: clear it).
  const markPlay = useCallback((ref: PlayRef, m: Marker) => {
    withReel(r => {
      const { reel: next, ids } = addClips(r, [{ matchId: ref.matchId, play: ref.play }], 'none', extractRef.current, soleSecRef.current)
      return toggleMarker(next, ids[0], m, whenIn(next))
    })
  }, [withReel])

  // The project's colors win over the video's (videos made before project colors keep their own),
  // unless the video has its own 配色 (palette 'video').
  // No video open (the left list's plays only): the project's own display settings.
  const overlay = useMemo(() => {
    const o = overlaySettings(video ? video.overlay : project?.settings.overlay)
    return project?.settings.theme && o.palette !== 'video' ? { ...o, theme: project.settings.theme } : o
  }, [video, project?.settings.overlay, project?.settings.theme])
  // The library's team colors, unless the video has its own 配色.
  const telopColors = useMemo(() => telopTeamColors(overlay, teamColors), [overlay, teamColors])
  // The win probability on the video (winProb.ts): each match's sets, counted from the matches 分析 counts, as the
  // target team sees them (the home team in a match it did not play). Only while the video shows it.
  const ourCodesKey = (settings?.ourTeamCodes ?? []).join(',')
  const countedKey = analysisMatches.map(m => m.id).join('|')
  const winBookNow = useMemo(() => {
    if (!overlay.winProb.enabled) return null
    const ours = ourCodesKey.toUpperCase().split(',').filter(Boolean)
    const counts = new Set(countedKey.split('|'))
    const all = Object.entries(dvws).flatMap(([id, d]) => {
      if (!d) return []
      const i = d.teams.findIndex(x => ours.includes(x.code.toUpperCase()))
      return [{ id, d, side: i === 1 ? 'a' as const : '*' as const, label: '', counted: i >= 0 && counts.has(id) }]
    })
    return winBook(all, all.filter(m => m.counted))
  }, [overlay.winProb.enabled, dvws, ourCodesKey, countedKey])
  const winFor = useCallback((matchId: string, play: Play): WinOverlay | null => {
    const b = winBookNow?.(matchId), d = dvws[matchId]
    const r = b && d ? winRally(b.sets, play) : null
    if (!r || !b || !d) return null
    const code = d.teams[b.side === '*' ? 0 : 1]?.code ?? ''
    const m = matches[matchId], fit = m?.court
    return winOverlay(r, code, b.side, m?.offsetSec ?? 0, telopColors[code.toUpperCase()], fit ? p => contactSpot(p, fit, m.width || 1280, m.height || 720) : undefined)
  }, [winBookNow, dvws, matches, telopColors])
  // The scoreboards a rallies-only cut burns into its picture, as the telops are set now.
  const boardsFor = (m: Match, pre: number) => rallyBoards(m, pre, overlay, settings?.ourTeamCodes ?? [], teamColors)
  latest.current = { ...latest.current, rallyKeys: listThrough && listRefs.length === scopeRefs.length, listRefs, results, filter, matches, reels, reelId, reel, videos, videoId, video, orderOf, infoFor, selected, activeClipId, order, clipInfo, selectedAnn, overlay, settings, notice, dvwsRef: dvws, targetDvws, library, activeGroup }
  // After a save from the one-line window: the same play found again in the new list, then the next one opened.
  useEffect(() => {
    const q = quickNext.current
    if (!q?.read) return
    quickNext.current = null
    const n = nextCorrectedPlay(listRefs, q)
    if (n && n.play.line !== undefined) { jump(n); if (!q.court) setQuickCode(n) }
  }, [listRefs]) // eslint-disable-line react-hooks/exhaustive-deps
  // The league the insights are set beside, for an insight video made again too (once it is loaded).
  const leagueRef = useRef<League | null>(null)
  const { addMadeVideo, presetOpen, setPresetOpen, presetLook, makePresetVideo, remakePresetVideo, insightOpen, setInsightOpen, makeInsightVideo } = usePresetVideos({
    latest, dvws, leagueRef, dress: { headline: settings?.headline, courtOf: id => matches[id]?.court }, roles: settings?.roles, team: settings?.ourTeamCodes[0] ?? '', matchIds: projectMatchIds, scopeRefs, results,
    addScenes, addVideo, putVideo, scenesOnlyIn, removeScenes, showScene, setNotice, record, sceneSnap, videoSnap,
  })
  const league = useLeague(insightOpen, library, project?.matches ?? [], settings ?? null)
  useEffect(() => { if (league.league) leagueRef.current = league.league }, [league.league])
  const { appVersion, update, updateLater, setUpdateLater, updateBusy, restartToUpdate } = useUpdates(flushAll,
    () => { const st = latest.current.exportState?.status; return st === 'running' || st === 'preparing' }, setError)

  // ---- navigation ---------------------------------------------------------------------------
  // Stable identity so memoized rows don't re-render. A play in another match switches the video
  // first; playback.seekIn holds the seek until that match's video is ready.
  // With 切り出し = プレー前後, a play picked in the list plays its key-play window and then the
  // next play in the list follows on its own (listRun), until the list ends or something else is played.
  const listRunRef = useRef<{ matchId: string; playId: number; start: number; end: number; rallyId?: number; toEnd?: boolean } | null>(null)
  // 通し: the display's windows (followData), for the court's marks to follow them; the play they last took.
  const followDataRef = useRef<{ key: string; windows: FollowWindow[]; court: CourtWindow[] } | null>(null)
  const followSel = useRef<number | null>(null)
  const sharesOn = useRef(false) // the set distribution shows only while the picture is stopped, not on the frames before or after it
  const [listRun, setListRun] = useState(false)
  // Which list the Up / Down keys walk: the one clicked last (left: plays, right: the scene's clips).
  const focusPane = useRef<'list' | 'scene'>('list')
  const [loopOn, setLoopOn] = useState(true) // the trim bar's ループ再生 box: off lets the clip play on past OUT
  // The voice-over setting (off until switched on in the settings), and whether a take is being recorded
  // (the clip's old voice stays silent then). Bumped when a file has been read, so the loop picks it up.
  const [narrationOn, setNarrationOn] = useState(false)
  const [soundOn, setSoundOn] = useState(false) // the clips' own sound (a setting of its own)
  const [narrRec, setNarrRec] = useState(false)
  const [narrLoaded, setNarrLoaded] = useState(0)
  useEffect(() => {
    void window.api.narrationOn().then(on => { setNarrationEnabled(on); setNarrationOn(on) })
    void window.api.originalSoundOn().then(on => { setSoundEnabled(on); setSoundOn(on) })
  }, [])
  const stopListRun = useCallback(() => { listRunRef.current = null; setListRun(false); setFollowPlay(null) }, [])
  // Going to something else (a play, a clip, a scene, a video, playing through) ends the editing of a
  // title card or slide, which has the video window; its edits are already saved. Set where useCardEdit is.
  const closeCardRef = useRef(() => {})
  const jump = useCallback((r: Pick<PlayRef, 'matchId' | 'play'>) => {
    const m = latest.current.matches[r.matchId]
    if (!m) return
    closeCardRef.current()
    setSelected({ matchId: r.matchId, playId: r.play.id })
    setQuickCode(null) // another play picked: the code input closes (the one-line correction reopens it on the next)
    setFollowPlay(null)
    const c = latest.current.reel && findClip(latest.current.reel, r.matchId, r.play.id)
    setActiveClipId(c ? c.id : null)
    setMatchId(r.matchId)
    const t = r.play.time + m.offsetSec
    const rally = listThroughRef.current && r.play.rallyId !== null ? latest.current.dvwsRef?.[r.matchId]?.rallies[r.play.rallyId] : undefined
    if (rally) {
      // Played as the list's, not as a clip: the display follows the rally (followData).
      setActiveClipId(null)
      followSel.current = r.play.id
      const d = rangeOf(latest.current.reel, latest.current.settings)
      const start = Math.max(0, rally.serveTime - d.rallyLead + m.offsetSec)
      listRunRef.current = { matchId: r.matchId, playId: r.play.id, start, end: rally.lastActionTime + d.rallyTail + LIST_RALLY_LINGER_SEC + m.offsetSec, rallyId: r.play.rallyId! }
      setListRun(true)
      playback.seekIn(r.matchId, start, { play: true })
      return
    }
    if (extractRef.current === 'keyplay') {
      const d = withKeySec(rangeOf(latest.current.reel, latest.current.settings), soleSecRef.current)
      listRunRef.current = { matchId: r.matchId, playId: r.play.id, start: t - d.keyBefore, end: t + d.keyAfter }
      setListRun(true)
      playback.seekIn(r.matchId, Math.max(0, t - d.keyBefore), { play: true })
      return
    }
    const dvw = latest.current.dvwsRef?.[r.matchId], play = dvw?.plays[r.play.id]
    if (extractRef.current === 'toEnd' && dvw && play) {
      // To the rally's end, then on to the next listed play in another rally, as プレー前後 goes on.
      const range = defaultRange(dvw, play, m.offsetSec, withKeySec(rangeOf(latest.current.reel, latest.current.settings), soleSecRef.current), 'toEnd')
      listRunRef.current = { matchId: r.matchId, playId: r.play.id, start: range.in, end: range.out, toEnd: true }
      setListRun(true)
      playback.seekIn(r.matchId, range.in, { play: true })
      return
    }
    stopListRun()
    playback.seekIn(r.matchId, t - PREROLL_SEC, { play: true })
  }, [stopListRun])
  const jumpRef = useRef(jump)
  jumpRef.current = jump
  useEffect(() => playback.subscribe(s => {
    const run = listRunRef.current
    // 通し: the court's marks follow the serve, reception or attack on screen; the list stays on the play picked.
    if (run?.rallyId !== undefined && playback.attachedKey === run.matchId && s.time >= run.start && s.time <= run.end) {
      const f = followDataRef.current, at = f && f.key === run.matchId ? followAt(f.court, s.time) : -1
      let w = at >= 0 ? f!.court[at] : null
      if (w?.shares && s.holdAt === null) w = null
      if (!w?.shares && sharesOn.current) { sharesOn.current = false; if (!w) setFollowPlay(null) } // gone as the picture runs again
      if (w?.shares) sharesOn.current = true
      if (w && w.playId !== followSel.current) { followSel.current = w.playId; setFollowPlay({ matchId: run.matchId, playId: w.playId, ...(w.shares ? { shares: true } : {}) }) }
    }
    // Only inside this play's window: right after a jump the time can still be the old one.
    if (!run || s.paused || playback.attachedKey !== run.matchId || s.time < run.end || s.time > run.end + 3 || s.time < run.start) return
    // The rows the list shows (a box or switches on the analysis court keep fewer), deleted ones skipped.
    const res = latest.current.listRefs ?? latest.current.results
    const i = res.findIndex(x => x.matchId === run.matchId && x.play.id === run.playId)
    // A rally played whole (通し) or to its end: on to the next listed play in another rally.
    const next = i < 0 ? undefined : res.slice(i + 1).find(x => !x.play.deleted && ((run.rallyId === undefined && !run.toEnd) || x.matchId !== run.matchId || x.play.rallyId !== (run.rallyId ?? res[i].play.rallyId)))
    listRunRef.current = null
    if (next) jumpRef.current(next)
    else { setListRun(false); setFollowPlay(null); playback.pause() }
  }), [])

  const activateClip = useCallback((c: Clip, g?: Group) => {
    closeCardRef.current()
    stopListRun()
    setActiveGroup(g ?? null)
    const range = latest.current.clipInfo(c).range
    setActiveClipId(c.id)
    setSelected({ matchId: c.matchId, playId: c.playId })
    if (!range) return
    setMatchId(c.matchId)
    playback.seekIn(c.matchId, range.in, { play: true })
  }, [])

  // The plan both the through-play and the export follow: a whole video (scenes with their cards),
  // or one scene on its own for previewing it.
  // A title card's photo frame: the photo of the player with the most clips of its marker (a marker
  // card), its scene (a scene card) or the video (the video's card), from the packs; null without one.
  const cardFramePhoto = useCallback((card: Card): string | null => {
    const { reels: rs, video: v, dvwsRef: ds } = latest.current
    const scenes = card.scene ? rs.filter(r => r.id === card.scene) : (v?.sceneIds ?? []).flatMap(id => rs.filter(r => r.id === id))
    const clips = scenes.flatMap(r => (card.marker !== null && card.scene ? r.groups[card.marker as Marker] ?? [] : Object.keys(r.clips)).map(id => r.clips[id]).filter(Boolean))
    return topPhoto(clips, ds ?? {}, cp => { const ph = findPhoto(packsRef.current, cp.player, cp.team); return ph ? packAssetId(ph.pack, ph.player.photo) : null })
  }, [])
  // The figures under a scene or marker card's title, when the card has them (cardStats.ts).
  const cardFigures = useCallback((card: Card): CardStats | null => {
    const { reels: rs, dvwsRef: ds, targetDvws: project } = latest.current
    const scene = !card.video && !card.slide ? rs.find(r => r.id === card.scene) : undefined
    const set = scene && (card.marker === null ? scene.cardStats : scene.markerCardStats?.[card.marker as Marker])
    return scene && set ? shownStats(set, cardStats(cardClips(scene, card.marker), ds ?? {}, set.shareBy, set.scope === 'clips' ? [] : Object.values(project ?? {}))) : null
  }, [])
  // A plan's cards with what is filled in as it is played or exported: photo frames and figures.
  const fillCards = useCallback((plan: PlanItem[]) => fillPlanStats(fillPlanFrames(plan, cardFramePhoto), cardFigures), [cardFramePhoto, cardFigures])
  const currentPlan = useCallback((target: 'video' | 'scene'): PlanItem[] => {
    const { video: v, reel: r, reels: rs, overlay: ov, matches: ms, settings: st, orderOf: of } = latest.current
    const codes = st?.ourTeamCodes ?? []
    const plan = target === 'scene' ? (r ? planScene(of(r), r, ov, ms, codes) : []) : v ? planVideo(v, Object.fromEntries(rs.map(s => [s.id, s])), of, ov, ms, codes) : []
    return fillCards(plan)
  }, [fillCards])

  // startAt and the reported index count clips, not cards. The scene editor follows the scene of
  // the clip on screen, so number keys tag the clip that is playing.
  const playThrough = useCallback((target: 'video' | 'scene', startAt = 0) => {
    closeCardRef.current()
    stopListRun()
    // The voice-overs are read first (once), so the items below carry them.
    const files = narrationEnabled() ? currentPlan(target).flatMap(p => (p.kind !== 'card' && hasNarration(p.clip.narration) ? [p.clip.narration.file] : [])) : []
    const go = () => {
    const { reels: rs, infoFor: inf } = latest.current
    const byId = Object.fromEntries(rs.map(s => [s.id, s]))
    const items: SequenceItem[] = [], clipAt: ({ clip: Clip; sceneId: string; group: Group } | null)[] = []
    let startItem = -1, clipNo = 0
    for (const p of currentPlan(target)) {
      // The cards right before the start clip (a scene card, then a marker card) play first, so
      // the start points at the first of them.
      if (p.kind === 'card') { if (clipNo === startAt && startItem < 0) startItem = items.length; items.push({ card: p.card, durationSec: p.durationSec }); clipAt.push(null); continue }
      if (clipNo === startAt && startItem < 0) startItem = items.length
      items.push({ key: p.clip.matchId, ...inf(p.clip, byId[p.sceneId] ?? null).range!, timing: p.clip.timing, ...narrationItem(p.clip.narration), ...(soundEnabled() && p.clip.sound ? { sound: p.clip.sound.volume } : {}) })
      clipAt.push({ clip: p.clip, sceneId: p.sceneId, group: p.group })
      clipNo++
    }
    playback.playSequence(items, i => {
      // On a title card, the clip after it is the one the panels follow.
      const at = i === null ? null : clipAt[i] ?? clipAt[i + 1] ?? null
      setPlayingClipId(at?.clip.id ?? null)
      // Counted in clips: a card counts as the clip after it.
      setPlayingNow(i === null ? null : { what: target, clip: Math.min(clipNo, clipAt.slice(0, i).filter(Boolean).length + 1), clips: clipNo })
      if (at) { setReelId(at.sceneId); setActiveClipId(at.clip.id); setActiveGroup(at.group); setSelected({ matchId: at.clip.matchId, playId: at.clip.playId }); setMatchId(at.clip.matchId) }
    }, Math.max(0, startItem))
    }
    if (files.length) void ensureNarration(files).then(go); else go()
  }, [currentPlan])

  // Number keys tag the active clip — the one playing in a through-play, or the last clicked.
  // With no clip active, the selected play in the list is added with that marker.
  const markerKey = useCallback((m: Marker | null) => {
    const { reel: r, activeClipId: a, selected: s } = latest.current
    if (r && a && r.clips[a]) { updateReel(toggleMarker(r, a, m, whenIn(r))); return }
    if (m === null || !s) return
    const ref = refsByMatchRef.current[s.matchId]?.[s.playId]
    if (!ref) return
    let added = ''
    withReel(cur => {
      const { reel: next, ids } = addClips(cur, [{ matchId: s.matchId, play: ref.play }], 'none', extractRef.current, soleSecRef.current)
      added = ids[0]
      return toggleMarker(next, added, m, whenIn(next))
    })
    setActiveClipId(added)
  }, [updateReel, withReel])
  const refsByMatchRef = useRef(refsByMatch)
  refsByMatchRef.current = refsByMatch
  // With 動画の構成 open, number keys put the selected play into marker 1 of the video's scene of that
  // number (the same number takes it out again; Ctrl+Z also undoes it).
  const videoTabRef = useRef(false)
  videoTabRef.current = rightTab === 'video' && !rightFolded
  const sceneKey = useCallback((n: number) => {
    const { video: v, reels: rs, selected: s } = latest.current
    const id = v?.sceneIds[n - 1], target = id ? rs.find(r => r.id === id) : undefined
    if (!target) { setActionNotice({ text: t('動画にシーン {0} がありません', n) }); return }
    if (!s) return
    const name = target.name || t('（名前なし）')
    const have = Object.values(target.clips).find(c => c.matchId === s.matchId && c.playId === s.playId)
    if (have) {
      updateReel(removeClip(target, have.id))
      if (latest.current.activeClipId === have.id) setActiveClipId(null)
      setActionNotice({ text: t('シーン {0}「{1}」から外しました', n, name) })
      return
    }
    const ref = refsByMatchRef.current[s.matchId]?.[s.playId]
    if (!ref) return
    // Into marker 1, in match order like a marker key puts it.
    const { reel: next, ids } = addClips(target, [{ matchId: s.matchId, play: ref.play }], 'none', extractRef.current, soleSecRef.current)
    updateReel(toggleMarker(next, ids[0], 1, whenIn(next)))
    setActionNotice({ text: t('シーン {0}「{1}」のマーカー 1 に入れました', n, name) })
  }, [updateReel])


  const [seqPlaying, setSeqPlaying] = useState(false)
  useEffect(() => playback.subscribe(s => setSeqPlaying(s.seq !== null)), [])

  // ---- trimming (design §3.5) -----------------------------------------------------------------
  const active = reel && activeClipId ? reel.clips[activeClipId] ?? null : null
  // The clip the 表示 tab can pin a look to: the clip on screen, when the play selected is its own.
  const pinClip = match && active && selectedPlay && active.matchId === match.id && active.playId === selectedPlay.id ? active : null
  const pinGroup = pinClip && reel ? groupOf(reel, pinClip.id) : null
  const pinMarker = pinGroup === 'none' ? null : pinGroup
  const pinMarkerCourt = markerCourt(reel, pinGroup)
  const sharedCourt = markerCourtStyle(gridStyle, pinMarkerCourt) // how the clip looks before its own pin
  const activeInfo = active ? clipInfo(active) : null
  // The tab shown under the video: クリップ with no clip of the scene open but a play picked in the list
  // shows データ修正 instead (the play's time, its points), so going down the list needs no tab switch.
  // The tab chosen is kept: open a clip and クリップ is back.
  const clipOpen = !!(active && activeInfo?.range && active.matchId === matchId)
  const shownPanel: StagePanel | null = stagePanel === 'edit' && !clipOpen && selectedPlay ? 'data' : stagePanel
  // A serve's hit and touch (on the match, by play) and the speed they give: for the open clip, and for
  // the play picked in the list when no clip of it is open.
  const serveInfo = (m: Match | undefined, play: Play | null | undefined, clip: Clip | null) => {
    if (!m || !play || play.skill !== 'S') return null
    const mark = serveMarkOf(m, play), times = playTimes(mark, clip)
    return { mark, times, measured: measuredSpeed(play, times.skillSec ?? play.time + m.offsetSec, times.touchSec) }
  }
  const activeServe = active && activeInfo?.ref ? serveInfo(matches[active.matchId], activeInfo.ref.play, active) : null
  // The play picked in the list with no clip of it open: its bar is the only way to fix its time.
  const listPlayOpen = !!(match && selectedPlay && !(active && activeInfo?.range && active.matchId === match.id && active.playId === selectedPlay.id))
  const listServe = listPlayOpen ? serveInfo(match, selectedPlay, null) : null
  const dataServe = serveInfo(match ?? undefined, selectedPlay, null) // データ修正: the selected play's serve marks, whether a clip of it is open or not
  // The clip's own objects on the timelines under 編集 and 図形.
  // A zone paint is one lane, however many cells it has; so is a cylinder.
  const timelineObjects = active && activeInfo?.range ? active.annotations.filter((a, i, all) => discPair(all, a.id)?.side !== a && !((isZonePaint(a) || isReception(a)) && a.groupId && all.findIndex(x => (isZonePaint(x) || isReception(x)) && x.groupId === a.groupId) < i)).map(a => ({
    id: a.id, label: a.kind === 'text' ? `T ${a.text}` : isReception(a) ? t('レセプション範囲') : isZonePaint(a) && a.groupId ? t(isZoneDark(a) ? 'ゾーン暗幕（{0}）' : 'ゾーン塗り（{0}）', active.annotations.filter(x => isZonePaint(x) && x.groupId === a.groupId).length) : a.kind === 'polygon' && a.cell ? t('ゾーン {0}', zoneOfCell(a.cell)) : a.kind === 'polygon' && a.disc ? (a.disc.part === 'top' ? t('円柱') : t('円柱（側面）')) : KIND_LABEL[a.kind],
    from: a.showFrom ?? activeInfo.range!.in, to: a.showTo ?? activeInfo.range!.out, set: a.showFrom !== undefined || a.showTo !== undefined,
  })) : []
  // An attack's clip can time its set distribution: a lane of its own under 編集's bar.
  const setsSpan = active && activeInfo?.range && activeInfo.ref?.play.skill === 'A' && courtPlay?.id === activeInfo.ref.play.id && match?.id === active.matchId && hasSetMarks(courtZones)
    ? { id: SETS_SPAN_ID, label: t('セット配分'), from: active.setSpan?.from ?? activeInfo.range.in, to: active.setSpan?.to ?? activeInfo.range.out, set: !!active.setSpan }
    : null
  const loopIn = activeInfo?.range?.in, loopOut = activeInfo?.range?.out
  // The active clip loops while it's being trimmed; a through-play overrides the loop.
  const narrFile = narrationOn && !narrRec && hasNarration(active?.narration) ? active!.narration!.file : null
  useEffect(() => { if (narrFile) void ensureNarration([narrFile]).then(() => setNarrLoaded(n => n + 1)) }, [narrFile])
  const soundVol = soundOn && !narrRec ? active?.sound?.volume : undefined // silent while a take is recorded: the microphone would hear it
  useEffect(() => {
    playback.setLoop(active && loopIn !== undefined && loopOut !== undefined && !seqPlaying && !listRun && loopOn ? { key: active.matchId, in: loopIn, out: loopOut, timing: active.timing, ...(narrFile ? narrationItem(active.narration) : {}), ...(soundVol !== undefined ? { sound: soundVol } : {}) } : null)
  }, [active, loopIn, loopOut, seqPlaying, listRun, loopOn, narrFile, narrLoaded, soundVol])

  useEffect(() => setSelectedAnn(null), [activeClipId])

  // ---- annotations (design §3.6) --------------------------------------------------------------
  // Scoreboard and caption for a clip, from its play in the DVW.
  const overlayData = useCallback((c: Clip | null): { scoreboard: ScoreboardData; caption: CaptionData; speed: SpeedData | null; contactSec: number | null; win: WinOverlay | null } | null => {
    const d = c ? dvws[c.matchId] : null, play = c && d ? d.plays[c.playId] : null
    if (!c || !d || !play) return null
    const tm = playTimes(serveMarkOf(matches[c.matchId], play), c)
    const kmh = measuredSpeed(play, tm.skillSec ?? play.time + (matches[c.matchId]?.offsetSec ?? 0), tm.touchSec)
    const color = playTeamColor(d, play, telopColors)
    const caption = { ...captionData(d, play, overlay.playerCaption, c.overlayOverride?.playerCaption, video?.captionNames, packs, captionWant(overlay, typeRules(), Object.values(targetDvws))), ...(color ? { color } : {}) }
    const speed = kmh && tm.touchSec !== undefined ? { kmh, touchSec: tm.touchSec, ...(color ? { color } : {}) } : null
    const scoreboard = { ...withTeamColors(scoreboardData(d, play, settings?.ourTeamCodes ?? [], matches[c.matchId]?.court), telopColors), burned: matches[c.matchId]?.rallyCut?.scoreboard }
    return { scoreboard, caption: overlay.playerCaption.photo ? { ...caption, photo: captionPhoto(packs, d, play) } : caption, speed, win: winFor(c.matchId, play),
      contactSec: play.skill === 'S' && overlay.scoreboard.pulse && closeScore(scoreboard, overlay.scoreboard.pulseFrom, overlay.scoreboard.pulseGap) ? tm.skillSec ?? play.time + (matches[c.matchId]?.offsetSec ?? 0) : null } // a serve's contact at a close score: the scoreboard swells up to it
  }, [dvws, settings, overlay, packs, video?.captionNames, matches, telopColors, settingsOpen, targetDvws, winFor]) // settingsOpen: the type rows are read again once the settings close
  const activeOverlay = overlayData(active)
  // No clip on screen: the scoreboard and caption follow the playhead over the left list's plays in
  // this match (as the video's settings have them), each from its contact until the next listed play's,
  // or for the scene's after-the-play length at most. So a play, or plays in a row, can be shown as the
  // video would show them without making one.
  const followData = useMemo(() => {
    const d = match ? dvws[match.id] : null
    if (!match || !d) return null
    // 通し: the rally's serves, receptions and attacks as each happens, whatever the list shows. Else the
    // play picked, for the whole of its window (what the list plays of it), from its start.
    const defaults = listRange
    const pick = !listThrough && selectedPlay ? defaultRange(d, selectedPlay, match.offsetSec, withKeySec(defaults, soleSec), extract) : null
    const windows = listThrough
      ? followWindows(d.plays.filter(p => p.skill === 'S' || p.skill === 'R' || p.skill === 'A'), match.offsetSec, defaults.keyAfter, id => followLead(d.plays[id], overlay.scoreboard))
      : pick && selectedPlay ? [{ from: pick.in, to: pick.out, playId: selectedPlay.id }] : []
    // The court's marks have windows of their own (a serve stays longer, a good reception's set gets a stop).
    const stop = setStopSec(), recs = setStopRecs()
    const court: CourtWindow[] = listThrough ? courtWindows(d.plays, match.offsetSec, defaults.keyAfter, stop, gridStyle.forecast === false ? 0 : FORECAST_AHEAD_SEC, recs) : windows
    const holds = listThrough ? setFreezes(d.plays, match.offsetSec, stop, recs).map(f => ({ at: f.at, sec: f.sec })) : []
    const cache = new Map<number, { scoreboard: ScoreboardData; caption: CaptionData; contactSec: number | null; win: WinOverlay | null }>()
    return {
      key: match.id, windows, court, holds,
      data: (playId: number) => {
        const play = d.plays[playId]
        if (!play) return null
        let v = cache.get(playId)
        if (!v) {
          const color = playTeamColor(d, play, telopColors)
          const caption = { ...captionData(d, play, overlay.playerCaption, undefined, video?.captionNames, packs, captionWant(overlay, typeRules(), Object.values(targetDvws))), ...(color ? { color } : {}) }
          v = { scoreboard: { ...withTeamColors(scoreboardData(d, play, settings?.ourTeamCodes ?? [], match.court), telopColors), burned: match.rallyCut?.scoreboard }, caption: overlay.playerCaption.photo ? { ...caption, photo: captionPhoto(packs, d, play) } : caption,
            contactSec: pulseOn(play, overlay.scoreboard) ? play.time + match.offsetSec : null, win: winFor(match.id, play) }
          cache.set(playId, v)
        }
        return v
      },
    }
  }, [match, dvws, reel, overlay, video?.captionNames, settings?.ourTeamCodes, packs, listThrough, selectedPlay, extract, settingsOpen, gridStyle.forecast, listRange, soleSec, telopColors, targetDvws, winFor]) // settingsOpen: the set stop's length is read again once the settings close
  followDataRef.current = followData
  // 通し stops the picture before a set after a good reception, for the set distribution to be read.
  useEffect(() => {
    playback.setListHolds(listThrough && listRun && followData ? { key: followData.key, holds: followData.holds } : null)
    return () => playback.setListHolds(null)
  }, [listThrough, listRun, followData])
  // The serve speed plate on the video, from the touch on: to the end of the open clip, or for a few
  // seconds after it on a serve picked in the list.
  const speedPlate = listServe?.measured && listServe.mark?.touch !== undefined && match
    ? { key: match.id, from: listServe.mark.touch, to: listServe.mark.touch + SPEED_LIST_SEC, kmh: listServe.measured, color: dvws[match.id] && selectedPlay ? playTeamColor(dvws[match.id]!, selectedPlay, telopColors) : undefined }
    : active && activeInfo?.range && activeOverlay?.speed ? { key: active.matchId, from: activeOverlay.speed.touchSec, to: activeInfo.range.out, kmh: activeOverlay.speed.kmh, color: activeOverlay.speed.color } : null
  const activeMarker = reel && active ? markerFor(reel, active.id, activeGroup) : null
  // Which clip of its marker group the clip on screen is ("2 / 5" on the video).
  const activeCount = reel && active && reel.clips[active.id] ? groupCount(order, reel, activeGroup, active.id) ?? groupCount(order, reel, groupOf(reel, active.id), active.id) : null
  const activeScoped = useMemo<ScopedAnnotations | null>(() => active ? {
    video: video?.annotations ?? [], scene: reel?.annotations ?? [],
    marker: activeMarker && reel ? reel.markerAnnotations?.[activeMarker] ?? [] : [], clip: active.annotations,
  } : null,
    [active, reel?.annotations, video?.annotations])
  // Zone paint shown on other clips (marker / scene / video scope) is laid again from its zones on this clip's match's court.
  const activeMatch = active ? matches[active.matchId] : null
  const activeAnns = useMemo(() => {
    if (!activeScoped) return []
    const fit = (l: Annotation[]) => fitZones(l, activeMatch?.court?.corners, activeMatch?.width || 1280, activeMatch?.height || 720)
    return mergeScoped({ ...activeScoped, video: fit(activeScoped.video), scene: fit(activeScoped.scene), marker: fit(activeScoped.marker) })
  }, [activeScoped, activeMatch?.court?.corners, activeMatch?.width, activeMatch?.height])
  const activeScopeOf = useCallback((annId: string) => (activeScoped ? scopeOf(activeScoped, annId) : null), [activeScoped])
  latest.current.overlayData = overlayData
  const { exportState, setExportState, cancelExport, startExport, exportScenes, exportMarker, exportClip, exportRally, exportTargets, exportInfo, exportTarget, quality } = useExport(
    { video, reel, reels, overlay, matches, settings, dvws, infoFor, orderOf }, latest, currentPlan, gridStyleRef, fillCards, {
      video: on => { const o = latest.current.overlay; setOverlay({ ...o, titleCard: { ...o.titleCard, videoCard: on } }) },
      scene: (id, on) => { const s = latest.current.reels.find(x => x.id === id); if (s) updateReel({ ...s, sceneCard: on, updatedAt: new Date().toISOString() }) },
      marker: (id, m, on) => { const s = latest.current.reels.find(x => x.id === id); if (s) updateReel({ ...s, markerCards: { ...s.markerCards, [m]: on }, updatedAt: new Date().toISOString() }) },
      title: (at, value) => {
        const now = new Date().toISOString(), { video: v, reels: rs } = latest.current
        if (!at.scene) { if (v) updateVideo({ ...v, cardTitle: value, updatedAt: now }); return }
        const s = rs.find(x => x.id === at.scene)
        if (s) updateReel({ ...nameByCard(s, at.marker, value), updatedAt: now })
      } }, internal)
  // 通し in the list, as an MP4: the rally of the play picked, as the list plays it (same start and end, same windows).
  const exportListRally = () => {
    const d = match ? dvws[match.id] : null, p = selectedPlay
    const rally = d && p && p.rallyId !== null ? d.rallies[p.rallyId] : undefined
    if (!match || !rally || !p) { setActionNotice({ text: t('書き出すラリーのプレーをリストで選んでください') }); return }
    const r = listRange
    void exportRally(match.id, { start: Math.max(0, rally.serveTime - r.rallyLead + match.offsetSec), end: rally.lastActionTime + r.rallyTail + LIST_RALLY_LINGER_SEC + match.offsetSec, keyAfter: r.keyAfter },
      `${video?.name ?? match.name ?? ''} - S${p.setNum} ${p.score.home}-${p.score.away} ${t('ラリー')}`.trim())
  }
  // While the list plays 通し, the export tab also offers the rally of the play picked there.
  const listRallyTarget = (): ExportTarget => {
    const d = match ? dvws[match.id] : null, p = selectedPlay
    const ok = !!d && !!p && p.rallyId !== null && !!d.rallies[p.rallyId]
    return { key: 'rally', label: t('リストで選んだラリー'), detail: ok && p ? `S${p.setNum} ${p.score.home}-${p.score.away}` : t('リストでプレーを選んでください'), empty: !ok,
      hint: t('リストで選んだプレーのラリーを、通しで見るとおり（テロップ・コートの印・セット前の停止）の MP4 に書き出す') }
  }
  latest.current.exportState = exportState
  const exportBadge = exportState?.status === 'running' || exportState?.status === 'preparing' ? `${Math.round(exportState.ratio * 100)}%` : exportState?.status === 'done' ? '✓' : undefined
  const {
    cardCounts, shareOnBothKinds,
    cardEdit, setCardEdit, focusEdit, setFocusEdit, cardTool, setCardTool, cardToolsOpen, setCardToolsOpen,
    cardEditCard, cardEditRef, cardAnnsRef, setCardAnns, cardScopeOf, setCardScope, hideOnCard, cardHiddenIds, cardTitleNow, setCardTitle, setCardLayout, cardStatsNow, setCardStats, cardShown, setCardShown, reflectCard,
    editCard, editingSlide, editingSource,
  } = useCardEdit({ latest, settings, video, reels, matches, overlay, setOverlay: o => setOverlay(o), selectedAnn, setSelectedAnn, updateReel, updateVideo })
  const closeCard = () => { if (cardEditRef.current) { setCardEdit(null); setSelectedAnn(null) } }
  closeCardRef.current = closeCard
  // The left column folds only while a clip or card is being edited in the open scene on the right,
  // and opens again on its own once that editing ends, so the list is never lost out of sight.
  const rightEditing = !focusEdit && !rightFolded && rightTab === 'scene' && (!!activeClipId || !!cardEdit)
  const [leftFoldAsked, setLeftFoldAsked] = useState(false)
  useEffect(() => { if (!rightEditing) setLeftFoldAsked(false) }, [rightEditing])
  const leftFolded = rightEditing && leftFoldAsked
  const {
    scopedNow, setAnns, setAnnScope, setObjectSpan, insertImage, pasteImage, placeImage, paletteSelection, putPaletteItem, copyObjects, pasteObjects,
  } = useObjects({
    latest, updateReel, updateVideo, cardEditRef, cardAnnsRef, cardEditCard, setCardAnns,
    activeAnns, selectedAnn, extraSel, setExtraSel, selectAnn, setSelectedAnn, setAnnTool, setNotice, setError,
  })

  // ---- slides ---------------------------------------------------------------------------------
  const { videoHasMore, putSlide, frameAfterClip, boardDvws, boardOpen, setBoardOpen, boardEdit, setBoardEdit, makeBoard, saveCards, pptxPick, setPptxPick, savePptx, slideThumbs } = useSlides({
    latest, dvws: targetDvws, settings, packs, gridStyle, overlay, activeGroup, whenIn, cardEdit, editCard, updateScene, makeScene, setProgress, setNotice, setError,
  })
  const [reportOpen, setReportOpen] = useState(false) // the match report
  const [analysisOpen, setAnalysisOpen] = useState(false) // 分析
  const [trackingOpen, setTrackingOpen] = useState(false) // トラッキング (the team's own): a page in place of the workspace
  useEffect(() => { if (!project) setTrackingOpen(false) }, [project])
  const [rotationOpen, setRotationOpen] = useState(false) // ローテーション (the rotation tables)
  const [brought, setBrought] = useState<TrackedBoard | null>(null) // a court drawing from 「トラッキング」, to open there
  const [scoutOpen, setScoutOpen] = useState(false) // 資料を作る (serve, attack and rotation sheets; the setter sheet is the team's own)

  // A title card's pictures to put on it: the photos of its clips' players (then the rest of those
  // matches'), and the logos the library has for the teams (those matches' first). Its clips: a
  // marker card's group, a scene card's scene, the video card's scenes.
  const [logoCodes, setLogoCodes] = useState<string[]>([])
  // The edited card's figures as counted from its clips, and as it shows them.
  const cardCounted = useMemo(() => {
    const sc = cardEditCard && !cardEditCard.video && !cardEditCard.slide ? reels.find(r => r.id === cardEditCard.scene) : undefined
    return sc ? cardStats(cardClips(sc, cardEditCard!.marker), latest.current.dvwsRef ?? {}, cardStatsNow?.shareBy, cardStatsNow?.scope === 'clips' ? [] : Object.values(targetDvws)) : null
  }, [cardEditCard, reels, dvws, targetDvws, cardStatsNow?.shareBy, cardStatsNow?.scope])
  const cardEditStats = cardStatsNow ? shownStats(cardStatsNow, cardCounted) : null
  const editingTitleCard = !!cardEditCard && !cardEdit?.slideId
  // A court drawing slide: its court, for the mannequins and the shapes laid on its floor. A change stands a
  // moved mannequin on the floor where it was let go, and keeps those beyond the net behind it.
  const slideView = editingSlide?.board?.config.skill === 'K' ? slideCourt(editingSlide.board.config.drawing) : null
  const courtSlideChange = (list: Annotation[]) => {
    if (!slideView) return
    const own = list.filter(a => !a.locked).map(a => redoll(a, slideView))
    setCardAnns(onCourt(list.filter(a => a.locked), own, slideView))
  }
  // While a card is edited its photo frame shows the photo it will have.
  const cardImages = useMemo((): ImageLookup => {
    const photo = editingTitleCard && cardEditCard ? cardFramePhoto(cardEditCard) : null
    return id => (id.startsWith('frame:') ? (photo ? assetImage(photo) : null) : assetImage(id))
  }, [editingTitleCard, cardEditCard, cardFramePhoto, reels, dvws, packs]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (editingTitleCard) void api.listLogos().then(l => setLogoCodes(Object.keys(l))) }, [editingTitleCard])
  const cardInserts = useMemo((): CardInserts | undefined => {
    if (!editingTitleCard || !cardEdit) return undefined
    const scenes = cardEdit.sceneId ? [reels.find(r => r.id === cardEdit.sceneId)].filter(Boolean) : (video?.sceneIds ?? []).map(id => reels.find(r => r.id === id)).filter(Boolean)
    const clips = (scenes as Reel[]).flatMap(r => (cardEdit.marker !== null ? r.groups[cardEdit.marker] : Object.keys(r.clips)).map(id => r.clips[id]).filter(Boolean))
    const photos = cardPlayers(clips, dvws).flatMap(cp => {
      const ph = findPhoto(packs, cp.player, cp.team)
      return ph ? [{ key: `${cp.team}|${cp.player.key}|${cp.player.jersey}`, label: `${cp.team} #${cp.player.jersey} ${ph.player.label ?? cp.player.lastName}`, own: cp.clips > 0, pack: ph.pack, photo: ph.player.photo }] : []
    })
    const teams = cardTeams(clips, dvws), have = new Set(logoCodes)
    const logos = [...teams.filter(tm => have.has(tm.code)).map(tm => ({ code: tm.code, label: `${tm.code} ${tm.name}` })),
      ...logoCodes.filter(c => !teams.some(tm => tm.code === c)).sort().map(c => ({ code: c, label: c }))]
    return {
      photos, logos,
      onPhoto: (pack, photo) => void placeImage(() => api.usePackPhoto(pack, photo), true, { w: 0.15, cx: 0.12, cy: 0.72 }), // lower left, clear of the title
      onLogo: code => void placeImage(() => api.useLogo(code), true, { w: 0.1, cx: 0.9, cy: 0.14, shared: cardEdit.sceneId !== null }), // top right, on every card of the kind (a video has one card)
      // A portrait frame (3:4) lower left, clear of the title.
      onFrame: () => {
        const w = 0.14, h = (w * 4 / 3) * (16 / 9), id = crypto.randomUUID()
        setCardAnns([...(cardEditCard?.annotations ?? []), { id, kind: 'image', color: '#FFFFFF', x: 0.12 - w / 2, y: Math.min(1 - h, 0.78 - h / 2), w, h, assetId: 'frame:top', frame: 'top', fit: 'cover' }], cardEdit.sceneId !== null ? { all: [id] } : {}) // on every card of the kind
        setAnnTool('select'); setSelectedAnn(id)
      },
    }
  }, [editingTitleCard, cardEdit, cardEditCard, reels, video, dvws, packs, logoCodes, placeImage, setCardAnns, setAnnTool])

  // A shared setting's group (sharedSettings.ts) made this project's own, or set back to the shared one
  // (push: this project's values become the shared ones instead).
  const setSharedScope = (g: SharedGroup, own: boolean, push = false) => {
    const st = latest.current.settings, shared = project?.shared
    if (!st || !shared) return
    const only = new Set(st.projectOnly ?? [])
    if (own) only.add(g); else only.delete(g)
    const back = !own && !push ? Object.fromEntries(SHARED_GROUPS[g].map(k => [k, shared[k]])) : {}
    void saveSettings({ ...st, ...back, projectOnly: [...only] })
  }

  // A video's overlay is its own; the next video's start changes only when asked (setOverlayDefault).
  // With no video open, what shows is the project's, so that is what changes.
  const setOverlay = useCallback((s: OverlaySettings) => {
    const v = latest.current.video, st = latest.current.settings
    if (v) updateVideo({ ...v, overlay: s, updatedAt: new Date().toISOString() })
    else if (st) void saveSettings({ ...st, overlay: s })
  }, [updateVideo, saveSettings])

  // The overlay on screen as where the next videos start: this project's, or every project's. The
  // video's own 配色 stays its own.
  const setOverlayDefault = (to: 'project' | 'shared') => {
    const st = latest.current.settings
    if (!st) return
    const { palette: _p, ...rest } = latest.current.overlay
    const only = new Set(st.projectOnly ?? [])
    if (to === 'project') only.add('overlay'); else only.delete('overlay')
    void saveSettings({ ...st, overlay: { ...rest, theme: overlaySettings(st.overlay).theme }, projectOnly: [...only] })
  }

  const trim = useCallback((edge: 'in' | 'out', t: number | null) => {
    const { reel: r, activeClipId: id, clipInfo: info, matches: ms } = latest.current
    const c = r && id ? r.clips[id] : null
    const i = c ? info(c) : null
    if (!r || !c || !i?.range || !i.def) return
    updateReel(trimClip(r, c.id, edge, t, i.range, i.def, ms[c.matchId]?.durationSec))
  }, [updateReel])

  useShortcuts({
    latest, paused: trackingOpen || settingsOpen || !!codeEditing || !!scoutEditsOf, focusPane, editingCard: () => !!cardEditRef.current, cardAnns: () => cardAnnsRef.current, setCardAnns,
    scopedNow, setAnns, extraSel: () => extraSelRef.current, clearSelection: () => { setSelectedAnn(null); setExtraSel([]) },
    undoRedo: kind => { const a = actionRef.current; if (kind === 'undo' && a?.undo && !a.fromHistory) { a.undo(); setActionNotice(null) } else { if (a?.fromHistory) setActionNotice(null); undoRedo(kind) } }, copyObjects, pasteObjects, pasteImage: () => void pasteImage(), toggleShortcuts: () => setShortcutsOpen(o => !o), toggleRight: () => setRightFolded(f => !f),
    activateClip, whenIn, jump, setAnnTool, trim, markerKey, sceneKey, videoTab: () => videoTabRef.current, editCode: r => setQuickCode(r),
    setTag: n => { const { reel: r, activeClipId: id } = latest.current; if (r && id && r.clips[id]) updateReel(setTag(r, id, n === '0' || r.clips[id].tag === n ? null : n)) },
  })


  // ---- dev self-check (VR_SMOKE): only loaded when the main process runs one (see smoke.ts)
  useEffect(() => {
    if (!SMOKE) return
    const host: SmokeHost = { activateClip, currentPlan, editCard, exportClip, exportRally, exportMarker, exportScenes, exportTarget, extraSelRef, insertImage, jump, latest, loadProject, overlapsRef, playThrough, putSlide, scopedNow, setAnnScope, setAnnTool, setAnns, setExtract, setFilter, setLibrary, setOverlay, setOverlayOpen, setPicker, setReelId, setReels, setScan, setMatchIds, setSelectedAnn, setSettingsOpen, setVideoId, setVideos, startExport, updateReel, updateVideo, SAVE_DELAY_MS }
    void import('./smoke').then(m => m.installSmoke(host))
  }, [jump, loadProject, playThrough, exportRally, activateClip, updateReel, updateVideo, overlayData, setOverlay, startExport, currentPlan])

  // The small court is really on (it needs the edit panel and a play); only then the filter folds into a button.
  // Analysis needs only the search; correcting needs the edit panel and a play from the file.
  const courtFixOn = courtFix && !cardEdit && (subMode === 'analysis' || (!!match && shownPanel === 'data' && !!selectedPlay && selectedPlay.line !== undefined))
  // The small court: in the left column under the list, or under the video when the edit mode puts the list away.
  const courtFixNormal = () => {
    if (!courtFix || cardEdit || !match || !selectedPlay || shownPanel !== 'data' || selectedPlay.line === undefined) return null
        const r = results.find(x => x.matchId === match.id && x.play.id === selectedPlay.id)
        if (!r) return null
        const d = dvws[match.id], other = d && !d.allHome ? (selectedPlay.side === '*' ? d.teams[1] : d.teams[0]).code : ''
        return (
          <CourtFixPanel key={`${match.id}:${selectedPlay.id}:${selectedPlay.cells?.start ?? ''}:${selectedPlay.cells?.end ?? ''}:${selectedPlay.code}`}
            cells={selectedPlay.cells} code={selectedPlay.code} near={r.teamCode} far={other} ownNear={!match.court || nearSide(match.court, selectedPlay) === selectedPlay.side}
            label={`S${selectedPlay.setNum} ${selectedPlay.score.home}-${selectedPlay.score.away}  #${selectedPlay.jersey} ${r.name}  ${shortSkillName(selectedPlay.skill)} · ${shortEffectName(selectedPlay.skill, selectedPlay.effect)}`}
            zonesToo={courtFixZones} onZonesToo={setCourtFixZones}
            onSave={(start, end, to, dir) => { if (dir) quickNext.current = planQuickAdvance(listRefs, r, dir, true); saveCode(r, to, 'edit', { start, end }) }}
            onMove={dir => quickMove(r, dir, true)} onClose={() => setCourtFix(false)} />
        )
  }
  // The small court's switch: off, normal (correct the clicks) or analysis. Shown above the list, always.
  const subCourtSwitch = () => {
    const now = courtFix ? subMode : 'off'
    const pick = (v: 'off' | 'normal' | 'analysis') => {
      if (v === 'off') { setCourtFix(false); return }
      setSubMode(v); setCourtFix(true); setClickFixing(false)
      if (v === 'normal' && shownPanel !== 'data') setStagePanel('data') // correcting works in the データ修正 panel
    }
    return (
      <div className="sub-court-row">
        <span className="field-label">{t('サブコート')}</span>
        <div className="segmented" role="radiogroup" aria-label={t('サブコートのモード')}>
          {([['off', t('オフ')], ['analysis', t('詳細分析')], ['normal', t('修正')]] as const).map(([v, l]) => (
            <button key={v} role="radio" aria-checked={now === v} className={now === v ? 'on' : ''} onClick={() => pick(v)}>{l}</button>
          ))}
        </div>
        {courtFix && subMode === 'normal' && !courtFixOn && <span className="muted small">{t('プレーを選ぶと出ます')}</span>}
      </div>
    )
  }
  // The small court with its mode switch: in the left column under the list, or under the video in the edit mode.
  const courtFixPanel = () => {
    if (!courtFixOn) return null
    const step = (d: number) => setSubZoom(z => { const v = Math.round(Math.min(SUB_ZOOM_MAX, Math.max(SUB_ZOOM_MIN, z + d)) * 100) / 100; try { localStorage.setItem('vr.subZoom', String(v)) } catch { /* the size stays for this run */ } return v })
    const zoomControl = (
      <div className="sc-zoom" role="group" aria-label={t('サブコートの大きさ')}>
        <button onClick={() => step(-SUB_ZOOM_STEP)} disabled={subZoom <= SUB_ZOOM_MIN} title={t('サブコートを小さく')} aria-label={t('サブコートを小さく')}>−</button>
        <span>{Math.round(subZoom * 100)}%</span>
        <button onClick={() => step(SUB_ZOOM_STEP)} disabled={subZoom >= SUB_ZOOM_MAX} title={t('サブコートを大きく')} aria-label={t('サブコートを大きく')}>+</button>
      </div>
    )
    return (
      <div className="sub-court">
        {focusEdit && subCourtSwitch()}
        {subMode === 'normal' ? courtFixNormal()
          : subSkill ? (
            <AnalysisCourt zoomControl={zoomControl} zoom={subZoom} skill={subSkill} kinds={subKinds} kind={subKindNow} onKind={setSubKind} plays={subShown.map(x => x.points)} paths={subKindNow === 'set' ? subShown.map(x => x.path) : undefined} picked={selected ? subShown.findIndex(x => x.ref.matchId === selected.matchId && x.ref.play.id === selected.playId) : -1}
              area={areaOn} onArea={setSubArea} flip={subFlip} onFlip={() => setSubFlip(f => !f)} shown={areaOn ? subShown.filter(x => playInArea(x.points, areaOn)).length : subShown.length} total={subPoints.length}
              lines={subKindNow === 'set' ? subSetLines : subLines} onLines={subKindNow === 'set' ? setSubSetLines : setSubLines} groups={subGroups}
              onToggle={(key, code, more) => setSubOff(off => ({ ...off, [key]: pressed(subGroups.find(g => g.key === key)?.items.map(i => i.code) ?? [], off[key] ?? [], code, more) }))} />
          ) : <p className="muted small">{t('検索で見つかったプレーがありません')}</p>}
      </div>
    )
  }

  // When the court's play's ball flies (the moving curve), and オート・ズーム on its player: not while the
  // court or a play's clicks are being fitted, which need the picture as it is.
  const courtFlight = match && courtPlay ? flightTiming(courtPlay, match.offsetSec, playTimes(serveMarkOf(match, courtPlay), active?.matchId === match.id && active.playId === courtPlay.id ? active : null)) : null
  const zoomShotNow = match?.court && courtPlay && courtFlight && courtStyle.zoom && !courtFitting && !clickFixing
    ? zoomShot(courtPlay, courtZones, match.court, courtFlight, match.width || 1280, match.height || 720) : null
  const paneZoom = zoomShotNow ? { shot: zoomShotNow, keys: zoomKeys(zoomShotNow, courtStyle), scale: courtStyle.zoomScale ?? ZOOM_SCALE } : null
  // セットの軌道: the court's set (or the set before its attack), its real ball along its path.
  const ballNow = match?.court && courtPlay && courtStyle.setBall && !courtFitting && !clickFixing
    ? setPathShot(courtPlay, dvws[match.id]?.plays ?? [], match.court, match.offsetSec, playTimes(serveMarkOf(match, courtPlay), active?.matchId === match.id && active.playId === courtPlay.id ? active : null).skillSec) : null
  // With the zoom on, the scoreboard and captions go on the screen above the picture (the zooming part);
  // else under the objects, as they always were.
  const zoomLayout = !!courtStyle.zoom
  const scoreLayer = (size: { w: number; h: number }, here: { key: string; in: number; out: number } | null) => (
    <OverlayLayer key={`overlay-${lineKey}`} heatOpacity={gridStyle.heatOpacity} size={size} settings={overlay} clip={here} scoreboard={activeOverlay?.scoreboard ?? null}
      caption={activeOverlay?.caption ?? null} override={active?.overlayOverride} speed={speedPlate} follow={followData} count={activeCount} contactSec={activeOverlay?.contactSec ?? null} win={activeOverlay?.win ?? null} />
  )
  // The clip's objects as shown: a headline keeps clear of the parts on screen (as exported).
  const headlineShown = (size: { w: number; h: number }) => {
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return activeAnns
    const boxes: Box[] = []
    const parts = clipParts(overlay, activeOverlay, active?.overlayOverride, activeCount, speedPlate, c => packPhotoImage(c.photo))
    drawParts(ctx, size.w, size.h, parts, overlay, lookTheme(overlay), 'none', boxes)
    return clearHeadline(ctx, activeAnns, boxes, size.w, size.h)
  }
  // 表示 > このクリップ: the open clip's own exceptions (its caption's name, what it hides).
  const clipOverlayRow = () => (!cardEdit && active && activeInfo?.ref && activeInfo.range && active.matchId === matchId ? (
    <>
      <p className="stage-sec-head">{t('このクリップ')}</p>
      <ClipOverlayRow
        override={active.overlayOverride} overlay={overlay}
        autoName={dvws[active.matchId] ? captionData(dvws[active.matchId], activeInfo.ref.play, { ...overlay.playerCaption, showName: true }).name ?? '' : ''}
        videoName={video?.captionNames?.[activeInfo.ref.play.playerKey]} canVideo={!!video}
        onVideoName={name => {
          const v = latest.current.video, key = activeInfo.ref!.play.playerKey
          if (!v) return
          const { [key]: _old, ...rest } = v.captionNames ?? {}
          const names = name ? { ...rest, [key]: name } : rest
          updateVideo({ ...v, captionNames: Object.keys(names).length ? names : undefined, updatedAt: new Date().toISOString() })
        }}
        playerName={dvws[active.matchId] ? packCaption(packs, dvws[active.matchId], activeInfo.ref.play) ?? undefined : undefined}
        canPlayer={!!(dvws[active.matchId] && playTarget(dvws[active.matchId], activeInfo.ref.play))}
        onPlayerName={name => {
          const d = dvws[active.matchId], tg = d && playTarget(d, activeInfo.ref!.play)
          if (tg) void setPlayerCaption(tg, name ?? null).catch(e => setError(String(e)))
        }}
        nameChoices={dvws[active.matchId] ? nameChoices(dvws[active.matchId], activeInfo.ref.play) : []}
        autoLine={dvws[active.matchId] ? captionData(dvws[active.matchId], activeInfo.ref.play, { ...overlay.playerCaption, showSkill: true, showEvaluation: true }).line ?? '' : ''}
        onChange={o => { const r = latest.current.reel; if (r) updateReel(setOverlayOverride(r, active.id, o)) }}
      />
    </>
  ) : null)
  const videoCanPlay = !!video && video.sceneIds.some(id => { const r = reels.find(x => x.id === id); return !!r && (orderOf(r).length > 0 || !!r.slides?.length) })
  const fadeLayer = (here: { key: string; in: number; out: number } | null) => (seqPlaying && overlay.transition.fade ? <FadeLayer range={here} sec={overlay.transition.durationSec} /> : null)

  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand">{APP_NAME}</strong>
        {appVersion && <span className="app-version" title={t('このアプリのバージョン')}>v{appVersion}</span>}
        {project && <button className="top-btn" onClick={() => void goHome()} title={t('倉庫とプロジェクトの一覧に戻る')}><TopIcon name="home" />{t('ホーム')}</button>}
        {project && (renamingProject
          ? <input className="project-name" autoFocus defaultValue={project.name} maxLength={80}
              onFocus={e => e.currentTarget.select()}
              onBlur={e => { setRenamingProject(false); const n = e.currentTarget.value.trim(); if (n && n !== project.name) void renameProject(n) }}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.currentTarget.value = project.name; e.currentTarget.blur() } }} />
          : <strong className="project-name" title={`${project.path}\n${t('クリックで名前を変更')}`} style={{ cursor: 'text' }} onClick={() => setRenamingProject(true)}>{project.name}</strong>)}
        {project && <button className="top-btn" onClick={() => setPicker('edit')} title={t('倉庫から試合を足す・外す')}><TopIcon name="matches" />{t('試合')} {project.matches.length}</button>}
        <span className="spacer" />
        {internal && <ReadProgress />}
        {project && <SaveState state={saveState} title={t('シーンと動画は自動で保存されます')} onRetry={async () => { setError(null); await flushAll() }} />}
        {project && <TopMenu label={t('作る')} icon="make" items={[
          { label: t('プリセットから動画を作る'), icon: 'video', note: t('サイドアウト・サーブ・ブロック・アタックの動画を、決まった形のシーンに分けて作ります'), onClick: () => setPresetOpen(true), disabled: !project.matches.length },
          { label: t('インサイト'), icon: 'insight', note: t('対象チームの、はっきり偏っている傾向を自動で見つけ、それを示すプレーのシーンにまとめます'), onClick: () => setInsightOpen(true), disabled: !project.matches.length },
          { label: t('データスライドを作る'), icon: 'slides', note: t('複数の選手のサーブやアタックを、チャートとデータで並べたスライドを作る'), onClick: () => setBoardOpen(true) },
          { label: t('資料を作る'), icon: 'scout', note: t('相手チームのサーブ・アタック・ローテーションを、図と数字で A4 縦の資料にまとめる（PDF・Excel にも書き出せる）'), onClick: () => setScoutOpen(true) },
          { label: t('ラリーだけの試合動画を作る'), icon: 'cut', apart: true, note: t('セット間・タイムアウト・ラリー間を削り、全ラリーを前後の余白つきで 1 本の動画にします（スカウトの時刻も合わせて書き換えます）'), onClick: () => setRallyCutOpen(true), disabled: !project.matches.length },
        ]} />}
        {project && <button className="top-btn" onClick={() => setReportOpen(true)} title={t('試合ごとの選手とチームの数字を、A4 1 枚のレポートにする（PDF にも書き出せる）')}><TopIcon name="report" />{t('マッチレポート')}</button>}
        {project && <button className="top-btn" onClick={() => setRotationOpen(true)} title={t('対象チームと相手チームの、ローテーションごとのサイドアウト・ブレイクの本数と勝ち負けを表で見る（数字からサーブを出せる）')}><TopIcon name="rotation" />{t('ローテーション')}</button>}
        {project && <button className="top-btn" onClick={() => setAnalysisOpen(true)} title={(internal ? t('対象チームの全試合の得点率・ミス率などを、試合ごとの表で見る') : null)
          ?? t('対象チームの全試合のサイドアウト・ブレイク、ローテーション別の数字などを表で見る')}><TopIcon name="analysis" />{t('分析')}</button>}
        {project && internal && <button className={`top-btn${trackingOpen ? ' on' : ''}`} aria-pressed={trackingOpen} disabled={!project.matches.length} onClick={() => { playback.stopSequence(); playback.pause(); setTrackingOpen(!trackingOpen) }}
          title={t('映像から読み取った位置を1本ずつ確かめて、スカウトのコードに書き戻す')}><TopIcon name="tracking" />{t('トラッキング')}</button>}
        {!project && !cmp.open && <CompareMenu compares={cmp.compares} onOpenMenu={() => void cmp.refresh()} onNew={cmp.newCompare} onOpen={cmp.openCompare} onDelete={s => void cmp.deleteCompare(s)} />}
        <TopMenu icon="help" title={t('ヘルプ')} items={[
          { label: t('マニュアル'), icon: 'manual', note: t('使い方の説明を、パソコンのブラウザで開きます（インターネットがなくても読めます）'), onClick: () => void window.api.openManual() },
          { label: t('ショートカット'), icon: 'keys', note: t('ショートカット一覧 (?)'), onClick: () => setShortcutsOpen(true) },
        ]} />
        {(project || !cmp.open) && <button className="top-btn" onClick={() => setSettingsOpen(true)} title={project ? undefined : t('チームのロゴ・選手表・アドオンと、このパソコンの設定')}><TopIcon name="settings" />{t('設定')}</button>}
      </header>

      <Banners progress={progress} update={update} updateLater={updateLater} updateBusy={updateBusy} onRestart={() => void restartToUpdate()} onUpdateLater={() => setUpdateLater(true)}
        error={error} onError={setError} notice={notice} onNotice={setNotice}
        staleSlides={staleSlides} onReloadSlides={paths => void reloadSlideFiles(paths)} onLaterSlides={() => void laterSlides()}
        exportState={exportState} onCancelExport={cancelExport} onCloseExport={() => setExportState(null)} />
      {actionNotice && (
        <div className="banner notice action-notice">
          <span>{actionNotice.text}</span>
          {actionNotice.undo && <button className="link" onClick={() => { actionNotice.undo!(); setActionNotice(null) }}>{t('元に戻す')}</button>}
          {actionNotice.action && <button className="link" onClick={() => { actionNotice.action!.run(); setActionNotice(null) }}>{actionNotice.action.label}</button>}
          <button className="link" onClick={() => setActionNotice(null)} aria-label={t('閉じる')}>×</button>
        </div>
      )}

      {project && Object.keys(project.missing).length > 0 && (
        <div className="missing-bar" role="alert">
          {project.matches.filter(m => project.missing[m.id]).map(m => (
            <span key={m.id}><b>{m.name}</b> <MissingNote parts={project.missing[m.id]} busy={!!progress} onRelocate={part => void relocate(m.id, part)} /></span>
          ))}
        </div>
      )}
      {ruleOpen && match?.court && <CourtRuleDialog fit={match.court} onFit={fit => setCourt(match.id, fit)} onClose={() => setRuleOpen(false)} />}
      {project && !trackingOpen && match && courtGuide && (!isFitStep(courtGuide) || courtFitting) && (
        <div className={`banner court-guide ${courtGuide.status}`} role="status">
          {courtGuide.status === 'finding' && <span>{t('この試合のコートの線を、動画から探しています…（初めての試合だけ）')}</span>}
          {courtGuide.status === 'found' && (
            <>
              <span>{t('コートのグリッドを自動で合わせました。動画のコートの線に合っているか確かめてください。ずれていれば四隅の丸をドラッグして直して「完了」。続けて手前のチームを確かめます')}</span>
              <button className="primary" onClick={() => endFitting(match.id)}>{t('完了')}</button>
            </>
          )}
          {courtGuide.status === 'reading' && (
            <>
              <span>{t('各セットの最初のサーブから、手前のチームを判定しています…')}</span>
              <button onClick={() => askNear(match.id, true)}>{t('自分で答える')}</button>
            </>
          )}
          {courtGuide.status === 'near' && courtGuide.serve && (() => {
            const serve = courtGuide.serve
            return (
              <>
                <button onClick={() => setRuleOpen(true)} title={t('コートが入れ替わるタイミング。大会のルールに合わせます')}>{t('コートチェンジ…')}</button>
                <span>{t('手前のチームを確かめます。第1セット最初のサーブを再生しています。このサーブは手前（カメラ側）と奥、どちらのエンドラインから打たれましたか？')}</span>
                <button className="primary" onClick={() => answerNear(match.id, serve, true)}>{t('手前から')}</button>
                <button className="primary" onClick={() => answerNear(match.id, serve, false)}>{t('奥から')}</button>
                <button onClick={() => askNear(match.id)}>{t('もう一度見る')}</button>
                <button className="link" onClick={() => finishGuide(match.id)} title={t('あとで確かめるときは、「コートの準備」の「サーブで確かめる」から')}>{t('あとで')}</button>
              </>
            )
          })()}
          {courtGuide.status === 'fit' && (
            <>
              <span>{t('四隅の丸をドラッグして、動画のコートの線に合わせて「完了」。続けて手前のチームを確かめます')}</span>
              <button className="primary" onClick={() => endFitting(match.id)}>{t('完了')}</button>
            </>
          )}
          {courtGuide.status === 'missing' && (
            <>
              <span>{t('この試合のコートを自動では見つけられませんでした。グリッドを合わせると、ゾーン・軌道・ヒートマップなどを動画に重ねられます')}</span>
              <button className="primary" onClick={() => fitByHand(match.id)}>{t('手で合わせる')}</button>
              <button className="link" onClick={() => finishGuide(match.id)} title={t('あとで合わせるときは、動画の下の「表示」タブの「グリッドを合わせる」から')}>{t('あとで')}</button>
            </>
          )}
        </div>
      )}
      {project && !trackingOpen && guidesLeft.length > 0 && (!courtGuide || (isFitStep(courtGuide) && !courtFitting)) && (
        <div className="banner court-guide left" role="status">
          <span>{t('コートの確認が途中の試合があります（開くと続きから）:')}</span>
          {guidesLeft.map(m => <button key={m.id} className="link" onClick={() => openMatch1(m.id)}>{m.name}</button>)}
        </div>
      )}
      {!project && cmp.open ? (
        <CompareView key={cmp.open.id} initial={cmp.open} library={library} onExit={cmp.closeCompare} onError={setError} onOpened={() => setProgress(null)} />
      ) : !project ? (
        <Home library={library} recent={recent} busy={!!progress} onChooseLibrary={chooseLibrary} onScan={scanFolders}
          onImportOne={importOne} onNewProject={rows => { setFromSearch(rows ?? null); setPicker('create') }} onOpenProject={p => void openProject(p)} onOpenMatch={(id, code) => void openMatch(id, code)}
          onRelocate={(id, part, replace) => void relocate(id, part, replace)} onDeleteMatch={m => void deleteMatch(m)} onExportScout={id => void exportScout(id, 'pick')} onRallyCut={setRallyCutLib} onSeason={(ids, season) => void setMatchSeason(ids, season)} onDeleteProject={r => void deleteProject(r)} onRenameProject={(r, n) => void renameRecent(r, n)} />
      ) : !project.matches.length ? (
        <div className="empty"><h2>{t('試合を選びましょう')}</h2>
          <p className="muted">{t('倉庫から、このプロジェクトで使う試合を選びます。')}</p>
          <button className="primary" onClick={() => setPicker('edit')}>{t('試合を選ぶ')}</button></div>
      ) : (<>
        {trackingOpen && internal && <TrackingPage matches={analysisMatches} dvws={dvws} ourCodes={settings?.ourTeamCodes ?? []} roles={settings?.roles} first={matchId} onClose={() => setTrackingOpen(false)} onFix={fixCodes} onDraw={b => { setBrought(b); setScoutOpen(true) }}
          onPick={(p, label) => {
            const f = { ...EMPTY_FILTER, ...p.f }
            setMatchIds(p.m); if (!p.m.includes(matchId ?? '')) setMatchId(p.m[0] ?? null)
            setFilter(f); setPinned({ pin: p.pin, label, filter: f })
            setFocusEdit(false); setTrackingOpen(false)
          }} />}
        {/* Kept under the tracking page, so coming back finds it as it was. */}
        <main style={trackingOpen && internal ? { display: 'none' } : undefined} className={`workspace${focusEdit ? ' focus-edit' : ''}${rightFolded ? ' right-folded' : ''}${leftFolded ? ' left-folded' : ''}`}>
          <aside className="sidebar" onPointerDownCapture={() => { focusPane.current = 'list' }}>
            {leftFolded && (
              <div className="left-strip">
                <button className="left-fold" onClick={() => setLeftFoldAsked(false)} title={t('左の欄を開く')} aria-label={t('左の欄を開く')}><UiIcon name="foldRight" /></button>
                <button className="left-strip-tab" onClick={() => setLeftFoldAsked(false)} title={t('左の欄を開く')}>{t('プレー一覧')}</button>
              </div>
            )}
            <div className="sidebar-head">
              <CheckPicker className="match-select" label={t('検索する試合')} all={t('すべての試合（{0}）', project.matches.length)}
                options={project.matches.map(m => ({ key: m.id, label: m.name }))} selected={matchIds}
                onChange={ids => { setMatchIds(ids); if (ids.length && !ids.includes(matchId ?? '')) setMatchId(ids[0]) }} />
              {rightEditing && (
                <button className="left-fold" onClick={() => { setLeftFoldAsked(true); focusPane.current = 'scene' }}
                  title={t('編集のあいだ左の欄をたたむ')} aria-label={t('左の欄をたたむ')}><UiIcon name="foldLeft" /></button>
              )}
            </div>
            {!courtFixOn && matchIds.length !== 1 && project.matches.length > 1 && (
              <div className="segmented match-order" role="radiogroup" aria-label={t('試合の並び')}>
                {([['old', t('古い試合から')], ['new', t('新しい試合から')]] as const).map(([v, l]) => (
                  <button key={v} role="radio" aria-checked={matchOrder === v} className={matchOrder === v ? 'on' : ''} onClick={() => setMatchOrder(v)}>{l}</button>
                ))}
              </div>
            )}
            {!courtFixOn && match && !project.missing[match.id]?.includes('dvw') && (
              <div className="scout-file-row" title={match.dvwPath}>
                <span className="field-label">{t('スカウト')}</span>
                <span className="scout-file-name">{match.dvwPath.split(/[\\/]/).pop()}</span>
                <ReplaceScoutButton busy={!!progress} onClick={() => void relocate(match.id, 'dvw', true)} />
              </div>
            )}
            {!courtFixOn && match?.warnings.map(w => <p key={w} className="warning">{w}</p>)}
            {courtFixOn && (
              <>
                <FilterPanel quick filter={filter} onChange={setFilter} people={people} details={details} targetCode={settings?.ourTeamCodes[0] ?? ''} extract={extract} onExtract={setExtract} through={listThrough} onThrough={setListThrough}
                  range={listRange} skillSec={soleSec} onRange={null} shown={resultRefs.length} total={scopeRefs.length} teamFilterLimited={teamFilterLimited} dirUnknown={dirUnknown} analysisResult={!!pin} onAddAll={openResultDialog} saved={[]} onSaved={() => {}} />
                <div className="filter-folded"><button className="small" onClick={() => setFilterModal(true)}>{t('フィルター')}…</button><span className="muted small">{listRefs.filter(x => !x.play.deleted).length} / {scopeRefs.length}</span>
                  <span className="spacer" />
                  <button className="small" disabled={!resultRefs.length || (!pin && resultRefs.length === scopeRefs.length)} title={!pin && resultRefs.length === scopeRefs.length ? t('条件で絞り込んでから追加してください') : undefined} onClick={openResultDialog}>{t('結果をマーカーに追加')}…</button></div>
              </>
            )}
            {pin && <div className="pin-note"><span title={pin.label}>{t('分析の数字: {0}', pin.label)}</span><span className="spacer" /><button className="small" onClick={() => { setPinned(null); if (!pin.pin) setFilter({ ...EMPTY_FILTER }) }}>{t('絞り込みを解除')}</button></div>}
            {(() => { const panel = (<FilterPanel
              filter={filter} onChange={setFilter} people={people} details={details} targetCode={settings?.ourTeamCodes[0] ?? ''} extract={extract} onExtract={setExtract} through={listThrough} onThrough={setListThrough}
              range={listRange} skillSec={soleSec} onRange={reel ? d => updateReel({ ...reel, rangeDefaults: d, updatedAt: new Date().toISOString() }) : settings ? d => void saveSettings({ ...settings, range: d }) : null}
              shown={resultRefs.length} total={scopeRefs.length} teamFilterLimited={teamFilterLimited} dirUnknown={dirUnknown}
              analysisResult={!!pin} onAddAll={openResultDialog}
              saved={settings?.filters ?? []} onSaved={filters => { if (settings) void saveSettings({ ...settings, filters }, false) }}
            />)
              return courtFixOn
                ? (filterModal && <div className="modal-backdrop" onClick={() => setFilterModal(false)}><div className="modal filter-modal" role="dialog" aria-label={t('フィルター')} onClick={e => e.stopPropagation()}>{panel}<div className="modal-actions"><span className="spacer" /><button className="primary" onClick={() => setFilterModal(false)}>{t('閉じる')}</button></div></div></div>)
                : panel })()}
            {Object.keys(dvws).length
              ? <>
                <PlayList refs={displayRefs} matches={matches} showMatch={matchIds.length !== 1 && (project?.matches.length ?? 0) > 1}
                  currentMatchId={matchId} selected={selected} onJump={jump} reelGroups={reelGroups} usedIn={usedIn} onMark={markPlay} onEditCode={r => (r.play.deleted ? restorePlay(r) : setCodeEditing({ ref: r, mode: 'edit' }))}
                  editor={quickCode ? { matchId: quickCode.matchId, playId: quickCode.play.id, node: (
                    <QuickCodeInput busy={scoutBusy} key={`${quickCode.matchId}:${quickCode.play.id}:${quickCode.play.code}`} code={quickCode.play.code}
                      onSave={(to, dir) => { quickNext.current = planQuickAdvance(listRefs, quickCode, dir); saveCode(quickCode, to, 'edit') }}
                      onMove={dir => quickMove(quickCode, dir)} onClose={() => { setQuickCode(null); focusPane.current = 'list' }} />
                  ) } : undefined} />
              </>
              : <p className="muted pad">{t('読み込み中…')}</p>}
          {!focusEdit && courtFixPanel()}
          {/* Fixed at the foot of the column, so the switch stays where it is whether the court is open or not. */}
          {subCourtSwitch()}
          </aside>
          <section className="stage">
            {match && (
              <VideoPane key={match.id} match={match} range={{ now: playingNow, onStart: r => playThrough(r, 0), can: { scene: order.length > 0 || !!reel?.slides?.length, video: videoCanPlay } }} onLook={look => setLook(match.id, look)} editMode={{ on: focusEdit, onToggle: () => setFocusEdit(f => !f), tools: focusEdit && (
                <PaletteButton disabled={!cardEditCard && !(active && activeInfo?.range)} selection={paletteSelection} onUse={putPaletteItem}
                  clipIn={cardEditCard ? null : activeInfo?.range?.in ?? null} />
              ) }} zoom={paneZoom}
                screen={cardEditCard || !zoomLayout ? undefined : size => {
                  // On the screen, not on the picture: they stay put while it zooms, over everything on the picture (as the export has them).
                  const here = active && activeInfo?.range && active.matchId === match.id ? { key: active.matchId, ...activeInfo.range } : null
                  return <>{scoreLayer(size, here)}{fadeLayer(here)}</>
                }}
                overlay={size => {
                stageBox.current = size
                const here = active && activeInfo?.range && active.matchId === match.id ? { key: active.matchId, ...activeInfo.range } : null
                if (cardEditCard) {
                  return (
                    <>
                      <CardEditor key={lineKey} heatOpacity={gridStyle.heatOpacity} size={size} card={cardEditStats ? { ...cardEditCard, stats: cardEditStats } : cardEditCard} settings={overlay} onChange={setOverlay} onOwn={setCardLayout} active={cardTool === 'title'} />
                      <AnnotationLayer onMade={() => setAnnTool('select')}
                        size={size} annotations={cardEditCard.annotations ?? []} clip={{ key: 'card', in: 0, out: 1e9 }} always images={cardImages}
                        editable={cardTool === 'objects'} tool={annTool} style={annStyle}
                        selectedId={selectedAnn} extraIds={extraSel} onToggleExtra={toggleExtra} editPoints={editPoints} cropping={cropping} onSelect={selectAnn}
                        {...(slideView ? { dolls: slideView, floor: courtCorners(slideView), onChange: courtSlideChange } : { onChange: setCardAnns })}
                      />
                    </>
                  )
                }
                // 自動表示's reception areas: for the clip on screen (while 通し plays, the one playing), else the play shown in the list.
                const receptionPlay = courtClip?.matchId === match.id ? dvws[match.id]?.plays[courtClip.playId] : courtPlay
                const reception = overlay.reception.enabled && match.court && receptionPlay && !courtFitting
                  ? autoReception(receptionAreas(), receptionOpacity(), match.court, dvws[match.id]?.plays ?? [], receptionPlay) : []
                const court = match.court && (
                  <CourtLayer key={`court-${lineKey}`} size={size} fit={match.court} style={courtStyle} zones={courtZones} flight={courtFlight} fitting={courtFitting}
                    setSpan={courtPlay?.skill === 'A' && courtClip?.matchId === match.id && courtClip.playId === courtPlay.id ? courtClip.setSpan : null}
                    onCorners={corners => match.court && setCourt(match.id, { ...match.court, corners })}
                    onPoint={!courtFitting && !seqPlaying && annTool === 'select' && stagePanel !== 'objects' ? courtClick : undefined} />
                )
                return (
                  <>
                    {/* Every layer here has a key of its own: two siblings sharing one (the court and the scoreboard both had
                        lineKey) leave old court layers on screen once layers before them come and go. */}
                    {ballNow && match.court && <StrobeLayer key="ball" size={size} matchId={match.id} corners={match.court.corners} shot={ballNow} aspect={{ W: match.width || 1280, H: match.height || 720 }} />}
                    {reception.length > 0 && <ReceptionLayer key="reception" size={size} shapes={reception} />}
                    {!courtFitting && court}
                    {internal && !courtFitting && !clickFixing && match.court && dvws[match.id] && (
                      <ReceptionSpotsMarks key={`spots-${match.id}`} size={size} match={match} dvw={dvws[match.id]} roles={settings?.roles} />
                    )}
                    {internal && !courtFitting && !clickFixing && match.court && dvws[match.id] && (
                      <BlockSpotsMarks key={`blocks-${match.id}`} size={size} match={match} dvw={dvws[match.id]} roles={settings?.roles} />
                    )}
                    {!zoomLayout && scoreLayer(size, here)}
                    {here && active && (
                      <AnnotationLayer onMade={() => setAnnTool('select')}
                        size={size} annotations={headlineShown(size)} scopeOf={activeScopeOf} clip={here} floor={match.court?.corners ?? null}
                        editable={!seqPlaying} tool={annTool} style={annStyle}
                        selectedId={selectedAnn} extraIds={extraSel} onToggleExtra={toggleExtra} editPoints={editPoints} cropping={cropping} onSelect={id => { selectAnn(id); if (id) showObjects() }} onChange={list => setAnns(restoreHeadline(list, activeAnns, headlineShown(size)))}
                      />
                    )}
                    {!zoomLayout && fadeLayer(here)}
                    {courtFitting && court}
                    {clickFixing && match.court && selectedPlay && (
                      <ClickFixLayer size={size} fit={match.court} near={nearSide(match.court, selectedPlay) === selectedPlay.side} cells={selectedPlay.cells}
                        heights={clickHeights(selectedPlay.code)} onCancel={() => setClickFixing(false)}
                        onMove={dir => { const r = results.find(x => x.matchId === match.id && x.play.id === selectedPlay.id); if (r) quickMove(r, dir, true) }}
                        onDone={(start, end) => {
                          const r = results.find(x => x.matchId === match.id && x.play.id === selectedPlay.id)
                          if (!r) return
                          saveCode(r, selectedPlay.code, 'edit', { start, end })
                          // The code's zones checked against the new points: one click to match them.
                          const zoned = codeWithClickZones(selectedPlay.code, start, end)
                          if (zoned) setActionNotice({ text: t('点の位置のゾーン（{0}）とコードのゾーン（{1}）が違います', zonePair(zoned), zonePair(selectedPlay.code)),
                            action: { label: t('ゾーンも合わせる'), run: () => { quickNext.current = null; const now = latest.current.results.find(x => x.matchId === r.matchId && x.play.line === r.play.line && !x.play.inserted) ?? r; saveCode(now, zoned, 'edit') } } })
                        }} />
                    )}
                    {shotPick && (
                      <ShotPick x={shotPick.at.x * size.w} y={shotPick.at.y * size.h} size={size} rows={shotPick.rows} zone={shotPick.zone}
                        onPick={goToShot} onZone={zoneList} onClose={() => setShotPick(null)} />
                    )}
                  </>
                )
              }} />
            )}
            {cardEditCard && editingSlide?.board && (
              <BoardEditBar slide={editingSlide} onDone={closeCard}
                onChange={s => cardEdit?.sceneId && updateScene(cardEdit.sceneId, r => setSlide(r, s))}
                {...(canMake(editingSlide.board.config.skill, internal) ? { onBoard: () => setBoardEdit(editingSlide) } : {})} wholeVideo={videoHasMore(editingSlide)} onSave={as => void saveCards(as, editingSlide)} />
            )}
            {cardEditCard && editingSlide && !editingSlide.board && (
              <SlideEditBar slide={editingSlide} onDone={closeCard}
                target={slideTarget} onMark={(mark, on) => markSlide(editingSlide, mark, on)}
                onChange={s => cardEdit?.sceneId && updateScene(cardEdit.sceneId, r => setSlide(r, s))}
                onReload={editingSource ? () => void reloadSlideFiles([editingSource.path]) : null}
                wholeVideo={videoHasMore(editingSlide)} onSave={as => void saveCards(as, editingSlide)} />
            )}
            {cardEditCard && !editingSlide && (
              <CardEditBar card={cardEditCard} settings={overlay} onChange={setOverlay} onOwn={setCardLayout} counts={cardCounts} onDone={closeCard}
                tool={cardTool} onTool={setCardTool} shown={cardShown} onShown={setCardShown}
                title={cardTitleNow.title} nameTitle={cardTitleNow.name} onTitle={setCardTitle} inserts={cardInserts}
                hiddenCount={cardHiddenIds.length} onShowHidden={() => hideOnCard(cardHiddenIds, false)} onReflect={reflectCard}
                stats={cardStatsNow} counted={cardCounted} onStats={setCardStats} />
            )}
            {cardEditCard && cardTool === 'objects' && (
              <div className="filter-row">
                <button className="link" aria-expanded={cardToolsOpen} onClick={() => setCardToolsOpen(o => !o)}><Chevron open={cardToolsOpen} />{t('図形')}</button>
              </div>
            )}
            {/* The work area takes only the room the video leaves, and scrolls: a tall panel never shrinks the video. */}
            <div className="stage-work">
            {cardEditCard && cardTool === 'objects' && (
              <div className="stage-panel" hidden={!cardToolsOpen}>
              <AnnotationTools
                tool={annTool} onTool={setAnnTool} style={annStyle} onStyle={setAnnStyle} cardMode
                annotations={cardEditCard.annotations ?? []} scopeOf={() => 'clip'} onScope={() => {}} canVideo={false} selectedId={selectedAnn}
                {...(editingTitleCard && !cardEditCard.video ? { cardScope: { of: cardScopeOf, set: setCardScope, both: (id: string) => shareOnBothKinds(id), hide: (id: string) => { hideOnCard([id], true); setSelectedAnn(null) },
                  kindName: cardEditCard.marker === null ? t('シーンの') : t('マーカーの') } } : {})}
                editPoints={editPoints} onEditPoints={setEditPoints} cropping={cropping} onCropping={setCropping} extraIds={extraSel}
                onSelect={selectAnn} onInsertImage={() => void insertImage()} clip={{ in: 0, out: 0 }} disabled={false}
                {...(slideView ? { onChange: courtSlideChange, court: courtCorners(slideView), frame: stageBox.current, dolls: { stage: slideView, redo: (a: Annotation, c: { pose?: DollPose; face?: number }) => redoll(a, slideView, c) } } : { onChange: setCardAnns })}
              />
              </div>
            )}
            </div>
            {!cardEdit && match && (
              <StageTabs panel={shownPanel} onPanel={setStagePanel} clip={clipOpen} play={!!selectedPlay} fitting={courtFitting}>
                {active && activeInfo?.range && active.matchId === matchId && (stagePanel === 'edit' || stagePanel === 'objects') && (
                  <HeadlineBar annotations={activeAnns} onChange={setAnns} style={annStyle} headline={settings?.headline} disabled={seqPlaying} clipIn={activeInfo.range.in} compact
                    onFormat={id => { setAnnTool('select'); setSelectedAnn(id); showObjects() }} />
                )}
              </StageTabs>
            )}
            <div className="stage-work">
            {/* データ修正: the selected play's own data first (its time, its coordinates), then the match's time offset. */}
            {!cardEdit && match && selectedPlay && shownPanel === 'data' && (
              <div className="stage-panel data-panel">
                <p className="stage-sec-head">{t('このプレー')}</p>
                <ServeMarkBar timing={internal && dataServe && match.court ? { matchId: match.id, fp: selectedPlay.fingerprint } : undefined}
                  serve={!!dataServe} durationSec={match.durationSec ?? 0} keyTime={selectedPlay.time + match.offsetSec} mark={dataServe ? dataServe.mark : serveMarkOf(match, selectedPlay)} measured={dataServe?.measured ?? null}
                  onMark={patch => setServeMark(match.id, selectedPlay.fingerprint, patch)} />
                {selectedPlay.line !== undefined && (
                  <div className="serve-mark click-fix-bar">
                    <span className="field-label">{t('座標')}</span>
                    {match.court
                      ? <button className={clickFixing ? 'on' : ''} onClick={() => { if (!clickFixing) { setListRun(false); setFollowPlay(null); playback.pause() } setClickFixing(!clickFixing) }}
                          title={t('動画のコートの上で、このプレーの始まりから終わりへドラッグして座標を直します')}>{clickFixing ? t('やめる') : <><UiIcon name="target" />{t('コートで座標を直す')}</>}</button>
                      : <span className="muted small">{t('コートのグリッドを合わせると、動画の上で直せます')}</span>}
                    <button className={`small${courtFix ? ' on' : ''}`} onClick={() => { if (!courtFix) { setClickFixing(false); setSubMode('normal') } setCourtFix(!courtFix) }}
                      title={t('上から見たコートに線を引いて、Enter で次のプレーへ。座標だけを続けて直せます')}>{courtFix ? t('サブコートを閉じる') : t('サブコートで続けて直す')}</button>
                    <button className="small" onClick={() => editPlay(match.id, selectedPlay)}>{t('コート図で直す…')}</button>
                  </div>
                )}
                <p className="stage-sec-head">{t('この試合のすべてのプレー')}</p>
                <OffsetBar key={match.id} play={selectedPlay} offsetSec={match.offsetSec} onOffset={sec => setOffset(match.id, sec)} skillShift={match.skillShift} baseShift={shift} onSkillShift={own => setMatchShift(match.id, own)} />
                {dvws[match.id] && <>
                  <p className="stage-sec-head">{t('入力の確認')}</p>
                  <ScoutCheckPanel key={`check:${match.id}`} match={match} dvw={dvws[match.id]} selectedId={selectedPlay.id}
                    onPick={play => jump({ matchId: match.id, play })} onEdit={play => { jump({ matchId: match.id, play }); editPlay(match.id, play) }} />
                </>}
              </div>
            )}
            {focusEdit && courtFixPanel()}
            {!cardEdit && match && (
              <div className="stage-panel view-panel" hidden={stagePanel !== 'view' && !courtFitting}>
              <div className="view-switch">
                <div className="segmented" role="group" aria-label={t('表示')}>
                  <button className={viewCourt || courtFitting ? 'on' : ''} aria-pressed={viewCourt || courtFitting} onClick={() => setViewCourt(true)}>{t('コート・演出')}</button>
                  <button className={!viewCourt && !courtFitting ? 'on' : ''} aria-pressed={!viewCourt && !courtFitting} disabled={courtFitting} onClick={() => setViewCourt(false)}>{t('スコア・テロップ')}</button>
                </div>
                {match.court && (viewCourt || courtFitting) && <GridQuick style={gridStyle} onStyle={setGridStyle} />}
              </div>
              <div className="view-section" hidden={!viewCourt && !courtFitting}>
                <CourtBar playSkill={selectedPlay?.skill ?? null} setterCalls={setterCalls} match={match} fitting={courtFitting} onFitting={on => {
                    if (!on) { endFitting(match.id); return }
                    if (courtGuidesRef.current[match.id]?.status === 'missing') setGuide(match.id, { status: 'fit' })
                    setCourtFitting(true)
                  }}
                  style={pinClip?.overlayOverride?.court ? clipCourtStyle(sharedCourt, selectedPlay?.skill, pinClip.overlayOverride.court) : sharedCourt}
                  onStyle={next => {
                    const pin = pinClip?.overlayOverride?.court, r = latest.current.reel
                    if (pinClip && pin) {
                      // Pinned: what the clip has of its own goes to the clip, the rest (the grid, its colour...) to the tab.
                      const split = splitClipStyle(next, sharedCourt, selectedPlay?.skill)
                      setGridStyle(pinMarker !== null && pinMarkerCourt ? splitClipStyle(split.tab, gridStyle, null).tab : split.tab)
                      if (r) updateReel(setClipCourt(r, pinClip.id, split.pin))
                      return
                    }
                    if (pinMarker === null || !pinMarkerCourt) { setGridStyle(next); return }
                    const split = splitMarkerStyle(next, gridStyle)
                    setGridStyle(split.tab)
                    if (r && JSON.stringify(split.pin) !== JSON.stringify(pinMarkerStyle(sharedCourt))) updateReel(setMarkerCourt(r, pinMarker, split.pin))
                  }}
                  pin={pinClip ? { on: !!pinClip.overlayOverride?.court, onChange: on => {
                    const r = latest.current.reel
                    if (r) updateReel(setClipCourt(r, pinClip.id, on ? pinClipStyle(sharedCourt, selectedPlay?.skill) : undefined))
                  } } : undefined}
                  markerPin={pinMarker !== null ? { on: !!pinMarkerCourt, onChange: on => {
                    const r = latest.current.reel
                    if (r) updateReel(setMarkerCourt(r, pinMarker, on ? pinMarkerStyle(gridStyle) : undefined))
                  } } : undefined}
                  onFit={fit => setCourt(match.id, fit)} onAuto={() => autoFit(match.id)} onAskNear={() => askNear(match.id)} />
                <div className="view-preview-only">
                  {internal && match.court && dvws[match.id] && <ReceptionMarkSettings key={match.id} matchId={match.id} />}
                  {internal && match.court && dvws[match.id] && <BlockMarkSettings />}
                </div>
              </div>
              <div className="view-section" hidden={viewCourt || courtFitting}>
                <p className="stage-sec-head" title={video ? t('この動画の設定です') : t('左の一覧のプレーを見るときの設定です（プロジェクトに保存。新しく作る動画もこの設定から始まります）')}>
                  {video ? t('動画全体') : t('一覧のプレーと新しい動画')}</p>
                <div className="ann-row clip-overlay">
                  <ListOverlayChecks overlay={overlay} onOverlay={setOverlay} /><ServeSpeedCheck overlay={overlay} onOverlay={setOverlay} /><LineupCheck overlay={overlay} onOverlay={setOverlay} /><WinProbCheck overlay={overlay} onOverlay={setOverlay} /><ReceptionCheck overlay={overlay} onOverlay={setOverlay} />
                  <span className="spacer" />
                  {video && <TitleCardGear overlay={overlay} onOverlay={setOverlay} />}
                </div>
                {clipOverlayRow()}
              </div>
              </div>
            )}
            {!cardEdit && active && activeInfo?.range && activeInfo.def && activeInfo.ref && active.matchId === matchId && (
              <div className="stage-panel" hidden={stagePanel !== 'edit'}>
              <TrimBar
                label={`${activeInfo.matchLabel}  #${activeInfo.ref.play.jersey} ${activeInfo.ref.name}`}
                keyTime={activeInfo.ref.play.time + (matches[active.matchId]?.offsetSec ?? 0)}
                range={activeInfo.range} def={activeInfo.def} durationSec={matches[active.matchId]?.durationSec ?? 0}
                overrides={{ in: active.inSec !== null, out: active.outSec !== null }}
                overlapLabels={(overlaps.get(active.id) ?? []).map(id => {
                  const oi = reel!.clips[id] ? clipInfo(reel!.clips[id]) : null
                  return oi?.ref ? `#${oi.ref.play.jersey} ${oi.ref.name} ${oi.ref.play.skill}` : id
                })}
                onTrim={trim} loop={loopOn} onLoop={setLoopOn} onFrameSlide={() => void frameAfterClip()}
                speed={activeServe ? { value: active.speedKmh ?? null, usual: serveSpeed(activeInfo.ref.play), measured: activeServe.measured } : null}
                onSpeed={kmh => { const r = latest.current.reel; if (r) updateReel(setServeSpeed(r, active.id, kmh)) }}
                touchTime={activeServe?.mark?.touch ?? null}
                onTouchTime={sec => setServeMark(active.matchId, activeInfo.ref!.play.fingerprint, { touch: sec })}
                skillTime={playTimes(serveMarkOf(matches[active.matchId], activeInfo.ref.play), active).skillSec ?? null}
                onSkillTime={sec => {
                  const r = latest.current.reel
                  // A play's time belongs to the play: every clip of it, and the list, use it.
                  setServeMark(active.matchId, activeInfo.ref!.play.fingerprint, { hit: sec })
                  if (r && active.skillSec !== undefined) updateReel(setSkillTime(r, active.id, null))
                }}
                timing={active.timing} onTiming={tm => { const r = latest.current.reel; if (r) updateReel(setTiming(r, active.id, tm)) }}
                objects={timelineObjects}
                selectedObjectId={selectedAnn} onSelectObject={id => { if (id === SETS_SPAN_ID) return; setAnnTool('select'); setSelectedAnn(id) }}
                setsSpan={setsSpan}
                onObjectSpan={(id, edge, t) => {
                  if (id !== SETS_SPAN_ID) { setObjectSpan(id, { [edge]: t }); return }
                  const r = latest.current.reel
                  if (!r) return
                  const next = setSetSpan(r, active.id, { [edge]: t })
                  latest.current.reel = next // two ends cleared one after the other build on each other
                  updateReel(next)
                }}
              />
              {(narrationOn || soundOn) && <NarrationBar narrationOn={narrationOn} soundOn={soundOn} clipId={active.id} narration={active.narration} range={activeInfo.range} sound={active.sound}
                onChange={n => { const r = latest.current.reel; if (r) updateReel(setNarration(r, active.id, n)) }} onRecording={setNarrRec}
                onSound={s => { const r = latest.current.reel; if (r) updateReel(setSound(r, active.id, s)) }} />}
              </div>
            )}
            {!cardEdit && active && activeInfo?.range && active.matchId === matchId && (
              <div className="stage-panel" hidden={stagePanel !== 'objects'}>
              <AnnotationTools
                tool={annTool} onTool={setAnnTool} style={annStyle} onStyle={setAnnStyle}
                annotations={activeAnns} scopeOf={activeScopeOf} onScope={setAnnScope} canVideo={!!video} marker={activeMarker} selectedId={selectedAnn} editPoints={editPoints} onEditPoints={setEditPoints} cropping={cropping} onCropping={setCropping} extraIds={extraSel}
                onSelect={selectAnn} onChange={setAnns} onInsertImage={() => void insertImage()} clip={activeInfo.range} disabled={seqPlaying}
                court={matches[active.matchId]?.court?.corners ?? null} frame={stageBox.current}
              />
              <ObjectTimeline range={activeInfo.range} objects={timelineObjects} selectedId={selectedAnn} disabled={seqPlaying}
                onSelect={id => { setAnnTool('select'); setSelectedAnn(id) }} onSpan={setObjectSpan} />
              </div>
            )}
            </div>
          </section>
          <div className="right-col" onPointerDownCapture={() => { focusPane.current = 'scene' }}>
            {rightFolded && <RightStrip tab={rightTab} badge={exportBadge} onOpen={tab => { setRightTab(tab); setRightFolded(false) }} />}
            {(['head', 'list'] as const).map(part => {
              const panel = <VideoPanel key={part} part={part}
              videos={videos} video={video} scenes={reels} sceneStats={sceneStats} currentSceneId={reelId}
              onSelectVideo={id => { closeCard(); selectVideo(id) }} onNewVideo={() => { closeCard(); createVideo() }} onDeleteVideo={deleteVideoUndoable} onRemake={id => void remakePresetVideo(id)} onChange={updateVideo}
              onSelectScene={id => { closeCard(); setReelId(id); setActiveClipId(null); setRightTab('scene') }} onNewScene={() => { closeCard(); makeScene(); setRightTab('scene') }}
              onNewSlide={() => { closeCard(); const r = makeSlideScene(); setRightTab('scene'); editCard(r.id, null, r.slides![0].id) }} slideThumbs={slideThumbs}
              onEditCard={id => editCard(id, null)} onEditVideoCard={() => editCard(null, null)}
              videoCardOn={!!overlay.titleCard.videoCard} onVideoCard={on => setOverlay({ ...overlay, titleCard: { ...overlay.titleCard, videoCard: on } })}
              sceneCardOn={s => s.sceneCard ?? overlay.titleCard.sceneCards}
              onSceneCard={(s, on) => updateReel({ ...s, sceneCard: on, updatedAt: new Date().toISOString() })}
              onRenameScene={(id, name) => { const r = latest.current.reels.find(x => x.id === id); if (r && r.name !== name) updateReel({ ...r, name, updatedAt: new Date().toISOString() }) }}
              onOpenOverlay={() => setOverlayOpen(true)}
                        />
              return part === 'head' ? panel : (
                <Fragment key={part}>
                  <RightTabs tab={rightTab} onTab={setRightTab} badge={exportBadge} onFold={() => setRightFolded(true)} />
                  <div className="right-pane" hidden={rightTab !== 'video'}>{panel}</div>
                </Fragment>
              )
            })}
            <div className="right-pane" hidden={rightTab !== 'scene'}>
            <ReelPanel
              reels={reels} reel={reel} onSelectReel={id => { closeCard(); setReelId(id); setActiveClipId(null) }}
              onRepresentative={(m, serve) => setPicking({ mode: m, marker: m, serve })} onNewReel={() => { closeCard(); makeScene() }} onDeleteReel={deleteSceneUndoable} onChange={updateReel}
              info={clipInfo} missing={missing} offTarget={offTarget} activeClipId={activeClipId} playingClipId={playingClipId}
              onActivate={activateClip}
              orderCount={order.length} orderSec={orderSec} overlaps={overlaps} usedIn={reel ? videos.filter(v => v.sceneIds.includes(reel.id)).length : 0}
              videoSceneIds={video?.sceneIds ?? null} videos={videos} onAddToVideo={id => { if (video) updateVideo(addScene(video, id)) }}
              markerCardDefault={overlay.titleCard.enabled} onEditCard={m => reel && editCard(reel.id, m)}
              onSlide={(spot, how) => void putSlide(spot, how)} onEditSlide={id => reel && editCard(reel.id, null, id)}
              editingSlideId={cardEdit?.slideId ?? null} canFrame={!!match}
              onClipToScene={clipToScene} onSlideToScene={slideToScene} onExportClip={(id, g) => { if (reel) void exportClip(reel.id, id, g) }}
            />
            <PalettePanel disabled={!cardEditCard && !(active && activeInfo?.range)} selection={paletteSelection} onUse={putPaletteItem}
              clipIn={cardEditCard ? null : activeInfo?.range?.in ?? null} />
            <PlayerPhotos dvw={!cardEditCard && active ? dvws[active.matchId] ?? null : null}
              focus={!cardEditCard && activeInfo?.ref ? { side: activeInfo.ref.play.side, jersey: activeInfo.ref.play.jersey } : null}
              disabled={!cardEditCard && !(active && activeInfo?.range)}
              onPick={async (pack, photo) => { await placeImage(() => api.usePackPhoto(pack, photo), true) }} />
            </div>
            <div className="right-pane" hidden={rightTab !== 'export'}>
            <ExportPanel targets={listThrough ? [...exportTargets, listRallyTarget()] : exportTargets} info={exportInfo} chapters={overlay.chapters.enabled} onChapters={on => setOverlay({ ...overlay, chapters: { enabled: on } })} quality={quality} onHeight={h => setOverlay({ ...overlay, output: { height: h } })} state={exportState} onExport={key => key === 'rally' ? exportListRally() : void exportTarget(key)}
              onCancel={cancelExport} onShowFile={p => void api.showInFolder(p)} onOpenOverlay={() => setOverlayOpen(true)} />
            </div>
          </div>
        </main>
      </>)}

      {overlayOpen && video && (
        <OverlayDialog settings={overlay} onChange={setOverlay} onDefault={setOverlayDefault} onTheme={th => { if (settings) void saveSettings({ ...settings, theme: th }) }}
          themeOwn={!!settings?.projectOnly?.includes('theme')} onThemeScope={(own, push) => setSharedScope('theme', own, push)} onClose={() => setOverlayOpen(false)}
          sample={overlaySample(overlayData(active ?? order[0] ?? (reel ? Object.values(reel.clips)[0] : null) ?? null), reel)} />
      )}
      {codeEditing && dvws[codeEditing.ref.matchId] && (
        <CodeEditDialog key={`${codeEditing.mode}:${codeEditing.ref.matchId}:${codeEditing.ref.play.id}`} play={codeEditing.ref.play} matchName={matches[codeEditing.ref.matchId]?.name ?? ''}
          court={matches[codeEditing.ref.matchId]?.court}
          teamCodes={dvws[codeEditing.ref.matchId].allHome ? undefined : { '*': dvws[codeEditing.ref.matchId].teams[0].code, a: dvws[codeEditing.ref.matchId].teams[1].code }}
          players={Object.values(dvws[codeEditing.ref.matchId].players).sort((a, b) => a.jersey - b.jersey)}
          mode={codeEditing.mode} insertTime={codeEditing.time}
          playhead={() => playback.current.time - (matches[codeEditing.ref.matchId]?.offsetSec ?? 0)}
          frameSec={1 / (matches[codeEditing.ref.matchId]?.fps || 30)}
          onSeek={sec => playback.seek(sec + (matches[codeEditing.ref.matchId]?.offsetSec ?? 0))}
          clicksEdited={!!matches[codeEditing.ref.matchId]?.codeEdits?.some(e => e.line === codeEditing.ref.play.line && (e.start !== undefined || e.end !== undefined))}
          onSave={(to, extra) => saveCode(codeEditing.ref, to, codeEditing.mode, extra)}
          onDelete={() => deletePlay(codeEditing.ref)}
          onInsertAfter={() => { const at = codeEditing.ref.play.time, now = playback.current.time - (matches[codeEditing.ref.matchId]?.offsetSec ?? 0)
            setCodeEditing({ ref: codeEditing.ref, mode: 'insert', time: now > at && now < at + 20 ? now : at + 1 }) }}
          onList={() => { setScoutEditsOf(codeEditing.ref.matchId); setCodeEditing(null) }}
          onClose={() => setCodeEditing(null)} />
      )}
      {scoutEditsOf && matches[scoutEditsOf] && (
        <ScoutEditsDialog match={matches[scoutEditsOf]} dvw={dvws[scoutEditsOf]} busy={scoutBusy}
          onUndoEdit={(line, from) => void scoutChange(scoutEditsOf, () => api.setCodeEdit(scoutEditsOf, line, from, { to: from, start: null, end: null }))}
          onUndoInsert={id => { const ins = insertOf(scoutEditsOf, id); if (ins) void scoutChange(scoutEditsOf, () => api.setInsert(scoutEditsOf, { ...ins, code: '' })) }}
          onClearAll={() => void scoutChange(scoutEditsOf, () => api.clearScoutEdits(scoutEditsOf))}
          onExport={f => void exportScout(scoutEditsOf, f)} onClose={() => setScoutEditsOf(null)} />
      )}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {rallyCutOpen && project && <RallyCutDialog matches={project.matches} matchId={matchId} reels={reels} boards={boardsFor} onMoveClips={moveClipsToRallyCut} onMade={addRallyCutMatch} onClose={() => setRallyCutOpen(false)} />}
      {rallyCutLib && library && !project && <RallyCutDialog where="library" matches={library.matches.filter(m => m.id === rallyCutLib)} matchId={rallyCutLib} reels={[]} boards={boardsFor}
        onMoveClips={noClips} onMade={refreshLibrary} onClose={() => setRallyCutLib(null)} />}
      {presetOpen && <PresetDialog serveStep={(rows, back) =>
        <ServeRoster rows={rows} dvws={dvws} matches={matches} target={settings?.ourTeamCodes[0] ?? ''} role={presetLook.roleOf} close={back}
          make={(name, scenes) => { addMadeVideo(name, scenes, {}); setPresetOpen(false) }} />}
        attackStep={(rows, back) =>
        <AttackRoster rows={rows} matches={matches}
          target={settings?.ourTeamCodes[0] ?? ''} role={presetLook.roleOf} close={back}
          make={(name, scenes) => { addMadeVideo(name, scenes, {}); setPresetOpen(false) }} />}
        results={results} scope={scopeRefs} targetCode={settings?.ourTeamCodes[0] ?? ''} look={presetLook} roles={settings?.roles ?? {}} rosterRoleOf={r => dvws[r.matchId]?.players[`${r.play.side}${r.play.jersey}`]?.role} onRoles={r => { if (settings) void saveSettings({ ...settings, roles: r }, false) }} onMake={makePresetVideo} onClose={() => setPresetOpen(false)} />}
      {insightOpen && <InsightDialog scope={scopeRefs} targetCode={settings?.ourTeamCodes[0] ?? ''} look={presetLook} league={league.league} leagueStatus={league.status} onMake={makeInsightVideo} onClose={() => setInsightOpen(false)} />}
      {scan && <ScanDialog result={scan} onImport={p => void importPairs(p)} onClose={() => setScan(null)} />}
      {picker && library && (
        <MatchPicker mode={picker} missing={library.missing} matches={picker === 'create' && fromSearch ? fromSearch : library.matches} onClose={() => setPicker(null)} onDone={r => void pickerDone(r)} sceneClips={picker === 'edit' ? sceneClips : undefined}
          initial={picker === 'create'
            ? fromSearch ? { name: '', codes: [], selected: distinctMatches(fromSearch, library.missing).map(m => m.id) }
              : { name: '', codes: (internal ? ['HTH'] : []).filter(c => library.matches.some(m => m.teams.some(t => t.code.toUpperCase() === c))), selected: [] }
            : { name: project?.name ?? '', codes: project?.settings.ourTeamCodes ?? [], selected: project?.matchIds ?? [] }} />
      )}
      {reportOpen && project && (
        <MatchReportDialog totals={analysisMatches} matches={project.matches.filter(m => dvws[m.id])} dvws={dvws} initial={match?.id ?? null} ourCodes={settings?.ourTeamCodes ?? []} onClose={() => setReportOpen(false)}
          onPick={p => { setMatchIds(p.m); if (!p.m.includes(matchId ?? '')) setMatchId(p.m[0] ?? null); setFilter({ ...EMPTY_FILTER, ...p.f }); setFocusEdit(false); setReportOpen(false) }} />
      )}
      {scoutOpen && project && (<ServeScoutDialog matches={analysisMatches} dvws={dvws} ourCodes={settings?.ourTeamCodes ?? []} roles={settings?.roles ?? {}} internal={internal} onRoles={r => { if (settings) void saveSettings({ ...settings, roles: r }, false) }} runs={settings?.rotationRuns ?? {}} onRuns={r => { if (settings) void saveSettings({ ...settings, rotationRuns: r }, false) }} codeTable={settings?.codeTable ?? ''} onCodeTable={id => { if (settings) void saveSettings({ ...settings, codeTable: id }, false) }} layouts={settings?.sheetLayouts ?? {}} onLayouts={l => { if (settings) void saveSettings({ ...settings, sheetLayouts: l }, false) }} codeCharts={settings?.attackCodeCharts ?? {}} onCodeCharts={c => { if (settings) void saveSettings({ ...settings, attackCodeCharts: c }, false) }} report={{ templates: settings?.reportTemplates ?? [], content: settings?.reportContent ?? {}, saved: settings?.reportSaved ?? [] }} onReport={async x => { const current = latest.current.settings; if (!current) throw new Error("Report project is no longer open"); await saveSettings({ ...current, reportTemplates: x.templates, reportContent: x.content, reportSaved: x.saved }, false) }} draw={brought} onClose={() => { setScoutOpen(false); setBrought(null) }} />)}
      {picking && project && <AttackDialog serve={picking.serve} initialMarker={picking.marker} mode={picking.mode} reel={reel} matches={matches} refs={refsByMatch} rows={resultRefs}
        target={settings?.ourTeamCodes[0] ?? ''} cut={() => ({ mode: extractRef.current, keySec: soleSecRef.current })} range={c => infoFor(c, reel).range} whenIn={whenIn} close={() => setPicking(null)}
        commit={fn => { withReel(fn); setRightTab('scene'); setPicking(null) }} />}
      {resultMarker !== null && project && (
        <div className="modal-backdrop" onClick={() => setResultMarker(null)}>
          <form className="modal result-dialog" role="dialog" aria-modal="true" aria-label={t('結果をマーカーに追加')}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setResultMarker(null) } }}
            onSubmit={e => { e.preventDefault(); addResultsToMarker(resultMarker) }}>
            <h2>{t('結果をマーカーに追加')}</h2>
            {pin && <div className="muted">{pin.label}</div>}
            <label>{t('マーカー')}{' '}
              <select autoFocus value={resultMarker} onChange={e => setResultMarker(Number(e.target.value) as Marker)}>
                {MARKERS.map(m => {
                  const name = reel?.markerNames[m]?.trim()
                  return <option key={m} value={m}>{name ? t('マーカー {0}「{1}」', m, name) : t('マーカー {0}', m)} · {t('{0} クリップ', reel?.groups[m].length ?? 0)}</option>
                })}
              </select>
            </label>
            <div className="modal-actions">
              {pin && <button type="button" disabled={!resultRefs.length} onClick={makeResultVideo}>{t('この結果から動画を作る')}</button>}
              <span className="spacer" />
              {resultRefs.some(r => r.play.skill === 'S') && <button type="button" onClick={() => { setPicking({ mode: 'search', marker: resultMarker, serve: true }); setResultMarker(null) }}>{t('サーブのピックアップ')}</button>}
              {resultRefs.some(r => r.play.skill === 'A') && <button type="button" onClick={() => { setPicking({ mode: 'search', marker: resultMarker, serve: false }); setResultMarker(null) }}>{t('アタックのピックアップ')}</button>}
              <button type="button" onClick={() => setResultMarker(null)}>{t('キャンセル')}</button>
              <button className="primary" disabled={!resultRefs.length}>{t('追加')}</button>
            </div>
          </form>
        </div>
      )}
      {analysisOpen && project && (
        <AnalysisDialog season={season ?? mainSeason(analysisMatches, seasons)} matches={analysisMatches} dvws={dvws} ourCodes={settings?.ourTeamCodes ?? []} roles={settings?.roles} onClose={() => setAnalysisOpen(false)}
          onPick={(p, label) => {
            const f = { ...EMPTY_FILTER, ...p.f }
            setMatchIds(p.m); if (!p.m.includes(matchId ?? '')) setMatchId(p.m[0] ?? null)
            setFilter(f); setPinned({ pin: p.pin, label, filter: f })
            setFocusEdit(false); setAnalysisOpen(false)
          }} />
      )}
      {rotationOpen && project && (
        <RotationDialog matches={analysisMatches} dvws={dvws} ourCodes={settings?.ourTeamCodes ?? []} onClose={() => setRotationOpen(false)}
          onPick={(p, label) => {
            const f = { ...EMPTY_FILTER, ...p.f }
            setMatchIds(p.m); if (!p.m.includes(matchId ?? '')) setMatchId(p.m[0] ?? null)
            setFilter(f); setPinned(p.pin ? { pin: p.pin, label, filter: f } : null)
            setFocusEdit(false); setRotationOpen(false)
          }} />
      )}
      {pptxPick && (
        <SlidePickDialog slides={pptxPick.slides} current={pptxPick.current} video={pptxPick.video} thumbs={slideThumbs} onSave={savePptx} onClose={() => setPptxPick(null)} />
      )}
      {(boardOpen || boardEdit) && (
        <BoardDialog chartStyle={k => markStyle(gridStyle, k).chart} dvws={boardDvws} results={results.map(r => r.play)} ourTeam={settings?.ourTeamCodes[0] ?? ''} scene={reel}
          {...(boardEdit?.board ? { initial: boardEdit.board.config } : {})}
          onCreate={c => void makeBoard(c)} onClose={() => { setBoardOpen(false); setBoardEdit(null) }}
          onImport={m => { setBoardOpen(false); setBoardEdit(null); if (reel) void putSlide(spotAt(groupRows(reel, m), m, 0), 'file') }} />
      )}
      {settingsOpen && (settings || !project) && (
        <SettingsDialog settings={settings ?? null} libraryPath={library?.path ?? null} {...(project ? {} : { onChooseLibrary: () => void chooseLibrary() })} shared={project?.shared ?? {}} teams={project ? projectTeams : libraryTeams} teamColors={teamColors} onTeamColors={setTeamColors} onSave={saveSettings} onClose={() => { setSettingsOpen(false); void window.api.narrationOn().then(on => { setNarrationEnabled(on); setNarrationOn(on) }); void window.api.originalSoundOn().then(on => { setSoundEnabled(on); setSoundOn(on) }); setSkillSecs(skillSec()); setShift(s => { const n = skillShift(); return JSON.stringify(n) === JSON.stringify(s) ? s : n }) }} onRoster={() => { if (project) void reparseAll() }}
          onLanguage={async l => { if (latest.current.exportState?.status === 'running' || latest.current.exportState?.status === 'preparing') throw new Error(t('書き出し中は言語を変更できません。')); if (!await flushAll()) return false; await api.setLanguage(l); location.reload(); return true }} />
      )}
      <AskHost />
      <ExportConfirmHost />
    </div>
  )
}
