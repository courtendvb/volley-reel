import { describe, expect, it } from 'vitest'
import { accentFill, contrastWithWhite } from './accentFill'

describe('accentFill', () => {
  it('keeps an accent white already reads on', () => {
    expect(accentFill('#4B61D1')).toBe('#4B61D1')
    expect(accentFill('#475569')).toBe('#475569')
  })
  it('darkens the lighter accents just enough for white text', () => {
    for (const c of ['#0D9488', '#16A34A', '#EA580C', '#FFFF00', '#FFFFFF']) {
      const fill = accentFill(c)
      expect(fill).not.toBe(c)
      expect(contrastWithWhite(fill)).toBeGreaterThanOrEqual(4.5)
      expect(contrastWithWhite(fill)).toBeLessThan(5)
    }
  })
})
