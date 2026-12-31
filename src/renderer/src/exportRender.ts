// Turns a video plan (scenes → marker groups → clips, with title cards) into an ExportJob, with
// every overlay drawn to PNG by the preview's functions (design §3.8). Main does the ffmpeg work.
import { clearHeadline } from '../../shared/headline'
import { winBreaks, winFrameAt, winLineOf, winShownAt, type WinOverlay } from '../../shared/winProb'
import { BLINK_ON, drawAnnotation, emphasisOf, fitZones, emphasisSec, isAnimated, type Anim, type Annotation, type Emphasis } from '../../shared/annotation'
import type { Card } from '../../shared/video'
import { exportHeight, lookTheme, pulseAt, winForm, PULSE_LEAD_SEC, type FollowWindow, type CaptionData, type ClipCount, type OverlaySettings, type ScoreboardData, type SpeedData } from '../../shared/overlay'
import { drawCard, drawParts, drawWinPops, clipParts, figuresPart, type Box } from '../../shared/overlayDraw'
import type { Clip, Group } from '../../shared/reel'
import { hasNarration } from '../../shared/narration'
import { narrationEnabled, soundEnabled } from './narration'
import { planCounts, type Chapter, type PlanItem } from '../../shared/video'
import type { ExportItem, ExportJob, ExportLayer, ExportStrobe, ExportZoom, Match } from '../../shared/types'
import { ZOOM_SCALE, zoomKeys, type ZoomShot } from '../../shared/autoZoom'
import type { StrobeShot } from '../../shared/strobe'
import { buildStrobe } from './strobeBuild'
import { cleanLook } from '../../shared/videoLook'
import type { ImageLookup } from '../../shared/annotation'
import { hasSetMarks, withoutSetMarks, FLIGHTS_LEAD_SEC, afterOn, afterSteps, drawAfter, resultTintOf, drawForecast, forecastOn, forecastSteps, landingFxEnd, FLIGHTS_SEC, clipCourtStyle, drawCourt, drawFlight, drawFlights, withoutPlayerMarks, drawRipple, rippleImpact, rippleStart, rippleSteps, drawSlideMarks, flightMoves, hasFlight, type CourtFit, type Flight, type GridStyle, type PlayZones, type SlideFlights } from '../../shared/court'
import { pieces, playedAt, playedSec, videoAt, type ClipTiming, type Hold } from '../../shared/timing'
import type { CourtWindow } from '../../shared/courtFollow'
import PngWorker from './pngWorker?worker&inline'
import { packPhotoImage, preloadAssets, preloadPackPhotos } from './assets'

const FLIGHT_LAYERS = 12 // at most, for one ball's flight
const SLIDE_FLIGHT_LAYERS = 18 // for a slide's flights, all at once
const DRAW_STEPS_PER_SEC = 15 // an object being drawn in: steps a second (at most DRAW_STEPS)
const DRAW_STEPS = 15
const EMPHASIS_STEPS = 12 // moments of one swell or ring, each its own layer shown at that moment of every one

const MARK_STEPS_PER_SEC = 30 // marks that move with the players: drawn anew this often as played
const MARK_PACKERS = Math.max(2, Math.min(8, Math.floor((navigator.hardwareConcurrency || 4) / 2))) // threads their pictures are packed on

export interface MarkBox { left: number; top: number; right: number; bottom: number }
// Marks that move with the players (the team's own, src/internal/exportMarks.ts), by video time.
export interface MarkLayers {
  box: (W: number, H: number, time: number) => MarkBox | null // where they are drawn then, in pixels (null: nothing)
  draw: (ctx: OffscreenCanvasRenderingContext2D, W: number, H: number, time: number) => void
}

export interface Deps {
  signal?: AbortSignal // stop preparing layers before the encoder starts
  range: (c: Clip, sceneId: string) => { in: number; out: number } | null // a scene's own length defaults apply
  overlayData: (c: Clip) => { scoreboard: ScoreboardData; caption: CaptionData; speed?: SpeedData | null; contactSec?: number | null; win?: WinOverlay | null } | null
  matches: Record<string, Match>
  sceneAnnotations: (sceneId: string) => Annotation[] // 表示範囲: シーン全体
  videoAnnotations: Annotation[] // 表示範囲: 動画全体
  markerAnnotations: (sceneId: string, group: Group) => Annotation[] // 表示範囲: マーカー全体
  court?: (c: Clip, sceneId: string, group: Group) => { fit: CourtFit; zones: PlayZones | null; flight?: Flight; zoom?: ZoomShot | null; ball?: StrobeShot | null } | null // the clip's fitted court, its play's zones, when its ball flies, where its player is (オート・ズーム) and its set's ball path
  courtStyle?: GridStyle // the grid's look, as in the player
  marks?: (matchId: string, from: number, to: number) => Promise<MarkLayers | null>
  reception?: (c: Clip) => Annotation[] // 自動表示's reception areas on the clip's court
}

// 720p (1080p when picked and every source is that high, exportHeight) at the source aspect, at the source frame
// rate when every match shares one (else 30).
function exportFormat(clips: Clip[], matches: Record<string, Match>, overlay: OverlaySettings): { width: number; height: number; fpsStr: string } {
  const ms = [...new Set(clips.map(c => c.matchId))].map(id => matches[id]).filter(Boolean)
  const first = ms[0]
  const height = exportHeight(overlay, ms.map(m => m.height))
  const aspect = first?.width && first.height ? first.width / first.height : 16 / 9
  const width = Math.round((height * aspect) / 2) * 2
  const rates = new Set(ms.map(m => m.fpsStr))
  return { width, height, fpsStr: rates.size === 1 && first?.fpsStr ? first.fpsStr : '30' }
}

// chapters: where YouTube chapters start, as plan indexes (planVideoChapters); kept on the job as item indexes.
// Cards as pictures, for a PNG or a PDF, at full HD.
export const CARD_W = 1920, CARD_H = 1080
export async function cardImages(cards: Card[], overlay: OverlaySettings, heatOpacity: number | undefined, type: 'image/png' | 'image/jpeg',
  size = { w: CARD_W, h: CARD_H }, leaveOut?: (a: Annotation) => boolean): Promise<Uint8Array[]> {
  const W = size.w, H = size.h
  const ids = cards.flatMap(c => [...(c.slide?.bg.kind === 'image' ? [c.slide.bg.assetId] : []), ...(c.annotations ?? []).flatMap(a => (a.kind === 'image' ? [a.assetId] : []))])
  const images = await preloadAssets(ids)
  try {
    const out: Uint8Array[] = []
    for (const c of cards) {
      const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext('2d')!
      drawCard(ctx, W, H, c, overlay.titleCard, lookTheme(overlay), images.lookup)
      if (c.slide) drawSlideMarks(ctx, W, H, c.slide, heatOpacity)
      if (c.slide?.flights) drawFlights(ctx, W, H, c.slide.flights, 1)
      for (const a of c.annotations ?? []) if (!leaveOut?.(a)) drawAnnotation(ctx, a, W, H, images.lookup)
      out.push(new Uint8Array(await (await canvas.convertToBlob({ type, quality: 0.92 })).arrayBuffer()))
    }
    return out
  } finally {
    images.release()
  }
}

export async function buildExportJob(plan: PlanItem[], overlay: OverlaySettings, d: Deps, outPath: string, chapters?: Chapter[], chaptersText = false): Promise<ExportJob> {
  d.signal?.throwIfAborted()
  const clips = plan.flatMap(p => (p.kind === 'clip' ? [p.clip] : []))
  const { width: W, height: H, fpsStr } = exportFormat(clips, d.matches, overlay)
  const sceneIds = [...new Set(plan.flatMap(p => (p.kind === 'clip' ? [p.sceneId] : [])))]
  const all = [...d.videoAnnotations, ...sceneIds.flatMap(d.sceneAnnotations), ...clips.flatMap(c => c.annotations),
    ...plan.flatMap(p => (p.kind === 'clip' ? d.markerAnnotations(p.sceneId, p.group) : [])),
    ...plan.flatMap(p => (p.kind === 'card' ? p.card.annotations ?? [] : []))]
  const slides = plan.flatMap(p => (p.kind === 'card' && p.card.slide?.bg.kind === 'image' ? [p.card.slide.bg.assetId] : []))
  const images = await preloadAssets([...slides, ...all.flatMap(a => (a.kind === 'image' ? [a.assetId] : []))])
  try {
    d.signal?.throwIfAborted()
    return { ...await buildItems(plan, overlay, d, outPath, W, H, fpsStr, images.lookup, chapters), ...(chaptersText ? { chaptersText: true } : {}) }
  } finally {
    images.release()
  }
}

async function buildItems(plan: PlanItem[], overlay: OverlaySettings, d: Deps, outPath: string, W: number, H: number, fpsStr: string, assetImage: ImageLookup, chapters?: Chapter[]): Promise<ExportJob> {
  d.signal?.throwIfAborted()
  // One canvas for every layer of the job (each layer is drawn, encoded to PNG, then cleared).
  const png = pngOn(new OffscreenCanvas(W, H), d.signal)
  if (overlay.playerCaption.photo) await preloadPackPhotos(plan.map(p => (p.kind === 'clip' ? d.overlayData(p.clip)?.caption.photo : null)))
  const items: ExportItem[] = []
  const firstItem: number[] = [] // per plan index: the job item it starts at (a skipped clip starts at the next)
  const counts = planCounts(plan)
  for (const [at, p] of plan.entries()) {
    d.signal?.throwIfAborted()
    firstItem.push(items.length)
    if (p.kind === 'card') {
      items.push({ kind: 'card', durationSec: p.durationSec, png: await png(ctx => {
        drawCard(ctx, W, H, p.card, overlay.titleCard, lookTheme(overlay), assetImage)
        if (p.card.slide) drawSlideMarks(ctx, W, H, p.card.slide, d.courtStyle?.heatOpacity)
        for (const a of p.card.annotations ?? []) drawAnnotation(ctx, a, W, H, assetImage)
      }), ...(p.card.slide?.flights ? { layers: await flightLayers(p.card.slide.flights, p.durationSec, png) } : {}) })
      continue
    }
    const c = p.clip, r = d.range(c, p.sceneId)
    if (!r) continue
    const look = cleanLook(d.matches[c.matchId]?.look) // the match's picture correction, as the preview shows it
    const { layers, zoom, strobe } = await clipLayers(c, p.sceneId, p.group, r, overlay, d, W, H, png, assetImage, counts[at])
    items.push({ kind: 'clip', matchId: c.matchId, in: r.in, out: r.out, layers,
      ...(c.timing ? { timing: c.timing } : {}), ...(look ? { look } : {}), ...(zoom ? { zoom } : {}), ...(strobe ? { strobe } : {}),
      ...(narrationEnabled() && hasNarration(c.narration) ? { narration: c.narration } : {}), ...(soundEnabled() && c.sound ? { sound: c.sound } : {}) })
  }
  // Chapters left with nothing in them (every clip skipped) are dropped.
  const marks = (chapters ?? []).map(c => ({ item: firstItem[c.at] ?? items.length, title: c.title }))
    .filter((c, i, all) => c.item < items.length && (all[i + 1]?.item ?? items.length) > c.item)
  return { outPath, width: W, height: H, fpsStr, items, ...(overlay.transition.fade ? { fadeSec: overlay.transition.durationSec } : {}),
    ...(marks.length ? { chapters: marks } : {}) }
}

type LayerPart = 'all' | 'court' | 'display'

// A rally as 通し plays it (the left list): one stretch of a match's video, each play's court marks and
// scoreboard and captions in the windows the preview gives them, and the picture held where it stops
// before a set (holds). Every piece is drawn by clipLayers for a clip of its own play, then moved to
// where its window falls in the rally as played.
export interface RallySpec {
  matchId: string
  in: number
  out: number
  holds: Hold[]
  display: FollowWindow[] // scoreboard and captions
  court: CourtWindow[] // the court's marks; shares: the set distribution over the stop
  shared: Pick<Deps, 'court' | 'courtStyle'> // the court as drawn for a window with shares
}

const rallyClip = (matchId: string, playId: number, timing?: ClipTiming): Clip => ({ id: `rally-${playId}`, matchId, playId, fingerprint: '', inSec: null, outSec: null, annotations: [], ...(timing ? { timing } : {}) })

export async function buildRallyJob(spec: RallySpec, overlay: OverlaySettings, d: Deps, outPath: string): Promise<ExportJob> {
  d.signal?.throwIfAborted()
  const { width: W, height: H, fpsStr } = exportFormat([rallyClip(spec.matchId, 0)], d.matches, overlay)
  const png = pngOn(new OffscreenCanvas(W, H), d.signal)
  const timing: ClipTiming = { holds: spec.holds }
  const rally = pieces(spec.in, spec.out, timing)
  const none: ImageLookup = () => null
  if (overlay.playerCaption.photo) await preloadPackPhotos(spec.display.map(w => d.overlayData(rallyClip(spec.matchId, w.playId))?.caption.photo))
  const layers: ExportLayer[] = []
  const put = async (w: FollowWindow & { shares?: boolean }, part: 'court' | 'display', dd: Deps) => {
    d.signal?.throwIfAborted()
    const r = { in: Math.max(spec.in, w.from), out: Math.min(spec.out, w.to) }
    if (!(r.out > r.in)) return
    const got = (await clipLayers(rallyClip(spec.matchId, w.playId, timing), '', 'none', r, overlay, dd, W, H, png, none, null, part)).layers
    const base = playedAt(rally, r.in, 'start'), len = playedSec(pieces(r.in, r.out, timing))
    // The set distribution is shown only while the picture is held, not on the frames around the stop.
    const stop = w.shares ? spec.holds.find(h => h.at >= r.in && h.at <= r.out) : undefined
    const lo = stop ? playedAt(rally, stop.at, 'start') : -Infinity, hi = stop ? playedAt(rally, stop.at, 'end') : Infinity
    for (const l of got) {
      const from = Math.max(lo, base + (l.from ?? 0)), to = Math.min(hi, base + (l.to ?? len))
      if (to - from > 0.001) layers.push({ ...l, from, to })
    }
  }
  for (const w of spec.display) await put(w, 'display', d)
  for (const w of spec.court) await put(w, 'court', w.shares ? { ...d, ...spec.shared } : d)
  const marks = await d.marks?.(spec.matchId, spec.in, spec.out)
  if (marks) layers.push(...await markLayers(marks, rally, W, H, d.signal))
  const look = cleanLook(d.matches[spec.matchId]?.look)
  return { outPath, width: W, height: H, fpsStr, items: [{ kind: 'clip', matchId: spec.matchId, in: spec.in, out: spec.out, layers, timing, ...(look ? { look } : {}) }] }
}

// The marks as they move, a layer a step: each drawn as it stands in the middle of its step. While the picture
// is held they stand still, in one layer. A long video has thousands of them, so each stretch's pictures are only
// as large as what is drawn in it.
async function markLayers(marks: MarkLayers, ps: ReturnType<typeof pieces>, W: number, H: number, signal?: AbortSignal): Promise<ExportLayer[]> {
  const played = playedSec(ps)
  const stretches: { box: MarkBox; steps: { from: number; to: number; time: number }[] }[] = []
  let open = false
  for (let i = 0; i / MARK_STEPS_PER_SEC < played - 0.001; i++) {
    const from = i / MARK_STEPS_PER_SEC, to = Math.min(played, (i + 1) / MARK_STEPS_PER_SEC)
    const time = videoAt(ps, (from + to) / 2), box = marks.box(W, H, time)
    if (!box) { open = false; continue }
    if (!open) stretches.push({ box, steps: [] })
    open = true
    const now = stretches[stretches.length - 1], last = now.steps[now.steps.length - 1]
    now.box = { left: Math.min(now.box.left, box.left), top: Math.min(now.box.top, box.top), right: Math.max(now.box.right, box.right), bottom: Math.max(now.box.bottom, box.bottom) }
    if (last?.time === time) last.to = to
    else now.steps.push({ from, to, time })
  }
  const out: ExportLayer[] = []
  const packers = Array.from({ length: stretches.length ? MARK_PACKERS : 0 }, pngPacker)
  try {
    for (const { box, steps } of stretches) {
      // On even pixels: the video keeps its colour for every other one.
      const x = Math.max(0, 2 * Math.floor(box.left / 2)), y = Math.max(0, 2 * Math.floor(box.top / 2))
      const w = Math.min(W, 2 * Math.ceil(box.right / 2)) - x, h = Math.min(H, 2 * Math.ceil(box.bottom / 2)) - y
      if (w <= 0 || h <= 0) continue
      const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!
      const made: ExportLayer[] = []
      let next = 0
      await Promise.all(packers.map(async pack => {
        while (next < steps.length) {
          signal?.throwIfAborted()
          const i = next++, { from, to, time } = steps[i]
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.clearRect(0, 0, w, h)
          ctx.translate(-x, -y)
          ctx.save()
          marks.draw(ctx, W, H, time)
          ctx.restore()
          made[i] = { from, to, x, y, png: await pack.png(ctx.getImageData(0, 0, w, h)) }
        }
      }))
      signal?.throwIfAborted()
      out.push(...made)
    }
  } finally {
    for (const p of packers) p.close()
  }
  return out
}

// Packs pictures as PNGs on a thread of its own, one at a time.
function pngPacker() {
  const worker = new PngWorker()
  return {
    png: (img: ImageData) => new Promise<Uint8Array>((ok, fail) => {
      worker.onmessage = e => ok(e.data as Uint8Array)
      worker.onerror = e => fail(new Error(e.message))
      worker.postMessage({ rgba: img.data, w: img.width, h: img.height }, [img.data.buffer])
    }),
    close: () => worker.terminate(),
  }
}

// A slide's flights: each step of the curves its own layer, the last to the end of the slide. Like
// the preview: they leave after a moment, and a slide too short for that shows them whole.
async function flightLayers(f: SlideFlights, durationSec: number, png: Png): Promise<ExportLayer[]> {
  const layers: ExportLayer[] = []
  for (let i = 0; i <= SLIDE_FLIGHT_LAYERS; i++) {
    const from = i ? FLIGHTS_LEAD_SEC + (FLIGHTS_SEC * (i - 1)) / SLIDE_FLIGHT_LAYERS : 0
    const to = i === SLIDE_FLIGHT_LAYERS ? durationSec : FLIGHTS_LEAD_SEC + (FLIGHTS_SEC * i) / SLIDE_FLIGHT_LAYERS
    if (from >= durationSec) break
    layers.push({ from, to: Math.min(to, durationSec), png: await png(ctx => drawFlights(ctx, ctx.canvas.width, ctx.canvas.height, f, i / SLIDE_FLIGHT_LAYERS)) })
  }
  return layers
}

// One layer for everything shown for the whole clip (the court, auto overlays, annotations on top),
// plus one per distinct show/hide window, switched by ffmpeg's enable='between(t,a,b)'.
const PULSE_FPS = 20 // the scoreboard's pulse layers per second
async function clipLayers(c: Clip, sceneId: string, group: Group, r: { in: number; out: number }, overlay: OverlaySettings, d: Deps, W: number, H: number,
  png: Png, assetImage: ImageLookup, count: ClipCount | null = null, part: LayerPart = 'all'): Promise<{ layers: ExportLayer[]; zoom: ExportZoom | null; strobe: ExportStrobe | null }> {
  const data = d.overlayData(c)
  const o = c.overlayOverride
  const tabStyle = d.courtStyle
  // part: a 通し's pieces are drawn apart (the court by its windows, the scoreboard and captions by theirs).
  const showSb = !!data && overlay.scoreboard.enabled && !o?.scoreboard?.hidden && part !== 'court'
  const showCap = !!data && overlay.playerCaption.enabled && !o?.playerCaption?.hidden && part !== 'court'
  const figures = data && part !== 'court' ? figuresPart(overlay, data.caption, o) : null
  const lineup = data && overlay.lineup.enabled && !o?.scoreboard?.hidden && part !== 'court' ? data.scoreboard.lineup ?? null : null
  const progress = data && overlay.progress.enabled && !o?.scoreboard?.hidden && part !== 'court' && data.scoreboard.points ? data.scoreboard : null
  // The court as the player shows it (grid, zones, the player's marks and charts, as set on the 表示
  // tab), on every clip of a match whose court is fitted.
  const court = tabStyle && part !== 'display' ? d.court?.(c, sceneId, group) ?? null : null
  // The clip's own look when it pins one (by its play's kind), and without the player's marks when it leaves them off.
  const pinned = tabStyle && clipCourtStyle(tabStyle, court?.zones?.skill, o?.court)
  const courtStyle = pinned && o?.courtMarks?.hidden ? withoutPlayerMarks(pinned) : pinned
  // Windows in seconds into the clip as played: slow stretches stretch them, and an object shown at
  // a held moment stays up while it is held (shared/timing.ts).
  const ps = pieces(r.in, r.out, c.timing), played = playedSec(ps)
  const window = (a: Annotation) => {
    const from = Math.max(r.in, a.showFrom ?? r.in), to = Math.min(r.out, a.showTo ?? r.out)
    return to <= from ? { from: 0, to: 0 } : { from: playedAt(ps, from, 'start'), to: playedAt(ps, to, 'end') }
  }
  const fades = (a: Annotation) => !!(a.fadeIn || a.fadeOut)
  // Objects shown for the whole clip without a fade share one layer; the rest go by window (and fade).
  const whole = (a: Annotation) => { const w = window(a); return !fades(a) && !isAnimated(a) && w.from <= 0.001 && w.to >= played - 0.001 }

  // The video's objects at the bottom, then the scene's, the marker group's, the clip's (as in the editor).
  // Zone paint on them is laid again from its zones on this clip's match's court.
  const mm = d.matches[c.matchId], fitZ = (l: Annotation[]) => fitZones(l, mm?.court?.corners, mm?.width || 1280, mm?.height || 720)
  const saved = part !== 'all' ? [] : [...fitZ(d.videoAnnotations), ...fitZ(d.sceneAnnotations(sceneId)), ...fitZ(d.markerAnnotations(sceneId, group)), ...c.annotations]
  // A headline keeps clear of the parts on screen (the serve speed too, from the start, so nothing jumps).
  const measure = new OffscreenCanvas(W, H).getContext('2d')!, boxes: Box[] = []
  const sizes = clipParts(overlay, data, o, count, data?.speed && data.speed.touchSec < r.out ? data.speed : null, cap => packPhotoImage(cap.photo))
  // The win probability (winProb.ts): its plate or monitor as it stands at the clip's start places it among the parts.
  const form = winForm(overlay), wo = part !== 'court' && form ? data?.win ?? null : null
  const winParts = (t: number) => {
    if (!wo) return { win: null, monitor: null }
    const { frame } = winFrameAt(wo, t)
    return {
      win: form === 'plate' ? { team: wo.team, set: wo.set, color: wo.color, line: winLineOf(wo, winShownAt(wo, t)) } : null,
      monitor: form === 'monitor' ? frame : null,
    }
  }
  const winStart = winParts(r.in)
  drawParts(measure, W, H, { ...sizes, ...winStart }, overlay, lookTheme(overlay), 'none', boxes)
  const anns = clearHeadline(measure, saved, boxes, W, H)
  const layers: ExportLayer[] = []
  // 自動表示's reception areas first: on the floor, under the court's lines and everything else.
  const reception = overlay.reception.enabled && part !== 'display' ? d.reception?.(c) ?? [] : []
  if (reception.length) layers.push({ png: await png(ctx => { for (const a of reception) drawAnnotation(ctx, a, W, H) }) })
  const always = anns.filter(whole)
  const flies = !!court?.flight && flightMoves(courtStyle!, court.zones)
  const ripples = !!court?.flight && !!rippleImpact(courtStyle!, court.zones)
  const showCount = !!count && overlay.clipCount.enabled
  const showMarker = !!count?.name && overlay.markerName.enabled
  // オート・ズーム: its keys in the clip as played (a key outside the clip as far before or after it, so a
  // ramp cut by the clip keeps its pace); none when the zoom is off or all of it falls outside the clip.
  const shot = courtStyle?.zoom && part === 'all' ? court?.zoom ?? null : null
  const keys = shot ? zoomKeys(shot, courtStyle || undefined) : null
  const zoom: ExportZoom | null = shot && keys && keys[3] > r.in && keys[0] < r.out
    ? { at: shot.at, keys: keys.map(k => (k < r.in ? k - r.in : k > r.out ? played + k - r.out : playedAt(ps, k, 'start'))), scale: courtStyle!.zoomScale ?? ZOOM_SCALE } : null
  const parts = {
    scoreboard: showSb ? data!.scoreboard : null, lineup, progress,
    caption: showCap ? data!.caption : null, photo: showCap ? packPhotoImage(data!.caption.photo) : null,
    count: showCount ? count : null, marker: showMarker ? count : null, figures,
  }
  const screenStuff = (ctx: OffscreenCanvasRenderingContext2D) => drawParts(ctx, W, H, parts, overlay, lookTheme(overlay))
  const onScreen = showSb || showCap || !!figures || !!lineup || !!progress || showCount || showMarker
  // An attack's set distribution can be timed (Clip.setSpan): the layer with the court is then cut
  // into the stretches before, during and after, with it only in the middle one.
  type Cut = { from?: number; to?: number; zones: PlayZones | null }
  const span = c.setSpan
  let cuts: Cut[] = [{ zones: court?.zones ?? null }]
  if (span && court?.zones?.skill === 'A' && hasSetMarks(court.zones)) {
    const at = (t: number | undefined, edge: 'start' | 'end', usual: number) => (t === undefined || (edge === 'start' ? t <= r.in : t >= r.out) ? usual : playedAt(ps, Math.max(r.in, Math.min(r.out, t)), edge))
    const from = at(span.from, 'start', 0), to = Math.max(from, at(span.to, 'end', played)), off = withoutSetMarks(court.zones)
    cuts = [{ from: 0, to: from, zones: off }, { from, to, zones: court.zones }, { from: to, to: played, zones: off }].filter(x => x.to - x.from > 0.001)
  }
  // The marks on the players go over the court and under the objects and the captions, which then have a layer of their own.
  const marks = part === 'all' ? await d.marks?.(c.matchId, r.in, r.out) ?? null : null
  for (const cut of cuts) {
    const when = cut.from === undefined ? {} : { from: cut.from, to: cut.to }
    if (marks) {
      if (court) layers.push({ ...when, png: await png(ctx => drawCourt(ctx, W, H, court.fit, courtStyle!, cut.zones, flies ? null : 1, ripples ? null : undefined)) })
    } else if (zoom) {
      // Zoomed: the court and the objects close in with the picture; the scoreboard and captions stay on the screen, over it.
      if (court || always.length) layers.push({ ...when, png: await png(ctx => {
        if (court) drawCourt(ctx, W, H, court.fit, courtStyle!, cut.zones, flies ? null : 1, ripples ? null : undefined)
        for (const a of always) drawAnnotation(ctx, a, W, H, assetImage)
      }) })
    } else if (court || onScreen || always.length) {
      layers.push({
        ...when,
        png: await png(ctx => {
          // The court lies on the floor: under the scoreboard, the caption and every object.
          if (court) drawCourt(ctx, W, H, court.fit, courtStyle!, cut.zones, flies ? null : 1, ripples ? null : undefined)
          screenStuff(ctx)
          for (const a of always) drawAnnotation(ctx, a, W, H, assetImage)
        }),
      })
    }
  }
  if (marks) {
    layers.push(...await markLayers(marks, ps, W, H, d.signal))
    const over = always.length > 0 || (onScreen && !zoom)
    if (over) layers.push({ png: await png(ctx => { if (!zoom) screenStuff(ctx); for (const a of always) drawAnnotation(ctx, a, W, H, assetImage) }) })
  }
  if (zoom && onScreen) layers.push({ screen: true, png: await png(screenStuff) })
  // The curve grows in steps, each its own layer in its time window (slow and holds stretch them),
  // and the last stays to the end of the clip.
  if (flies) {
    const { startSec, sec } = court!.flight!
    const playedOf = (t: number) => playedAt(ps, Math.max(r.in, Math.min(r.out, t)), 'start')
    const steps = Math.max(2, Math.min(FLIGHT_LAYERS, Math.ceil(sec * 12)))
    for (let i = 0; i <= steps; i++) {
      const from = i ? playedOf(startSec + (sec * (i - 1)) / steps) : 0
      const to = i === steps ? played : playedOf(startSec + (sec * i) / steps)
      if (to - from < 0.001) continue
      layers.push({ from, to, png: await png(ctx => {
        if (court!.zones?.player?.flights) drawFlights(ctx, W, H, court!.zones.player.flights, i / steps)
        if (hasFlight(courtStyle!, court!.zones)) drawFlight(ctx, W, H, court!.fit, court!.zones!, i / steps, !courtStyle!.noLift, i === steps ? resultTintOf(courtStyle!, court!.zones, 0) : undefined) // the last step is from the landing: in the result's colour
      }) })
    }
  }
  // The forecast, in steps (each its own layer): from the clip's first frame the flight's ghost, the
  // landing's ring and zone, the count-in on the hit; gone just after the landing.
  if (court?.flight && forecastOn(courtStyle!, court.zones)) {
    const { startSec, sec } = court.flight
    const playedOf = (t: number) => playedAt(ps, Math.max(r.in, Math.min(r.out, t)), 'start')
    for (const st of forecastSteps(sec)) {
      const from = playedOf(startSec + st.from), to = playedOf(startSec + st.to)
      if (startSec + st.to <= r.in || startSec + st.from >= r.out || to - from < 0.001) continue
      layers.push({ from, to, png: await png(ctx => drawForecast(ctx, W, H, court.fit, courtStyle!, court.zones!, { t: st.t, dur: sec })) })
    }
  }
  // After the landing, in steps (each its own layer): the result's badge pops in, hold, and fade.
  if (court?.flight && afterOn(courtStyle!, court.zones)) {
    const land = court.flight.startSec + court.flight.sec
    const playedOf = (t: number) => playedAt(ps, Math.max(r.in, Math.min(r.out, t)), 'start')
    for (const st of afterSteps()) {
      const from = playedOf(land + st.from), to = playedOf(land + st.to)
      if (land + st.from >= r.out || land + st.to <= r.in || to - from < 0.001) continue
      layers.push({ from, to, png: await png(ctx => drawAfter(ctx, W, H, court.fit, courtStyle!, court.zones!, st.at)) })
    }
  }
  // The ripple from the landing, in steps (each its own layer): it spreads, stays, fades, and is gone.
  if (ripples) {
    const land = rippleStart(court!.flight!, courtStyle!)
    const playedOf = (t: number) => playedAt(ps, Math.max(r.in, Math.min(r.out, t)), 'start')
    for (const st of rippleSteps()) {
      const from = playedOf(land + st.from), to = playedOf(land + st.to)
      if (st.from >= landingFxEnd(courtStyle!.rippleKind ?? 'ripple') || land + st.from >= r.out || to - from < 0.001) continue
      layers.push({ from, to, png: await png(ctx => drawRipple(ctx, W, H, court!.fit, courtStyle!, court!.zones!, st.at)) })
    }
  }
  // The scoreboard's pulse up to a serve's contact, in steps (each its own layer, only the board, over the one in the clip's layer).
  const hit = data?.contactSec
  if (showSb && overlay.scoreboard.pulse && hit !== null && hit !== undefined && hit > r.in && hit - PULSE_LEAD_SEC < r.out) {
    const n = Math.ceil(PULSE_LEAD_SEC * PULSE_FPS), board = { scoreboard: data!.scoreboard }
    for (let i = 0; i < n; i++) {
      const t0 = hit - PULSE_LEAD_SEC + (PULSE_LEAD_SEC * i) / n, t1 = t0 + PULSE_LEAD_SEC / n
      const level = pulseAt(hit, (t0 + t1) / 2)
      if (level < 0.04 || t1 <= r.in || t0 >= r.out) continue
      const from = playedAt(ps, Math.max(r.in, Math.min(r.out, t0)), 'start'), to = playedAt(ps, Math.max(r.in, Math.min(r.out, t1)), 'end')
      if (to - from < 0.001) continue
      layers.push({ from, to, ...(zoom ? { screen: true } : {}), png: await png(ctx => drawParts(ctx, W, H, { ...board, pulse: level }, overlay, lookTheme(overlay), 'rest')) })
    }
  }
  // A serve's speed plate, from the reception's touch to the end of the clip.
  const sp = part === 'court' ? null : data?.speed
  if (sp && overlay.serveSpeed.enabled && sp.touchSec < r.out) {
    const from = playedAt(ps, Math.max(r.in, sp.touchSec), 'start')
    if (played - from > 0.001) layers.push({ from, to: played, ...(zoom ? { screen: true } : {}), png: await png(ctx => drawParts(ctx, W, H, { ...parts, speed: sp, ...winStart }, overlay, lookTheme(overlay), 'speed')) })
  }
  if (wo) {
    // A layer for each stretch where the plate, the monitor (its marker) or a pop stays the same: drawn as it
    // stands in the middle of the stretch. Zoomed, the parts stay on the screen and the pops go with the picture.
    const under: ExportLayer[] = []
    const marks = winBreaks(wo, r.in, r.out, form === 'monitor'), breaks = marks.map(t => (t <= r.in ? 0 : playedAt(ps, t, 'start'))) // in the clip as played
    for (let i = 0; i < marks.length; i++) {
      const from = breaks[i], to = i + 1 < marks.length ? breaks[i + 1] : played
      if (to - from < 0.001) continue
      const mid = (marks[i] + (i + 1 < marks.length ? marks[i + 1] : r.out)) / 2, now = winParts(mid)
      const shown = form === 'monitor' && overlay.winMonitor.playPops ? winFrameAt(wo, mid, overlay.winMonitor.scale, W / H).pops : []
      // The monitor goes under everything else (the court, the captions); the plate and the pops over it.
      if (now.monitor) under.push({ from, to, ...(zoom ? { screen: true } : {}), png: await png(ctx => drawParts(ctx, W, H, { ...parts, monitor: now.monitor }, overlay, lookTheme(overlay), 'win')) })
      if (zoom) {
        if (now.win) layers.push({ from, to, screen: true, png: await png(ctx => drawParts(ctx, W, H, { ...parts, win: now.win }, overlay, lookTheme(overlay), 'win')) })
        if (shown.length) layers.push({ from, to, png: await png(ctx => drawWinPops(ctx, W, H, shown, overlay.winMonitor.scale)) })
      } else if (now.win || shown.length) {
        layers.push({ from, to, png: await png(ctx => { if (now.win) drawParts(ctx, W, H, { ...parts, win: now.win }, overlay, lookTheme(overlay), 'win'); drawWinPops(ctx, W, H, shown, overlay.winMonitor.scale) }) })
      }
    }
    layers.unshift(...under)
  }
  // セットの軌道: the copies made here from the match's frames; ffmpeg lays them on and the picture on
  // screen back over them.
  let strobe: ExportStrobe | null = null
  const playedOf = (t: number) => playedAt(ps, Math.max(r.in, Math.min(r.out, t)), 'start')
  const s = courtStyle?.setBall && part === 'all' ? court?.ball ?? null : null
  if (s) {
    const m = d.matches[c.matchId]
    const img = s.endSec > r.in && s.refSec < r.out ? await buildStrobe(c.matchId, s, court!.fit.corners, { W: m?.width || W, H: m?.height || H }, W, H) : null
    if (img) {
      const { box } = img
      const full = (px: Uint8ClampedArray<ArrayBuffer>, under?: string) => png(ctx => { if (under) { ctx.fillStyle = under; ctx.fillRect(0, 0, W, H) } ctx.putImageData(new ImageData(px, box.w, box.h), box.x, box.y) })
      const grey = new Uint8ClampedArray(img.area.length * 4)
      img.area.forEach((a, p) => { grey[p * 4] = grey[p * 4 + 1] = grey[p * 4 + 2] = a; grey[p * 4 + 3] = 255 })
      const to = playedAt(ps, Math.min(r.out, s.endSec), 'end')
      const stamps = []
      for (const [k, t] of s.stamps.entries()) {
        if (t >= r.out) continue
        const from = playedOf(t)
        if (to - from > 0.001) stamps.push({ from, to, png: await full(img.stamps[k] as Uint8ClampedArray<ArrayBuffer>) })
      }
      if (stamps.length) strobe = { bg: await full(img.bg as Uint8ClampedArray<ArrayBuffer>, '#000'), area: await full(grey, '#000'), stamps, from: stamps[0].from, to }
    }
  }
  // Objects with the same window, fades and motion share their layers (and move together).
  const timed = new Map<string, Annotation[]>()
  for (const a of anns) {
    if (whole(a)) continue
    const w = window(a)
    if (w.to <= w.from) continue // window falls outside the trimmed clip
    const k = `${w.from.toFixed(3)}|${w.to.toFixed(3)}|${a.drawIn ? 0 : a.fadeIn ?? 0}|${a.fadeOut ?? 0}|${a.drawIn ?? 0}|${emphasisOf(a) ?? ''}`
    timed.set(k, [...(timed.get(k) ?? []), a])
  }
  for (const [k, list] of timed) {
    const parts = k.split('|'), [from, to, fadeIn, fadeOut, drawIn] = parts.map(Number), emphasis = (parts[5] || undefined) as Emphasis | undefined
    layers.push(...await movingLayers(list, { from, to, fadeIn, fadeOut, drawIn, emphasis }, W, H, png, assetImage))
  }
  return { layers, zoom, strobe }
}

// The layers of objects shown in one window: drawn in step by step (each step its own layer), then
// still; blinking (one layer, shown for the first part of every blink); or swelling or sending out
// rings (one layer per moment of a swell or ring, each shown at that moment of every one).
// Fading in is left to objects not drawn in; fading out goes on what shows at the end.
async function movingLayers(list: Annotation[], w: { from: number; to: number; fadeIn: number; fadeOut: number; drawIn: number; emphasis?: Emphasis },
  W: number, H: number, png: Png, assetImage: ImageLookup): Promise<ExportLayer[]> {
  const draw = (anim?: Anim) => png(ctx => list.forEach(a => drawAnnotation(ctx, a, W, H, assetImage, anim)))
  const out: ExportLayer[] = []
  let start = w.from
  if (w.drawIn > 0) {
    const n = Math.max(3, Math.min(DRAW_STEPS, Math.ceil(w.drawIn * DRAW_STEPS_PER_SEC)))
    for (let i = 0; i < n; i++) {
      const a = w.from + (w.drawIn * i) / n, b = Math.min(w.to, w.from + (w.drawIn * (i + 1)) / n)
      if (b - a > 0.001) out.push({ from: a, to: b, png: await draw({ reveal: (i + 1) / n }) })
    }
    start = w.from + w.drawIn
  }
  if (w.to - start <= 0.001) return out
  const fades = { ...(w.fadeIn && !w.drawIn ? { fadeIn: w.fadeIn } : {}), ...(w.fadeOut ? { fadeOut: w.fadeOut } : {}) }
  if (!w.emphasis) return [...out, { from: start, to: w.to, ...fades, png: await draw() }]
  const period = emphasisSec(w.emphasis)
  if (w.emphasis === 'blink') return [...out, { from: start, to: w.to, ...fades, every: { period, at: 0, len: period * BLINK_ON }, png: await draw() }]
  const len = period / EMPHASIS_STEPS
  for (let i = 0; i < EMPHASIS_STEPS; i++) {
    const phase = (i + 0.5) / EMPHASIS_STEPS
    out.push({ from: start, to: w.to, ...fades, every: { period, at: i * len, len }, png: await draw(w.emphasis === 'pulse' ? { pulse: phase } : { ripple: phase }) })
  }
  return out
}

type Png = (draw: (ctx: OffscreenCanvasRenderingContext2D) => void) => Promise<Uint8Array>

function pngOn(canvas: OffscreenCanvas, signal?: AbortSignal): Png {
  const ctx = canvas.getContext('2d')!
  return async draw => {
    signal?.throwIfAborted()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    draw(ctx)
    ctx.restore()
    const blob = await canvas.convertToBlob({ type: 'image/png' })
    signal?.throwIfAborted()
    return new Uint8Array(await blob.arrayBuffer())
  }
}
