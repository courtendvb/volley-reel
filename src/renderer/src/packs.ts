// Add-on packs (kept in the library, shared by every project) and their photos, decoded once for
// the picker's thumbnails.
import { useEffect, useState } from 'react'
import type { PackInfo, PackManifest, PhotoTarget } from '../../shared/pack'
import { decodeImage, forgetLogos } from './assets'

const api = window.api
let current: PackInfo[] = []
let loaded = false
const listeners = new Set<(p: PackInfo[]) => void>()
const set = (p: PackInfo[]) => { current = p; listeners.forEach(f => f(p)) }

export function usePacks(): PackInfo[] {
  const [p, setP] = useState(current)
  useEffect(() => {
    listeners.add(setP)
    if (!loaded) { loaded = true; void api.listPacks().then(set).catch(() => { loaded = false }) }
    return () => { listeners.delete(setP) }
  }, [])
  return p
}

// For the self-check, after it changed the packs from the main process.
export async function refreshPacks(): Promise<void> { loaded = true; set(await api.listPacks()); forgetLogos() }
export async function importPack(): Promise<void> { photos.clear(); set(await api.importPack()); forgetLogos() }
// A pack made in the app; the file name, or null when the save was called off.
export async function savePack(manifest: PackManifest, files: Record<string, Uint8Array>, install: boolean): Promise<string | null> {
  const { saved, packs } = await api.savePack(manifest, files, install)
  photos.clear(); set(packs); forgetLogos()
  return saved
}
export async function removePack(id: string): Promise<void> { set(await api.removePack(id)); forgetLogos() }
export async function setPlayerPhoto(tg: PhotoTarget): Promise<void> { set(await api.setPlayerPhoto(tg)) }
export async function removePlayerPhoto(tg: PhotoTarget): Promise<void> { set(await api.removePlayerPhoto(tg)) }
export async function setPlayerCaption(tg: PhotoTarget, caption: string | null): Promise<void> { set(await api.setPlayerCaption(tg, caption)) }

// Thumbnails are small: decoded at most 160 px on the long side.
const photos = new Map<string, Promise<ImageBitmap | null>>()
export function packPhoto(pack: string, photo: string): Promise<ImageBitmap | null> {
  const key = `${pack}/${photo}`
  let p = photos.get(key)
  if (!p) {
    p = api.readPackPhoto(pack, photo)
      .then(data => decodeImage(data, 160))
      .catch(() => null)
    photos.set(key, p)
  }
  return p
}
