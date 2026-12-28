import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('corrections not written yet', () => {
  let store: Record<string, string>
  const open = async () => { vi.resetModules(); return import('./useSetDraft') } // as the app does when it starts
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } })
    return () => vi.unstubAllGlobals()
  })

  it('are there again after the app is closed, each match its own', async () => {
    const a = await open()
    a.changeSetDraft('m1', d => ({ edits: { ...d.edits, f1: { zone: '3B', spot: null } }, ticks: { ...d.ticks, f1: true, f2: false } }))
    const b = await open()
    expect(b.setDraft('m1')).toEqual({ edits: { f1: { zone: '3B', spot: null } }, ticks: { f1: true, f2: false } })
    expect(b.setDraft('m2')).toEqual({ edits: {}, ticks: {} })
  })

  it('go once they are written, and leave nothing behind for the match', async () => {
    const a = await open()
    a.changeSetDraft('m1', () => ({ edits: { f1: { zone: '3B', spot: null } }, ticks: { f1: true, f2: true } }))
    a.changeSetDraft('m1', d => a.withoutPlays(d, new Set(['f1'])))
    expect(a.setDraft('m1')).toEqual({ edits: {}, ticks: { f2: true } })
    a.changeSetDraft('m1', d => a.withoutPlays(d, new Set(['f2'])))
    expect(JSON.parse(store['vr.setDraft'])).toEqual({})
  })

  it('start empty when what was kept cannot be read', async () => {
    store['vr.setDraft'] = '{"m1":'
    expect((await open()).setDraft('m1')).toEqual({ edits: {}, ticks: {} })
  })
})
