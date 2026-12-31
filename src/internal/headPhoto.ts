import { findPhoto, type PackInfo } from '../shared/pack.ts'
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
export const PHOTO_RADIUS: Record<PhotoSize, number> = { small: 18, medium: 26, large: 36 } // in a picture 540 high (trackMarks.ts)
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
