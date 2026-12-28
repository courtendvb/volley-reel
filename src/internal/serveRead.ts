// 「トラッキング」 › サーブ (チーム専用): each serve that was received, its two moments (the hit and the reception's
// touch) and where it was received, as read from the video (serveTimingHint.ts, receptionSpots.ts), as marked and as
// scouted; and what writing one changes: the serve's marks, and the place in the serve's code and its reception's.
import { cellOf, codeParts, partsCode, zoneOfClick } from '../shared/codeEdit.ts'
import type { ParsedDVW, Play, ServeMark } from '../shared/types'
import { spotIn, validPlace, type CodeFix, type Spot } from './setPlace.ts'
import type { TimingHint } from './serveTiming.ts'

// spot: the receiver's feet at the touch, in their own half as they see it (null: not followed). receiver: who the
// video says, where it can tell. contact: the touch was seen, not only reckoned from the ball's flight.
export interface ServeRead { hit: number; touch: number; source: TimingHint['source']; contact: boolean; receiver?: number; spot: Spot | null }

export interface ServeEdit { hit?: number; touch?: number; zone?: string; spot?: Spot | null }

// had: the place in the code. waiting: not read yet; unread: the video gave nothing; doubt: read, but a moment is only
// reckoned or someone else seems to receive; read: both moments seen; marked: both moments are marked already.
export interface ServeItem { play: Play; reception: Play; read: ServeRead | null; mark?: ServeMark; had: string; kind: 'marked' | 'read' | 'doubt' | 'waiting' | 'unread' }

export function serveItems(dvw: Pick<ParsedDVW, 'plays'>, marks: Record<string, ServeMark> | undefined, reads: Record<string, ServeRead | null>): ServeItem[] {
  const received = new Map<number, Play>()
  for (const p of dvw.plays) if (p.skill === 'R' && p.rallyId !== null && !received.has(p.rallyId)) received.set(p.rallyId, p)
  return dvw.plays.flatMap((play): ServeItem[] => {
    const reception = play.skill === 'S' && play.rallyId !== null ? received.get(play.rallyId) : undefined
    if (!reception || reception.side === play.side || reception.id < play.id) return []
    const mark = marks?.[play.fingerprint], read = reads[play.fingerprint], parts = codeParts(play.code)
    const sure = read && read.source === 'video' && read.contact && (read.receiver === undefined || read.receiver === reception.jersey)
    return [{
      play, reception, read: read ?? null, ...(mark ? { mark } : {}), had: parts.endZone + parts.endSub,
      kind: mark?.hit !== undefined && mark.touch !== undefined ? 'marked' : read === undefined ? 'waiting' : !read ? 'unread' : sure ? 'read' : 'doubt'
    }]
  })
}

// What stands for a serve now: put by hand here, else marked, else read. The place in the code stays unless it is
// missing or put right by hand: against the scout's clicks the feet read are over a metre off as often as not.
export function serveValues(i: ServeItem, e: ServeEdit = {}): { hit?: number; touch?: number; zone: string; spot: Spot | null } {
  const read = i.read?.spot ?? null
  const zone = e.zone ?? (i.had || (read ? placeName(read) : ''))
  return { hit: e.hit ?? i.mark?.hit ?? i.read?.hit, touch: e.touch ?? i.mark?.touch ?? i.read?.touch, zone, spot: e.zone !== undefined ? e.spot ?? null : i.had ? null : read }
}
const placeName = (s: Spot) => { const z = zoneOfClick(s); return `${z.zone}${z.sub}` }

// The scout's click on where it was received, as the receiver sees it: often only the serve has one.
export const scoutSpot = ({ play, reception }: ServeItem): Spot | null =>
  reception.endClick ?? (play.endClick ? { u: 1 - play.endClick.u, v: 1 - play.endClick.v } : null)

export const servesHaveClicks = (dvw: Pick<ParsedDVW, 'plays'>) => ({
  S: dvw.plays.some(p => p.skill === 'S' && p.cells?.end), R: dvw.plays.some(p => p.skill === 'R' && p.cells?.end)
})

export interface ServeFix { fp: string; mark: ServeMark | null; codes: CodeFix[] } // mark: only what changes

// null: nothing to write, or not in order (the touch not after the hit, a zone that is none).
export function serveFix(i: ServeItem, e: ServeEdit | undefined, clicks: { S: boolean; R: boolean }): ServeFix | null {
  const v = serveValues(i, e)
  if ((v.zone && !validPlace(v.zone)) || (v.hit !== undefined && v.touch !== undefined && v.touch <= v.hit)) return null
  const mark: ServeMark = {}
  if (v.hit !== undefined && v.hit !== i.mark?.hit) mark.hit = v.hit
  if (v.touch !== undefined && v.touch !== i.mark?.touch) mark.touch = v.touch
  const codes = v.zone && (v.zone !== i.had || (e?.zone !== undefined && v.spot)) ? [i.play, i.reception].flatMap(p => receivedAt(p, v.zone, v.spot, clicks)) : []
  const marked = mark.hit !== undefined || mark.touch !== undefined
  return marked || codes.length ? { fp: i.play.fingerprint, mark: marked ? mark : null, codes } : null
}

// A serve's click is in the far half as the server sees it; its reception's in the receiver's own.
function receivedAt(play: Play, zone: string, spot: Spot | null, clicks: { S: boolean; R: boolean }): CodeFix[] {
  if (play.line === undefined || play.inserted) return []
  const to = partsCode({ ...codeParts(play.code), endZone: zone[0], endSub: zone[1] ?? '' }), at = spotIn(zone, spot)
  const end = play.skill === 'S' ? (clicks.S ? cellOf({ u: 1 - at.u, v: 1 - at.v }) : undefined) : clicks.R ? cellOf(at) : undefined
  return to === play.code && (end === undefined || end === play.cells?.end) ? [] : [{ play, to, ...(end !== undefined ? { end } : {}) }]
}

// The order to read them in: the one looked at, those after it, then the rest.
export const readNext = (fps: string[], picked: string | null, known: (fp: string) => boolean): string | undefined => {
  const from = Math.max(0, picked ? fps.indexOf(picked) : 0)
  return [...fps.slice(from), ...fps.slice(0, from)].find(fp => !known(fp))
}
