import { describe, expect, it } from 'vitest'
import { zoomOf } from './ZoomField'

describe('a typed zoom', () => {
  it('is kept to the percent', () => {
    expect(zoomOf('113')).toBe(113)
    expect(zoomOf('112.6')).toBe(113)
  })
  it('is held in range', () => {
    expect(zoomOf('1')).toBe(50)
    expect(zoomOf('999')).toBe(200)
  })
  it('is nothing when it is not a number', () => {
    expect(zoomOf('')).toBeNull()
    expect(zoomOf('-')).toBeNull()
  })
})
