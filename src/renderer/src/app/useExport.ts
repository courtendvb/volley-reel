// Export (design §3.8): the job is built here (PNG layers drawn with the preview's functions) and
// handed to the main process, which encodes in the background; the app stays usable meanwhile.
import { autoReception } from '../../../shared/reception'
import { receptionAreas, receptionOpacity, setStopRecs, setStopSec, withSetStop } from '../keys'
import { zoomShot } from '../../../shared/autoZoom'
import { setPathShot } from '../../../shared/strobe'
import { chartName } from '../../../shared/chart'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { markerCourt, type Clip, type Group, type Marker, type Reel } from '../../../shared/reel'
import { can1080, exportHeight, type OverlaySettings } from '../../../shared/overlay'
import { clipCourtStyle, markerCourtStyle, flightTiming, playMarks, withoutPlayerMarks, type GridStyle } from '../../../shared/court'
import { clipRangeSource } from '../../../shared/markRange'
import { playTimes, serveMarkOf } from '../../../shared/serveMark'
import type { ExportEvent, Match, ParsedDVW, ProjectSettings } from '../../../shared/types'
import { planChapters, planScene, planSceneWithCard, planVideoChapters, sceneFileNames, type PlanItem, type Video } from '../../../shared/video'
import type { ClipInfo } from '../components/ReelPanel'
import type { ExportTarget } from '../components/ExportPanel'
import { buildExportJob, buildRallyJob, type Deps } from '../exportRender'
import { courtWindows, setFreezes, FORECAST_AHEAD_SEC } from '../../../shared/courtFollow'
import { followLead, followWindows } from '../../../shared/overlay'
import type { AppLatest } from './appState'
import { clipPlayedSec } from '../../../shared/timing'
import { t } from '../../../shared/i18n'
import { askYes } from '../components/AskDialog'
import { confirmExport, type CardSwitches } from '../components/ExportConfirm'
import { exportOutline } from '../../../shared/exportOutline'
import { errorText, formatLength } from '../format'
import { exportMarks, type ExportMarks } from '../../../internal/exportMarks'
import { ExportPreparation } from './exportPreparation'

const api = window.api
// One marker group alone: its clips and slides (the scene's head slides belong to no marker, so stay out).
const onlyMarker = (sc: Reel, m: Marker) => ({ ...sc, markerOff: {}, scope: 'marked' as const, groupOrder: [m], slides: sc.slides?.filter(s => s.group !== 'head') })

export type ExportState = { status: 'preparing' | 'running' | ExportEvent['type']; ratio: number; message: string; outPath?: string }

// What the export panel lists, read from the render's state.
interface Now {
  video: Video | null; reel: Reel | null; reels: Reel[]; overlay: OverlaySettings; matches: Record<string, Match>
  settings: ProjectSettings | undefined; dvws: Record<string, ParsedDVW>
  infoFor: (c: Clip, scene: Reel | null) => ClipInfo; orderOf: (s: Reel) => Clip[]
}

// fillCards: the title cards' photo frames and figures filled (App), for every plan exported.
export function useExport(now: Now, latest: RefObject<AppLatest>, currentPlan: (target: 'video' | 'scene') => PlanItem[], gridStyleRef: RefObject<GridStyle>, fillCards: (plan: PlanItem[]) => PlanItem[], switches: CardSwitches, internal: boolean) {
  const { video, reel, reels, overlay, matches, settings, dvws, infoFor, orderOf } = now
  const [exportState, setExportState] = useState<ExportState | null>(null)
  // Scene by scene: one MP4 after another (see exportScenes).
  const sceneRun = useRef<{ snapshot: AppLatest; gridStyle: GridStyle; items: { name: string; plan: PlanItem[]; path: string }[]; i: number; moved: string[] } | null>(null)
  // Before main has the job (its overlays being drawn), and between the videos of a scene-by-scene run.
  const busy = exportState?.status === 'preparing' || exportState?.status === 'running'
  useEffect(() => api.exportPreparing(busy), [busy])

  const preparation = useRef(new ExportPreparation())
  // The marks that follow the passers and the blockers (the team's own), and how many plays of the run they are missing on.
  const internalRef = useRef(internal)
  internalRef.current = internal
  const unmarked = useRef(0)
  const marksOf = (snapshot: AppLatest): ExportMarks | null => (internalRef.current ? exportMarks(snapshot.matches, snapshot.dvwsRef ?? {}, snapshot.settings?.roles) : null)
  const cancelExport = () => {
    if (!preparation.current.cancel()) { void api.cancelExport(); return }
    const run = sceneRun.current
    sceneRun.current = null
    setExportState({ status: 'cancelled', ratio: 0, message: t('書き出しをキャンセルしました{0}', run ? t('（{0} / {1} 本は書き出し済み）', run.i, run.items.length) : '') })
  }
  const failPreparation = (signal: AbortSignal, e: unknown) => {
    if (signal.aborted) return // cancellation already reported, possibly a newer job has started
    preparation.current.finish(signal)
    setExportState({ status: 'error', ratio: 0, message: t('書き出しに失敗しました: {0}', errorText(e)) })
  }
  const chooseOutput = async <T,>(choose: () => Promise<T>): Promise<T | null> => {
    try { return await choose() }
    catch (e) {
      setExportState({ status: 'error', ratio: 0, message: t('書き出しに失敗しました: {0}', errorText(e)) })
      return null
    }
  }
  const checkProject = (path: string | null) => {
    if (!path || latest.current.projectPath !== path) throw new Error(t('書き出しの準備中にプロジェクトが変更されました。もう一度試してください。'))
  }

  useEffect(() => api.onExportEvent(ev => {
    // Scene by scene: the bar shows the whole run, the text which scene is being written.
    const run = sceneRun.current
    const n = run?.items.length ?? 1, at = run ? t('シーン {0} / {1}「{2}」: ', run.i + 1, n, run.items[run.i].name) : ''
    if (ev.type !== 'progress' && ev.type !== 'done') sceneRun.current = null
    // The file asked for was open in another program: the video went beside it under another name.
    const moved = ev.type === 'done' && ev.inUse ? t('。「{0}」は使用中で上書きできなかったため、「{1}」として保存しました', fileOf(ev.inUse), fileOf(ev.outPath)) : ''
    if (moved) run?.moved.push(moved)
    const bare = unmarked.current ? t('。レセプション・ブロックの追尾が入っていないプレーが {0} あります（「トラッキング」でまだ読み取れていません）', unmarked.current) : ''
    if (ev.type === 'progress') setExportState(s => ({ ...(s ?? { message: '' }), status: 'running', ratio: ((run?.i ?? 0) + ev.ratio) / n, message: t('{0}{1} / {2} 本目を書き出し中{3}', at, ev.item + 1, ev.items, eta(ev.ratio, ev.elapsedSec)) }))
    else if (ev.type === 'done' && run && run.i + 1 < n) {
      run.i++
      const next = run.items[run.i]
      void startExportRef.current(next.path, { plan: next.plan, name: next.name, batch: true }).then(job => { if (!job && sceneRun.current === run) sceneRun.current = null })
    }
    else if (ev.type === 'done' && run) { sceneRun.current = null; setExportState({ status: 'done', ratio: 1, outPath: ev.outPath, message: t('シーンごとに {0} 本を書き出しました', n) + run.moved.join('') + bare }) }
    else if (ev.type === 'done') {
      // YouTube only shows chapters when there are 3 or more and each is 10 seconds or longer.
      const short = ev.shortChapters ?? [], few = (ev.chapterCount ?? 0) < 3
      const why = [few ? t('チャプターが {0} つだけ', ev.chapterCount) : '', short.length ? t('10 秒未満: {0}', short.join(t('、'))) : ''].filter(Boolean).join(t('・'))
      const chapters = !ev.chaptersPath ? (ev.chapterCount ? t('。チャプター {0} 個を動画に入れました（再生ソフトのチャプターから飛べます）', ev.chapterCount) : '') : t('。YouTube のチャプターを「{0}」に書き出しました{1}', ev.chaptersPath.split(/[\\/]/).pop(), why ? t('（{0}。YouTube では 3 つ以上・各 10 秒以上でないとチャプターになりません）', why) : '')
      setExportState({ status: 'done', ratio: 1, outPath: ev.outPath, message: t('書き出しました（{0} 秒分を {1} 秒、{2} MB）{3}', Math.round(ev.footageSec), Math.round(ev.elapsedSec), (ev.sizeBytes / 1e6).toFixed(1), moved + chapters + bare) })
    }
    else if (ev.type === 'error') setExportState({ status: 'error', ratio: 0, message: t('{0}書き出しに失敗しました: {1}{2}', at, ev.message, run ? t('（残りのシーンは書き出していません）') : '') })
    else setExportState({ status: 'cancelled', ratio: 0, message: t('書き出しをキャンセルしました{0}', run ? t('（{0} / {1} 本は書き出し済み）', run.i, n) : '') })
  }), [])

  // The clip's court as the player shows it, for a look of the grid (gs); read when a job is built.
  const courtOf = (gs: GridStyle, byId: Record<string, Reel>, snapshot: AppLatest): NonNullable<Deps['court']> => (c, sceneId, group) => {
    const ms = snapshot.matches
    const fit = ms[c.matchId]?.court, plays = snapshot.dvwsRef?.[c.matchId]?.plays, play = plays?.[c.playId]
    const dvws = snapshot.dvwsRef ?? {}, counted = snapshot.targetDvws ?? dvws // figures over the target matches only
    // The clip's own look when it pins one, and without the player's marks when it leaves them off.
    const shared = markerCourtStyle(gs, markerCourt(byId[sceneId], group))
    const pinned = play ? clipCourtStyle(shared, play.skill, c.overlayOverride?.court) : shared
    const clipStyle = c.overlayOverride?.courtMarks?.hidden ? withoutPlayerMarks(pinned) : pinned
    if (!fit || !play) return null
    const zones = playMarks(play, fit, plays![c.playId + 1], clipStyle, () => Object.values(counted).flatMap(x => x.plays), { filtered: () => snapshot.results.map(r => r.play), name: chartName(dvws[c.matchId], play), setterName: set => chartName(dvws[c.matchId], set), ranges: clipRangeSource(byId[sceneId], group, c.matchId, dvws), matchPlays: plays })
    const m = ms[c.matchId], flight = flightTiming(play, m.offsetSec, playTimes(serveMarkOf(m, play), c))
    return { fit, zones, flight, zoom: clipStyle.zoom ? zoomShot(play, zones, fit, flight, m.width || 1280, m.height || 720) : null,
      ball: clipStyle.setBall ? setPathShot(play, plays!, fit, m.offsetSec, playTimes(serveMarkOf(m, play), c).skillSec) : null }
  }
  const receptionOf = (snapshot: AppLatest): NonNullable<Deps['reception']> => {
    const areas = receptionAreas(), opacity = receptionOpacity()
    return c => {
      const ms = snapshot.matches
      const fit = ms[c.matchId]?.court, plays = snapshot.dvwsRef?.[c.matchId]?.plays, play = plays?.[c.playId]
      return fit && plays && play ? autoReception(areas, opacity, fit, plays, play) : []
    }
  }

  // The whole video by default, with its YouTube chapters (a .txt beside the MP4) when they are on; part of it (a
  // scene, one marker group) when a plan and a file name are given.
  const startExport = useCallback(async (outPathArg?: string, part?: { plan: PlanItem[]; name: string; batch?: boolean }) => {
    const run = part?.batch ? sceneRun.current : null
    if (part?.batch && !run) return null
    if (!run && (latest.current.exportState?.status === 'running' || latest.current.exportState?.status === 'preparing')) return null
    const snapshot = run?.snapshot ?? { ...latest.current }
    const { video: v, reels: rs, overlay: ov, matches: ms, infoFor: inf, orderOf: of, settings: st, projectPath } = snapshot
    // The 表示 tab as it is now: it belongs to the open video, so another video opened while the job is built must not change it.
    const gs = run?.gridStyle ?? gridStyleRef.current
    const whole = !part && v ? planVideoChapters(v, Object.fromEntries(rs.map(s => [s.id, s])), of, ov, ms, st?.ourTeamCodes ?? []) : null
    const plan = run ? part!.plan : fillCards(part?.plan ?? whole?.plan ?? [])
    if (!v || !plan.some(p => p.kind === 'clip' || p.card.slide)) return null
    const outPath = outPathArg ?? await chooseOutput(() => api.chooseExportPath(part?.name ?? v.name))
    if (!outPath) return null
    const signal = preparation.current.begin()
    if (!signal) return null
    // Between the scenes of a scene-by-scene run the bar stays where it is.
    setExportState(s => ({ status: 'preparing', ratio: sceneRun.current ? s?.ratio ?? 0 : 0, message: t('オーバーレイを準備しています') }))
    try {
      checkProject(projectPath)
      const byId = Object.fromEntries(rs.map(s => [s.id, s]))
      const marks = marksOf(snapshot)
      if (!run || run.i === 0) unmarked.current = 0
      const job = await buildExportJob(plan, ov,
        { signal, range: (c, sceneId) => inf(c, byId[sceneId] ?? null).range, overlayData: c => snapshot.overlayData!(c), matches: ms,
          sceneAnnotations: id => byId[id]?.annotations ?? [], videoAnnotations: v.annotations ?? [],
          markerAnnotations: (id, g) => (g === 'none' ? [] : byId[id]?.markerAnnotations?.[g] ?? []),
          court: courtOf(gs, byId, snapshot), reception: receptionOf(snapshot), marks: marks?.marks,
          courtStyle: gs }, outPath,
        // Chapters always go into the MP4 (the whole video's scenes and markers, or a scene's markers);
        // YouTube's list beside it only for the whole video, when it is on.
        whole?.chapters ?? planChapters(plan, byId), !!whole && ov.chapters.enabled)
      unmarked.current += marks?.missing() ?? 0
      checkProject(projectPath)
      if (!preparation.current.finish(signal)) return null
      await api.startExport({ ...job, projectPath: projectPath! })
      return job
    } catch (e) {
      failPreparation(signal, e)
      return null
    }
  }, [currentPlan])
  const startExportRef = useRef(startExport)
  startExportRef.current = startExport

  // The export panel's choices: the whole video, the open scene, each marker group of it.
  const planSec = (plan: PlanItem[]) => {
    const byId = Object.fromEntries(reels.map(s => [s.id, s]))
    let sec = 0, clips = 0, slides = 0
    for (const it of plan) {
      if (it.kind === 'card') { sec += it.durationSec; if (it.card.slide) slides++; continue }
      const r = infoFor(it.clip, byId[it.sceneId] ?? null).range
      if (r) { sec += clipPlayedSec(r, it.clip.timing); clips++ }
    }
    return { sec, clips, slides, empty: !clips && !slides }
  }
  const slidesNote = (n: number) => (n ? t('・スライド {0}', n) : '')
  const markerPlan = (sc: Reel, m: Marker) => {
    const only = onlyMarker(sc, m)
    return planScene(orderOf(only), only, overlay, matches, settings?.ourTeamCodes ?? [])
  }
  // Each scene of the video with something to play, once, in the video's order: its plan as in the
  // video (its card, then its clips) and the file name it is saved under.
  const scenePlans = () => {
    const { video: v, reels: rs, orderOf: of, overlay: ov, matches: ms, settings: st } = latest.current
    if (!v) return []
    const byId = Object.fromEntries(rs.map(s => [s.id, s]))
    const list = [...new Set(v.sceneIds)].flatMap(id => {
      const s = byId[id]
      const plan = s ? planSceneWithCard(s, of(s), ov, ms, st?.ourTeamCodes ?? []) : []
      return s && plan.some(p => p.kind === 'clip' || p.card.slide) ? [{ name: s.name, plan }] : []
    })
    const files = sceneFileNames(list.map(x => x.name))
    return list.map((x, i) => ({ ...x, file: files[i] }))
  }
  // Rebuilt when the video, its scenes or the overlay change (planSec and markerPlan read the same state).
  const exportTargets: ExportTarget[] = useMemo(() => {
    if (!video) return []
    const out: ExportTarget[] = []
    const vp = planSec(currentPlan('video'))
    out.push({ key: 'video', label: t('すべて書き出し'), detail: t('{0} シーン・{1} クリップ{2}・{3}', video.sceneIds.length, vp.clips, slidesNote(vp.slides), formatLength(vp.sec)), empty: vp.empty,
      hint: t('動画「{0}」全体を 1 本に', video.name) })
    const each = scenePlans()
    if (video.sceneIds.length > 1 || each.length > 1) {
      const sec = each.reduce((a, x) => a + planSec(x.plan).sec, 0)
      out.push({ key: 'scenes', label: t('シーンごとに書き出し'), detail: t('{0} 本・{1}', each.length, formatLength(sec)), empty: !each.length,
        hint: t('シーンを 1 本ずつ、シーンの名前のファイルに。フォルダを選ぶと順に書き出す') })
    }
    if (reel) {
      const sp = planSec(currentPlan('scene'))
      out.push({ key: 'scene', label: t('シーン「{0}」だけ', reel.name), detail: t('{0} クリップ{1}・{2}', sp.clips, slidesNote(sp.slides), formatLength(sp.sec)), empty: sp.empty })
      for (const m of reel.groupOrder) {
        if (!reel.groups[m].length && !reel.slides?.some(s => s.group === m)) continue
        const mp = planSec(markerPlan(reel, m))
        out.push({ key: `marker:${m}`, label: reel.markerNames[m] ? t('マーカー {0}「{1}」だけ', m, reel.markerNames[m]) : t('マーカー {0} だけ', m), detail: t('{0} クリップ{1}・{2}', mp.clips, slidesNote(mp.slides), formatLength(mp.sec)), empty: mp.empty })
      }
    }
    return out
  }, [video, reel, reels, overlay, matches, settings, dvws])
  // The heights of the match videos in the open video, for the 720p / 1080p choice (1080p only when every one is that high).
  const heights = useMemo(() => [...new Set(currentPlan('video').flatMap(p => (p.kind === 'clip' ? [p.clip.matchId] : [])))].map(id => matches[id]?.height),
    [video, reels, matches]) // eslint-disable-line react-hooks/exhaustive-deps
  const quality = { can1080: can1080(heights), height: exportHeight(overlay, heights) }
  const exportInfo = t('{0}p・{1}・{2}', quality.height, overlay.transition.fade ? t('フェードあり') : t('フェードなし'), overlay.titleCard.videoCard || overlay.titleCard.sceneCards || overlay.titleCard.enabled ? t('タイトルカードあり') : t('タイトルカードなし'))
  // The structure of what a target writes, shown before it starts (cards on or off and their titles, clips per scene and marker).
  // Read from the state of the moment (through a ref kept current each render): the list is built again after each card switch.
  const buildOutline = (key: string) => {
    const { video: v, reels: rs, orderOf: of, overlay: ov, matches: ms, settings: st, reel: open } = latest.current
    const byId = Object.fromEntries(rs.map(s => [s.id, s])), codes = st?.ourTeamCodes ?? []
    if (!v) throw new Error('no video')
    if (key === 'video' || key === 'scenes') {
      const outline = exportOutline(v, v.sceneIds, byId, of, ov, ms, codes, key === 'video')
      return { outline, sec: key === 'video' ? planSec(currentPlan('video')).sec : scenePlans().reduce((a, x) => a + planSec(x.plan).sec, 0) }
    }
    const m = key.startsWith('marker:') ? Number(key.split(':')[1]) as Marker : undefined
    return { outline: exportOutline(v, [open!.id], byId, of, ov, ms, codes, false, false, m), sec: planSec(m === undefined ? currentPlan('scene') : markerPlan(open!, m)).sec }
  }
  const buildRef = useRef(buildOutline)
  buildRef.current = buildOutline
  const confirmTarget = (key: string): Promise<boolean> => {
    const whole = key === 'video' || key === 'scenes'
    if (!latest.current.video || (!whole && !latest.current.reel)) return Promise.resolve(true)
    const title = key === 'scenes' ? t('シーンごとに書き出し') : key === 'video' ? latest.current.video.name : latest.current.reel!.name
    return confirmExport({ title, build: () => buildRef.current(key), switches, files: key === 'scenes', scene: whole })
  }
  const exportTarget = async (key: string) => {
    if (!await confirmTarget(key)) return
    if (key === 'video') { void startExport(); return }
    if (key === 'scenes') { void exportScenes(); return }
    const sc = latest.current.reel
    if (!sc) return
    if (key === 'scene') { void startExport(undefined, { plan: currentPlan('scene'), name: `${video?.name ?? sc.name} - ${sc.name}` }); return }
    void exportMarker(sc.id, Number(key.split(':')[1]) as Marker)
  }
  // One MP4 per scene, named after it, into a folder picked once. They export one after another:
  // the export events start the next (sceneRun), and an error or a cancel stops the rest.
  // dir: the folder without asking (smoke runs only).
  const exportScenes = async (dir?: string) => {
    if (latest.current.exportState?.status === 'running' || latest.current.exportState?.status === 'preparing') return
    const snapshot = { ...latest.current }, gridStyle = gridStyleRef.current
    const list = scenePlans().map(x => ({ ...x, plan: fillCards(x.plan) }))
    if (!list.length) return
    const r = dir ? { paths: list.map(x => `${dir}/${x.file}.mp4`), existing: [] } : await chooseOutput(() => api.chooseExportFolder(list.map(x => x.file)))
    if (!r) return
    if (r.existing.length && !await askYes({ title: t('同じ名前のファイルが {0} 本あります。上書きしますか？', r.existing.length), body: r.existing.map(p => p.split(/[\\/]/).pop()).join('\n'), yes: t('上書きする'), danger: true })) return
    const run = { snapshot, gridStyle, items: list.map((x, i) => ({ name: x.name, plan: x.plan, path: r.paths[i] })), i: 0, moved: [] }
    sceneRun.current = run
    const first = run.items[0]
    if (!await startExport(first.path, { plan: first.plan, name: first.name, batch: true }) && sceneRun.current === run) sceneRun.current = null
  }
  // One marker group of a scene as its own MP4: its card (when on) and its clips, with the video's
  // overlays and objects. A group switched off can still be exported this way.
  const exportMarker = (sceneId: string, m: Marker, outPath?: string) => {
    const { reels: rs, orderOf: of, overlay: ov, matches: ms, settings: st, video: v } = latest.current
    const sc = rs.find(x => x.id === sceneId)
    if (!sc) return Promise.resolve(null)
    const only = onlyMarker(sc, m)
    const plan = planScene(of(only), only, ov, ms, st?.ourTeamCodes ?? [])
    const name = `${v?.name ?? sc.name} - ${sc.markerNames[m] || t('マーカー{0}', m)}`
    return startExport(outPath, { plan, name })
  }

  // One rally as 通し plays it in the list (the court's marks and the captions as each play comes, the picture
  // held before a set after a good reception), as an MP4 of its own. run: where the rally plays, in video seconds,
  // and keyAfter the scene's seconds after a play (as the list's windows have it).
  const exportRally = async (matchId: string, run: { start: number; end: number; keyAfter: number }, name: string, outPathArg?: string) => {
    if (latest.current.exportState?.status === 'running' || latest.current.exportState?.status === 'preparing') return null
    const snapshot = { ...latest.current }
    const { reels: rs, overlay: ov, matches: ms, dvwsRef, projectPath } = snapshot
    const m = ms[matchId], d = dvwsRef?.[matchId], gs = gridStyleRef.current
    if (!m || !d) return null
    const outPath = outPathArg ?? await chooseOutput(() => api.chooseExportPath(name))
    if (!outPath) return null
    const signal = preparation.current.begin()
    if (!signal) return null
    setExportState(() => ({ status: 'preparing', ratio: 0, message: t('オーバーレイを準備しています') }))
    try {
      const byId = Object.fromEntries(rs.map(s => [s.id, s]))
      checkProject(projectPath)
      const marks = marksOf(snapshot)
      const stop = setStopSec(), recs = setStopRecs()
      const holds = setFreezes(d.plays, m.offsetSec, stop, recs).map(f => ({ at: f.at, sec: f.sec })).filter(h => h.at > run.start && h.at < run.end)
      const deps: Deps = { signal, range: () => null, overlayData: c => snapshot.overlayData!(c), matches: ms,
        sceneAnnotations: () => [], videoAnnotations: [], markerAnnotations: () => [], court: courtOf(gs, byId, snapshot), courtStyle: gs, reception: receptionOf(snapshot), marks: marks?.marks }
      const ahead = gs.forecast === false ? 0 : FORECAST_AHEAD_SEC
      const job = await buildRallyJob({ matchId, in: run.start, out: run.end, holds,
        display: followWindows(d.plays.filter(p => p.skill === 'S' || p.skill === 'R' || p.skill === 'A'), m.offsetSec, run.keyAfter, id => followLead(d.plays[id], ov.scoreboard)),
        court: courtWindows(d.plays, m.offsetSec, run.keyAfter, stop, ahead, recs),
        shared: { court: courtOf(withSetStop(gs), byId, snapshot), courtStyle: withSetStop(gs) } }, ov, deps, outPath)
      unmarked.current = marks?.missing() ?? 0
      checkProject(projectPath)
      if (!preparation.current.finish(signal)) return null
      await api.startExport({ ...job, projectPath: projectPath! })
      return job
    } catch (e) {
      failPreparation(signal, e)
      return null
    }
  }

  // One clip of a scene alone as an MP4 (no title card), named after the scene and the play.
  const exportClip = (sceneId: string, clipId: string, g: Group, outPath?: string) => {
    const { reels: rs, infoFor: inf, video: v } = latest.current
    const sc = rs.find(x => x.id === sceneId), c = sc?.clips[clipId]
    if (!sc || !c) return Promise.resolve(null)
    const r = inf(c, sc).ref
    const play = r ? `S${r.play.setNum} ${r.play.score.home}-${r.play.score.away} #${r.play.jersey} ${r.name} ${r.play.skill}${r.play.effect}` : t('クリップ')
    return startExport(outPath, { plan: [{ kind: 'clip', clip: c, sceneId, group: g }], name: `${v?.name ?? sc.name} - ${sc.name} - ${play}` })
  }

  return { exportState, setExportState, cancelExport, startExport, exportScenes, exportMarker, exportClip, exportRally, exportTargets, exportInfo, exportTarget, quality }
}

const fileOf = (path: string) => path.split(/[\\/]/).pop() ?? path

function eta(ratio: number, elapsedSec: number): string {
  if (ratio < 0.03 || elapsedSec < 2) return ''
  const left = Math.max(0, Math.round(elapsedSec / ratio - elapsedSec))
  return t('・残り約 {0}', left >= 60 ? t('{0}分{1}秒', Math.floor(left / 60), left % 60) : t('{0}秒', left))
}
