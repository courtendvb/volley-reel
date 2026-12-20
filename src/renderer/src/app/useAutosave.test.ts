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
