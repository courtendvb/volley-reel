import { expect, it } from 'vitest'
import { paginate } from './reportPages'

it('reports overflow at print scale, allows pixel rounding and restores preview zoom', () => {
  const style = { zoom: '0.65' }
  const cell = { style: { zoom: '' }, dataset: { ink: 'part:1' }, clientWidth: 200, scrollWidth: 202, offsetHeight: 100, offsetTop: 0 }
  const grid = {
    children: [cell], classList: { contains: () => false },
    getBoundingClientRect: () => ({ height: cell.offsetHeight }),
  }
  const number = { textContent: '' }
  const page = {
    children: [grid], querySelector: (selector: string) => selector === '[data-page-number]' ? number : grid, querySelectorAll: () => [cell],
    ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: () => '0' }) } },
    getBoundingClientRect: () => {
      expect(style.zoom).toBe('1')
      return { height: 300 }
    },
  }
  const doc = { documentElement: { style }, querySelectorAll: () => [page] } as unknown as Document
  expect(paginate(doc)).toEqual([])
  expect(number.textContent).toBe('1 / 1')
  const last = { textContent: '' }
  const second = { ...page, querySelector: (selector: string) => selector === '[data-page-number]' ? last : grid }
  paginate({ documentElement: { style }, querySelectorAll: () => [page, second] } as unknown as Document)
  expect(number.textContent).toBe('1 / 2')
  expect(last.textContent).toBe('2 / 2')
  cell.scrollWidth = 210
  expect(paginate(doc)).toEqual([{ page: 1, key: 'part:1', wide: true }])
  cell.scrollWidth = 200
  cell.offsetHeight = 310
  expect(paginate(doc)).toEqual([{ page: 1, key: 'part:1', wide: false }])
  expect(style.zoom).toBe('0.65')
  expect(cell.style.zoom).toBe('') // one that cannot be made to fit is left at its size
  // One that fits a little smaller is drawn so, and holds nothing up.
  Object.defineProperty(cell, 'offsetHeight', { get: () => 310 * (Number(cell.style.zoom) || 1) })
  expect(paginate(doc)).toEqual([])
  expect(cell.style.zoom).toBe('0.9')
})

it('keeps each legend on the physical page with its table after a split', () => {
  const pages: ReturnType<typeof makePage>[] = []
  function makePage(keys: string[]) {
    const notes = ['a', 'b', 'a b']
    const grid = {
      children: keys.map((ink, offsetTop) => ({ style: { zoom: '' }, offsetTop, dataset: { ink }, classList: { contains: () => false } })),
      replaceChildren() { this.children.length = 0 },
      prepend(cell: typeof this.children[number]) { this.children.unshift(cell); pages[0].grid.children.pop() },
      getBoundingClientRect() { return { height: 180 * this.children.length } },
      classList: { contains: () => false },
    }
    return {
      grid, notes, children: [grid],
      ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: () => '0' }) } },
      getBoundingClientRect: () => ({ height: 300 }),
      querySelector: (selector: string) => selector === '.grid' ? grid : null,
      querySelectorAll: (selector: string) => selector.startsWith('footer') ? notes.map(noteFor => ({
        dataset: { noteFor }, remove: () => notes.splice(notes.indexOf(noteFor), 1),
      })) : grid.children,
      cloneNode: (): unknown => makePage([]),
      after: (next: unknown) => pages.push(next as typeof pages[number]),
    }
  }
  pages.push(makePage(['a', 'b']))
  paginate({ documentElement: { style: { zoom: '' } }, querySelectorAll: () => pages } as unknown as Document)
  expect(pages.map(p => p.notes)).toEqual([['a', 'a b'], ['b', 'a b']])
})
