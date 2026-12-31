import { useEffect, useMemo, useRef, useState } from 'react'
import { playback } from '../renderer/src/playback'
import { t } from '../shared/i18n'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { receptionPaths, receptionTargets, settle, SLOTS, trackAfter, type Dot, type ReceptionTrack, type Slot, type Three } from './receptionSpots.ts'
import { usePacks } from '../renderer/src/packs'
import { MarksCanvas } from './MarksCanvas.tsx'
import { drawReception, RADIUS, receptionFloor, receptionOn, receptionPlaces, receptionRing, SLOT_COLORS, type ReceptionScene } from './trackMarks.ts'
import { useReadingAsked } from './readAsked.ts'
import { useReceptionFixes } from './useReceptionFixes.ts'
import { useReceptionRows, useReceptionView } from './useReceptionSpots.ts'

// The three passers as circles on the court in the picture, from two seconds before each serve read to
// two after (「トラッキング」 › レセプション), moving with the players once that movement has been read. It is
// read as a serve comes up. An export has the same circles (exportMarks.ts).
// A wrong one is put right here: click a circle, then another circle (they change places) or another
// person's dot (it moves there). The match's other serves of that rotation are read the same way. A serve
// with no circles shows everyone read, to be pressed one by one: front outside, libero, back outside.

const AHEAD = 20 // seconds before a serve its movement is asked for: reading it takes over ten

export function ReceptionSpotsMarks({ match, dvw, roles, size }: { match: Match; dvw: ParsedDVW; roles?: Record<string, PlayerRole>; size: { w: number; h: number } }) {
  const [view] = useReceptionView()
  const packs = usePacks()
  const ids = useMemo(() => [match.id], [match.id])
  const { rows } = useReceptionRows(ids)
  const [time, setTime] = useState(playback.current.time)
  useEffect(() => playback.subscribe(s => setTime(s.time)), [])

  const targets = useMemo(() => (match.court ? receptionTargets(dvw, match.court, match.offsetSec, roles, match.serveMarks, rows[match.id]) : []), [dvw, match, roles, rows])
  const [fixes, setFix] = useReceptionFixes()
  const three = useMemo(() => settle(targets, rows[match.id] ?? [], fixes[match.id]), [targets, rows, match.id, fixes])
  const [picked, setPicked] = useState<{ fp: string; slot: Slot } | null>(null)
  const [named, setNamed] = useState<{ fp: string; three: Dot[] }>({ fp: '', three: [] }) // pressed so far, F then L then B

  // The movement of the serve coming up, or on screen.
  const [tracks, setTracks] = useState<Record<string, ReceptionTrack>>({})
  const asked = useRef(new Map<string, string>())
  // Until 「トラッキング」 has been opened, only movement read before is shown.
  const reading = useReadingAsked()
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    if (reading) return
    let gone = false
    void window.api.receptionTracked(match.id).then(fps => { if (!gone) setKept(new Set(fps)) }, () => {})
    return () => { gone = true }
  }, [reading, match.id, match.court, match.offsetSec, match.serveMarks])
  const coming = view.marks && view.follow ? targets.find(o => time > o.at - AHEAD && time < o.at + trackAfter(o.earlyScout) && (!view.nearOnly || o.near) && three.has(o.fp) && (reading || kept.has(o.fp))) : undefined
  useEffect(() => {
    const fp = coming?.fp
    if (!fp) return
    const key = JSON.stringify([match.id, fp])
    const stretch = JSON.stringify([coming.at, coming.earlyScout])
    if (asked.current.get(key) === stretch) return
    asked.current.set(key, stretch)
    void window.api.receptionTrack(match.id, fp).then(made => {
      if (asked.current.get(key) === stretch) setTracks(all => ({ ...all, [fp]: made }))
    }, e => {
      if (asked.current.get(key) === stretch) asked.current.delete(key)
      console.error(e)
    })
  }, [match.id, coming?.fp, coming?.at, coming?.earlyScout])

  const k = receptionOn(targets, view, time)
  const stood = k && (!view.nearOnly || k.near) ? three.get(k.fp) : undefined
  const track = view.follow && k && tracks[k.fp]?.at === k.at ? tracks[k.fp] : undefined
  const fixed = !!(k && fixes[match.id]?.[k.fp])
  const paths = useMemo(() => (track && stood && k ? receptionPaths(track, stood, k, fixed) : null), [track, stood, k, fixed])
  const seen = k && !stood && (!view.nearOnly || k.near) ? rows[match.id]?.find(r => r.fp === k.fp)?.six : undefined
  if (!k || !match.court || (!stood && !seen?.length)) return null
  const onScreen = receptionFloor(match.court, k.near, size)
  if (!stood) {
    const done = named.fp === k.fp ? named.three : []
    const press = (p: Dot) => {
      if (done.includes(p)) return
      const [F, L, B] = [...done, p]
      if (F && L && B) setFix(match.id, k.fp, { F, L, B })
      setNamed({ fp: k.fp, three: B ? [] : [...done, p] })
    }
    const ask = [t('前衛アウトサイドを押してください'), t('リベロを押してください'), t('後衛アウトサイドを押してください')][done.length]
    return (
      <svg className="reception-marks" viewBox={`0 0 ${size.w} ${size.h}`} style={{ width: size.w, height: size.h }} data-testid="reception-marks">
        {seen!.map((p, i) => {
          const [x, y] = onScreen(p), slot = SLOTS[done.indexOf(p)]
          return <circle key={i} className="pick" cx={x} cy={y} r="11" fill={slot ? SLOT_COLORS[slot] : '#FFF'} fillOpacity="0.85" stroke="#000" strokeWidth="2" onClick={e => { e.stopPropagation(); press(p) }} />
        })}
        <text className="pick" x={size.w / 2} y="24" onClick={e => { e.stopPropagation(); setNamed({ fp: k.fp, three: [] }) }}>
          {done.length ? `${ask}（${t('ここを押すと選び直す')}）` : ask}
        </text>
      </svg>
    )
  }
  const scene: ReceptionScene = { k, court: match.court, stood, moving: paths && track ? { paths, track } : null, fixed }
  const at = receptionPlaces(scene, time)
  const chosen = picked?.fp === k.fp ? picked.slot : null
  const put = (next: Three) => { setFix(match.id, k.fp, next); setPicked(null) }
  const click = (s: Slot) => {
    if (!chosen) return setPicked({ fp: k.fp, slot: s })
    if (chosen === s) return setPicked(null)
    put({ ...stood, [chosen]: stood[s], [s]: stood[chosen] })
  }
  // The people read at the serve who have no circle, to move the chosen one onto.
  const rest: Dot[] = chosen ? (rows[match.id]?.find(r => r.fp === k.fp)?.six ?? []).filter(p => SLOTS.every(s => Math.hypot(p.x - stood[s].x, p.d - stood[s].d) > 0.3)) : []
  // The circles themselves are drawn as the export draws them; over them, what is pressed to put a wrong one right.
  return (
    <>
    <MarksCanvas size={size} testId="reception-canvas-marks" draw={(ctx, photos) => drawReception(ctx, size, scene, time, dvw, view, packs, photos)} />
    <svg className="reception-marks" viewBox={`0 0 ${size.w} ${size.h}`} style={{ width: size.w, height: size.h }} data-testid="reception-marks">
      {SLOTS.map(s => (
        <polygon key={s} className="pick" points={receptionRing(onScreen, at[s], RADIUS).map(p => p.join(',')).join(' ')} fill="transparent" stroke={chosen === s ? '#FFF' : 'none'} strokeWidth="6" onClick={e => { e.stopPropagation(); click(s) }} />
      ))}
      {chosen && rest.map((p, i) => {
        const [x, y] = onScreen(p)
        return <circle key={i} className="pick" cx={x} cy={y} r="11" fill="#FFF" fillOpacity="0.85" stroke="#000" strokeWidth="2" onClick={e => { e.stopPropagation(); put({ ...stood, [chosen]: p }) }} />
      })}
      {(chosen || fixed) && (
        <text className="pick" x={size.w / 2} y="24" onClick={e => { e.stopPropagation(); if (fixed) setFix(match.id, k.fp, null); setPicked(null) }}>
          {fixed ? t('手直し済み（押すと元に戻す）') : t('入れ替える丸か、移す先の人を押してください（押すとやめる）')}
        </text>
      )}
    </svg>
    </>
  )
}
