import { afterEach, describe, expect, it } from 'vitest'
import { changedColors, cleanSeasonColors, codeColor, lineOn, overChart, placeColor, pointOn, setSeason } from './seasonColors'

afterEach(() => setSeason(undefined))

describe('season colours', () => {
  it('keeps the usual colour where the season sets none', () => {
    expect(placeColor('left', '#000001')).toBe('#000001')
    expect(codeColor('PA')).toBeUndefined()
    expect(overChart({ A: { '#': '#111111' } }, 'lines')).toEqual({ A: { '#': '#111111' } })
  })
  it('puts the season\'s colours first', () => {
    setSeason({ attacks: [{ code: 'pa', color: '#ABCDEF' }, { code: 'PB' }], colors: { targets: { F: '#222222' }, points: { S: { '#': '#333333' } }, lines: { A: { '=': '#444444' } } } })
    expect([placeColor('left', '#000001'), placeColor('middle', '#000002')]).toEqual(['#222222', '#000002'])
    expect([codeColor('PA'), codeColor('PB')]).toEqual(['#ABCDEF', undefined])
    expect([pointOn('S', '#'), lineOn('A', '='), lineOn('A', '#')]).toEqual(['#333333', '#444444', undefined])
    expect(overChart({ A: { '#': '#111111' } }, 'lines')).toEqual({ A: { '#': '#111111', '=': '#444444' }, S: {} })
  })
  it('takes only what was changed into the season', () => {
    const before = { A: { '#': '#111111', '=': '#222222' } }
    expect(changedColors({ A: { '=': '#222222' } }, before, { A: { '#': '#111111', '+': '#333333' } })).toEqual({ A: { '+': '#333333' } })
    expect(changedColors(undefined, before, before)).toBeUndefined()
  })
  it('drops what is not a colour', () => {
    expect(cleanSeasonColors({ targets: { F: 'red', C: '#16A34A', X: '#000000' }, lines: {} })).toEqual({ targets: { C: '#16A34A' } })
    expect(cleanSeasonColors({ targets: 3 })).toBeUndefined()
  })
})
