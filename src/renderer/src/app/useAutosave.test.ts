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

it('checkpoints the latest scene and video during uninterrupted edits and cancels on project switch', async () => {
  vi.resetModules()
  vi.useFakeTimers()
  const saveReel = vi.fn(), saveVideo = vi.fn()
  vi.stubGlobal('window', { api: { saveReel, saveVideo, onFlushRequest: vi.fn() }, setTimeout })
  // Preserve hook refs across the simulated renders.
  const refs: { current: unknown }[] = []
  let slot = 0
  vi.doMock('react', () => ({
    useState: (v: unknown) => [typeof v === 'function' ? v() : v, vi.fn()],
    useRef: (current: unknown) => refs[slot++] ??= { current },
    useCallback: (f: unknown) => f,
    useEffect: (f: () => void) => f(),
  }))
  try {
    const { useAutosave } = await import('./useAutosave')
    const latest = { current: { reels: [], videos: [] } as unknown as AppLatest }
    const render = (i: number) => {
      slot = 0
      latest.current.reels = [{ id: 'r', name: String(i) } as Reel]
      latest.current.videos = [{ id: 'v', name: String(i) } as AppLatest['videos'][number]]
      return useAutosave(latest.current.reels, latest.current.videos, latest, vi.fn())
    }
    for (let i = 0; i < 8; i++) {
      render(i)
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(saveReel.mock.calls.map(([r]) => r.name)).toEqual(['3', '7'])
    expect(saveVideo.mock.calls.map(([v]) => v.name)).toEqual(['3', '7'])
    const { markSaved } = render(8)
    markSaved([])
    await vi.advanceTimersByTimeAsync(500)
    expect(saveReel).toHaveBeenCalledTimes(2)
    expect(saveVideo).toHaveBeenCalledTimes(2)
  } finally {
    vi.doUnmock('react')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
