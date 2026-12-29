// 「トラッキング」 › サーブ (チーム専用): each serve that was received, its two moments (the hit and the reception's
// touch), where it was hit from and where it was received, as read from the video (serveTimingHint.ts, receptionSpots.ts), as marked and as
// scouted; and what writing one changes: the serve's marks, and the two places in the serve's code and its reception's.
import { cellOf, codeParts, partsCode, pointOf, zoneOfClick } from '../shared/codeEdit.ts'
import type { ParsedDVW, Play, ServeMark } from '../shared/types'
import { startU, startZone, validStart, type ServeStart } from './serveStart.ts'
import { spotIn, validPlace, type CodeFix, type Spot } from './setPlace.ts'
import type { TimingHint } from './serveTiming.ts'

// spot: the receiver's feet at the touch, in their own half as they see it (null: not followed). receiver: who the
// video says, where it can tell. contact: the touch was seen, not only reckoned from the ball's flight.
// start: where along the end line the server stood (serveStart.ts).
export interface ServeRead { hit: number; touch: number; source: TimingHint['source']; contact: boolean; receiver?: number; spot: Spot | null; start?: ServeStart | null }

export interface ServeEdit { hit?: number; touch?: number; zone?: string; spot?: Spot | null; start?: string; startU?: number } // startU: where in the start zone, when taken from the video

// had, hadStart: the places in the code, where it was received and hit from. waiting: not read yet; unread: the video gave nothing; doubt: read, but a moment is only
// reckoned or someone else seems to receive; read: both moments seen; marked: both moments are marked already.
export interface ServeItem { play: Play; reception: Play; read: ServeRead | null; mark?: ServeMark; had: string; hadStart: string; kind: 'marked' | 'read' | 'doubt' | 'waiting' | 'unread' }

export function serveItems(dvw: Pick<ParsedDVW, 'plays'>, marks: Record<string, ServeMark> | undefined, reads: Record<string, ServeRead | null>): ServeItem[] {
  const received = new Map<number, Play>()
  for (const p of dvw.plays) if (p.skill === 'R' && p.rallyId !== null && !received.has(p.rallyId)) received.set(p.rallyId, p)
  return dvw.plays.flatMap((play): ServeItem[] => {
    const reception = play.skill === 'S' && play.rallyId !== null ? received.get(play.rallyId) : undefined
    if (!reception || reception.side === play.side || reception.id < play.id) return []
    const mark = marks?.[play.fingerprint], read = reads[play.fingerprint], parts = codeParts(play.code)
    const sure = read && read.source === 'video' && read.contact && (read.receiver === undefined || read.receiver === reception.jersey)
    return [{
      play, reception, read: read ?? null, ...(mark ? { mark } : {}), had: parts.endZone + parts.endSub, hadStart: parts.startZone,
      kind: mark?.hit !== undefined && mark.touch !== undefined ? 'marked' : read === undefined ? 'waiting' : !read ? 'unread' : sure ? 'read' : 'doubt'
    }]
  })
}

// What stands for a serve now: put by hand here, else marked, else read. The places in the code stay unless missing or
// put right by hand: against the scout's clicks the feet read are over a metre off as often as not, and where it was
// hit from is the same of the five zones for 67 serves in 96, the next one for 26 (6 matches not used to choose the rules).
export function serveValues(i: ServeItem, e: ServeEdit = {}): { hit?: number; touch?: number; zone: string; spot: Spot | null; start: string; startU?: number } {
  const read = i.read?.spot ?? null
  const stood = i.read?.start?.u, startAt = e.start !== undefined ? e.startU : i.hadStart ? undefined : stood
  const zone = e.zone ?? (i.had || (read ? placeName(read) : ''))
  return { hit: e.hit ?? i.mark?.hit ?? i.read?.hit, touch: e.touch ?? i.mark?.touch ?? i.read?.touch, zone, spot: e.zone !== undefined ? e.spot ?? null : i.had ? null : read,
    start: e.start ?? (i.hadStart || (stood !== undefined ? startZone(stood) : '')), ...(startAt !== undefined ? { startU: startAt } : {}) }
}
const placeName = (s: Spot) => { const z = zoneOfClick(s); return `${z.zone}${z.sub}` }

// The serve's path as the video has it, from where it was hit to where it was received ('': that end was not seen), and
// the edit that takes it: only the ends in another zone than now, as within one the scout's own click is as good.
// null: nothing read, or nothing that differs.
export function readPath(i: ServeItem, e?: ServeEdit): { from: string; to: string; edit: ServeEdit } | null {
  const now = serveValues(i, e), u = i.read?.start?.u, spot = i.read?.spot ?? null
  const from = u === undefined ? '' : startZone(u), to = spot ? placeName(spot) : ''
  const edit: ServeEdit = { ...(from && from !== now.start ? { start: from, startU: u } : {}), ...(to && to !== now.zone ? { zone: to, spot } : {}) }
  return Object.keys(edit).length ? { from, to, edit } : null
}

// The scout's click on where it was received, as the receiver sees it: often only the serve has one.
export const scoutSpot = ({ play, reception }: ServeItem): Spot | null =>
  reception.endClick ?? (play.endClick ? { u: 1 - play.endClick.u, v: 1 - play.endClick.v } : null)

// Which of the two have clicks of their own in this scout's file.
export const servesHaveClicks = (dvw: Pick<ParsedDVW, 'plays'>) => ({
  S: dvw.plays.some(p => p.skill === 'S' && p.cells?.end), R: dvw.plays.some(p => p.skill === 'R' && p.cells?.start)
})

export interface ServeFix { fp: string; mark: ServeMark | null; codes: CodeFix[] } // mark: only what changes

// null: nothing to write, or not in order (the touch not after the hit, a zone that is none).
export function serveFix(i: ServeItem, e: ServeEdit | undefined, clicks: { S: boolean; R: boolean }): ServeFix | null {
  const v = serveValues(i, e)
  if ((v.zone && !validPlace(v.zone)) || (v.start && !validStart(v.start) && v.start !== i.hadStart) || (v.hit !== undefined && v.touch !== undefined && v.touch <= v.hit)) return null
  const mark: ServeMark = {}
  if (v.hit !== undefined && v.hit !== i.mark?.hit) mark.hit = v.hit
  if (v.touch !== undefined && v.touch !== i.mark?.touch) mark.touch = v.touch
  const to = v.zone && (v.zone !== i.had || (e?.zone !== undefined && v.spot)) ? v.zone : '', from = v.start !== i.hadStart ? v.start : ''
  const at = to ? spotIn(to, v.spot) : null
  const codes = [i.play, i.reception].flatMap((play): CodeFix[] => {
    if (play.line === undefined || play.inserted) return []
    const parts = codeParts(play.code), served = play.skill === 'S', cells: Pick<CodeFix, 'start' | 'end'> = {}
    if (to) { parts.endZone = to[0]; parts.endSub = to[1] ?? '' }
    // Some scouts leave the reception's start zone out, or mean something else by it.
    if (from && parts.startZone === i.hadStart) parts.startZone = from
    // In the file a serve's clicks are where it was hit from and where it came down, as the server sees them. A
    // reception's are where it was received, as the receiver does, and where the pass went, which stays.
    if (served && clicks.S) {
      if (at) cells.end = cellOf({ u: 1 - at.u, v: 1 - at.v })
      if (from) cells.start = cellOf({ u: v.startU ?? startU(from), v: pointOf(play.cells?.start)?.v ?? -0.01 })
    } else if (!served && clicks.R && at) cells.start = cellOf(at)
    const code = partsCode(parts)
    return code === play.code && (cells.start ?? play.cells?.start) === play.cells?.start && (cells.end ?? play.cells?.end) === play.cells?.end ? [] : [{ play, to: code, ...cells }]
  })
  const marked = mark.hit !== undefined || mark.touch !== undefined
  return marked || codes.length ? { fp: i.play.fingerprint, mark: marked ? mark : null, codes } : null
}

// The order to read them in: the one looked at, those after it, then the rest.
export const readNext = (fps: string[], picked: string | null, known: (fp: string) => boolean): string | undefined => {
  const from = Math.max(0, picked ? fps.indexOf(picked) : 0)
  return [...fps.slice(from), ...fps.slice(0, from)].find(fp => !known(fp))
}
