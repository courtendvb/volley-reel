import { useEffect, useId, useState } from 'react'
import { findPhoto, type PackInfo } from '../shared/pack'
import type { ParsedDVW, Side } from '../shared/types'

// The mark over a player's head on the video (ブロック位置・レセプション位置の印): a small triangle, or,
// where the packs have the player's photo, that photo in a round frame. A player without a photo
// gets the triangle, so the choice never leaves anyone unmarked.

export const HEAD_KINDS = ['triangle', 'photo'] as const
export type HeadKind = (typeof HEAD_KINDS)[number]
export const HEAD_KIND_NAMES = { triangle: '三角', photo: 'パックの写真' } as const
export const PHOTO_SIZES = ['small', 'medium', 'large'] as const
export type PhotoSize = (typeof PHOTO_SIZES)[number]
export const PHOTO_SIZE_NAMES = { small: '小さめ', medium: 'ふつう', large: '大きめ' } as const
const PHOTO_RADIUS: Record<PhotoSize, number> = { small: 18, medium: 26, large: 36 } // on screen
export const PHOTO_GAP = 6 // between the photo's bottom and the head

export type HeadPhotoRef = { pack: string; photo: string }

// The pack photo of the player with this jersey on this side (the one the packs agree on, else none).
export function headPhotoOf(packs: PackInfo[], dvw: ParsedDVW, side: Side, jersey: number | undefined): HeadPhotoRef | null {
  if (jersey === undefined) return null
  const who = dvw.players[`${side}${jersey}`]
  if (!who) return null
  const hit = findPhoto(packs, who, dvw.teams[side === '*' ? 0 : 1].code)
  return hit ? { pack: hit.pack, photo: hit.player.photo } : null
}

// Where a label goes above the mark: over the photo when there is one, else over the triangle.
export const labelAbove = (top: number, photo: HeadPhotoRef | null, size: PhotoSize, triangle: number): number => (photo ? top - PHOTO_GAP - 2 * PHOTO_RADIUS[size] - 6 : top - triangle)

const urls = new Map<string, Promise<string | null>>()
function photoUrl(pack: string, photo: string): Promise<string | null> {
  const key = `${pack}/${photo}`
  let p = urls.get(key)
  if (!p) {
    const type = /\.png$/i.test(photo) ? 'image/png' : 'image/jpeg'
    // A data URL: the page's img-src allows data:, not blob:.
    p = window.api.readPackPhoto(pack, photo).then(data => new Promise<string | null>(ok => {
      const r = new FileReader()
      r.onload = () => ok(r.result as string)
      r.onerror = () => ok(null)
      r.readAsDataURL(new Blob([data as BlobPart], { type }))
    }), () => null)
    urls.set(key, p)
  }
  return p
}

export function HeadPhoto({ photo, size, x, top, color, guess }: { photo: HeadPhotoRef; size: PhotoSize; x: number; top: number; color: string; guess?: boolean }) {
  const r = PHOTO_RADIUS[size]
  const [url, setUrl] = useState<string | null>(null)
  const id = useId().replace(/:/g, '')
  useEffect(() => {
    let gone = false
    void photoUrl(photo.pack, photo.photo).then(u => { if (!gone) setUrl(u) })
    return () => { gone = true }
  }, [photo.pack, photo.photo])
  const cy = top - PHOTO_GAP - r
  return (
    <g opacity={guess ? 0.6 : 1}>
      <defs><clipPath id={`head-${id}`}><circle cx={x} cy={cy} r={r} /></clipPath></defs>
      <circle cx={x} cy={cy} r={r + 3} fill={color} stroke="#FFF" strokeWidth="2" strokeDasharray={guess ? '5 4' : undefined} />
      {url && <image href={url} x={x - r} y={cy - r} width={2 * r} height={2 * r} preserveAspectRatio="xMidYMin slice" clipPath={`url(#head-${id})`} />}
    </g>
  )
}
