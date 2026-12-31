// Autosave: any scene or video whose JSON differs from what was last written is saved shortly after.
// Closing the window flushes whatever is still pending (see the main process's close handler).
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Reel } from '../../../shared/reel'
import type { Video } from '../../../shared/video'
import type { AppLatest } from './appState'
import { t } from '../../../shared/i18n'
import { extraSaves, flushChecks, PendingWrites } from './pendingWrites'

const api = window.api
export const SAVE_DELAY_MS = 400

export function useAutosave(reels: Reel[], videos: Video[], latest: RefObject<AppLatest>, setError: (e: string) => void) {
  // The last saved object per "scene:id" / "video:id" (unchanged = the same object) and its JSON.
  const saved = useRef(new Map<string, object>())
  const savedJson = useRef(new Map<string, string>())
  const [saveState, setSaveState] = useState<'saved' | 'pending' | 'error'>('saved')
  const [matchState, setMatchState] = useState<typeof saveState>('saved')
  const [matchWrites] = useState(() => new PendingWrites(setError, setMatchState))
  const timer = useRef<number | undefined>(undefined)
  const cancelTimer = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = undefined
  }, [])
  const revision = useRef(new Map<string, number>())
  const epoch = useRef(0)
  type Deletion = { write: () => Promise<unknown>; running?: Promise<boolean> }
  const deletes = useRef(new Map<string, Deletion>())
  const allClean = () => latest.current.reels.every(x => saved.current.get(`scene:${x.id}`) === x)
    && latest.current.videos.every(x => saved.current.get(`video:${x.id}`) === x) && !deletes.current.size
  const bump = (key: string) => { const n = (revision.current.get(key) ?? 0) + 1; revision.current.set(key, n); return n }
  const deleteNow = (key: string, entry: Deletion): Promise<boolean> => {
    if (entry.running) return entry.running
    entry.running = entry.write().then(() => {
      if (deletes.current.get(key) === entry) deletes.current.delete(key)
      if (allClean()) setSaveState('saved')
      return true
    }, e => {
      entry.running = undefined
      if (deletes.current.get(key) !== entry) return true // undo superseded this deletion
      setSaveState('error'); setError(t('削除を保存できませんでした: {0}', (e as Error).message))
      return false
    })
    return entry.running
  }
  const saveNow = useCallback(async (kind: 'scene' | 'video', obj: Reel | Video) => {
    const key = `${kind}:${obj.id}`
    // A timeout queued before a deletion or another edit must not recreate a stale object.
    const live = (kind === 'scene' ? latest.current.reels : latest.current.videos).find(x => x.id === obj.id)
    if (live !== obj) return true
    deletes.current.delete(key) // undo: its save is queued after any already-started deletion in main
    if (saved.current.get(key) === obj) return true
    // Serialized only here, for an object that may have changed: an edit that ended where it
    // started is not written again.
    const json = JSON.stringify(obj)
    if (savedJson.current.get(key) === json) { saved.current.set(key, obj); if (allClean()) setSaveState('saved'); return true }
    // An undo during an in-flight save must still write the restored version.
    saved.current.delete(key); savedJson.current.delete(key)
    const n = bump(key), generation = epoch.current
    const current = () => epoch.current === generation && revision.current.get(key) === n
    try {
      if (kind === 'scene') await api.saveReel(obj as Reel); else await api.saveVideo(obj as Video)
      if (!current()) return true
      saved.current.set(key, obj); savedJson.current.set(key, json)
      if (allClean()) setSaveState('saved')
      return true
    } catch (e) {
      if (!current()) return true
      setSaveState('error')
      setError(t('{0}を保存できませんでした: {1}', kind === 'scene' ? t('シーン') : t('動画'), (e as Error).message))
      return false
    }
  }, [])
  const flushAll = useCallback(async () => {
    cancelTimer()
    const ok = await flushChecks([
      ...latest.current.reels.map(r => saveNow('scene', r)),
      ...latest.current.videos.map(v => saveNow('video', v)),
      ...[...deletes.current].map(([key, entry]) => deleteNow(key, entry)),
      matchWrites.flush(), ...Array.from(extraSaves, save => save()),
    ])
    // If another edit arrived during the wait, stay in the editor.
    const clean = ok && allClean()
    if (clean) setSaveState('saved') // a failed change that was undone leaves nothing to write
    return clean && !matchWrites.dirty
  }, [saveNow, matchWrites, cancelTimer])

  // A burst has a fixed deadline. Dragging or typing continuously must not postpone
  // every save until the user stops. Read the live objects, including any undo.
  useEffect(() => cancelTimer, [cancelTimer])
  useEffect(() => {
    if (timer.current !== undefined) return
    if (reels.every(r => saved.current.get(`scene:${r.id}`) === r)
      && videos.every(v => saved.current.get(`video:${v.id}`) === v)) return
    setSaveState(s => (s === 'error' ? s : 'pending'))
    timer.current = window.setTimeout(() => {
      timer.current = undefined
      for (const r of latest.current.reels) if (saved.current.get(`scene:${r.id}`) !== r) void saveNow('scene', r)
      for (const v of latest.current.videos) if (saved.current.get(`video:${v.id}`) !== v) void saveNow('video', v)
    }, SAVE_DELAY_MS)
  }, [reels, videos, saveNow])
  useEffect(() => api.onFlushRequest(flushAll), [flushAll])

  // What a project load reads counts as saved; a deleted scene or video is forgotten.
  const markSaved = useCallback((objs: [string, object][]) => {
    cancelTimer()
    epoch.current++
    revision.current.clear()
    saved.current = new Map(objs)
    savedJson.current = new Map([...saved.current].map(([k, o]) => [k, JSON.stringify(o)] as const))
    if (!deletes.current.size) setSaveState('saved')
  }, [cancelTimer])
  const forget = useCallback((key: string, write: () => Promise<unknown>) => {
    bump(key); saved.current.delete(key); savedJson.current.delete(key)
    const entry: Deletion = { write }
    deletes.current.set(key, entry); setSaveState('pending')
    void deleteNow(key, entry)
  }, [])

  const combined: typeof saveState = saveState === 'error' || matchState === 'error' ? 'error' : matchState === 'pending' ? 'pending' : saveState
  return { matchWrites, saveState: combined, flushAll, markSaved, forget }
}
