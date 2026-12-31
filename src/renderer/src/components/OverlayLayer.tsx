import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { followAt, lookTheme, pulseAt, winForm, type CaptionData, type ClipCount, type ClipOverlayOverride, type FollowWindow, type OverlaySettings, type ScoreboardData } from '../../../shared/overlay'
import { MONITOR_BAND, drawCard, drawParts, drawWinPops, figuresPart, type Box } from '../../../shared/overlayDraw'
import { drawAnnotation } from '../../../shared/annotation'
import { drawFlights, drawSlideMarks, flightsProgress } from '../../../shared/court'
import { assetImage, packPhotoImage, subscribeAssets } from '../assets'
import { prepareCanvas } from '../canvas'
import { playback, type PlaybackState } from '../playback'
import type { PartHits } from '../partHits'
import { winFrameAt, winFrameKey, winLineOf, winShownAt, type WinOverlay } from '../../../shared/winProb'

interface Props {
  hits?: { current: PartHits } // where each part is, for 表示タブ's clicks
  size: { w: number; h: number }
  settings: OverlaySettings
  clip: { key: string; in: number; out: number } | null
  scoreboard: ScoreboardData | null
  caption: CaptionData | null
  override?: ClipOverlayOverride
  heatOpacity?: number // of a slide's heatmap
  speed?: { key: string; from: number; to: number; kmh: number; color?: string } | null // a serve's speed plate (color: the serving team's) and when it shows (video times)
  count?: ClipCount | null // the clip's place in its marker group ("2 / 5")
  contactSec?: number | null // a serve's contact (video time): the scoreboard swells up to it
  win?: WinOverlay | null // the clip's rally on its set's win probability line (shown when the video's settings have it)
  // No clip on screen: the display follows the playhead over these plays' windows (shared/overlay.ts
  // followWindows), each with its own scoreboard and caption. Ignored while there is a clip.
  follow?: { key: string; windows: FollowWindow[]; data: (playId: number) => { scoreboard: ScoreboardData; caption: CaptionData; contactSec?: number | null; win?: WinOverlay | null } | null } | null
}

// Scoreboard and caption for the clip on screen, and title cards and slides during a through-play.
// Drawn with the same functions the export will use. Sits under the annotation layer.
export function OverlayLayer({ size, settings, clip, scoreboard, caption, override, heatOpacity, speed, follow, count, contactSec, win, hits }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // Redrawn when the playhead enters or leaves the clip or a card shows, not on every frame.
  const clipRef = useRef(clip)
  clipRef.current = clip
  const inClipAt = (t: number) => { const c = clipRef.current; return !!c && playback.attachedKey === c.key && t >= c.in - 0.05 && t <= c.out + 0.05 }
  const followRef = useRef(follow)
  followRef.current = clip ? null : follow
  const followIdx = (t: number) => { const f = followRef.current; return f && playback.attachedKey === f.key ? followAt(f.windows, t) : -1 }
  // Which window the playhead is in, by the play it shows (not its place in the list: picking another play makes
  // a new list whose one window is again the first, and the caption has to be drawn again for it).
  const followWin = (t: number) => { const f = followRef.current, i = followIdx(t); return f && i >= 0 ? `${f.key}:${f.windows[i].playId}:${f.windows[i].from}` : '' }
  // The scoreboard's pulse in 1/16 steps (redrawn only when a step changes), for the clip's own serve only.
  const contactRef = useRef(contactSec)
  contactRef.current = clip && playback.attachedKey === clip.key && settings.scoreboard.pulse ? contactSec : null
  // The contact the pulse runs up to at t: the clip's serve, or (following) the serve whose window the playhead is in.
  const contactAt = (t: number) => { const f = followRef.current, i = f ? followIdx(t) : -1; return i >= 0 ? f!.data(f!.windows[i].playId)?.contactSec ?? null : contactRef.current }
  const pulseStep = (t: number) => Math.round(pulseAt(contactAt(t), t) * 16)
  // The win probability's points on screen at t: the clip's rally, or (following) the rally of the play whose window the playhead is in.
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const winRef = useRef(win)
  winRef.current = win
  const winAt = (t: number) => { const f = followRef.current, i = f ? followIdx(t) : -1; return f ? (i >= 0 ? f.data(f.windows[i].playId)?.win ?? null : null) : winRef.current ?? null }
  // Redrawn when the monitor's beat or a pop moves on a step (shared/winProb.ts winFrameKey).
  const winStep = (t: number) => { const o = settingsRef.current, w = o.winProb.enabled ? winAt(t) : null; return w ? winFrameKey(w, t) : '' }
  const speedRef = useRef(speed)
  speedRef.current = speed
  const inSpeedAt = (t: number) => { const s = speedRef.current; return !!s && playback.attachedKey === s.key && t >= s.from - 0.01 && t <= s.to }
  // Whether the plate is on the canvas now: it can come up on a render (a touch marked while paused),
  // so leaving it has to redraw even when the state already said "out".
  const speedShown = useRef(false)
  const [st, setSt] = useState<{ inClip: boolean; inSpeed: boolean; card: PlaybackState['card']; win: string; pulse: number; winN: string }>({ winN: winStep(playback.current.time), pulse: pulseStep(playback.current.time), inClip: inClipAt(playback.current.time), inSpeed: inSpeedAt(playback.current.time), card: playback.current.card, win: followWin(playback.current.time) })
  useEffect(() => playback.subscribe(s => {
    const inClip = inClipAt(s.time), inSpeed = inSpeedAt(s.time), win = followWin(s.time), pulse = pulseStep(s.time), winN = winStep(s.time)
    setSt(p => (p.inClip === inClip && p.inSpeed === inSpeed && inSpeed === speedShown.current && p.card === s.card && p.win === win && p.pulse === pulse && p.winN === winN ? p : { inClip, inSpeed, card: s.card, win, pulse, winN }))
  }), [])
  const [logoTick, setLogoTick] = useState(0) // redraw when a logo finishes loading
  useEffect(() => subscribeAssets(() => setLogoTick(n => n + 1)), [])

  // A slide's flights: how far they have gone since the slide came up, in steps while they fly.
  const flights = st.card?.slide?.flights ?? null
  const [progress, setProgress] = useState(1)
  useLayoutEffect(() => {
    if (!flights) return
    const from = performance.now()
    let raf = 0
    const tick = () => {
      const p = Math.round(flightsProgress((performance.now() - from) / 1000) * 60) / 60
      setProgress(p)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [st.card])

  const inSpeed = inSpeedAt(playback.current.time)
  // Following: the window under the playhead now (a render can come before the subscription's).
  const f = clip ? null : follow ?? null
  const idx = f ? followIdx(playback.current.time) : -1
  const shown = f ? (idx >= 0 ? f.data(f.windows[idx].playId) : null) : null
  const inClip = f ? !!shown : inClipAt(playback.current.time) || st.inClip
  if (f) { scoreboard = shown?.scoreboard ?? null; caption = shown?.caption ?? null; override = undefined; win = shown?.win ?? null }
  speedShown.current = inSpeed
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ctx = prepareCanvas(c, size.w, size.h)
    if (hits) hits.current.boxes = []
    if (st.card) {
      drawCard(ctx, size.w, size.h, st.card, settings.titleCard, lookTheme(settings), assetImage)
      if (st.card.slide) drawSlideMarks(ctx, size.w, size.h, st.card.slide, heatOpacity)
      for (const a of st.card.annotations ?? []) drawAnnotation(ctx, a, size.w, size.h, assetImage)
      if (flights) drawFlights(ctx, size.w, size.h, flights, progress)
      return
    }
    const speedNow = speed && settings.serveSpeed.enabled && inSpeed ? speed : null
    const board = inClip && !override?.scoreboard?.hidden ? scoreboard : null
    const said = inClip && settings.playerCaption.enabled && !override?.playerCaption?.hidden ? caption : null
    const counted = inClip && !f ? count : null
    const form = winForm(settings), winNow = form && inClip && win ? win : null
    const winState = winNow ? winFrameAt(winNow, playback.current.time, settings.winMonitor.scale, size.w / size.h || undefined) : null
    const boxes: Box[] = winNow && form === 'monitor' ? [{ x: 0, y: size.h * (1 - Math.min(1, MONITOR_BAND * settings.winMonitor.scale)), w: size.w, h: size.h, part: 'winProb' }] : []
    drawParts(ctx, size.w, size.h, {
      scoreboard: settings.scoreboard.enabled ? board : null, lineup: settings.lineup.enabled ? board?.lineup : null, progress: settings.progress.enabled ? board : null,
      caption: said, photo: said ? packPhotoImage(said.photo) : null,
      count: settings.clipCount.enabled ? counted : null, marker: settings.markerName.enabled ? counted : null, speed: speedNow, figures: inClip ? figuresPart(settings, caption, override) : null,
      pulse: inClip ? st.pulse / 16 : 0,
      win: winNow && form === 'plate' ? { team: winNow.team, set: winNow.set, color: winNow.color, line: winLineOf(winNow, winShownAt(winNow, playback.current.time)) } : null,
      monitor: form === 'monitor' ? winState?.frame ?? null : null,
    }, settings, lookTheme(settings), undefined, boxes)
    if (hits) hits.current.boxes = boxes.map(b => ({ part: b.part, x: b.x / size.w, y: b.y / size.h, w: b.w / size.w, h: b.h / size.h }))
    if (winState && form === 'monitor' && settings.winMonitor.playPops) drawWinPops(ctx, size.w, size.h, winState.pops, settings.winMonitor.scale)
  }, [size.w, size.h, settings, scoreboard, caption, override, inClip, inSpeed, speed, st.card, logoTick, flights, progress, heatOpacity, st.win, st.pulse, st.winN, win, count?.n, count?.total, count?.marker, count?.name])

  useEffect(() => () => { if (hits) hits.current.boxes = [] }, [hits])

  return <canvas ref={canvas} className="overlay-layer" data-testid="overlay-canvas" style={{ width: size.w, height: size.h }} />
}
