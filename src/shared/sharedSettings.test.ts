import { describe, expect, it } from 'vitest'
import { cleanGroups, cleanShared, groupsWithValues, resolveShared, splitShared } from './sharedSettings'

const RED = { base: '#111111', accent: '#C8102E' }, NAVY = { base: '#0B1F3A', accent: '#C9A227' }

describe('shared settings', () => {
  it('takes the project\'s own groups from it and the others from the library', () => {
    expect(resolveShared({ theme: NAVY, pointScale: 1.5 }, ['theme'], { theme: RED, pointScale: 0.8 })).toEqual({ theme: NAVY, pointScale: 0.8 })
  })

  it('sends a change of a shared group to the library, and nothing when nothing changed', () => {
    expect(splitShared({ theme: RED }, [], { theme: RED })).toEqual({ own: {}, sharedPatch: null })
    expect(splitShared({ theme: NAVY }, [], { theme: RED })).toEqual({ own: {}, sharedPatch: { theme: NAVY } })
    expect(splitShared({}, [], { pointScale: 1.5 }).sharedPatch).toEqual({ pointScale: undefined }) // back to the usual
    expect(splitShared({ theme: NAVY }, ['theme'], { theme: RED })).toEqual({ own: { theme: NAVY }, sharedPatch: null })
  })

  it('reads only what is usable', () => {
    expect(cleanShared({ theme: { base: 'red', accent: '#000000' }, pointScale: 1.5, ourTeamCodes: ['HTH'] })).toEqual({ pointScale: 1.5 })
    expect(cleanGroups(['theme', 'nope'])).toEqual(['theme'])
    expect(cleanGroups(undefined)).toBeUndefined()
    expect(groupsWithValues({ theme: RED, lineColors: { A: { '#': '#000000' } } })).toEqual(['theme', 'chart'])
  })

  it('keeps the 表示 tab look with the library, for every project', () => {
    const tabLook = { rippleColor: '#FF0000', rippleKind: 'flash' as const }
    expect(cleanShared({ tabLook })).toEqual({ tabLook })
    expect(splitShared({ tabLook }, [], {}).sharedPatch).toEqual({ tabLook })
    expect(groupsWithValues({ tabLook })).toEqual(['tabLook'])
  })
})
