import { expect, it } from 'vitest'
import { exportOutline } from './exportOutline'
import { DEFAULT_OVERLAY } from './overlay'
import { addClips, newReel, playOrder, toggleMarker } from './reel'
import { newVideo } from './video'
import type { Play } from './types'
const order = (s: ReturnType<typeof newReel>) => playOrder(s, c => [c.matchId, c.playId]).filter(c => c.playId !== 2)
it('reports clips removed from the export plan and distinguishes intentionally disabled markers', () => {
  const { reel, ids } = addClips(newReel('scene'), [1, 2, 3].map(id => ({ matchId: 'm', play: { id, fingerprint: String(id) } as Play })))
  const marked = toggleMarker(toggleMarker(reel, ids[1], 1), ids[2], 2)
  const scene = { ...marked, scope: 'all' as const, markerOff: { 2: true } }
  const video = newVideo('video', [scene.id])
  const result = exportOutline(video, [scene.id], { [scene.id]: scene }, order, DEFAULT_OVERLAY, {}, [], true)
  expect(result.clips).toBe(1)
  expect(result.omitted).toBe(1)
  const only = exportOutline(video, [scene.id], { [scene.id]: scene }, order, DEFAULT_OVERLAY, {}, [], false, false, 2)
  expect(only.clips).toBe(1)
  expect(only.omitted).toBeUndefined()
})
