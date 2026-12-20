// The tables of where the sets went (setScout.ts), as HTML.
import { mostSet, PLACE_NAMES, share, type SetDist, type SetPlace } from './setScout'
import { esc, pc } from './serveScoutHtml'

// The places' colours (as set distribution has them, the pipe black as on the paper sheets).
export const PLACE_FILL: Record<SetPlace, string> = { pipe: '#0F172A', right: '#DC2626', middle: '#16A34A', left: '#2563EB' }

const cell = (d: SetDist, p: SetPlace) => `<td class="v${mostSet(d) === p ? ' hot' : ''}" style="color:${PLACE_FILL[p]}">${d.n ? pc(share(d, p)) : '–'}</td>`

// A table of where the sets went: N and the pipe over Zone2/1, Quick and Zone4. head: its caption's colours.
export function setTable(label: string, head: { fill: string; color: string }, d: SetDist): string {
  const h = (p: SetPlace) => `<td class="h" style="background:${PLACE_FILL[p]}">${PLACE_NAMES[p]}</td>`
  return `<table class="dist"><tr><th colspan="3" style="background:${head.fill};color:${head.color}">${esc(label)}</th></tr>`
    + `<tr><td class="k">N</td>${h('pipe')}<td class="blank"></td></tr><tr><td class="n">${d.n}</td>${cell(d, 'pipe')}<td class="blank"></td></tr>`
    + `<tr>${h('right')}${h('middle')}${h('left')}</tr><tr>${cell(d, 'right')}${cell(d, 'middle')}${cell(d, 'left')}</tr></table>`
}

export const SET_TABLE_CSS = `
.dist { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 11px; text-align: center; }
.dist th { font-size: 11.5px; padding: 2px; border: 1px solid #94A3B8; }
.dist td { border: 1px solid #CBD5E1; padding: 2px 1px; height: 17px; }
.dist td.h { color: #FFFFFF; font-weight: 700; } .dist td.k { color: #475569; } .dist td.n { font-weight: 700; color: #334155; }
.dist td.v { font-size: 13px; font-weight: 700; } .dist td.hot { box-shadow: inset 0 0 0 2px #DC2626; }
.dist td.blank { border-color: transparent transparent #CBD5E1 #CBD5E1; }
`
