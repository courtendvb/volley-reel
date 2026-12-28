// The library and projects (v3): what the home screen shows, opening and loading a project,
// importing matches, picking a project's matches, and saving its settings.
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { EMPTY_FILTER, type PlayFilter } from '../../../shared/filter'
import { relink, relinkCount, type Reel } from '../../../shared/reel'
import { samePath } from '../../../shared/rallyCut'
import { settingsChange } from '../../../shared/settingsUndo'
import type { ImportProgress, LibraryInfo, Match, MissingPart, ParsedDVW, ProjectInfo, ProjectSettings, RecentProject, ScanResult } from '../../../shared/types'
import { openingScene, type Video } from '../../../shared/video'
import { resetAssets } from '../assets'
import { playback } from '../playback'
import type { AppLatest } from './appState'
import type { Snapshot } from './useUndo'
import { t } from '../../../shared/i18n'
import { ask, askYes } from '../components/AskDialog'

const api = window.api
type Set<T> = Dispatch<SetStateAction<T>>

interface Host {
  latest: RefObject<AppLatest>
  project: ProjectInfo | null
  setProject: (p: ProjectInfo | null) => void
  setDvws: (d: Record<string, ParsedDVW>) => void
  setSceneMatches: (m: Match[]) => void // matches the scenes use that aren't the project's targets
  setMatchId: Set<string | null>
  setMatchIds: Set<string[]>
  setFilter: (f: PlayFilter) => void
  setSelected: (s: null) => void
  setActiveClipId: (id: string | null) => void
  setReels: (r: Reel[]) => void
  setReelId: Set<string | null>
  setVideos: (v: Video[]) => void
  setVideoId: Set<string | null>
  setError: (e: string | null) => void
  setNotice: (n: string) => void
  onUndoable: (text: string, undo: () => void) => void // a notice with 元に戻す (also Ctrl+Z while it shows)
  setProgress: (p: ImportProgress | null) => void
  markSaved: (objs: [string, object][]) => void
  clearHistory: () => void
  flushAll: () => Promise<boolean>
  record: (s: Snapshot, merge?: boolean) => void
  checkSlideFiles: (rs: Reel[]) => Promise<void>
}

export function useProjectFlow(h: Host) {
  const { latest, project, setProject, setDvws, setSceneMatches, setMatchId, setMatchIds, setFilter, setSelected, setActiveClipId, setReels, setReelId, setVideos, setVideoId, setError, setNotice, onUndoable, setProgress, markSaved, clearHistory, flushAll, record } = h
  const [library, setLibrary] = useState<LibraryInfo | null>(null)
  const [recent, setRecent] = useState<RecentProject[]>([])
  const [scan, setScan] = useState<ScanResult | null>(null)
  const [picker, setPicker] = useState<'create' | 'edit' | null>(null)
  const checkSlideFilesRef = useRef(h.checkSlideFiles)
  checkSlideFilesRef.current = h.checkSlideFiles

  useEffect(() => {
    void api.getLibrary().then(setLibrary)
    void api.recentProjects().then(setRecent)
    void api.getProject().then(async p => {
      if (p) await loadProject(p)
      else { const notes = await api.takeNotices(); if (notes.length) setNotice(notes.join(' / ')) }
    }).catch(e => setError((e as Error).message))
    return api.onImportProgress(setProgress)
  }, [])

  // Every match's DVW is parsed up front (a few ms each) so "all matches" search is instant.
  // Reels are re-linked to the fresh parse, in case a DVW was edited since they were saved.
  // Only the latest call applies its results, so overlapping loads can't overwrite newer state.
  // Resolves to what relink did and the fresh parses (null when another load took over or no project).
  const loadGen = useRef(0)
  const leaving = useRef(false)
  const scoutTimes = useRef<Record<string, number | null>>({}) // each loaded match's scout file, as last read
  const loadProject = useCallback(async (p: ProjectInfo | null): Promise<{ relinked: ReturnType<typeof relink>[]; parsed: Record<string, ParsedDVW> } | null> => {
    const gen = ++loadGen.current
    if (p?.path !== latest.current.projectPath) resetAssets() // another project's pictures go
    latest.current.projectPath = p?.path ?? null
    setProject(p)
    setMatchId(id => (p && id && p.matches.some(m => m.id === id) ? id : p?.matches[0]?.id ?? null))
    setMatchIds(ids => ids.filter(id => p?.matches.some(m => m.id === id)))
    if (!p) { scoutTimes.current = {}; setDvws({}); setSceneMatches([]); setReels([]); setReelId(null); setVideos([]); setVideoId(null); return null }
    const times = await api.scoutTimes(p.matches.map(m => m.id))
    const parsed: Record<string, ParsedDVW> = {}
    for (const m of p.matches) {
      try { parsed[m.id] = await api.parseMatch(m.id) } catch (e) { setError(`${m.name}: ${(e as Error).message}`) }
    }
    if (gen !== loadGen.current) return null
    const listed = await api.listReels()
    if (gen !== loadGen.current) return null
    // Matches the scenes' clips use but the project no longer searches (taken off its list): loaded
    // too, so those clips keep their plays. Only a match gone from the library stays missing.
    const used = [...new Set(listed.flatMap(r => [
      ...Object.values(r.clips).map(c => c.matchId),
      ...Object.values(r.attackSelections ?? {}).flatMap(s => s.pool.map(x => x.matchId))
    ]))].filter(id => !parsed[id])
    const lib = used.length ? await api.getLibrary() : null
    const extra = (lib?.matches ?? []).filter(m => used.includes(m.id))
    for (const m of extra) {
      try { parsed[m.id] = await api.parseMatch(m.id) } catch (e) { setError(`${m.name}: ${(e as Error).message}`) }
    }
    const extraTimes = extra.length ? await api.scoutTimes(extra.map(m => m.id)) : {}
    if (gen !== loadGen.current) return null
    // A file that could not be read (half written?) is tried again at the next check.
    scoutTimes.current = Object.fromEntries(Object.entries({ ...times, ...extraTimes }).map(([id, ms]) => [id, parsed[id] ? ms : -1]))
    setSceneMatches(extra.filter(m => parsed[m.id]))
    setDvws(parsed)
    const vids = await api.listVideos()
    if (gen !== loadGen.current) return null
    // Scenes whose clips were re-pointed to their plays (the DVW changed) count as unsaved, so the
    // new pointers are written; the rest are clean as loaded.
    const relinked = listed.map(r => relink(r, parsed))
    const loaded = relinked.map(x => x.reel)
    markSaved([
      ...relinked.filter(x => !x.changed).map(x => [`scene:${x.reel.id}`, x.reel] as [string, object]),
      ...vids.map(v => [`video:${v.id}`, v] as [string, object]),
    ])
    clearHistory()
    setReels(loaded)
    void checkSlideFilesRef.current(loaded)
    setVideos(vids)
    setVideoId(id => (id && vids.some(v => v.id === id) ? id : vids[0]?.id ?? null))
    const notes = await api.takeNotices()
    if (notes.length) setNotice(notes.join(' / '))
    // Nothing open yet: the scene is one of the open video's, not just the first by name.
    const shown = vids.find(v => v.id === latest.current.videoId) ?? vids[0] ?? null
    setReelId(id => (id && loaded.some(r => r.id === id) ? id : openingScene(shown, loaded)))
    return { relinked, parsed }
  }, [])

  // After a match's scout file changed: how the scenes' clips found their plays in it, and corrections
  // made in the app that no longer fit it.
  const relinkNote = (r: { relinked: ReturnType<typeof relink>[]; parsed: Record<string, ParsedDVW> }, id: string): string => {
    const n = relinkCount(r.relinked, id)
    const parts: string[] = []
    if (n.kept + n.moved) parts.push(t('シーンのクリップ: {0} 件はそのまま、{1} 件を直ったスカウトのプレーに付け直しました', n.kept, n.moved))
    if (n.missing) parts.push(t('{0} 件は対応するプレーが見つかりません（シーンには残っています）', n.missing))
    const stale = r.parsed[id]?.stale, s = (stale?.edits.length ?? 0) + (stale?.inserts.length ?? 0)
    if (s) parts.push(t('アプリでの修正 {0} 件が新しいスカウトに合いません（修正の一覧で確かめてください）', s))
    return parts.join(' / ')
  }

  // A scout file overwritten while the project is open (a merged file saved over it) is read again
  // when the window comes back to the front: pending edits are saved first, then the scenes re-link.
  const checking = useRef(false)
  useEffect(() => {
    const check = async () => {
      const was = scoutTimes.current, ids = Object.keys(was)
      if (checking.current || leaving.current || !ids.length) return
      const gen = loadGen.current
      checking.current = true
      try {
        const now = await api.scoutTimes(ids)
        if (gen !== loadGen.current || leaving.current) return
        const changed = ids.filter(id => now[id] !== null && now[id] !== was[id])
        if (!changed.length) return
        if (!await flushAll()) return
        if (gen !== loadGen.current || leaving.current) return
        const p = await api.getProject()
        if (gen !== loadGen.current || leaving.current) return
        const r = await loadProject(p)
        if (!r || !p) return
        const lib = changed.some(id => !p.matches.some(m => m.id === id)) ? await api.getLibrary() : null
        const nameOf = (id: string) => p.matches.find(m => m.id === id)?.name ?? lib?.matches.find(m => m.id === id)?.name ?? id
        setNotice(changed.map(id => [t('{0}: スカウトファイルが更新されたので読み直しました', nameOf(id)), relinkNote(r, id)].filter(Boolean).join(' / ')).join(' / '))
      } catch (e) { setError((e as Error).message) } finally { checking.current = false }
    }
    const onFocus = () => void check()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  const guard = async (fn: () => Promise<void>) => {
    setError(null)
    try { await fn() } catch (e) { setError((e as Error).message) } finally { setProgress(null) }
  }
  const resetView = () => { setFilter(EMPTY_FILTER); setSelected(null); setActiveClipId(null); setMatchId(null) }
  const openProject = (path?: string) => guard(async () => {
    const p = await api.openProject(path)
    if (p) { resetView(); await loadProject(p); setRecent(await api.recentProjects()) }
  })
  // A match alone from the home list, with one of its teams as ours (the project is found or made in main).
  const openMatch = (matchId: string, code: string) => guard(async () => {
    const p = await api.openMatchProject(matchId, code)
    resetView(); await loadProject(p); setRecent(await api.recentProjects())
  })
  const goHome = async () => {
    if (leaving.current) return
    leaving.current = true
    try {
      if (!await flushAll()) return // nothing pending is lost on the way out
      loadGen.current++ // stop a pending scout reload before closing the project
      playback.stopSequence()
      await api.closeProject()
      resetView()
      await loadProject(null)
      setLibrary(await api.getLibrary()); setRecent(await api.recentProjects())
    } catch (e) { setError((e as Error).message) } finally { leaving.current = false }
  }
  const chooseLibrary = () => guard(async () => { const l = await api.chooseLibrary(); if (l) { setLibrary(l); setProject(null) } })
  const scanFolders = (again?: boolean) => guard(async () => { const r = await api.scanFolders(again); if (r) setScan(r) })
  const importPairs = (pairs: { dvwPath: string; video: string }[]) => guard(async () => {
    setScan(null)
    const r = await api.importPairs(pairs)
    setLibrary(await api.getLibrary())
    if (r.failed.length) setError(t('取り込めなかった試合があります: {0}', r.failed.map(f => t('{0}（{1}）', f.dvwPath.split(/[\\/]/).pop(), f.message)).join(' / ')))
    else setNotice(t('{0} 試合を倉庫に取り込みました', r.imported.length))
  })
  // replace: another scout file in place of the match's one (still there). Pending edits are saved
  // first, since the project is read again; the note says how the scenes' clips found their plays.
  const relocate = (id: string, part: MissingPart, replace = false) => guard(async () => {
    if (!await flushAll()) return
    const r = await api.relocateMatch(id, part, replace)
    if (!r) return
    setLibrary(r.library)
    const loaded = r.project ? await loadProject(r.project) : null
    const more = loaded && part === 'dvw' ? relinkNote(loaded, id) : ''
    setNotice(more ? `${r.note} / ${more}` : r.note)
  })
  const deleteMatch = (m: Match) => guard(async () => {
    const users = await api.matchUsers(m.id)
    // A full video with its rallies-only cut in the library: projects using it move to the cut when next opened (project.ts).
    const cut = library?.matches.find(o => o.id !== m.id && o.rallyCut && samePath(o.rallyCut.sourceVideo, m.sourceVideoPath))
    const note = !users.length ? ''
      : cut ? t('{0} 個のプロジェクトがこの試合を使っています（{1}）。倉庫にラリー版「{2}」があるので、それらのプロジェクトは次に開いたときにラリー版に切り替わり、シーンのクリップもラリー版に移ります。', users.length, users.join('、'), cut.name)
        : t('{0} 個のプロジェクトがこの試合を使っています（{1}）。そこでは検索の対象から外れ、シーンのクリップは再生できなくなります。', users.length, users.join('、'))
    // Off the library only, or with its own files too (to the trash: they can be put back from there).
    const files = await api.matchFiles(m.id)
    const name = (f: string) => f.split(/[\\/]/).pop() ?? f
    const body = [
      note,
      t('「倉庫からだけ削除」では、動画とスカウトのファイルは消えません。削除のあと、しばらくは「元に戻す」で戻せます。'),
      files.own.length ? t('スカウトファイルは小さく、あとで元のファイルが要ることもあるので、「ファイルもゴミ箱へ」でも残します。') : '',
      files.own.length ? t('「ファイルもゴミ箱へ」では、次のファイルもゴミ箱に移します: {0}', files.own.map(name).join('、')) : '',
      files.shared.length ? t('ほかの試合も使っているファイルは残します: {0}', files.shared.map(name).join('、')) : '',
    ].filter(Boolean).join('\n')
    const how = await ask({ title: t('試合「{0}」を削除しますか？', m.name), body,
      choices: [{ label: t('倉庫からだけ削除'), value: 'library', danger: true }, ...(files.own.length ? [{ label: t('ファイルもゴミ箱へ'), value: 'files', danger: true }] : [])] })
    if (!how) return
    const r = await api.deleteMatch(m.id, how === 'files')
    setLibrary(r.library)
    if (r.project) setProject(r.project)
    if (r.failed.length) setError(t('ゴミ箱に移せなかったファイルがあります（使用中か、権限がありません）: {0}', r.failed.join('、')))
    onUndoable(how === 'files' ? t('試合「{0}」を倉庫から削除し、ファイル {1} 個をゴミ箱に移しました', m.name, r.trashed.length) : t('試合「{0}」を倉庫から削除しました', m.name), () => void guard(async () => {
      const back = await api.restoreMatch(m.id)
      if (!back) { setError(t('試合「{0}」を戻せませんでした（「1試合を取り込む」で取り込み直せます）', m.name)); return }
      setLibrary(back.library)
      if (back.project) setProject(back.project)
      setNotice(how === 'files' ? t('試合「{0}」を倉庫に戻しました。ゴミ箱に移したファイルは、ゴミ箱から元に戻してください', m.name) : t('試合「{0}」を倉庫に戻しました', m.name))
    }))
  })
  const deleteProject = (r: RecentProject) => guard(async () => {
    if (!await askYes({ title: t('プロジェクト「{0}」を削除しますか？', r.name), body: t('{0}\nフォルダごとゴミ箱に移します。戻すときは、ゴミ箱から元に戻してください（試合の動画と DVW / VSM は消えません）。', r.path),
      yes: t('ゴミ箱に移す'), danger: true })) return
    setRecent(await api.deleteProject(r.path))
    setNotice(t('プロジェクト「{0}」をゴミ箱に移しました', r.name))
  })
  const setMatchSeason = (ids: string[], season: string) => guard(async () => { setLibrary(await api.setMatchSeason(ids, season)) })
  const importOne = () => guard(async () => { const m = await api.importMatch(); if (m) setLibrary(await api.getLibrary()) })
  const pickerDone = (r: { name: string; codes: string[]; matchIds: string[]; chooseFolder?: boolean }) => guard(async () => {
    // Editing the match list reloads the project, including its scenes.
    if (picker === 'edit' && !await flushAll()) return
    setPicker(null)
    if (picker === 'create') {
      const p = await api.createProject({ name: r.name, ourTeamCodes: r.codes, matchIds: r.matchIds, chooseFolder: r.chooseFolder })
      if (p) { resetView(); await loadProject(p); setRecent(await api.recentProjects()) }
      return
    }
    await api.saveSettings({ ...latest.current.settings!, ourTeamCodes: r.codes })
    await loadProject(await api.setProjectMatches(r.matchIds))
  })

  // The teams in the project's matches for the logo list: opponents first, then ours.
  const projectTeams = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>()
    for (const m of project?.matches ?? []) for (const t of m.teams) if (!map.has(t.code)) map.set(t.code, { code: t.code, name: t.name })
    const ours = project?.settings.ourTeamCodes ?? []
    return [...map.values()].sort((a, b) => Number(ours.includes(a.code)) - Number(ours.includes(b.code)) || a.code.localeCompare(b.code))
  }, [project])
  // From home, every team in the library, by code: the settings' logo list with no project open.
  const libraryTeams = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>()
    for (const m of library?.matches ?? []) for (const t of m.teams) if (!map.has(t.code)) map.set(t.code, { code: t.code, name: t.name })
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code))
  }, [library])
  // quiet: not a step to undo (it follows from a change that is one).
  const saveSettings = async (s: ProjectSettings, merge = true, quiet = false) => {
    const prev = latest.current.settings
    const change = prev ? settingsChange(prev, s) : {}
    const saved = await api.saveSettings(s)
    if (Object.keys(change).length && !quiet) record({ kind: 'settings', value: change }, merge)
    setProject(saved)
  }

  const renameProject = (name: string) => guard(async () => {
    setProject(await api.renameProject(name))
    setRecent(await api.recentProjects())
  })

  const renameRecent = (r: RecentProject, name: string) => guard(async () => { setRecent(await api.renameProjectAt(r.path, name)) })

  return {
    setMatchSeason, renameRecent, renameProject, library, setLibrary, recent, scan, setScan, picker, setPicker, loadProject,
    openProject, openMatch, goHome, chooseLibrary, scanFolders, importPairs, relocate, importOne, deleteMatch, deleteProject, pickerDone, projectTeams, libraryTeams, saveSettings,
  }
}
