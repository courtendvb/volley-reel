// The circles that follow the passers and the blockers, for an export: the same as on screen, for the plays
// whose movement has been read (「トラッキング」, or watched since it was opened). Nothing is read for an export:
// it takes about ten seconds a play.
import { packPhotoImage, preloadPackPhotos } from '../renderer/src/assets'
import type { MarkLayers } from '../renderer/src/exportRender'
import type { PackInfo } from '../shared/pack'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { blockTargets, type BlockTarget } from './blockSpots.ts'
import { receptionPaths, receptionTargets, settle, type ServeTarget } from './receptionSpots.ts'
import { blockBox, blockOn, blockPhotos, blockScene, blockWindow, drawBlock, drawReception, joinBoxes, receptionBox, receptionOn, receptionPhotos, receptionWindow, type BlockScene, type ReceptionScene } from './trackMarks.ts'
import { blockView } from './useBlockSpots.ts'
import { receptionFixes } from './useReceptionFixes.ts'
import { receptionView } from './useReceptionSpots.ts'

interface Read {
  serves: ServeTarget[]
  three: ReturnType<typeof settle>
  followed: Set<string> // serves whose movement is kept
  attacks: BlockTarget[]
  blocks: Set<string> // attacks whose frames are kept
  excluded: Set<string>
}

export interface ExportMarks {
  marks: (matchId: string, from: number, to: number) => Promise<MarkLayers | null>
  missing: () => number // plays in what was asked for whose marks are missing, or stand still, for want of a reading
}

// Read once for a job: a setting changed while it is made does not change it half way.
export function exportMarks(matches: Record<string, Match>, dvws: Record<string, ParsedDVW>, roles: Record<string, PlayerRole> | undefined): ExportMarks {
  const rv = receptionView(), bv = blockView(), fixes = receptionFixes()
  const packs: Promise<PackInfo[]> = (rv.head && rv.headKind === 'photo') || (bv.head && bv.headKind === 'photo') ? window.api.listPacks().catch(() => []) : Promise.resolve([])
  const missing = new Set<string>()
  const reads = new Map<string, Promise<Read>>()
  const load = async (m: Match, dvw: ParsedDVW, court: NonNullable<Match['court']>): Promise<Read> => {
    const [rec, followed, blk] = await Promise.all([
      rv.marks ? window.api.receptionState(m.id) : null,
      rv.marks && rv.follow ? window.api.receptionTracked(m.id) : [],
      bv.marks ? window.api.blockSpotsState(m.id) : null,
    ])
    const serves = rec ? receptionTargets(dvw, court, m.offsetSec, roles, m.serveMarks, rec.rows) : []
    return {
      serves, three: settle(serves, rec?.rows ?? [], fixes[m.id]), followed: new Set(followed),
      attacks: blk ? blockTargets(dvw, court, m.offsetSec, roles) : [], blocks: new Set(blk?.rows.map(r => r.fp)), excluded: new Set(blk?.excluded),
    }
  }
  const marks = async (matchId: string, from: number, to: number): Promise<MarkLayers | null> => {
    const m = matches[matchId], dvw = dvws[matchId], court = m?.court
    if (!court || !dvw || (!rv.marks && !bv.marks)) return null
    if (!reads.has(matchId)) reads.set(matchId, load(m, dvw, court))
    const got = await reads.get(matchId)!
    const over = (w: { from: number; to: number }) => w.to > from && w.from < to
    const receptions = new Map<string, ReceptionScene>(), blocks = new Map<string, BlockScene>()
    for (const k of got.serves) {
      if (!over(receptionWindow(k, rv)) || (rv.nearOnly && !k.near)) continue
      const stood = got.three.get(k.fp)
      if (!stood) { if (got.three.size) missing.add(`${matchId} ${k.fp}`); continue } // none in the whole match: tracking is not used on it
      const track = got.followed.has(k.fp) ? await window.api.receptionTrack(matchId, k.fp).catch(e => { console.error(e); return null }) : null
      const fixed = !!fixes[matchId]?.[k.fp]
      if (rv.follow && track?.at !== k.at) missing.add(`${matchId} ${k.fp}`)
      receptions.set(k.fp, { k, court, stood, fixed, moving: track?.at === k.at ? { track, paths: receptionPaths(track, stood, k, fixed) } : null })
    }
    for (const k of got.attacks) {
      if (!over(blockWindow(k)) || got.excluded.has(k.fp)) continue
      const read = got.blocks.has(k.fp) ? await window.api.blockSpotsTrack(matchId, k.fp, roles ?? {}).catch(e => { console.error(e); return null }) : null
      if (!read) { if (got.blocks.size) missing.add(`${matchId} ${k.fp}`); continue }
      const scene = blockScene(k, court, read)
      if (scene.three.length) blocks.set(k.fp, scene)
    }
    if (!receptions.size && !blocks.size) return null
    const have = await packs
    await preloadPackPhotos([...[...receptions.values()].flatMap(s => receptionPhotos(s, dvw, rv, have)), ...[...blocks.values()].flatMap(s => blockPhotos(s, dvw, bv, have))])
    const at = (time: number) => {
      const r = receptionOn(got.serves, rv, time), b = blockOn(got.attacks, bv, time)
      return { r: r && receptions.get(r.fp), b: b && blocks.get(b.fp) }
    }
    return {
      box: (W, H, time) => {
        const { r, b } = at(time), size = { w: W, h: H }
        return joinBoxes(r ? receptionBox(size, r, time, dvw, rv) : null, b ? blockBox(size, b, time, dvw, bv) : null)
      },
      draw: (ctx, W, H, time) => {
        const { r, b } = at(time), size = { w: W, h: H }
        if (r) drawReception(ctx, size, r, time, dvw, rv, have, packPhotoImage)
        if (b) drawBlock(ctx, size, b, time, dvw, bv, have, packPhotoImage)
      },
    }
  }
  return { marks, missing: () => missing.size }
}
