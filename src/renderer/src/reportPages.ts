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

// Returns the numbers of the pages still too full: one part on them is taller than a page.
// Laid out at 100% while it is done, as the PDF is: zoomed on screen, text can wrap and round otherwise,
// and the same report would split at one zoom and not at another.
export function paginate(doc: Document): number[] {
  const root = doc.documentElement, zoom = root.style.zoom
  root.style.zoom = '1'
  try {
    return flow(doc)
  } finally {
    root.style.zoom = zoom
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
      if (from <= 0) { over.push(i + 1); break }
      if (!next) {
        next = page.cloneNode(true) as HTMLElement
        next.querySelector('header')?.remove()
        next.querySelector('.grid')!.replaceChildren()
        page.after(next)
      }
      next.querySelector('.grid')!.prepend(...cells.slice(from))
    }
  }
  return over
}
