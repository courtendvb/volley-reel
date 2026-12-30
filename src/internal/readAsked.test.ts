import { expect, it } from 'vitest'
import { askReading, readingAsked, watchAsked } from './readAsked.ts'

it('starts unasked, and tells those watching once when the page is opened', () => {
  let told = 0
  const off = watchAsked(() => { told++ })
  expect(readingAsked()).toBe(false)
  askReading()
  askReading()
  expect([readingAsked(), told]).toEqual([true, 1])
  off()
})
