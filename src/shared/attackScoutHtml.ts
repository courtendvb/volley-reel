// The attack scouting sheet (attackScout.ts) as A4 portrait pages of HTML, for the screen and the PDF
// alike, in the serve sheet's look: the team and its totals at the top, then a row per attacker (two
// middles share one) with a chart per kind of attack: the court with where each was hit from and
// where it went (red a kill, grey an error or a blocked attack, blue the rest), a cone over where most
// went, and how they came off. Lines under each chart are left for notes by hand.
import { lineOn } from './seasonColors'
import { attackEff, attackPages, CONE_COLOR, RESULT_COLOR, type AttackChart, type AttackCounts, type Attacker, type AttackScout } from './attackScout'
import { court, COURT_LOOK, CSS, dateOf, esc, pc, rate, ROLE_FILL, type CourtLook } from './serveScoutHtml'

export const stats = (c: AttackCounts) => `<span>Kill <b class="${c.kill ? 'ace' : ''}">${rate(c.kill, c.n)}</b></span><span>Err <b>${rate(c.err, c.n)}</b></span><span>Blk <b>${rate(c.blocked, c.n)}</b></span><span>Eff. <b class="${attackEff(c) < 0 ? 'neg' : ''}">${c.n ? pc(attackEff(c)) : '–'}</b></span>`

// An attacker's heading: photo, position over number, name, and all their attacks' numbers.
function head(a: Attacker, span: number, photo?: string): string {
  const role = a.role ? `<span class="role" style="background:${ROLE_FILL[a.role]};color:${a.role === 'S' ? '#0F172A' : '#FFFFFF'}">${a.role}</span>` : '<span class="role none">–</span>'
  return `<div class="ahead" style="grid-column: span ${span}"><div class="head">${photo ? `<img class="photo" src="${photo}" alt="">` : ''}<div class="id">${role}<b class="no">${a.jersey}</b></div>`
    + `<div class="head-text"><span class="name">${esc(a.name)}</span></div><div class="astats"><span class="att">${a.counts.n} <em>attacks</em></span>${stats(a.counts)}</div></div></div>`
}

// A kind of attack's chart; null: an empty place (room for notes).
export function chart(c: AttackChart | null, look: CourtLook): string {
  if (!c) return '<div class="chart"><div class="ctitle">&nbsp;</div><div class="memo"></div></div>'
  return `<div class="chart"><div class="ctitle"><b>${esc(c.label)}</b></div>`
    + `<div class="court-box">${court(c.lines, c.label, look, true, CONE_COLOR, true)}<span class="n">${c.counts.n}<em>attacks</em></span></div>`
    + `<div class="stats">${stats(c.counts)}</div><div class="note"></div><div class="note"></div></div>`
}

// One row: an attacker with their charts across, or two middles with two charts each.
function row(as: Attacker[], photos: Record<string, string>, look: CourtLook): string {
  const per = as.length > 1 ? 2 : 4
  const heads = as.map(a => head(a, per, photos[a.key])).join('')
  const charts = as.flatMap(a => Array.from({ length: per }, (_, i) => chart(a.charts[i] ?? null, look))).join('')
  return `<section class="arow">${heads}${charts}</section>`
}

export const FAN_NOTE = '%: the share of the attacks in each of five equal angles from where they were hit (on average)'

// photos: by player key, data: URLs; logo: the team's, at the top left; look: what the courts show.
export function attackScoutHtml(r: AttackScout, photos: Record<string, string> = {}, logo?: string, look: CourtLook = COURT_LOOK): string {
  const t = r.total, pages = attackPages(r.attackers)
  const when = r.dates.length ? (r.dates.length === 1 ? dateOf(r.dates[0]) : `${dateOf(r.dates[0])} – ${dateOf(r.dates[r.dates.length - 1])}`) : ''
  const legend = look.fan ? '<span><i class="cone"></i>Course share</span>' : `<span><i style="background:${lineOn('A', '#') ?? RESULT_COLOR.kill}"></i>Kill</span><span><i style="background:${lineOn('A', '=') ?? RESULT_COLOR.out}"></i>Err / Blk</span><span><i style="background:${lineOn('A', '+') ?? RESULT_COLOR.play}"></i>In play</span><span><i class="cone" style="background:rgba(37,99,235,0.16);border-color:rgba(37,99,235,0.35)"></i>Course</span>`
  const header = (k: number) => `<header><div class="logo">${logo ? `<img src="${logo}" alt="">` : ''}</div><div class="team"><h1>${esc(r.name)}</h1><div class="sub">Attack scouting · ${r.matches} ${r.matches === 1 ? 'match' : 'matches'}${when ? ` · ${when}` : ''}${pages.length > 1 ? ` · ${k + 1}/${pages.length}` : ''}</div></div>`
    + `<table class="totals"><tr><th>Kill</th><th>Err</th><th>Blk</th><th>Eff.</th><th>TOTAL</th></tr><tr><td class="ace">${rate(t.kill, t.n)}</td><td>${rate(t.err, t.n)}</td><td>${rate(t.blocked, t.n)}</td><td>${pc(attackEff(t))}</td><td>${t.n}</td></tr></table>`
    + `<div class="legend">${legend}</div></header>`
  const page = (rows: Attacker[][], k: number) => `<div class="page">${header(k)}${rows.map(x => row(x, photos, look)).join('')}<div class="spring"></div>`
    + '<footer>Kill # · Err = · Blk / (blocked) · Eff. = (# − = − /) ÷ attacks · High ball: tempo H · Zone1: start zone 9 · Pipe: start zone 8 · Rec #+ / Rec !: after the reception of the team, with that pass, not high balls · Transition: the other attacks, not high balls · High ball (by pass): all of them, reception and transition · Middles: their two attacks hit most · ' + (look.fan ? FAN_NOTE : 'Cone: each course the attacks bunch along (the widest tenth each side left out)') + '</footer></div>'
  const body = pages.length ? pages.map(page).join('') : `<div class="page">${header(0)}<p class="empty-note">No attackers with a position to chart (OH, OP, MB).</p></div>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>Attack scouting</title><style>${CSS}${ATTACK_CSS}</style></head><body>${body}</body></html>`
}

export const ATTACK_CSS = `
.legend { flex: none; grid-template-columns: auto auto; white-space: nowrap; }
.arow { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0 5mm; padding: 1.5mm 0; border-bottom: 1px solid #E2E8F0; }
.ahead { border-bottom: 1px solid #CBD5E1; margin-bottom: 1mm; }
.ahead .head { align-items: center; }
.astats { margin-left: auto; display: flex; gap: 8px; align-items: baseline; font-size: 8.5px; white-space: nowrap; }
.astats b { font-size: 11px; } .astats b.neg { color: #DC2626; } .astats b.ace { color: #DC2626; }
.astats .att { font-size: 14px; font-weight: 700; } .astats .att em { font-style: normal; font-weight: 400; font-size: 8px; color: #64748B; }
.chart { min-width: 0; }
.ctitle { font-size: 10px; border-bottom: 1px solid #E2E8F0; padding-bottom: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chart .stats { border-top: 0; margin-top: 0; }
.chart .note { min-height: 14px; }
.memo { height: calc(100% - 20px); min-height: 40mm; border: 1px dashed #E2E8F0; border-radius: 3px; margin-top: 1mm; }
.empty-note { color: #64748B; font-size: 11px; }
`
