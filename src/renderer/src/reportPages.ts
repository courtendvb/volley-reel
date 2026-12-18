// The custom report's parts flowed onto as many pages as they need: a page that is too full passes its
// last row of parts to a page added after it (a heading goes with the row under it). Done in the drawn
// sheet, where the heights are known; the PDF is written from the result.

// The printed page holds a little less than the one on screen (serveScoutHtml.ts CSS).
const SPARE_PX = 20

function tooFull(page: HTMLElement): boolean {
  const view = page.ownerDocument.defaultView!
  const px = (e: Element, ...names: string[]) => names.reduce((s, n) => s + (parseFloat(view.getComputedStyle(e).getPropertyValue(n)) || 0), 0)
  const used = [...page.children].filter(e => !e.classList.contains('spring'))
    .reduce((s, e) => s + (e as HTMLElement).offsetHeight + px(e, 'margin-top', 'margin-bottom'), 0)
  return used > page.clientHeight - px(page, 'padding-top', 'padding-bottom') - SPARE_PX
}

// Returns the numbers of the pages still too full: one part on them is taller than a page.
export function paginate(doc: Document): number[] {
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
