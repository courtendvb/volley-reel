import { useEffect, useMemo, useRef, useState } from 'react'
import { playback } from '../renderer/src/playback'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { blockTargets, type BlockRead } from './blockSpots.ts'
import { usePacks } from '../renderer/src/packs'
import { MarksCanvas } from './MarksCanvas.tsx'
import { useReadingAsked } from './readAsked.ts'
import { blockOn, blockScene, drawBlock } from './trackMarks.ts'
import { useBlockView } from './useBlockSpots.ts'

// The three at the defending side's net as circles on the court in the picture, moving with them, round each
// attack. An attack is read as it comes up. An export has the same (exportMarks.ts).

const AHEAD = 20 // seconds before an attack it is asked for: reading it takes about ten

export function BlockSpotsMarks({ match, dvw, roles, size }: { match: Match; dvw: ParsedDVW; roles?: Record<string, PlayerRole>; size: { w: number; h: number } }) {
  const [view] = useBlockView()
  const packs = usePacks()
  const [time, setTime] = useState(playback.current.time)
  useEffect(() => playback.subscribe(s => setTime(s.time)), [])
  const targets = useMemo(() => (match.court ? blockTargets(dvw, match.court, match.offsetSec, roles) : []), [dvw, match, roles])

  // The attack on screen (the closest, where two windows overlap), and the ones coming up.
  const k = blockOn(targets, view, time)
  const coming = view.marks ? [...(k ? [k] : []), ...targets.filter(o => o.time > time && o.time - time < AHEAD).sort((p, q) => p.time - q.time)] : []

  const [reads, setReads] = useState<Record<string, BlockRead>>({})
  const [excluded, setExcluded] = useState<string[]>([])
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  const asked = useRef(new Set<string>())
  // A court or offset since changed makes what was read another picture's.
  const stamp = JSON.stringify([match.court, match.offsetSec])
  useEffect(() => { asked.current.clear(); setReads({}) }, [match.id, stamp])
  // Until 「トラッキング」 has been opened, only attacks read before are shown.
  const reading = useReadingAsked()
  const next = coming.find(o => !asked.current.has(o.fp) && (reading || kept.has(o.fp)))?.fp
  useEffect(() => {
    if (!next) return
    let gone = false
    void window.api.blockSpotsAvailable().then(ok => {
      if (gone || !ok || asked.current.has(next)) return
      asked.current.add(next)
      return window.api.blockSpotsTrack(match.id, next, roles ?? {}).then(made => setReads(all => ({ ...all, [next]: made })))
    }).catch(e => console.error(e))
    return () => { gone = true }
  }, [match.id, stamp, next])
  useEffect(() => { void window.api.blockSpotsState(match.id).then(s => { setExcluded(s.excluded); setKept(new Set(s.rows.map(r => r.fp))) }, () => {}) }, [match.id, stamp, k?.fp])

  const made = k && !excluded.includes(k.fp) ? reads[k.fp] : undefined
  const scene = useMemo(() => (made && k && match.court ? blockScene(k, match.court, made) : null), [made, k?.fp, match.court])
  if (!scene?.three.length) return null
  return <MarksCanvas size={size} testId="block-marks" draw={(ctx, photos) => drawBlock(ctx, size, scene, time, dvw, view, packs, photos)} />
}
