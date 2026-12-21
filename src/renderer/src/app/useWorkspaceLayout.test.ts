import { describe, expect, it } from 'vitest'
import { paneRange, preferredWidth, workspaceWidths } from './useWorkspaceLayout'

describe('workspace widths', () => {
  const preferred = { left: 430, right: 360 }
  it('keeps preferred widths when there is room', () => {
    expect(workspaceWidths(1500, preferred, { left: false, right: false })).toEqual(preferred)
  })
  it('preserves video space and panel minimums on a smaller screen', () => {
    const result = workspaceWidths(1100, preferred, { left: false, right: false })
    expect(result.left).toBeGreaterThanOrEqual(336)
    expect(result.right).toBeGreaterThanOrEqual(300)
    expect(1100 - result.left - result.right).toBeGreaterThanOrEqual(420)
  })
  it('folds each panel independently or together', () => {
    expect(workspaceWidths(850, preferred, { left: false, right: true })).toEqual({ left: 400, right: 30 })
    expect(workspaceWidths(850, preferred, { left: true, right: false })).toEqual({ left: 30, right: 360 })
    expect(workspaceWidths(850, preferred, { left: true, right: true })).toEqual({ left: 30, right: 30 })
  })
  it('honors the actively resized pane before shrinking the other', () => {
    expect(workspaceWidths(1200, { left: 480, right: 360 }, { left: false, right: false }, 'left')).toEqual({ left: 480, right: 300 })
    expect(workspaceWidths(1200, { left: 430, right: 440 }, { left: false, right: false }, 'right')).toEqual({ left: 340, right: 440 })
  })
  it('rejects invalid saved widths and limits manual resizing', () => {
    expect(preferredWidth('left', NaN)).toBe(430)
    expect(preferredWidth('right', 1)).toBe(300)
    expect(preferredWidth('left', 10000)).toBe(680)
    expect(paneRange('left', 1100, false)).toEqual({ min: 336, max: 380 })
  })
})
