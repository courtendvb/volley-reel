import { expect, it, vi } from 'vitest'
import type { AppLatest } from './appState'
import type { Reel } from '../../../shared/reel'
import { extraSaves } from './pendingWrites'

vi.mock('react', () => ({
  useState: (v: unknown) => [typeof v === 'function' ? v() : v, vi.fn()],
  useRef: (current: unknown) => ({ current }),
  useCallback: (f: unknown) => f,
  useEffect: (f: () => void) => f(),
}))

it('keeps edits after a failed close and retries the unsaved scene', async () => {
  const saveReel = vi.fn().mockRejectedValueOnce(Error('disk full')).mockResolvedValue(undefined)
  const api = { saveReel, onFlushRequest: vi.fn() }
  vi.stubGlobal('window', { api, setTimeout })
  try {
    const { useAutosave } = await import('./useAutosave')
    const reels = [{ id: 'scene' } as Reel], error = vi.fn()
    const { flushAll } = useAutosave(reels, [], { current: { reels, videos: [] } as unknown as AppLatest }, error)
    const close = api.onFlushRequest.mock.calls[0][0]
    expect(await close()).toBe(false)
    expect(error).toHaveBeenCalledOnce()
    expect(await flushAll()).toBe(true)
    expect(saveReel).toHaveBeenCalledTimes(2)
    extraSaves.add(async () => false)
    expect(await close()).toBe(false)
    expect(saveReel).toHaveBeenCalledTimes(2)
  } finally {
    extraSaves.clear()
    vi.unstubAllGlobals()
  }
})

it('blocks closing until a failed deletion can be saved; undo supersedes the deletion', async () => {
  vi.resetModules()
  const saveReel = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('window', { api: { saveReel, onFlushRequest: vi.fn() }, setTimeout })
  try {
    const { useAutosave } = await import('./useAutosave')
    const r = { id: 'scene' } as Reel
    const latest = { current: { reels: [r], videos: [] } as unknown as AppLatest }
    const error = vi.fn()
    const { flushAll, markSaved, forget } = useAutosave([r], [], latest, error)
    markSaved([['scene:scene', r]])
    latest.current.reels = []
    const remove = vi.fn().mockRejectedValueOnce(Error('locked')).mockRejectedValueOnce(Error('locked')).mockResolvedValue(undefined)
    forget('scene:scene', remove)
    await Promise.resolve()
    expect(await flushAll()).toBe(false)
    expect(error).toHaveBeenCalled()
    expect(await flushAll()).toBe(true)
    expect(remove).toHaveBeenCalledTimes(3)
    const stillLocked = vi.fn().mockRejectedValue(Error('locked'))
    forget('scene:scene', stillLocked)
    await Promise.resolve()
    latest.current.reels = [r]
    expect(await flushAll()).toBe(true)
    expect(stillLocked).toHaveBeenCalledTimes(1)
    expect(saveReel).toHaveBeenCalledWith(r)
  } finally { vi.unstubAllGlobals() }
})
