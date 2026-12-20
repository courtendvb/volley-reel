import { describe, expect, it } from 'vitest'
import { rolesDiff, rosterDiff, seasonRoles, seasonRoster } from './seasonEdits'

const name = (lastName: string) => ({ lastName, firstName: '' })

describe('a season\'s differences', () => {
  it('follows the library for the positions it has not changed', () => {
    const diff = rolesDiff({ a: 'OH', b: 'MB' }, { a: 'OP', c: 'S' })
    expect(seasonRoles({ a: 'OH', b: 'MB' }, diff)).toEqual({ a: 'OP', c: 'S' })
    expect(seasonRoles({ a: 'MB', b: 'MB', d: 'L' }, diff)).toEqual({ a: 'OP', c: 'S', d: 'L' })
  })
  it('keeps names for every season, and who is on the roster for this one', () => {
    const own = { names: { p1: name('Old') }, added: { 'HTH#1': name('One'), 'HTH#2': name('Two') }, removed: ['x'] }
    const next = { names: { p1: name('New') }, added: { 'HTH#1': name('Uno'), 'HTH#3': name('Three') }, removed: ['y'] }
    const got = rosterDiff(own, next)
    expect(got.own).toEqual({ names: { p1: name('New') }, added: { 'HTH#1': name('Uno'), 'HTH#2': name('Two') }, removed: ['x'] })
    expect(got.season).toEqual({ added: { 'HTH#3': name('Three') }, dropped: ['HTH#2'], removed: ['y'], restored: ['x'] })
    expect(seasonRoster(got.own, got.season)).toEqual(next)
    expect(seasonRoster({ ...got.own, names: { p1: name('Later') }, removed: ['x', 'z'] }, got.season)).toEqual({ ...next, names: { p1: name('Later') }, removed: ['z', 'y'] })
  })
})
