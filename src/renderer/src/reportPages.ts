// The custom report's parts flowed onto as many pages as they need: a page that is too full passes its
// last row of parts to a page added after it (a heading goes with the row under it). Done in the drawn
// sheet, where the heights are known; the PDF is written from the result.

import { figureMark } from '../../shared/reportBoard'

// The mark of the figures in a cell, without what is written on or under them and without the line saying which plays they count.
export function cellMark(cell: Element): string {
  const copy = cell.cloneNode(true) as Element
  for (const e of [...copy.querySelectorAll('.ink, .words, .part-scope')]) e.remove()
  return figureMark(copy.textContent ?? '')
}
export const inkedMarks = (doc: Document): Record<string, string> =>
  Object.fromEntries([...doc.querySelectorAll<HTMLElement>('[data-ink]')].filter(c => c.querySelector(':scope > .ink')).map(c => [c.dataset.ink!, cellMark(c)]))

// The printed page holds 5mm less than the one on screen: 278mm inside its padding against 283mm
// (serveScoutHtml.ts CSS), the width the same.
const SPARE_PX = (5 * 96) / 25.4

// Heights as laid out, not rounded to whole pixels: a page full to within a pixel is judged the same way
// whatever its parts' heights round to.
function tooFull(page: HTMLElement): boolean {
  const view = page.ownerDocument.defaultView!
  const px = (e: Element, ...names: string[]) => names.reduce((s, n) => s + (parseFloat(view.getComputedStyle(e).getPropertyValue(n)) || 0), 0)
  const used = [...page.children].filter(e => !e.classList.contains('spring'))
    .reduce((s, e) => s + e.getBoundingClientRect().height + px(e, 'margin-top', 'margin-bottom'), 0)
  return used > page.getBoundingClientRect().height - px(page, 'padding-top', 'padding-bottom') - SPARE_PX
}

// A part too large for its room is drawn smaller, as far as it can still be read on paper, rather than
// holding up the PDF: the parts of a row together, so they stay level.
const SMALLEST = 70 // %
function shrink(cells: HTMLElement[], fits: () => boolean): boolean {
  const before = cells.map(c => c.style.zoom)
  for (let size = 95; size >= SMALLEST; size -= 5) {
    cells.forEach((c, i) => { c.style.zoom = String(Math.min(Number(before[i]) || 1, size / 100)) })
    if (fits()) return true
  }
  cells.forEach((c, i) => { c.style.zoom = before[i] })
  return false
}
const tooWide = (cell: HTMLElement) => cell.scrollWidth > cell.clientWidth + 2

// Check final cell widths after flowing rows onto the printed pages.
// Laid out at 100% while it is done, as the PDF is: zoomed on screen, text can wrap and round otherwise,
// and the same report would split at one zoom and not at another.
export type PrintIssue = { page: number; key?: string; wide: boolean }
export function paginate(doc: Document): PrintIssue[] {
  const root = doc.documentElement, zoom = root.style.zoom
  root.style.zoom = '1'
  try {
    for (const cell of doc.querySelectorAll<HTMLElement>('.grid > .cell')) if (tooWide(cell)) shrink([cell], () => !tooWide(cell))
    const tall = flow(doc)
    const pages = doc.querySelectorAll<HTMLElement>('.page')
    pages.forEach((page, index) => {
      const number = page.querySelector('[data-page-number]')
      if (number) number.textContent = (index + 1) + ' / ' + pages.length
    })
    const issues: PrintIssue[] = []
    doc.querySelectorAll<HTMLElement>('.page').forEach((page, index) => {
      const cells = [...page.querySelectorAll<HTMLElement>('.grid > .cell')]
      if (tall.includes(index + 1)) {
        const largest = cells.sort((a, b) => b.offsetHeight - a.offsetHeight)[0]
        issues.push({ page: index + 1, key: largest?.dataset.ink, wide: false })
      }
      for (const cell of cells) {
        if (tooWide(cell)) issues.push({ page: index + 1, key: cell.dataset.ink, wide: true })
      }
    })
    return issues
  } finally {
    root.style.zoom = zoom
  }
}

// Only keep legends for the tables that actually ended up on each printed page.
function trimNotes(page: HTMLElement) {
  const ids = new Set([...page.querySelectorAll<HTMLElement>('.grid > [data-ink]')].map(cell => cell.dataset.ink!.split(':')[0]))
  for (const note of page.querySelectorAll<HTMLElement>('footer [data-note-for]')) {
    if (!note.dataset.noteFor!.split(' ').some(id => ids.has(id))) note.remove()
  }
}

function flow(doc: Document): number[] {
  const over: number[] = []
  for (let i = 0; i < doc.querySelectorAll('.page').length; i++) {
    const page = doc.querySelectorAll<HTMLElement>('.page')[i], grid = page.querySelector<HTMLElement>('.grid')
    if (!grid) continue
    let next: HTMLElement | null = null
    while (tooFull(page)) {
      const cells = [...grid.children] as HTMLElement[]
      const rowFrom = (end: number) => cells.findIndex(c => c.offsetTop === cells[end - 1].offsetTop)
      let from = cells.length ? rowFrom(cells.length) : 0
      while (from > 0 && cells[from - 1].classList.contains('heading')) from = rowFrom(from)
      if (from <= 0) { if (!shrink(cells, () => !tooFull(page))) over.push(i + 1); break }
      if (!next) {
        next = page.cloneNode(true) as HTMLElement
        next.querySelector('header')?.remove()
        next.querySelector('.grid')!.replaceChildren()
        page.after(next)
      }
      next.querySelector('.grid')!.prepend(...cells.slice(from))
      trimNotes(page)
    }
    if (next) trimNotes(next)
  }
  return over
}
