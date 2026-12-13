// Receptions and digs on the court, by their evaluation (# + ! − / =), drawn in pixels by court.ts:
//   this play   the selected reception's or dig's symbol over where it was touched, as the ball is played
//               (court.ts drawAfter, with the badge of 着弾のあと)
//   the player  every reception or dig of theirs as its symbol where it was touched (dots), or a zone
//               by zone count with the share of # and + (zones): by the zone it was played in, or the
//               zone the ball came from (the serve's or the attack's start)
import type { Ctx, Pt } from './courtGeometry'
import type { PlayResult } from './courtResult'

export const GRADE_SKILLS = ['R', 'D'] as const
export const isGradeSkill = (skill: string | null | undefined): boolean => skill === 'R' || skill === 'D'

// The symbols from best to worst, and their colours: green for the good ones, amber in between, red for the error.
export const GRADE_ORDER = ['#', '+', '!', '-', '/', '='] as const
const GRADE_COLORS: Record<string, string> = { '#': '#22C55E', '+': '#84CC16', '!': '#FACC15', '-': '#F97316', '/': '#F97316', '=': '#EF4444' }
export const gradeColor = (symbol: string): string => GRADE_COLORS[symbol] ?? '#E5E7EB'
const shown = (symbol: string) => (symbol === '-' ? '−' : symbol)
// What a reception or dig answered, from the DVW:
//   blockTouched  a dig right after its own team's block touch (the contact before it is the team's block)
//   shotKind      a dig's attack: hard (H), or soft (P) and tips (T), from the attack's hit type; null unknown
//   serveKind     a reception's serve: jump (Q), jump float (M) or float (H)
type Answer = { code: string; before: string[]; shotCode?: string }
export const blockTouched = (p: Answer): boolean => { const b = p.before[0] ?? ''; return b.charAt(3) === 'B' && b.charAt(0) === p.code.charAt(0) }
export const shotKind = (p: Answer): 'hard' | 'soft' | null => { const h = p.shotCode?.charAt(12); return h === 'H' ? 'hard' : h === 'P' || h === 'T' ? 'soft' : null }
export const serveKindOf = (p: Answer): string | null => p.shotCode?.charAt(4) || null
// Whether a reception or dig is among those the style keeps.
export function gradeKept(p: Answer & { skill: string }, style: { block?: 'with' | 'only'; shot?: 'hard' | 'soft'; serve?: string }): boolean {
  if (p.skill === 'D') {
    const touched = blockTouched(p)
    if (style.block === 'only' ? !touched : style.block !== 'with' && touched) return false
    if (style.shot && shotKind(p) !== style.shot) return false
  }
  if (p.skill === 'R' && style.serve && serveKindOf(p) !== style.serve) return false
  return true
}
// A play's symbol, or null when the DVW has none.
export const gradeOf = (effect: string | null | undefined): string | null => { const e = (effect ?? '').trim(); return e && GRADE_COLORS[e] ? e : null }
// # and + are the good receptions and digs (the share the zones show).
export const goodGrade = (symbol: string): boolean => symbol === '#' || symbol === '+'

// The badge over the touch, as 着弾のあと draws it: the symbol in its colour.
export function gradeResult(skill: string | undefined, effect: string | undefined): PlayResult | null {
  if (!isGradeSkill(skill)) return null
  const g = gradeOf(effect)
  return g ? { kind: 'play', symbol: g, color: gradeColor(g) } : null
}

export interface GradeDot { at: Pt; symbol: string; rough?: boolean } // at: on the floor, in court units
// A zone's receptions or digs: its corners on the floor (court units), and how many of each symbol.
export interface GradeZone { corners: [Pt, Pt, Pt, Pt]; counts: Record<string, number>; n: number }
export interface GradeMarks { dots?: GradeDot[]; zones?: GradeZone[] }

// The share of the good ones, 0..1.
export const goodShare = (z: GradeZone): number => (z.n ? GRADE_ORDER.filter(goodGrade).reduce((s, g) => s + (z.counts[g] ?? 0), 0) / z.n : 0)

// The dots: small discs in the symbol's colour with the symbol in them; a dot that knows only its zone is a ring.
export function drawGradeDots(ctx: Ctx, w: number, at: (p: Pt) => Pt, dots: GradeDot[]): void {
  const r = Math.max(6, w / 150)
  ctx.save()
  ctx.font = `bold ${Math.round(r * 1.3)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.lineWidth = Math.max(1, w / 900)
  for (const d of dots) {
    const q = at(d.at), c = gradeColor(d.symbol)
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2)
    ctx.globalAlpha = d.rough ? 0.55 : 0.9
    ctx.fillStyle = c; ctx.fill()
    ctx.strokeStyle = '#FFFFFF'; ctx.stroke()
    ctx.globalAlpha = 1
    ctx.fillStyle = '#111827'
    ctx.fillText(shown(d.symbol), q.x, q.y + r * 0.05)
  }
  ctx.restore()
}

// The zones: each tinted from red (few good) to green (many), with the share of # and + and the count
// of each symbol over it, upright so they read the same on the near and the far half.
export function drawGradeZones(ctx: Ctx, w: number, at: (p: Pt) => Pt, zones: GradeZone[]): void {
  const big = Math.max(13, w / 62), small = Math.max(9, w / 105)
  for (const z of zones) {
    const share = goodShare(z), q = z.corners.map(at)
    ctx.save()
    ctx.globalAlpha = 0.18 + 0.22 * Math.min(1, z.n / 8) // a zone of few plays is fainter
    ctx.fillStyle = shareColor(share)
    ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill()
    ctx.restore()
    const c = { x: q.reduce((s, p) => s + p.x, 0) / 4, y: q.reduce((s, p) => s + p.y, 0) / 4 }
    ctx.save()
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = w / 220
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `bold ${Math.round(big)}px sans-serif`
    ctx.fillText(`${Math.round(share * 100)}%`, c.x, c.y - small * 0.7)
    // The symbols with their counts, each in its colour, in a row under the share.
    const parts = GRADE_ORDER.filter(g => z.counts[g]).map(g => ({ g, s: `${shown(g)}${z.counts[g]}` }))
    ctx.font = `bold ${Math.round(small)}px sans-serif`
    const gap = small * 0.5, widths = parts.map(p => ctx.measureText(p.s).width), total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, parts.length - 1)
    let x = c.x - total / 2
    ctx.textAlign = 'left'
    parts.forEach((p, i) => { ctx.fillStyle = gradeColor(p.g); ctx.fillText(p.s, x, c.y + big * 0.55); x += widths[i] + gap })
    ctx.restore()
  }
}

// Red at 0, amber at a half, green at 1.
function shareColor(share: number): string {
  const s = Math.max(0, Math.min(1, share))
  const [a, b, k] = s < 0.5 ? [[239, 68, 68], [250, 204, 21], s / 0.5] : [[250, 204, 21], [34, 197, 94], (s - 0.5) / 0.5]
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`
}
