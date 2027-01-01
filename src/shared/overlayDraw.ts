// Drawing for the automatic overlays — the design picked in the M6 review: black plates with
// slanted ends, an accent block for the number, Bahnschrift bold. One renderer for the preview and
// the export. Layout is authored at 720p and scaled by H / 720 × the element's own scale.
import type { ImageLookup } from './annotation'
import type { Ctx } from './court'
import { PROGRESS_POINTS, winForm, DEFAULT_MARKER_LAYOUT, DEFAULT_SCENE_LAYOUT, DEFAULT_VIDEO_LAYOUT, sceneTopLeft, withAccent, type Anchor, type CaptionData, type CaptionStat, type CardKind, type CardLayout, type ClipCount, type ClipOverlayOverride, type LineupData, type LookTheme, type OverlaySettings, type OverlayTheme, type ScoreboardData } from './overlay'
import type { CardStats } from './cardStats'
import { POP_RISE, type WinFrame, type WinPop } from './winProb'
import type { SlideBg } from './reel'


// Bahnschrift has no Japanese: names and titles in Japanese fall through to Yu Gothic / Meiryo.
// A Mac has no Bahnschrift: Arial Narrow, then Hiragino for Japanese.
const OVERLAY_FONT = 'Bahnschrift, "Arial Narrow", "Segoe UI", "Yu Gothic UI", "Yu Gothic", Meiryo, "Hiragino Sans", sans-serif'
const TEXT = '#FFFFFF'
const SUB = '#BDBDBD'
const MUTED = '#8F8F8F'

export function drawScoreboard(ctx: Ctx, W: number, H: number, d: ScoreboardData, s: OverlaySettings['scoreboard'], theme: LookTheme, at?: At, pulse = 0): void {
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  const h = (s.showSets ? 56 : 46) * k, slant = 14 * k, padIn = 20 * k, padOut = 26 * k
  const teamFont = font(19 * k), ptsFont = font(26 * k), setsFont = font(10 * k, 400)

  ctx.save()
  L.begin(ctx)
  const teamW = (t: string) => measure(ctx, t, teamFont, 0.1 * 19 * k)
  // The rotations (S4 / R1): a chip widens its plate by the score, a block stands past each end, a tab hangs below.
  const rot = d.rot && s.rotation ? { at: s.rotation, l: rotLabel(d.rot, 'L'), r: rotLabel(d.rot, 'R'), serving: d.rot.serving } : null
  const chipW = 32 * k, chipIn = rot?.at === 'chip' ? chipW + 9 * k : 0
  const join = 2 * k, end = rot?.at === 'ends' ? 46 * k : 0, tabH = rot?.at === 'tabs' ? 26 * k : 0
  const wL = teamW(d.left) + padIn + padOut + chipIn, wR = teamW(d.right) + padIn + padOut + chipIn
  const ptsL = pad2(d.ptsL), ptsR = pad2(d.ptsR), dash = '—'
  const gap = 8 * k
  const pW = measure(ctx, ptsL, ptsFont, 0), dW = measure(ctx, dash, ptsFont, 0), qW = measure(ctx, ptsR, ptsFont, 0)
  const setsText = `SET ${d.setsL} · ${d.setsR}`
  const centerW = Math.max(pW + dW + qW + gap * 2, s.showSets ? measure(ctx, setsText, setsFont, 0.3 * 10 * k) : 0) + 32 * k
  const total = wL + centerW + wR + end * 2, tall = h + (tabH ? join + tabH : 0)
  const spot = at ? at(total, tall) : place(s.anchor, total, tall, W, H)
  // Burned into the video already: its place is taken (the lineup hangs from it), and nothing is painted.
  if (!spot || d.burned) { ctx.restore(); return }
  const { y } = spot, x = spot.x + end
  // Pulse (0 to 1): the whole board swells a little about its middle, with a glow in the accent.
  if (pulse > 0) {
    const cx = spot.x + total / 2, cy0 = y + tall / 2, z = 1 + 0.15 * pulse
    ctx.translate(cx, cy0); ctx.scale(z, z); ctx.translate(-cx, -cy0)
    ctx.shadowColor = theme.accent; ctx.shadowBlur = 32 * k * pulse
  }

  // Left plate (slanted outer edge), center block, right plate.
  // In the float look a team's plate has its rule in the team's color.
  L.shape(ctx, 'plate', x, y, wL, h, end ? {} : { tl: slant }, { l: !end }, d.colorL)
  L.shape(ctx, 'plate2', x + wL, y, centerW, h)
  const xr = x + wL + centerW
  L.shape(ctx, 'plate', xr, y, wR, h, end ? {} : { br: slant }, { r: !end }, d.colorR)
  // Each team's color (the library's) as a stripe on its plate's inner edge, by the score.
  const stripe = 5 * k
  if (d.colorL) fillRect(ctx, d.colorL, x + wL - stripe, y, stripe, h)
  if (d.colorR) fillRect(ctx, d.colorR, xr, y, stripe, h)

  L.texts(ctx)
  ctx.textBaseline = 'middle'
  text(ctx, d.left, x + padOut, y + h / 2, teamFont, L.text, 0.1 * 19 * k)
  text(ctx, d.right, xr + padIn + chipIn, y + h / 2, teamFont, L.sub, 0.1 * 19 * k)

  const cy = s.showSets ? y + h * 0.4 : y + h / 2
  let px = x + wL + (centerW - (pW + dW + qW + gap * 2)) / 2
  // No mark for who took the rally: an underline read as "serving".
  text(ctx, ptsL, px, cy, ptsFont, L.text, 0)
  px += pW + gap
  text(ctx, dash, px, cy, ptsFont, L.dash, 0)
  px += dW + gap
  text(ctx, ptsR, px, cy, ptsFont, L.text, 0)
  if (s.showSets) {
    const sw = measure(ctx, setsText, setsFont, 0.3 * 10 * k)
    text(ctx, setsText, x + wL + (centerW - sw) / 2, y + h * 0.8, setsFont, L.muted, 0.3 * 10 * k)
  }
  if (rot) for (const left of [true, false]) {
    const on = rot.serving === (left ? 'L' : 'R'), label = left ? rot.l : rot.r, color = left ? d.colorL : d.colorR
    // The serving team's stands out in its color (the accent without one); the receiving team's stays quiet.
    const T = lookOf(withAccent(theme, color), k), ink = on ? T.onAccent : L.sub
    const put = (bx: number, by: number, bw: number, bh: number, size: number) => {
      const f = font(size * k)
      if (on) L.begin(ctx); else L.texts(ctx)
      text(ctx, label, bx + (bw - measure(ctx, label, f, 0)) / 2, by + bh / 2 + 0.5 * k, f, ink, 0)
    }
    if (rot.at === 'chip') {
      const ch = 24 * k, bx = left ? x + wL - 14 * k - chipW : xr + 14 * k, by = y + (h - ch) / 2
      if (on) T.shape(ctx, 'accent', bx, by, chipW, ch)
      else {
        L.begin(ctx)
        ctx.strokeStyle = L.muted; ctx.lineWidth = 1.3 * k
        ctx.strokeRect(bx + 0.65 * k, by + 0.65 * k, chipW - 1.3 * k, ch - 1.3 * k)
      }
      put(bx, by, chipW, ch, 16)
    } else if (rot.at === 'ends') {
      const bw = end - join, bx = left ? spot.x : xr + wR + join, lean = L.cut(slant) / 2
      T.shape(ctx, on ? 'accent' : 'plate2', bx, y, bw, h, left ? { tl: slant } : { br: slant }, { l: left, r: !left }, color)
      put(left ? bx + lean : bx, y, bw - lean, h, 20)
    } else {
      const bw = 46 * k, bx = left ? x + wL - bw : xr, by = y + h + join
      T.shape(ctx, on ? 'accent' : 'plate', bx, by, bw, tabH, left ? { bl: 6 * k } : { br: 6 * k }, {}, color)
      put(bx, by, bw, tabH, 17)
    }
  }
  ctx.restore()
}

const rotLabel = (r: NonNullable<ScoreboardData['rot']>, side: 'L' | 'R'): string => `${r.serving === side ? 'S' : 'R'}${side === 'L' ? r.left : r.right}`

const hasCaptionText = (d: CaptionData) => d.number !== null || !!d.name || !!d.line

// photo: the player's photo (when the caption shows one), put above a caption at the bottom, below one at the top.
// With every text part off (only 写真 on) the photo stands alone at the caption's place.
export function drawCaption(ctx: Ctx, W: number, H: number, d: CaptionData, s: OverlaySettings['playerCaption'], themeIn: LookTheme, photo?: Photo | null, at?: At): void {
  const bare = !hasCaptionText(d)
  if (bare && !(photo && s.photo)) return
  const theme = withAccent(themeIn, d.color) // the player's team's color, when it has one
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  if (bare) {
    const ph = PHOTO_H * k, pw = ph * (photo!.width / photo!.height)
    const spot = at ? at(pw, ph) : place(s.anchor, pw, ph, W, H)
    if (!spot) return
    ctx.save()
    ctx.drawImage(photo!, spot.x, spot.y, pw, ph)
    fillRect(ctx, theme.accent, spot.x, spot.y + ph - 3 * k, pw, 3 * k)
    ctx.restore()
    return
  }
  const h = (d.line && d.name ? 56 : 44) * k, slant = 10 * k
  const numFont = font(26 * k), nameFont = font(19 * k), lineFont = font(11 * k, 400)

  ctx.save()
  L.begin(ctx)
  const numW = d.number !== null ? measure(ctx, String(d.number), numFont, 0) + 30 * k : 0
  const nameW = d.name ? measure(ctx, d.name, nameFont, 0.06 * 19 * k) : 0
  const lineW = d.line ? measure(ctx, d.line, lineFont, 0.2 * 11 * k) : 0
  const plateW = Math.max(nameW, lineW) + 42 * k
  const overlap = numW ? 6 * k : 0
  // The player's figures on a plate of their own right after it: each a label over its percentage,
  // with the count it comes from beside that.
  // The statistics, then the type shares, a plate each.
  const plates = [s.showStats ? d.stats : null, s.showTypes ? d.types : null].filter((l): l is Figure[] => !!l?.length)
    .map(list => ({ list, widths: list.map(c => figureW(ctx, c, k)) }))
  const statGap = FIGURE_GAP * k, statPad = 14 * k, join = 4 * k
  const plateOf = (widths: number[]) => widths.reduce((a, b) => a + b, 0) + statGap * (widths.length - 1) + 2 * statPad + L.cut(slant)
  const total = numW + plateW - overlap + plates.reduce((w, p) => w + join + plateOf(p.widths), 0)
  const spot = at ? at(total, h, photo && s.photo ? (PHOTO_H + PHOTO_GAP) * k : 0) : place(s.anchor, total, h, W, H)
  if (!spot) { ctx.restore(); return }
  const { x, y } = spot

  // Plate first so the number block's slanted edge sits on top of it.
  const px = x + numW - overlap
  L.shape(ctx, 'plate', px, y, plateW, h, { tl: slant, br: 14 * k }, { l: !numW, r: true })
  if (numW) {
    L.shape(ctx, 'accent', x, y, numW, h, { br: slant }, { l: true })
    L.texts(ctx)
    ctx.textBaseline = 'middle'
    const nw = measure(ctx, String(d.number), numFont, 0)
    text(ctx, String(d.number), x + (numW - L.cut(slant) - nw) / 2, y + h / 2, numFont, L.onAccent, 0)
  }
  L.texts(ctx)
  const tx = px + L.cut(slant) + 12 * k
  ctx.textBaseline = 'middle'
  if (d.name && d.line) {
    text(ctx, d.name, tx, y + h * 0.38, nameFont, L.text, 0.06 * 19 * k)
    text(ctx, d.line, tx, y + h * 0.74, lineFont, L.line, 0.2 * 11 * k)
  } else if (d.name) {
    text(ctx, d.name, tx, y + h / 2, nameFont, L.text, 0.06 * 19 * k)
  } else if (d.line) {
    text(ctx, d.line, tx, y + h / 2, lineFont, L.line, 0.2 * 11 * k)
  }
  let sx = px + plateW + join
  for (const p of plates) {
    const w = plateOf(p.widths)
    L.shape(ctx, 'plate', sx, y, w, h, { tl: slant, br: 14 * k }, { r: true })
    let bx = sx + L.cut(slant) + statPad
    p.list.forEach((c, i) => {
      drawFigure(ctx, L, c, bx, y, p.widths[i], h, k)
      bx += p.widths[i] + statGap
    })
    sx += w + join
  }
  if (photo && s.photo) drawCaptionPhoto(ctx, photo, s.anchor, { x, y, w: total, h }, k, theme)
  ctx.restore()
}

// A figure: its label over its percentage, the count it comes from beside that; on an accent block
// when it is the play's own kind.
type Figure = CaptionStat & { on?: boolean }
const FIGURE_GAP = 18
const FIGURE_LABEL = 15 // at 720p; large enough to read from the back of a meeting room
const figureW = (ctx: Ctx, c: Figure, k: number): number => Math.max(measure(ctx, c.label, font(FIGURE_LABEL * k), 0.08 * FIGURE_LABEL * k),
  measure(ctx, c.value, font(27 * k), 0) + (c.count ? 5 * k + measure(ctx, c.count, font(11 * k, 400), 0) : 0))
function drawFigure(ctx: Ctx, L: ReturnType<typeof lookOf>, c: Figure, x: number, y: number, w: number, h: number, k: number): void {
  if (c.on) L.shape(ctx, 'accent', x - 7 * k, y + 2 * k, w + 14 * k, h - 4 * k)
  L.texts(ctx)
  ctx.textBaseline = 'middle'
  const valFont = font(27 * k)
  // The label high up, so the percentage below it can be large.
  text(ctx, c.label, x, y + h * 0.22, font(FIGURE_LABEL * k), c.on ? L.onAccent : L.line, 0.08 * FIGURE_LABEL * k)
  text(ctx, c.value, x, y + h * 0.67, valFont, c.on ? L.onAccent : L.text, 0)
  if (c.count) text(ctx, c.count, x + measure(ctx, c.value, valFont, 0) + 5 * k, y + h * 0.75, font(11 * k, 400), c.on ? L.onAccent : L.sub, 0)
}

// The figures apart from the caption: the statistics and the type shares on one plate, a rule between
// them (split: how many come before it). A row along the top or bottom; a column halfway up a side,
// where a row would reach into the play.
export function drawFigures(ctx: Ctx, W: number, H: number, d: { list: Figure[]; split: number; color?: string }, s: OverlaySettings['figures'], themeIn: LookTheme, at?: At): void {
  const theme = withAccent(themeIn, d.color)
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  const column = s.anchor[0] === 'm'
  const rowH = (column ? 56 : 50) * k, slant = 10 * k, gap = FIGURE_GAP * k, pad = 14 * k
  ctx.save()
  L.begin(ctx)
  const widths = d.list.map(c => figureW(ctx, c, k))
  const inner = column ? Math.max(...widths) : widths.reduce((a, b) => a + b, 0) + gap * (d.list.length - 1)
  const w = inner + 2 * pad + L.cut(slant) * (column ? 2 : 1) // a tall plate's ends both lean in
  const h = column ? rowH * d.list.length : rowH
  const spot = at ? at(w, h) : place(s.anchor, w, h, W, H)
  if (!spot) { ctx.restore(); return }
  const { x, y } = spot
  L.shape(ctx, 'plate', x, y, w, h, { tl: slant, br: 14 * k }, { l: true, r: true })
  let bx = x + L.cut(slant) + pad, by = y
  d.list.forEach((c, i) => {
    if (i === d.split && i > 0) fillRect(ctx, L.sub, column ? bx : bx - gap / 2 - k, column ? by - k : by + 8 * k, column ? inner : 2 * k, column ? 2 * k : rowH - 16 * k)
    drawFigure(ctx, L, c, bx, by, column ? inner : widths[i], rowH, k)
    if (column) by += rowH
    else bx += widths[i] + gap
  })
  ctx.restore()
}

// Both teams' six on a small court seen from above, the net across the middle, as a broadcast shows a
// lineup: the team by the camera (d.near; without a grid, the left-hand one, ours) below it, the other above, each team's
// jerseys where its positions stand (P4 P3 P2 in front, P5 P6 P1 behind). No formation: the positions
// as the rotation has them. A team's color (the library's) fills its discs; without one ours takes the
// accent and the other white. A team faces the net: the one below has its left, P4, on the picture's left;
// the one above has it on the picture's right.
const LOWER_CELL: Record<number, [number, number]> = { 4: [0, 0], 3: [1, 0], 2: [2, 0], 5: [0, 1], 6: [1, 1], 1: [2, 1] } // [column, row]; row 0 is next to the net
const UPPER_CELL: Record<number, [number, number]> = { 2: [0, 1], 3: [1, 1], 4: [2, 1], 1: [0, 0], 6: [1, 0], 5: [2, 0] } // row 1 is next to the net
export function drawLineup(ctx: Ctx, W: number, H: number, d: LineupData, s: OverlaySettings['lineup'], theme: LookTheme, at?: At, minW = 0): void {
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  const pitchX = 40 * k, pitchY = 34 * k, disc = 15 * k, pad = 12 * k, head = 22 * k, netGap = 12 * k
  const half = pitchY * 2, own = pad * 2 + pitchX * 3, w = Math.max(own, minW), h = head * 2 + half * 2 + netGap
  const numFont = font(17 * k), codeFont = font(12 * k, 400)
  const light = paleplates(theme)
  const spot = at ? at(w, h) : place(s.anchor, w, h, W, H)
  if (!spot) return
  const { x, y } = spot
  ctx.save()
  L.begin(ctx)
  L.shape(ctx, 'plate', x, y, w, h, { tl: 12 * k, br: 12 * k }, { l: true, r: true })
  L.texts(ctx)
  ctx.textBaseline = 'middle'
  const gx = x + (w - own) / 2 + pad, floor = light ? '#E4E4E4' : mix(theme.base, '#FFFFFF', 0.1)
  const upTop = y + head, lowTop = upTop + half + netGap
  fillRect(ctx, floor, gx - 4 * k, upTop, pitchX * 3 + 8 * k, half)
  fillRect(ctx, floor, gx - 4 * k, lowTop, pitchX * 3 + 8 * k, half)
  fillRect(ctx, L.sub, x + 6 * k, upTop + half + netGap / 2 - 1 * k, w - 12 * k, 2 * k) // the net
  const down = d.near === 'right' ? d.right : d.left, up = d.near === 'right' ? d.left : d.right // the camera's side below the net
  text(ctx, up.code, gx, y + head / 2 + 1 * k, codeFont, L.sub, 0.2 * 12 * k)
  text(ctx, down.code, gx, lowTop + half + head / 2 - 1 * k, codeFont, L.text, 0.2 * 12 * k)
  const dot = (cx: number, cy: number, n: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath(); ctx.arc(cx, cy, disc, 0, Math.PI * 2); ctx.fill()
    ctx.textAlign = 'center'
    text(ctx, String(n), cx, cy + 1 * k, numFont, onColor(fill), 0)
    ctx.textAlign = 'left'
  }
  // Without team colors ours (the scoreboard's left) takes the accent and the other white, wherever each stands.
  const leftFill = d.left.color ?? theme.accent, rightFill = d.right.color ?? (light ? '#444444' : '#FFFFFF')
  const lower = d.near === 'right' ? rightFill : leftFill, upper = d.near === 'right' ? leftFill : rightFill
  up.jerseys.forEach((n, i) => { const [c, r] = UPPER_CELL[i + 1]; dot(gx + pitchX * c + pitchX / 2, upTop + pitchY * r + pitchY / 2, n, upper) })
  down.jerseys.forEach((n, i) => { const [c, r] = LOWER_CELL[i + 1]; dot(gx + pitchX * c + pitchX / 2, lowTop + pitchY * r + pitchY / 2, n, lower) })
  ctx.restore()
}

// The set's last points as slanted tiles set side by side, oldest first: a row for each team with a tile
// where it took the point, dark where the other did, so a run reads as a band of one color. The latest
// one is outlined. Halfway up a side it stands as a column, one point under the other. Tiles are straight
// in the looks without a slant. A board with no point yet keeps its empty tiles.
// s.whole: all of the set's points in smaller tiles, the column folded into two strips. The room is that of
// a set to 25-23 (the fifth: 15-13) from the first rally on, so that its length tells nothing of how the set
// ends; a longer set adds tiles, and the plate is made smaller only where it would leave the picture.
export function drawProgress(ctx: Ctx, W: number, H: number, d: ScoreboardData, s: OverlaySettings['progress'], theme: LookTheme, at?: At): void {
  if (!d.points) return
  const whole = !!s.whole, points = whole ? d.points : d.points.slice(-PROGRESS_POINTS), column = s.anchor[0] === 'm'
  const slots = whole ? Math.max(d.setsL + d.setsR === 4 ? 28 : 48, points.length) : PROGRESS_POINTS
  const strips = whole && column ? 2 : 1, rows = Math.ceil(slots / strips) // rows: the places along a strip
  // At 720p and 100%: the tile, its lean and its step, the numbers, the codes, a row's height and the way between its two lines.
  const z = whole
    ? column ? { tw: 27, th: 15, cut: 5, step: 16.5, num: 12, code: 12, h: 0, rowY: 0 } : { tw: 19, th: 22, cut: 4.5, step: 20.5, num: 12, code: 14, h: 58, rowY: 24 }
    : column ? { tw: 46, th: 27.5, cut: 11, step: 29.5, num: 16, code: 14, h: 0, rowY: 0 } : { tw: 30, th: 30, cut: 7, step: 32, num: 16, code: 16, h: 76, rowY: 32 }
  let k = (H / 720) * s.scale
  if (whole && !column) {
    ctx.save()
    lookOf(theme, k).begin(ctx)
    const codes = Math.max(measure(ctx, d.left, font(z.code * k), 0), measure(ctx, d.right, font(z.code * k), 0))
    ctx.restore()
    k *= Math.min(1, (W - H * 0.05) / (codes + (62 + z.step * rows) * k)) // 62: the ends, the lean and the space after the codes
  }
  const L = lookOf(theme, k), light = paleplates(theme)
  const codeFont = font(z.code * k)
  ctx.save()
  L.begin(ctx)
  const codeL = measure(ctx, d.left, codeFont, 0), codeR = measure(ctx, d.right, codeFont, 0)
  const tw = z.tw * k, th = z.th * k, cut = L.cut(z.cut * k), step = z.step * k
  const slant = L.cut(18 * k), pad = 20 * k
  // A column: its two halves, as wide as the longer code. A row: the codes, then the tiles, leaning with the plate.
  const half = Math.max(tw + 8 * k, codeL + 8 * k, codeR + 8 * k), rowY = z.rowY * k
  const h = column ? 36 * k + step * rows : z.h * k, lean = slant * rowY / h
  const x0 = pad + lean + Math.max(codeL, codeR) + 12 * k
  const strip = half * 2 + 10 * k // from one strip to the next
  const w = column ? half * 2 + strip * (strips - 1) + 16 * k : x0 + step * rows + pad
  const spot = at ? at(w, h) : place(s.anchor, w, h, W, H)
  if (!spot) { ctx.restore(); return }
  const { x, y } = spot
  L.shape(ctx, 'plate', x, y, w, h, column ? {} : { tl: slant, br: slant }, { l: true, r: true })
  const centre = (side: 'L' | 'R', i: number): [number, number] => column
    ? [x + 8 * k + strip * Math.floor(i / rows) + (side === 'L' ? half / 2 : half * 1.5), y + 32 * k + step * (i % rows + 0.5)]
    : [x + x0 + step * (i + 0.5) + (side === 'L' ? lean / 2 : -lean / 2), y + h / 2 + (side === 'L' ? -rowY / 2 : rowY / 2)]
  const tile = (cx: number, cy: number, grow: number, color: string) => {
    const a = tw / 2 + grow, b = th / 2 + grow, c = (cut / 2) * (b / (th / 2))
    fillPoly(ctx, color, [[cx - a + c, cy - b], [cx + a + c, cy - b], [cx + a - c, cy + b], [cx - a - c, cy + b]])
  }
  L.texts(ctx)
  ctx.textBaseline = 'middle'
  if (column) {
    for (let i = 0; i < strips; i++) {
      text(ctx, d.left, centre('L', i * rows)[0] - codeL / 2, y + 17 * k, codeFont, L.text, 0)
      text(ctx, d.right, centre('R', i * rows)[0] - codeR / 2, y + 17 * k, codeFont, L.sub, 0)
    }
  } else {
    text(ctx, d.left, x + pad + lean, centre('L', 0)[1], codeFont, L.text, 0)
    text(ctx, d.right, x + pad, centre('R', 0)[1], codeFont, L.sub, 0)
  }
  L.begin(ctx)
  // Without team colors ours takes the accent and the other white (dark on pale plates), as in the lineup.
  const fill = { L: d.colorL ?? theme.accent, R: d.colorR ?? (light ? '#444444' : '#FFFFFF') }
  const empty = light ? '#E4E4E4' : theme.look === 'float' ? 'rgba(0,0,0,0.35)' : mix(theme.base, '#FFFFFF', 0.1)
  for (let i = 0; i < rows * strips; i++) {
    const p = points[i]
    for (const side of ['L', 'R'] as const) if (p?.side !== side) tile(...centre(side, i), 0, empty)
  }
  // The latest last, so that its outline lies over its neighbours.
  points.forEach((p, i, all) => {
    const [cx, cy] = centre(p.side, i), last = i === all.length - 1, color = fill[p.side]
    if (last) { tile(cx, cy, (whole ? 3 : 4) * k, light ? '#111111' : '#FFFFFF'); tile(cx, cy, (whole ? 1 : 1.5) * k, light ? '#FFFFFF' : theme.base) }
    tile(cx, cy, 0, color)
    const f = font((last ? z.num * 1.125 : z.num) * k), n = String(p.n)
    text(ctx, n, cx - measure(ctx, n, f, 0) / 2, cy + 1 * k, f, onColor(color), 0)
  })
  ctx.restore()
}

// A serve's speed on its own plate: an accent block saying what it is, the number large on the plate.
// color: the serving team's, as the accent.
export function drawServeSpeed(ctx: Ctx, W: number, H: number, kmh: number, s: OverlaySettings['serveSpeed'], themeIn: LookTheme, color?: string, at?: At): void {
  const theme = withAccent(themeIn, color)
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  const h = 50 * k, slant = 12 * k
  const tagFont = font(11 * k, 400), numFont = font(30 * k), unitFont = font(13 * k, 400)
  const tag1 = 'SERVE', tag2 = 'SPEED', num = String(Math.round(kmh)), unit = 'km/h'
  ctx.save()
  L.begin(ctx)
  const tagW = Math.max(measure(ctx, tag1, tagFont, 0.2 * 11 * k), measure(ctx, tag2, tagFont, 0.2 * 11 * k)) + 30 * k
  const nW = measure(ctx, num, numFont, 0), uW = measure(ctx, unit, unitFont, 0.05 * 13 * k)
  const plateW = nW + 6 * k + uW + 40 * k
  const total = tagW + plateW - 6 * k
  const spot = at ? at(total, h) : place(s.anchor, total, h, W, H)
  if (!spot) { ctx.restore(); return }
  const { x, y } = spot
  const px = x + tagW - 6 * k
  L.shape(ctx, 'plate', px, y, plateW, h, { tl: slant, br: slant }, { r: true })
  L.shape(ctx, 'accent', x, y, tagW, h, { tl: slant, br: slant }, { l: true })
  L.texts(ctx)
  ctx.textBaseline = 'middle'
  const sx = x + L.cut(slant) + (L.cut(slant) ? 6 : 14) * k
  text(ctx, tag1, sx, y + h * 0.36, tagFont, L.onAccent, 0.2 * 11 * k)
  text(ctx, tag2, sx, y + h * 0.68, tagFont, L.onAccent, 0.2 * 11 * k)
  const nx = px + L.cut(slant) + 12 * k
  text(ctx, num, nx, y + h / 2, numFont, L.text, 0)
  text(ctx, unit, nx + nW + 6 * k, y + h * 0.58, unitFont, L.sub, 0.05 * 13 * k)
  ctx.restore()
}

// The team's chance of winning the set (shared/winProb.ts) on its own plate: an accent block saying
// what it is and which set, the chance large, and the set's line so far beside it, growing touch by
// touch (above the dashed middle the team is ahead in the chances). color: the team's, as the accent.
export interface WinPlate { team: string; set: number; line: number[]; color?: string }
export function drawWinProb(ctx: Ctx, W: number, H: number, d: WinPlate, s: OverlaySettings['winProb'], themeIn: LookTheme, at?: At): void {
  const theme = withAccent(themeIn, d.color)
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  const h = 58 * k, slant = 12 * k
  const tagFont = font(11 * k, 400), setFont = font(13 * k), numFont = font(30 * k), codeFont = font(12 * k, 400)
  const p = d.line.length ? d.line[d.line.length - 1] : 0.5, num = `${Math.round(p * 100)}%`
  ctx.save()
  L.begin(ctx)
  const tagW = Math.max(measure(ctx, 'WIN', tagFont, 0.2 * 11 * k), measure(ctx, 'PROB.', tagFont, 0.2 * 11 * k), measure(ctx, `SET ${d.set}`, setFont, 0)) + 30 * k
  const numW = Math.max(measure(ctx, '100%', numFont, 0), measure(ctx, d.team, codeFont, 0.2 * 12 * k))
  const chartW = 150 * k, plateW = numW + chartW + 46 * k
  const total = tagW + plateW - 6 * k
  const spot = at ? at(total, h) : place(s.anchor, total, h, W, H)
  if (!spot) { ctx.restore(); return }
  const { x, y } = spot
  const px = x + tagW - 6 * k
  L.shape(ctx, 'plate', px, y, plateW, h, { tl: slant, br: slant }, { r: true })
  L.shape(ctx, 'accent', x, y, tagW, h, { tl: slant, br: slant }, { l: true })
  L.texts(ctx)
  ctx.textBaseline = 'middle'
  const sx = x + L.cut(slant) + (L.cut(slant) ? 6 : 14) * k
  text(ctx, 'WIN', sx, y + h * 0.24, tagFont, L.onAccent, 0.2 * 11 * k)
  text(ctx, 'PROB.', sx, y + h * 0.48, tagFont, L.onAccent, 0.2 * 11 * k)
  text(ctx, `SET ${d.set}`, sx, y + h * 0.76, setFont, L.onAccent, 0)
  const nx = px + L.cut(slant) + 12 * k
  text(ctx, d.team, nx, y + h * 0.27, codeFont, L.sub, 0.2 * 12 * k)
  text(ctx, num, nx, y + h * 0.64, numFont, L.text, 0)
  // The line: as many points as there are so far across the chart's width.
  const cx = nx + numW + 12 * k, cy = y + 8 * k, cw = chartW, ch = h - 16 * k, mid = cy + ch / 2
  const pts = d.line.map((v, i) => [cx + (d.line.length > 1 ? (i / (d.line.length - 1)) * cw : cw), cy + (1 - v) * ch] as const)
  ctx.shadowColor = 'transparent'
  if (pts.length > 1) {
    const area = new Path2D()
    area.moveTo(pts[0][0], mid)
    for (const [a, b] of pts) area.lineTo(a, b)
    area.lineTo(pts[pts.length - 1][0], mid)
    area.closePath()
    for (const [top, color, alpha] of [[true, L.line, 0.45], [false, L.muted, 0.35]] as const) {
      ctx.save()
      ctx.beginPath(); ctx.rect(cx - 1, top ? cy - 1 : mid, cw + 2, ch / 2 + 1); ctx.clip()
      ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fill(area)
      ctx.restore()
    }
  }
  ctx.strokeStyle = L.dash; ctx.lineWidth = 1 * k; ctx.setLineDash([3 * k, 3 * k])
  ctx.beginPath(); ctx.moveTo(cx, mid); ctx.lineTo(cx + cw, mid); ctx.stroke()
  ctx.setLineDash([])
  if (pts.length > 1) {
    ctx.strokeStyle = L.text; ctx.lineWidth = 1.6 * k; ctx.lineJoin = 'round'
    ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke()
  }
  const [ex, ey] = pts.length ? pts[pts.length - 1] : [cx + cw, mid]
  ctx.fillStyle = theme.accent
  ctx.beginPath(); ctx.arc(ex, ey, 3.2 * k, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

// The win probability's monitor (shared/winProb.ts), shown instead of the plate above: no box, laid
// across the bottom of the picture (a quarter of it at size 1) over a shade that darkens toward the bottom
// edge. A white line runs through the whole set, start to end; a red upright marker follows where the video is
// (d.pos), and the line still to come is fainter. The chance now stands large on the right, the last touch's
// change under it.
// Drawn under the other parts; clear: how much of each side the parts in the bottom corners take, which the
// line and the number keep out of (monitorClear).
const MONITOR_GREEN = '#3CFF8F', MONITOR_RED = '#FF5A5A', MARKER_RED = '#FF2B3D'
export const MONITOR_BAND = 0.25 // the share of the picture's height at size 1
export function drawWinMonitor(ctx: Ctx, W: number, H: number, d: WinFrame, s: OverlaySettings['winMonitor'], clear: { left: number; right: number } = { left: 0, right: 0 }): void {
  const k = H / 720, bh = Math.min(H, H * MONITOR_BAND * s.scale), top = H - bh
  if (!(k > 0) || !(bh > 0) || !d.values.length) return // nothing to draw on
  const u = bh / 180 // the band's own unit: its type and line grow with it
  ctx.save()
  ctx.shadowColor = 'transparent'
  // The shade: clear at the top of the band, dark at the bottom edge.
  const shade = ctx.createLinearGradient(0, top, 0, H)
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(0.5, 'rgba(0,0,0,0.4)'); shade.addColorStop(1, 'rgba(0,0,0,0.72)')
  ctx.fillStyle = shade; ctx.fillRect(0, top, W, bh)
  // The number's column on the right; the line runs up to it.
  const numW = 230 * u, pad = 24 * k
  const lx = Math.max(pad, clear.left), edge = W - Math.max(pad, clear.right), rx = edge - numW, ly0 = top + bh * 0.12, ly1 = H - bh * 0.1
  const yOf = (v: number) => ly1 - v * (ly1 - ly0)
  // The 50% line, faint and dashed.
  ctx.setLineDash([6 * u, 8 * u]); ctx.lineWidth = 1.5 * u; ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.beginPath(); ctx.moveTo(lx, yOf(0.5)); ctx.lineTo(rx, yOf(0.5)); ctx.stroke(); ctx.setLineDash([])
  // The set's line: what the video has reached in full white, the rest fainter.
  const v = d.values, end = Math.max(1, v.length - 1), pos = Math.max(0, Math.min(v.length - 1, d.pos))
  const i0 = Math.floor(pos), here = v[i0] + ((v[i0 + 1] ?? v[i0]) - v[i0]) * (pos - i0)
  const xAt = (i: number) => lx + ((rx - lx) * i) / end
  const mx = xAt(pos), my = yOf(here)
  const line = (pts: [number, number][]) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke() }
  const all = v.map((q, i): [number, number] => [xAt(i), yOf(q)])
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = 2.5 * u
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 5 * u
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; line([[mx, my], ...all.slice(i0 + 1)])
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3 * u; line([...all.slice(0, i0 + 1), [mx, my]])
  // The marker: the red upright, and a dot where it meets the line.
  ctx.lineCap = 'butt'; ctx.lineWidth = 3 * u; ctx.strokeStyle = MARKER_RED
  line([[mx, top + bh * 0.04], [mx, H]])
  ctx.fillStyle = MARKER_RED; ctx.beginPath(); ctx.arc(mx, my, 7 * u, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#FFFFFF'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(mx, my, 3.5 * u, 0, Math.PI * 2); ctx.fill()
  // The number column: what it is, the chance, the last touch's change while it is fresh.
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 8 * u
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
  const nx = edge, mid = top + bh * 0.52
  text(ctx, `${d.team}  ·  SET ${d.set}  WIN PROB.`, nx, mid - 50 * u, font(15 * u), 'rgba(255,255,255,0.85)', 0) // no letter spacing: text() spaces left to right only
  text(ctx, `${Math.round(d.p * 100)}%`, nx, mid, font(64 * u), '#FFFFFF', 0)
  if (d.delta !== null && Math.round(d.delta * 100)) text(ctx, ptsText(d.delta), nx, mid + 50 * u, font(24 * u), d.delta > 0 ? MONITOR_GREEN : MONITOR_RED, 0)
  ctx.restore()
}
export const ptsText = (delta: number) => { const r = Math.round(delta * 100); return `${r > 0 ? '+' : '−'}${Math.abs(r)}pts` }

// The change of a touch above the player who made it: it rises a little and fades out.
export function drawWinPops(ctx: Ctx, W: number, H: number, pops: WinPop[], scale = 1): void {
  const k = (H / 720) * scale
  if (!(k > 0) || !pops.length) return
  ctx.save()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  for (const p of pops) {
    // Shown at once (bigger for its first step), then it rises and fades over the last third.
    const rise = p.age * POP_RISE * k, alpha = p.age > 0.65 ? Math.max(0, (1 - p.age) / 0.35) : 1
    const grow = p.age === 0 ? 1.15 : 1
    const fs = 30 * k * grow, tone = p.delta > 0 ? MONITOR_GREEN : MONITOR_RED
    const label = ptsText(p.delta), x = p.at.x * W, yy = p.at.y * H - rise
    ctx.globalAlpha = alpha
    ctx.font = font(fs)
    ctx.lineWidth = 5 * k; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.75)'
    ctx.strokeText(label, x, yy)
    ctx.shadowColor = tone; ctx.shadowBlur = 10 * k
    ctx.fillStyle = tone; ctx.fillText(label, x, yy)
    ctx.shadowBlur = 0
  }
  ctx.restore()
}

// The clip's place in its marker group: the marker's number on the accent block (none for unmarked
// clips), then "2 / 5" on the plate.
export function drawClipCount(ctx: Ctx, W: number, H: number, d: ClipCount, s: OverlaySettings['clipCount'], theme: LookTheme, at?: At): void {
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  const h = 40 * k, slant = 10 * k
  const tagFont = font(22 * k), numFont = font(24 * k), ofFont = font(16 * k, 400)
  const tag = d.marker === null ? '' : String(d.marker), num = String(d.n), of = ` / ${d.total}`
  ctx.save()
  L.begin(ctx)
  const tagW = tag ? measure(ctx, tag, tagFont, 0) + 26 * k : 0
  const nW = measure(ctx, num, numFont, 0), oW = measure(ctx, of, ofFont, 0)
  const plateW = nW + oW + 32 * k
  const total = tagW ? tagW + plateW - 6 * k : plateW
  const spot = at ? at(total, h) : place(s.anchor, total, h, W, H)
  if (!spot) { ctx.restore(); return }
  const { x, y } = spot
  const px = tagW ? x + tagW - 6 * k : x
  L.shape(ctx, 'plate', px, y, plateW, h, { tl: slant, br: slant }, { r: true, l: !tagW })
  if (tagW) L.shape(ctx, 'accent', x, y, tagW, h, { tl: slant, br: slant }, { l: true })
  L.texts(ctx)
  ctx.textBaseline = 'middle'
  if (tagW) { ctx.textAlign = 'center'; text(ctx, tag, x + tagW / 2 - 3 * k, y + h / 2, tagFont, L.onAccent, 0); ctx.textAlign = 'left' }
  const nx = px + L.cut(slant) + (L.cut(slant) ? 8 : 14) * k
  text(ctx, num, nx, y + h / 2, numFont, L.text, 0)
  text(ctx, of, nx + nW, y + h * 0.54, ofFont, L.sub, 0)
  ctx.restore()
}

// The marker's name: its number on the accent block (when the clip has one), then the name on the plate.
// Nothing without a name. counted: the clip count in the same place, on the same plate ("2 / 5" after the name).
export function drawMarkerName(ctx: Ctx, W: number, H: number, d: ClipCount, s: OverlaySettings['markerName'], theme: LookTheme, at?: At, counted = false): void {
  if (!d.name) return
  const k = (H / 720) * s.scale, L = lookOf(theme, k)
  const h = 40 * k, slant = 10 * k
  const tagFont = font(22 * k), nameFont = font(22 * k)
  const tag = d.marker === null ? '' : String(d.marker)
  ctx.save()
  L.begin(ctx)
  const tagW = tag ? measure(ctx, tag, tagFont, 0) + 26 * k : 0
  const nameW = measure(ctx, d.name, nameFont, 0.04 * 22 * k)
  const numFont = font(20 * k), ofFont = font(14 * k, 400), num = String(d.n), of = ` / ${d.total}`
  const nW = counted ? measure(ctx, num, numFont, 0) : 0
  const countW = counted ? 16 * k + nW + measure(ctx, of, ofFont, 0) : 0
  const plateW = nameW + countW + 36 * k
  const total = tagW ? tagW + plateW - 6 * k : plateW
  const spot = at ? at(total, h) : place(s.anchor, total, h, W, H)
  if (!spot) { ctx.restore(); return }
  const { x, y } = spot
  const px = tagW ? x + tagW - 6 * k : x
  L.shape(ctx, 'plate', px, y, plateW, h, { tl: slant, br: slant }, { r: true, l: !tagW })
  if (tagW) L.shape(ctx, 'accent', x, y, tagW, h, { tl: slant, br: slant }, { l: true })
  L.texts(ctx)
  ctx.textBaseline = 'middle'
  if (tagW) { ctx.textAlign = 'center'; text(ctx, tag, x + tagW / 2 - 3 * k, y + h / 2, tagFont, L.onAccent, 0); ctx.textAlign = 'left' }
  const tx = px + L.cut(slant) + (L.cut(slant) ? 10 : 16) * k
  text(ctx, d.name, tx, y + h / 2, nameFont, L.text, 0.04 * 22 * k)
  if (counted) {
    const cx = tx + nameW + 16 * k
    text(ctx, num, cx, y + h / 2, numFont, L.text, 0)
    text(ctx, of, cx + nW, y + h * 0.54, ofFont, L.sub, 0)
  }
  ctx.restore()
}

type Photo = CanvasImageSource & { width: number; height: number }
const PHOTO_H = 132, PHOTO_GAP = 6 // at 720p

// Where a part goes, given its size (and the room it needs beyond it, away from the frame's edge:
// the caption's photo). null: only measured, nothing drawn.
export type At = (w: number, h: number, beyond?: number) => { x: number; y: number } | null

// What is on screen with a clip. A part is there when given.
export interface ScreenParts {
  scoreboard?: ScoreboardData | null
  pulse?: number // 0 to 1: the scoreboard's swell before a serve (overlay.ts pulseAt)
  lineup?: LineupData | null
  progress?: ScoreboardData | null // the set's last points (its points, codes and colors)
  caption?: CaptionData | null
  photo?: Photo | null // the caption's
  count?: ClipCount | null // the clip count
  marker?: ClipCount | null // the marker's name
  speed?: { kmh: number; color?: string } | null
  figures?: { list: Figure[]; split: number; color?: string } | null
  win?: WinPlate | null // the set's win probability
  monitor?: WinFrame | null // the same as a monitor, as it shows now
}

// The standalone figures of a clip's caption data; they hide with the clip's caption.
export function figuresPart(o: OverlaySettings, caption: CaptionData | null | undefined, override?: ClipOverlayOverride): ScreenParts['figures'] {
  if (!o.figures.enabled || override?.playerCaption?.hidden || !caption) return null
  const stats = (o.figures.stats ? caption.stats : null) ?? [], types = (o.figures.types ? caption.types : null) ?? []
  return stats.length || types.length ? { list: [...stats, ...types], split: stats.length, color: caption.color } : null
}

// The parts a clip has on screen under the video's settings and the clip's own switches.
export function clipParts(o: OverlaySettings, d: { scoreboard?: ScoreboardData | null; caption?: CaptionData | null } | null,
  override: ClipOverlayOverride | undefined, count: ClipCount | null | undefined, speed: ScreenParts['speed'], photoOf: (c: CaptionData) => Photo | null | undefined): ScreenParts {
  const board = override?.scoreboard?.hidden ? null : d?.scoreboard ?? null
  const caption = o.playerCaption.enabled && !override?.playerCaption?.hidden ? d?.caption ?? null : null
  return {
    scoreboard: o.scoreboard.enabled ? board : null, lineup: o.lineup.enabled ? board?.lineup : null, progress: o.progress.enabled ? board : null,
    caption, photo: caption ? photoOf(caption) : null,
    count: o.clipCount.enabled ? count : null, marker: o.markerName.enabled ? count : null,
    speed: o.serveSpeed.enabled ? speed : null, figures: figuresPart(o, d?.caption, override),
  }
}

// The sides of the monitor's band taken by the parts in the bottom corners. A player's caption set there keeps
// the same room whether or not it is on and however short the name, so the line doesn't shift between clips.
const CAPTION_ROOM = 0.22 // of the picture's width
function monitorClear(W: number, H: number, o: OverlaySettings, boxes: Box[]): { left: number; right: number } {
  const top = H * (1 - MONITOR_BAND * o.winMonitor.scale), gap = H * 0.02, cap = o.playerCaption
  const room = (a: Anchor) => (cap.enabled && cap.anchor === a ? W * CAPTION_ROOM : 0)
  const low = boxes.filter(b => b.y + b.h > top && b.y > H / 2)
  return {
    left: Math.max(room('bl'), ...low.filter(b => b.x < W * 0.1).map(b => b.x + b.w + gap)),
    right: Math.max(room('br'), ...low.filter(b => b.x + b.w > W * 0.9).map(b => W - b.x + gap)),
  }
}

// Every part drawn, so that those set to the same place don't cover each other: they line up from
// the frame's edge inwards, and some become one: the marker's name takes the clip count onto its
// plate, the lineup hangs from the scoreboard at its width, and the serve speed joins the caption's
// side. The speed comes up during the clip, so it is placed last and moves nothing else.
// only: draw just the speed, just the win probability, or all but those two (the export has them on
// layers of their own), or none. boxes: filled with where each part is.
export function drawParts(ctx: Ctx, W: number, H: number, p: ScreenParts, o: OverlaySettings, theme: LookTheme, only?: 'speed' | 'win' | 'rest' | 'none', boxes?: Box[]): void {
  const gap = H * 0.008, used: Partial<Record<Anchor, number>> = {}
  let part: ScreenPart = 'scoreboard' // being drawn, for its box
  let sb: (Box & { anchor: Anchor }) | null = null, cap: Box | null = null, figs: Box | null = null, last: Anchor | null = null
  // The next free spot at an anchor. join: right against the part before it.
  const stack = (anchor: Anchor, paint: boolean, keep?: (b: Box) => void, join = false): At => (w, h, beyond = 0) => {
    const base = place(anchor, w, h, W, H), before = used[anchor]
    const off = before === undefined ? 0 : before + (join ? 0 : gap)
    const spot = { x: base.x, y: anchor[0] === 't' ? base.y + off : base.y - off }
    used[anchor] = off + h + beyond
    last = anchor
    keep?.({ ...spot, w, h })
    boxes?.push({ x: spot.x, y: anchor[0] === 't' ? spot.y : spot.y - beyond, w, h: h + beyond, part })
    return paint ? spot : null
  }
  const rest = only !== 'speed' && only !== 'win' && only !== 'none'
  // The win probability's monitor lies across the bottom, under every other part (it changes during the clip, like the plate).
  if (p.monitor && (only === undefined || only === 'win')) {
    const taken: Box[] = []
    drawParts(ctx, W, H, { ...p, monitor: null, speed: null }, o, theme, 'none', taken) // the speed comes and goes: it moves nothing
    drawWinMonitor(ctx, W, H, p.monitor, o.winMonitor, monitorClear(W, H, o, taken))
  }
  if (p.scoreboard) drawScoreboard(ctx, W, H, p.scoreboard, o.scoreboard, theme, stack(o.scoreboard.anchor, rest, b => { sb = { ...b, anchor: o.scoreboard.anchor } }), o.scoreboard.pulse ? p.pulse : 0)
  // The whole set's row reaches over the corners of its edge: it takes the edge itself (beyond a scoreboard there), and the
  // other parts stand beyond it, so that it stays put while they come and go. Over the monitor's band it comes after them.
  const pa = o.progress.anchor, edge = (['l', 'c', 'r'] as const).map(c => `${pa[0]}${c}` as Anchor)
  const wide = !!p.progress?.points && !!o.progress.whole && pa[0] !== 'm', overBand = pa[0] === 'b' && winForm(o) === 'monitor'
  const wideRow = (from: number) => {
    const taken = Math.max(from, ...edge.map(a => used[a] ?? 0))
    if (taken) used[pa] = taken
    part = 'progress'
    drawProgress(ctx, W, H, p.progress!, o.progress, theme, stack(pa, rest))
    for (const a of edge) used[a] = used[pa]
    last = null // nothing hangs from the scoreboard past the row
  }
  if (wide && !overBand) wideRow(0)
  if (p.lineup) {
    part = 'lineup'
    const board = sb as (Box & { anchor: Anchor }) | null
    const hung = !!board && board.anchor === o.lineup.anchor && last === o.lineup.anchor
    drawLineup(ctx, W, H, p.lineup, o.lineup, theme, stack(o.lineup.anchor, rest, undefined, hung), hung ? board!.w : 0)
  }
  part = 'playerCaption'
  if (p.caption) drawCaption(ctx, W, H, p.caption, o.playerCaption, theme, p.photo, stack(o.playerCaption.anchor, rest, b => { if (hasCaptionText(p.caption!)) cap = b })) // the speed joins a plate, not a photo alone
  part = 'figures'
  if (p.figures) drawFigures(ctx, W, H, p.figures, o.figures, theme, stack(o.figures.anchor, rest, b => { figs = b }))
  // The cards' マーカー番号 switch is also the clip count's and the marker name's.
  const shown = (c: ClipCount) => (o.titleCard.showMarkerNumber === false ? { ...c, marker: null } : c)
  const one = !!p.marker?.name && !!p.count && o.markerName.anchor === o.clipCount.anchor
  part = 'markerName'
  if (p.marker) drawMarkerName(ctx, W, H, shown(p.marker), o.markerName, theme, stack(o.markerName.anchor, rest), one)
  part = 'clipCount'
  if (p.count && !one) drawClipCount(ctx, W, H, shown(p.count), o.clipCount, theme, stack(o.clipCount.anchor, rest))
  part = 'progress'
  if (wide) {
    if (overBand) wideRow(H * MONITOR_BAND * o.winMonitor.scale - H * 0.025 + gap)
  } else if (p.progress) {
    // Over the band of the win probability's monitor, whose line would run behind it.
    const a = o.progress.anchor
    if (a[0] === 'b' && winForm(o) === 'monitor') used[a] = Math.max(used[a] ?? 0, H * MONITOR_BAND * o.winMonitor.scale - H * 0.025)
    if (a[0] !== 'm') drawProgress(ctx, W, H, p.progress, o.progress, theme, stack(a, rest))
    else {
      // The column reaches far up and down its side: it keeps between the parts in the side's corners (the lineup
      // under the scoreboard), a little smaller where it has to, and beside the figures when they stand there too.
      // The serve speed comes up later on top of its corner's parts: its room is kept, unless it joins the caption.
      const sp = o.serveSpeed, room = (c: Anchor) => (sp.enabled && sp.anchor === c && o.playerCaption.anchor !== c ? 50 * (H / 720) * sp.scale + gap : 0)
      const m = H * 0.025, end = (c: Anchor) => (used[c] === undefined ? m : m + used[c]! + gap) + room(c)
      const top = end(`t${a[1]}` as Anchor), band = winForm(o) === 'monitor' ? H * MONITOR_BAND * o.winMonitor.scale + gap : 0
      const bottom = H - Math.max(end(`b${a[1]}` as Anchor), band)
      const f = figs as Box | null, inward = f && o.figures.anchor === a ? f.w + gap : 0
      let tall = 0
      drawProgress(ctx, W, H, p.progress, o.progress, theme, (_w, h) => { tall = h; return null })
      const fit = tall ? Math.min(1, Math.max(0.5, (bottom - top) / tall)) : 1
      drawProgress(ctx, W, H, p.progress, { ...o.progress, scale: o.progress.scale * fit }, theme, (w, h) => {
        const base = place(a, w, h, W, H)
        const spot = { x: base.x + (a[1] === 'l' ? inward : -inward), y: Math.max(top, Math.min(base.y, bottom - h)) }
        boxes?.push({ ...spot, w, h, part })
        return rest ? spot : null
      })
    }
  }
  // The win probability changes during the clip (the export has a layer per touch): after the rest, before the speed, so it moves neither.
  part = 'winProb'
  if (p.win) drawWinProb(ctx, W, H, p.win, o.winProb, theme, stack(o.winProb.anchor, only === undefined || only === 'win'))
  if (p.speed && only !== 'rest' && only !== 'win') {
    part = 'serveSpeed'
    const anchor = o.serveSpeed.anchor, c = cap as Box | null
    const s = o.serveSpeed
    let at = stack(anchor, only !== 'none')
    if (c && anchor === o.playerCaption.anchor) {
      // As tall as the caption, on its free side; stacked as usual when the frame has no room there.
      const joined = { ...s, scale: c.h / (50 * (H / 720)) }, stacked = at, join = 4 * (H / 720)
      let fits = false
      const beside: At = w => {
        const x = anchor[1] === 'r' ? c.x - join - w : c.x + c.w + join
        fits = x >= 0 && x + w <= W
        if (fits) boxes?.push({ x, y: c.y, w, h: c.h, part })
        return fits && only !== 'none' ? { x, y: c.y } : null
      }
      drawServeSpeed(ctx, W, H, p.speed.kmh, joined, theme, p.speed.color, beside)
      if (fits) return
      at = stacked
    }
    drawServeSpeed(ctx, W, H, p.speed.kmh, s, theme, p.speed.color, at)
  }
}

// The photo as it is (cut-outs keep their transparent background), lined up with the caption's side
// (left, center or right), with an accent edge on the side that faces it.
function drawCaptionPhoto(ctx: Ctx, photo: Photo, a: Anchor, cap: Box, k: number, theme: OverlayTheme): void {
  const ph = PHOTO_H * k, pw = ph * (photo.width / photo.height), gap = PHOTO_GAP * k, edge = 3 * k
  const x = a[1] === 'l' ? cap.x : a[1] === 'r' ? cap.x + cap.w - pw : cap.x + (cap.w - pw) / 2
  const below = a[0] === 't'
  const y = below ? cap.y + cap.h + gap : cap.y - gap - ph
  ctx.drawImage(photo, x, y, pw, ph)
  fillRect(ctx, theme.accent, x, below ? y : y + ph - edge, pw, edge)
}

// The cards' background: the video's choice, else a darker shade of the theme's base.
export function cardBackground(s: OverlaySettings['titleCard'], theme: OverlayTheme, video = false): string {
  const own = video && s.videoBackground !== undefined ? s.videoBackground : s.background
  return own ?? mix(theme.base, '#000000', 0.4)
}

// A card's text, one entry per line (a line break in the name starts a new line).
const titleLines = (name: string, fallback: string): string[] => {
  const lines = name.split('\n').map(l => l.trim()).filter(Boolean)
  return (lines.length ? lines : [fallback]).map(l => l.toUpperCase())
}

// Full-frame card at the head of a marker group: small match line over "[n] MARKER NAME".
// marker null = a scene card: the scene name, a little larger, behind a narrow accent block.
// A name with line breaks is drawn as several lines on a taller plate.
// Returns the title's box in pixels (for the card editor to grab). Position and size come from
// s.markerLayout / s.sceneLayout, which the editor changes.
// No logo of its own: a team's logo goes on a card as an object (an image), like any picture.
export function drawTitleCard(ctx: Ctx, W: number, H: number, d: { marker: number | null; name: string; match: string | null; video?: boolean; layout?: CardLayout; stats?: CardStats }, s: OverlaySettings['titleCard'], theme: LookTheme): Box {
  const k = H / 720
  ctx.save()
  fillRect(ctx, cardBackground(s, theme, d.video), 0, 0, W, H)
  if (d.marker === null) {
    // The video's opening card is drawn like a scene card, larger by default, with its own layout.
    const L = sceneTopLeft(d.layout ?? (d.video ? s.videoLayout ?? DEFAULT_VIDEO_LAYOUT : s.sceneLayout ?? DEFAULT_SCENE_LAYOUT))
    const box = drawSceneCard(ctx, W, H, k, d.name, s.showMatch ? d.match : null, theme, L, cardBackground(s, theme, d.video))
    if (d.stats) drawCardStats(ctx, W, H, k, box, d.stats, theme)
    ctx.restore()
    return box
  }
  // Marker cards: 3× the base size times the layout's scale, the title's top-left at the layout's
  // point (10% / 30% by default); shrunk to stay inside the frame when the name is long.
  const L = d.layout ?? s.markerLayout ?? DEFAULT_MARKER_LAYOUT
  const names = titleLines(s.showMarkerName ? d.name : '', `MARKER ${d.marker}`)
  const more = names.length - 1 // each further line makes the plate 34 (× q) taller
  const match = s.showMatch && d.match ? d.match : null
  const x = W * L.x, top = H * L.y
  // Without the number (showMarkerNumber off) its block is a slim accent stripe, as on scene cards.
  const showNum = s.showMarkerNumber !== false
  const layout = (q: number) => {
    const numW = showNum ? measure(ctx, String(d.marker), font(24 * q), 0) + 32 * q : 16 * q
    const plateW = Math.max(...names.map(n => measure(ctx, n, font(28 * q), 0.08 * 28 * q))) + 46 * q
    const fullH = (match ? 22 * q : 0) + (46 + 34 * more) * q
    const matchW = match ? measure(ctx, match, font(12 * q, 400), 0.4 * 12 * q) : 0
    return { numW, plateW, fullH, total: Math.max(numW + plateW - 6 * q, matchW) }
  }
  let q = k * 3 * L.scale
  const first = layout(q)
  if (x + first.total > W * 0.98) q *= Math.max(0.2, (W * 0.98 - x) / first.total)
  const { numW, plateW, fullH, total } = layout(q)
  const numFont = font(24 * q), nameFont = font(28 * q), matchFont = font(12 * q, 400)
  const h = (46 + 34 * more) * q, slant = 10 * q
  // The plates take the telops' design (lookOf): slanted, square, white or none.
  const D = lookOf(theme, q), cut = D.cut(slant)
  ctx.textBaseline = 'middle'
  const y = top + (match ? 22 * q : 0)
  const px = x + numW - 6 * q
  D.begin(ctx)
  D.shape(ctx, 'plate2', px, y, plateW, h, { tl: cut, br: D.cut(14 * q) }, { r: true })
  D.shape(ctx, 'accent', x, y, numW, h, { br: cut }, { l: true })
  D.texts(ctx)
  if (match) text(ctx, match, x, top + 8 * q, matchFont, onBackground(cardBackground(s, theme, d.video), D.muted), 0.4 * 12 * q)
  if (showNum) {
    const nw = measure(ctx, String(d.marker), numFont, 0)
    text(ctx, String(d.marker), x + (numW - cut - nw) / 2, y + h / 2, numFont, D.onAccent, 0)
  }
  names.forEach((n, i) => text(ctx, n, px + cut + 14 * q, y + h / 2 + (i - more / 2) * 34 * q, nameFont, D.text, 0.08 * 28 * q))
  const box = { x, y: top, w: total, h: fullH, scale: q / (k * 3) }
  if (d.stats) drawCardStats(ctx, W, H, k, box, d.stats, theme)
  ctx.restore()
  return box
}

// A card's figures on a plate under its title, lined up with the title's left edge: what they are
// counted over, then a row each of label, value and the count it comes from. Shrunk to fit the room
// left under the title; over it when the title sits too low for that.
function drawCardStats(ctx: Ctx, W: number, H: number, k: number, title: Box, stats: CardStats, theme: LookTheme): void {
  const sizes = (z: number) => {
    const headF = font(15 * z, 400), labelF = font(19 * z, 400), valueF = font(24 * z), countF = font(15 * z, 400)
    const widest = (list: string[], f: string) => Math.max(0, ...list.map(v => measure(ctx, v, f, 0)))
    const labelW = widest(stats.rows.map(r => r.label), labelF), valueW = widest(stats.rows.map(r => r.value), valueF)
    const countW = widest(stats.rows.map(r => r.count), countF)
    const w = 18 * z + Math.max(labelW + 28 * z + valueW + (countW ? 14 * z + countW : 0), measure(ctx, stats.head, headF, 0)) + 30 * z
    return { headF, labelF, valueF, countF, labelW, valueW, w, h: (44 + 30 * stats.rows.length) * z }
  }
  const gap = 14 * k
  const below = H * 0.97 - (title.y + title.h + gap), above = title.y - gap - H * 0.03
  const full = sizes(k).h, under = below >= Math.min(full * 0.7, above)
  let z = k * Math.min(1.4, Math.max(0.4, (under ? below : above) / full))
  const x = Math.min(title.x, W * 0.7), first = sizes(z)
  if (x + first.w > W * 0.98) z *= (W * 0.98 - x) / first.w
  const { headF, labelF, valueF, countF, labelW, valueW, w, h } = sizes(z)
  const y = under ? title.y + title.h + gap : Math.max(0, title.y - gap - h)
  const D = lookOf(theme, z)
  D.begin(ctx)
  D.shape(ctx, 'plate', x, y, w, h, { br: D.cut(16 * z) }, { l: true, r: true })
  D.texts(ctx)
  ctx.textBaseline = 'middle'
  const left = x + 18 * z, valueRight = left + labelW + 28 * z + valueW
  text(ctx, stats.head, left, y + 20 * z, headF, D.sub, 0)
  stats.rows.forEach((r, i) => {
    const cy = y + (51 + 30 * i) * z
    text(ctx, r.label, left, cy, labelF, D.sub, 0)
    text(ctx, r.value, valueRight - measure(ctx, r.value, valueF, 0), cy, valueF, D.text, 0)
    if (r.count) text(ctx, r.count, valueRight + 14 * z, cy, countF, D.muted, 0)
  })
  D.begin(ctx)
}

// scale: a title's size as drawn, under the layout's own when a long name was shrunk to fit.
// part: which of the parts on screen it is (its key in OverlaySettings), where drawParts gives the boxes.
export interface Box { x: number; y: number; w: number; h: number; scale?: number; part?: ScreenPart }
export type ScreenPart = 'scoreboard' | 'lineup' | 'playerCaption' | 'figures' | 'markerName' | 'clipCount' | 'progress' | 'winProb' | 'serveSpeed'

// The largest size this card's title can be shown at where the layout puts it. The card editor stops
// there: a size over it changes nothing on this card, only on the others sharing the layout.
export function maxTitleScale(ctx: Ctx, card: Parameters<typeof drawTitleCard>[3], layout: CardLayout, s: OverlaySettings['titleCard'], theme: LookTheme, most = 3): number {
  return drawTitleCard(ctx, 1280, 720, { ...card, layout: { ...layout, scale: most } }, s, theme).scale ?? most
}
export const cardKind = (d: { marker: number | null; video?: boolean }): CardKind => (d.video ? 'video' : d.marker === null ? 'scene' : 'marker')

// A card or a slide (a card with `slide`). Returns the title's box, or null for a slide.
export function drawCard(ctx: Ctx, W: number, H: number, card: Parameters<typeof drawTitleCard>[3] & { slide?: { bg: SlideBg } }, s: OverlaySettings['titleCard'],
  theme: LookTheme, image: ImageLookup): Box | null {
  if (!card.slide) return drawTitleCard(ctx, W, H, card, s, theme)
  drawSlide(ctx, W, H, card.slide.bg, cardBackground(s, theme), image)
  return null
}

// A slide's page: blank in the title cards' background color, or its picture fitted inside the
// frame on black (a 4:3 page gets bars). Drawn black while the picture loads.
function drawSlide(ctx: Ctx, W: number, H: number, bg: SlideBg, cardBg: string, image: ImageLookup): void {
  if (bg.kind === 'blank') { fillRect(ctx, bg.color ?? cardBg, 0, 0, W, H); return }
  fillRect(ctx, '#000000', 0, 0, W, H)
  const img = image(bg.assetId)
  if (!img) return
  const iw = Number((img as { width: number }).width), ih = Number((img as { height: number }).height)
  if (!iw || !ih) return
  const q = Math.min(W / iw, H / ih)
  ctx.save()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, (W - iw * q) / 2, (H - ih * q) / 2, iw * q, ih * q)
  ctx.restore()
}

// The match line's color on the card's background: a bright background takes a dark gray.
const onBackground = (bg: string, muted: string): string => (onColor(bg) === '#111111' ? '#444444' : muted)

// The scene title (with the match line above it), its top-left at the layout's point
// (sceneTopLeft): a longer title grows to the right, and is made smaller to stay inside the frame.
function drawSceneCard(ctx: Ctx, W: number, H: number, k0: number, name: string, match: string | null, theme: LookTheme, L: CardLayout, bg: string): Box {
  const labels = titleLines(name, 'SCENE')
  const more = labels.length - 1 // each further line makes the plate 44 (× k) taller
  const x = W * L.x, top = H * L.y
  const sizes = (k: number) => {
    const plateW = Math.max(...labels.map(l => measure(ctx, l, font(36 * k), 0.08 * 36 * k))) + 56 * k
    const total = 22 * k + plateW - 6 * k
    const mw = match ? measure(ctx, match, font(12 * k, 400), 0.4 * 12 * k) : 0
    return { plateW, total, mw, w: Math.max(total, mw) }
  }
  let k = k0 * L.scale
  const first = sizes(k)
  if (x + first.w > W * 0.98) k *= Math.max(0.2, (W * 0.98 - x) / first.w)
  const { plateW, total, mw } = sizes(k)
  const nameFont = font(36 * k), matchFont = font(12 * k, 400)
  const blockW = 22 * k, h = (58 + 44 * more) * k, slant = 12 * k
  // Height above the plate's top: the match line.
  const above = match ? 32 * k : 0
  const y = top + above
  const D = lookOf(theme, k), cut = D.cut(slant) // the telops' design (lookOf)
  D.begin(ctx)
  const px = x + blockW - 6 * k
  D.shape(ctx, 'plate2', px, y, plateW, h, { tl: cut, br: D.cut(16 * k) }, { r: true })
  D.shape(ctx, 'accent', x, y, blockW, h, { br: cut }, { l: true })
  D.texts(ctx)
  ctx.textBaseline = 'middle'
  if (match) text(ctx, match, x, y - 26 * k, matchFont, onBackground(bg, D.muted), 0.4 * 12 * k)
  labels.forEach((l, i) => text(ctx, l, px + cut + 18 * k, y + h / 2 + (i - more / 2) * 44 * k, nameFont, D.text, 0.08 * 36 * k))
  D.begin(ctx)
  return { x, y: top, w: Math.max(total, mw), h: above + h, scale: k / k0 }
}

// ---- design patterns of the scoreboard, the caption and the serve speed plate -----------------------
// The layout stays; the plates' shape and colors change. slant: the original slanted black plates.
// box: square plates, rounded at the ends, a little see-through. light: white plates, dark text.
// float: no plates, white text over a soft shade that fades out to the right, and an accent rule under it.
type Role = 'plate' | 'plate2' | 'accent'
type Cuts = { tl?: number; tr?: number; bl?: number; br?: number } // how far each corner's edge is slanted in

const paleplates = (theme: LookTheme): boolean =>
  theme.look === 'light' || (theme.look !== 'float' && onColor(theme.base) === '#111111')

function lookOf(theme: LookTheme, k: number) {
  const look = theme.look ?? 'slant'
  const light = look === 'light', float = look === 'float', slanted = look === 'slant'
  const r = slanted ? 0 : 6 * k
  // Dark text on pale plates: the light look's white ones, or a bright base color.
  const paper = paleplates(theme)
  const fill: Record<Role, string | null> = {
    plate: float ? null : light ? '#FFFFFF' : look === 'box' ? rgba(theme.base, 0.84) : theme.base,
    plate2: float ? null : light ? '#ECECEC' : look === 'box' ? rgba(mix(theme.base, '#FFFFFF', 0.08), 0.84) : mix(theme.base, '#FFFFFF', 0.06),
    accent: theme.accent,
  }
  return {
    text: paper ? '#111111' : TEXT,
    sub: paper ? '#555555' : SUB,
    muted: paper ? '#8A8A8A' : float ? '#D0D0D0' : MUTED,
    dash: paper ? '#B0B0B0' : float ? '#D0D0D0' : '#6B6B6B',
    // On a pale plate a bright accent (a team's yellow or orange) is darkened more, so the line still reads.
    line: paper ? mix(theme.accent, '#000000', onColor(theme.accent) === '#111111' ? 0.4 : 0.15) : float ? mix(theme.accent, '#FFFFFF', 0.8) : mix(theme.accent, '#FFFFFF', 0.45),
    onAccent: onColor(theme.accent),
    // A slant only in the slanted look: elsewhere the text sits where the slant would have pushed it.
    cut: (n: number) => (slanted ? n : 0),
    begin(ctx: Ctx) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0 },
    // Shadows on the text over the picture (the float look), none elsewhere.
    texts(ctx: Ctx) {
      if (!float) return
      ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 6 * k; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 1 * k
    },
    shape(ctx: Ctx, role: Role, x: number, y: number, w: number, h: number, cuts: Cuts = {}, round: { l?: boolean; r?: boolean } = {}, rule?: string) {
      ctx.shadowColor = 'transparent'
      if (float && role !== 'accent') {
        // No plate: a shade that fades out to the right (so the text reads on a light floor), and an
        // accent rule along its foot.
        const g = ctx.createLinearGradient(x, 0, x + w, 0)
        g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(0.7, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(x, y, w, h)
        fillRect(ctx, rule ?? theme.accent, x, y + h - 3 * k, w, 3 * k)
        return
      }
      const color = fill[role]!
      if (slanted) {
        fillPoly(ctx, color, [[x + (cuts.tl ?? 0), y], [x + w - (cuts.tr ?? 0), y], [x + w - (cuts.br ?? 0), y + h], [x + (cuts.bl ?? 0), y + h]])
        return
      }
      const rl = round.l ? r : 0, rr = round.r ? r : 0
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(x + rl, y); ctx.lineTo(x + w - rr, y)
      if (rr) ctx.arcTo(x + w, y, x + w, y + rr, rr); else ctx.lineTo(x + w, y)
      ctx.lineTo(x + w, y + h - rr)
      if (rr) ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr); else ctx.lineTo(x + w, y + h)
      ctx.lineTo(x + rl, y + h)
      if (rl) ctx.arcTo(x, y + h, x, y + h - rl, rl); else ctx.lineTo(x, y + h)
      ctx.lineTo(x, y + rl)
      if (rl) ctx.arcTo(x, y, x + rl, y, rl); else ctx.lineTo(x, y)
      ctx.closePath()
      ctx.fill()
    },
  }
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r},${g},${b},${a})`
}

// Top / bottom × left / center / right, with a margin of 2.5% of the height.
export function place(a: Anchor, w: number, h: number, W: number, H: number): { x: number; y: number } {
  const m = H * 0.025
  const x = a[1] === 'l' ? m : a[1] === 'r' ? W - m - w : (W - w) / 2
  const y = a[0] === 't' ? m : a[0] === 'm' ? (H - h) / 2 : H - m - h
  return { x, y }
}

function font(px: number, weight = 700): string {
  return `${weight} ${px}px ${OVERLAY_FONT}`
}

// Letter spacing is drawn by hand: Canvas letterSpacing isn't available in every context we draw in.
function measure(ctx: Ctx, s: string, f: string, spacing: number): number {
  ctx.font = f
  return ctx.measureText(s).width + spacing * Math.max(0, s.length - 1)
}

function text(ctx: Ctx, s: string, x: number, y: number, f: string, color: string, spacing: number): void {
  ctx.font = f
  ctx.fillStyle = color
  if (!spacing) { ctx.fillText(s, x, y); return }
  let cx = x
  for (const ch of s) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing }
}

function fillPoly(ctx: Ctx, color: string, pts: [number, number][]): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
}

function fillRect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

const pad2 = (n: number) => String(n).padStart(2, '0')

// #RRGGBB blend; t = share of `b`.
export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`
}

// White or near-black text, whichever reads better on the accent.
export function onColor(bg: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(bg.slice(i, i + 2), 16) / 255)
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum > 0.6 ? '#111111' : '#FFFFFF'
}
