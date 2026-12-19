// Slides in a scene: blank pages, PDF pages and pictures (they remember their file, to be read again
// when it changes), the picture on screen, and data slides comparing players. Blank and on-screen
// slides open for editing right away. Also saving the cards and slides as a picture, a PDF, or a
// PowerPoint file of the ones picked.
import { useMemo, useState, type RefObject } from 'react'
import { boardSlide, keptByHand, slideCourt, type BoardPhoto } from '../../../shared/board'
import { onCourt, redollAll } from '../../../shared/courtDoll'
import { logoKey } from '../../../shared/logo'
import { markStyle, type GridStyle } from '../../../shared/court'
import type { OverlaySettings } from '../../../shared/overlay'
import { findPhoto, type PackInfo } from '../../../shared/pack'
import { pdfFromJpegs } from '../../../shared/pdf'
import { SHAPES_FIRST_RID, pptxFromSlides } from '../../../shared/pptx'
import { editableInPptx, slideShapes, type ShapeImage } from '../../../shared/pptxShapes'
import { chronological, groupRows, markersOf, newSlide, putSlides, setSlide, spotAt, type Clip, type Group, type Marker, type Reel, type Slide, type SlideSpot } from '../../../shared/reel'
import { withRoles } from '../../../shared/roles'
import type { Annotation } from '../../../shared/annotation'
import type { ImportProgress, ParsedDVW, ProjectSettings, SlideFile } from '../../../shared/types'
import { slideCard } from '../../../shared/video'
import { pdfPages, preloadAssets } from '../assets'
import type { BoardChoice } from '../components/BoardDialog'
import type { SlideHow } from '../components/ReelPanel'
import { CARD_H, CARD_W, cardImages } from '../exportRender'
import { playback } from '../playback'
import type { AppLatest } from './appState'
import type { CardEdit } from './useCardEdit'
import { t } from '../../../shared/i18n'

const api = window.api
const BOARD_SEC = 10 // a slide comparing players stays up long enough to read

interface Host {
  latest: RefObject<AppLatest>
  dvws: Record<string, ParsedDVW>
  settings: ProjectSettings | undefined
  packs: PackInfo[]
  gridStyle: GridStyle
  overlay: OverlaySettings
  activeGroup: Group | null
  whenIn: (s: Reel) => (c: Clip) => [string, number]
  cardEdit: CardEdit | null
  editCard: (sceneId: string | null, marker: Marker | null, slideId?: string) => void
  updateScene: (id: string, fn: (r: Reel) => Reel) => void
  makeScene: () => Reel
  setProgress: (p: ImportProgress | null) => void
  setNotice: (n: string | null | ((n: string | null) => string | null)) => void
  setError: (e: string) => void
}

export function useSlides({ latest, dvws, settings, packs, gridStyle, overlay, activeGroup, whenIn, cardEdit, editCard, updateScene, makeScene, setProgress, setNotice, setError }: Host) {
  const slidesFrom = async (files: SlideFile[]): Promise<Slide[]> => {
    const out: Slide[] = []
    try {
      for (const f of files) {
        const source = { path: f.path, name: f.name, mtimeMs: f.mtimeMs }
        if (f.kind === 'image') { out.push(newSlide({ kind: 'image', assetId: f.assetId, source: { ...source, page: null } })); continue }
        const pages: Slide[] = []
        const total = await pdfPages(f.data, async (n, png, total) => {
          setProgress({ stage: 'save', message: t('{0} を読み込んでいます（{1} / {2} ページ）', f.name, n, total), ratio: n / total })
          pages.push(newSlide({ kind: 'image', assetId: await api.saveAsset(png), source: { ...source, page: n } }))
        })
        out.push(...pages.map(s => (s.bg.kind === 'image' && s.bg.source ? { ...s, bg: { ...s.bg, source: { ...s.bg.source, pages: total } } } : s)))
      }
    } finally {
      setProgress(null)
    }
    return out
  }

  // The ＋ in the scene editor: a blank page, files, or the picture on screen, at `spot`.
  const putSlide = async (spot: SlideSpot, how: SlideHow, files?: SlideFile[]) => {
    const sceneId = latest.current.reel?.id
    if (!sceneId) return
    try {
      let list: Slide[]
      if (how === 'blank') list = [newSlide({ kind: 'blank' })]
      else if (how === 'frame') {
        const key = playback.attachedKey
        if (!key) return
        list = [newSlide({ kind: 'image', assetId: await api.grabFrame(key, playback.current.time) })]
      } else list = await slidesFrom(files ?? await api.pickSlides())
      if (!list.length) return
      updateScene(sceneId, r => putSlides(r, list, spot))
      if (how === 'file') { const msg = t('スライドを {0} 枚入れました', list.length); setNotice(msg); setTimeout(() => setNotice(n => (n === msg ? null : n)), 2500) }
      else editCard(sceneId, null, list[0].id)
    } catch (e) {
      setProgress(null)
      setError(t('スライドを入れられませんでした: {0}', (e as Error).message))
    }
  }

  // The picture on screen as a slide right after the open clip, in the group it was opened from.
  const frameAfterClip = () => {
    const r = latest.current.reel, id = latest.current.activeClipId
    if (!r || !id) return
    const group = activeGroup !== null && r.groups[activeGroup].includes(id) ? activeGroup : markersOf(r, id)[0] ?? 'none'
    const ids = group === 'none' ? chronological(r, r.groups.none, whenIn(r)).map(c => c.id) : r.groups[group]
    const rows = groupRows(r, group, ids)
    return putSlide(spotAt(rows, group, rows.findIndex(x => x.kind === 'clip' && x.id === id) + 1), 'frame')
  }

  // The data slides read positions from the players: the project's positions put on them.
  const boardDvws = useMemo(() => Object.values(dvws).map(d => withRoles(d, settings?.roles)), [dvws, settings?.roles])
  // Slides comparing players: each lays out its players, with their photos copied into the project.
  // They go at the head of the chosen marker of the open scene, or into a new scene when none is open.
  const [boardOpen, setBoardOpen] = useState(false)
  const [boardEdit, setBoardEdit] = useState<Slide | null>(null) // the card whose make-up is being changed
  const makeBoard = async (c: BoardChoice) => {
    const { setView, setLayout, rotations, display, skill, columns, split, notes, noteSize, noteFills, photos: withPhotos, background, marker, team, searched, teamColor, discLine, cones, tables, court, attackers, callGroups, callGroupSize, recs, compare, compareProject, compareMatch, compareRows, stat, statTop, statLook, attack, drawing } = c, perSlide = columns.length
    const old = boardEdit
    setBoardOpen(false); setBoardEdit(null)
    try {
      const photos: Record<string, BoardPhoto> = {}
      for (const p of withPhotos ? columns : []) {
        const found = photos[p.key] ? null : findPhoto(packs, p.player, p.team)
        if (found) photos[p.key] = await api.usePackPhoto(found.pack, found.player.photo)
      }
      // A serve target or a rotation: the team's logo too, when the library has one.
      if (withPhotos && (skill === 'T' || skill === 'R') && columns[0]) {
        const logo = await api.useLogo(columns[0].team)
        if (logo) photos[logoKey(columns[0].team)] = logo
      }
      // A comparison: both teams' logos.
      for (const code of withPhotos && skill === 'C' && compare ? [compare.left.code, compare.right.code] : []) {
        const logo = await api.useLogo(code)
        if (logo) photos[logoKey(code)] = logo
      }
      const list: Slide[] = []
      const kept0 = old ? keptByHand(old) : { hand: [], noteTexts: [] }
      // A court drawing seen another way: its mannequins stand where they stood on the court.
      const kept = skill === 'K' ? { ...kept0, hand: redollAll(kept0.hand, slideCourt(drawing)) } : kept0
      // A rotation: one slide per rotation picked, of the one setter; the rest: the columns, perSlide a slide.
      const runs = skill === 'C' || skill === 'K' ? [{ part: columns.slice(0, 1), rotation: undefined }] : skill === 'R' ? rotations.map(rotation => ({ part: columns.slice(0, 1), rotation })) : Array.from({ length: Math.ceil(columns.length / perSlide) }, (_, k) => ({ part: columns.slice(k * perSlide, (k + 1) * perSlide), rotation: undefined as number | undefined }))
      for (const [i, { part, rotation }] of runs.entries()) {
        const s = newSlide({ kind: 'blank', color: background }, old?.durationSec ?? BOARD_SEC)
        const { annotations, charts, noteIds, setCharts } = boardSlide(part, skill, { setView, ...(skill === 'E' ? { setLayout } : {}), ...(rotation ? { rotation, teamColor, discLine, ...(cones ? {} : { cones: false }), ...(tables !== 'all' ? { tables } : {}), ...(tables === 'attackers' ? { attackers } : {}), ...(court === '2d' ? { court } : {}), ...(recs && recs !== '#+!' ? { recs } : {}), ...(callGroups ? { callGroups, callGroupSize } : {}) } : {}), split, notes, noteSize, noteFills, background, display, ...(skill === 'D' ? { attack } : {}), ...(compare ? { compare, compareRows } : {}), ...(skill === 'P' ? { stat, statTop, statLook } : {}), ...(skill === 'K' ? { drawing } : {}), ...(skill !== 'C' && markStyle(gridStyle, skill).chart ? { style: markStyle(gridStyle, skill).chart } : {}), ...(i ? {} : { noteTexts: kept.noteTexts }) }, photos)
        const config = { setView, ...(skill === 'E' ? { setLayout } : {}), ...(rotation ? { rotation, teamColor, discLine, ...(cones ? {} : { cones: false }), ...(tables !== 'all' ? { tables } : {}), ...(tables === 'attackers' ? { attackers } : {}), ...(court === '2d' ? { court } : {}), ...(recs && recs !== '#+!' ? { recs } : {}), ...(callGroups !== undefined ? { callGroups, ...(callGroups && callGroupSize !== 1 ? { callGroupSize } : {}) } : {}) } : {}), display, skill, team, ...(compareProject ? { compareProject } : {}), ...(compareMatch !== undefined ? { compareMatch } : {}), ...(skill === 'D' ? { attack } : {}), ...(skill === 'C' ? { compareRows } : {}), ...(skill === 'P' ? { stat, statTop, statLook } : {}), ...(skill === 'K' && drawing ? { drawing } : {}), split, notes, noteSize, noteFills, photos: withPhotos, background, searched, columns: part.map(x => ({ key: x.key, code: x.code ?? null, ...(x.attention ? { attention: true } : {}) })) }
        const all = i ? annotations : [...annotations, ...kept.hand]
        list.push({ ...s, annotations: skill === 'K' ? onCourt(all.filter(a => a.locked), all.filter(a => !a.locked), slideCourt(drawing)) : all, charts, ...(setCharts ? { setCharts } : {}), board: { config, made: annotations.map(a => a.id), noteIds } })
      }
      if (old && cardEdit?.sceneId) {
        // In place of the card; if it no longer fits on one, the rest right after it.
        const sceneId = cardEdit.sceneId
        updateScene(sceneId, r => {
          const at = (r.slides ?? []).filter(x => x.group === old.group && x.after === old.after).findIndex(x => x.id === old.id)
          const [first, ...rest] = list
          return putSlides(setSlide(r, { ...first, id: old.id, group: old.group, after: old.after }), rest, { group: old.group, after: old.after, index: at + 1 })
        })
        return
      }
      const scene = latest.current.reel ?? makeScene()
      // At the head of the marker, where its title card would be.
      const group = marker, sceneId = scene.id
      updateScene(sceneId, r => putSlides(r, list, spotAt(groupRows(scene, group), group, 0)))
      editCard(sceneId, null, list[0].id)
    } catch (e) {
      setError(String(e))
    }
  }

  // The scene's slides in the order they play (just this one when it is in no scene).
  const sceneSlides = (slide: Slide): Slide[] => {
    const scene = latest.current.reel
    return scene ? ['head' as const, ...scene.groupOrder, 'none' as const].flatMap(g => groupRows(scene, g).flatMap(r => (r.kind === 'slide' ? [r.slide] : []))) : [slide]
  }
  const sceneName = () => latest.current.reel?.name || t('データスライド')
  // Every slide of the open video, scene by scene in the video's order (each scene once), with the
  // name of the scene each is in. Empty when no video is open.
  const videoSlides = (): { slides: Slide[]; sceneOf: Record<string, string> } => {
    const { video, reels } = latest.current
    const slides: Slide[] = [], sceneOf: Record<string, string> = {}
    if (!video) return { slides, sceneOf }
    const byId = Object.fromEntries(reels.map(r => [r.id, r]))
    for (const id of new Set(video.sceneIds)) {
      const sc = byId[id]
      if (!sc) continue
      for (const g of ['head' as const, ...sc.groupOrder, 'none' as const])
        for (const r of groupRows(sc, g)) if (r.kind === 'slide') { slides.push(r.slide); sceneOf[r.slide.id] = sc.name }
    }
    return { slides, sceneOf }
  }

  // Slides to pick from for a PowerPoint file, with the one open when it was asked for. `video`: all
  // the open video's slides, to switch to (with the scene each is in).
  const [pptxPick, setPptxPick] = useState<{ slides: Slide[]; current: string; video: { slides: Slide[]; sceneOf: Record<string, string>; name: string } | null } | null>(null)

  // The open card as a picture; all the scene's cards and slides, in order, as a PDF; or (pptx) a
  // choice of them, saved by savePptx.
  const saveCards = async (as: 'png' | 'pdf' | 'pdf-video' | 'pptx', slide: Slide) => {
    try {
      const name = sceneName()
      if (as === 'pptx') {
        const inScene = sceneSlides(slide), all = videoSlides()
        const v = latest.current.video
        // Offered only when the video holds slides beyond this scene's.
        setPptxPick({ slides: inScene, current: slide.id, video: v && all.slides.length > inScene.length ? { ...all, name: v.name } : null })
        return
      }
      if (as === 'png') {
        const [png] = await cardImages([slideCard(slide)], overlay, gridStyle.heatOpacity, 'image/png')
        const path = await api.saveCard(name, 'png', png)
        if (path) setNotice(t('書き出しました: {0}', path))
        return
      }
      const whole = as === 'pdf-video'
      const pages = await cardImages((whole ? videoSlides().slides : sceneSlides(slide)).map(slideCard), overlay, gridStyle.heatOpacity, 'image/jpeg')
      const path = await api.saveCard(whole ? latest.current.video?.name ?? name : name, 'pdf', pdfFromJpegs(pages.map(jpeg => ({ jpeg, width: CARD_W, height: CARD_H }))))
      if (path) setNotice(t('書き出しました: {0}', path))
    } catch (e) {
      setError(String(e))
    }
  }

  // The picked slides, in the scene's order, one to a PowerPoint slide. Editable: the objects on them
  // go in as PowerPoint shapes over the slide's picture (drawn without them), so they can be moved there.
  const savePptx = async (slides: Slide[], editable: boolean, name = sceneName()) => {
    try {
      const images = editable ? await shapeImages(slides) : null
      const leaveOut = images ? (a: Annotation) => editableInPptx(a, images) : undefined
      const pics = await cardImages(slides.map(slideCard), overlay, gridStyle.heatOpacity, 'image/jpeg', undefined, leaveOut)
      const measure = new OffscreenCanvas(CARD_W, CARD_H).getContext('2d')!
      const deck = pics.map((data, i) => ({
        picture: { data, type: 'jpeg' as const, width: CARD_W, height: CARD_H },
        ...(images ? { shapes: slideShapes(slides[i].annotations, { cx: 12192000, cy: 6858000, ctx: measure, W: CARD_W, H: CARD_H, image: images, firstRid: SHAPES_FIRST_RID }) } : {}),
      }))
      const path = await api.saveCard(name, 'pptx', pptxFromSlides(deck, name))
      if (path) { setPptxPick(null); setNotice(t('書き出しました: {0}', path)) }
    } catch (e) {
      setError(String(e))
    }
  }
  // The pictures placed on the slides, as their files (PNG or JPEG) with their size.
  const shapeImages = async (slides: Slide[]): Promise<(assetId: string) => ShapeImage | null> => {
    const ids = [...new Set(slides.flatMap(s => s.annotations.flatMap(a => (a.kind === 'image' ? [a.assetId] : []))))]
    const decoded = await preloadAssets(ids)
    const got = new Map<string, ShapeImage>()
    try {
      for (const id of ids) {
        const bmp = decoded.lookup(id) as ImageBitmap | null
        const data = await api.readAsset(id).catch(() => null)
        const type = data?.[0] === 0x89 && data[1] === 0x50 ? 'png' : data?.[0] === 0xff && data[1] === 0xd8 ? 'jpeg' : null
        if (bmp && data && type) got.set(id, { data, type, width: bmp.width, height: bmp.height })
      }
    } finally {
      decoded.release()
    }
    return id => got.get(id) ?? null
  }
  // Small pictures of slides, for picking them.
  const slideThumbs = (slides: Slide[]) => cardImages(slides.map(slideCard), overlay, gridStyle.heatOpacity, 'image/jpeg', { w: 320, h: 180 })

  // Whether the open video holds slides beyond the scene's (then the whole video can be saved too).
  const videoHasMore = (slide: Slide) => videoSlides().slides.length > sceneSlides(slide).length

  return { videoHasMore, putSlide, frameAfterClip, boardDvws, boardOpen, setBoardOpen, boardEdit, setBoardEdit, makeBoard, saveCards, pptxPick, setPptxPick, savePptx, slideThumbs }
}
