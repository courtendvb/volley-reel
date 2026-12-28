import { describe, expect, it } from 'vitest'
import type { Play } from '../shared/types'
import { carryReception } from './receptionCarry.ts'
import { ROW_VERSION, type ServeTarget } from './receptionSpots.ts'

const play = (time: number): Play => ({ id: 0, code: '*01SQ', setNum: 1, score: { home: 0, away: 0 }, time, fingerprint: `1|0-0|*01SQ|${time}` }) as Play
const serve = (fp: string, at: number, near = true) => ({ fp, at, near }) as ServeTarget
const track = (fp: string, at: number) => ({ fp, at, from: at - 2, step: 0.1, frames: Array.from({ length: 41 }, () => []) })

describe('carryReception', () => {
  // Seconds 95–115 of the full video are the cut's 0–20.
  const segs = [{ srcStart: 95, srcEnd: 115, outStart: 0, outEnd: 20 }]
  const from = { id: 'full', offsetSec: 0, dvw: { plays: [play(100)] } }
  const to = { id: 'cut', offsetSec: 0, dvw: { plays: [play(5)] } }
  const fp = play(100).fingerprint, cut = play(5).fingerprint
  const row = { fp, at: 100.5, near: true, six: [], v: ROW_VERSION }

  it('moves what was read into the cut’s times', () => {
    const got = carryReception({ rows: [row], tracks: { [fp]: track(fp, 100.5) } }, from, to, segs, [serve(cut, 5.5)])
    expect(got.rows).toEqual([{ ...row, fp: cut, at: 5.5 }])
    expect(got.tracks[cut]).toMatchObject({ fp: cut, at: 5.5, from: 3.5 })
  })

  it('moves a video hit with its frames and respects a manual hit on the cut', () => {
    const full = { rows: [{ ...row, at: 102, auto: { hit: 102 } }], tracks: { [fp]: track(fp, 102) } }
    const got = carryReception(full, from, to, segs, [serve(cut, 5.5)])
    expect(got.rows[0]).toMatchObject({ at: 7, auto: { hit: 7 } })
    expect(got.tracks[cut]).toMatchObject({ at: 7, from: 5 })
    const manual = carryReception(full, from, to, segs, [{ ...serve(cut, 7.2), manual: true }])
    expect(manual.rows[0].at).toBe(7.2)
    expect(manual.rows[0].auto).toBeUndefined()
  })

  it('leaves a serve to be read again when its stretch was cut into, or its moment or end differs', () => {
    const tight = [{ srcStart: 99.5, srcEnd: 115, outStart: 0, outEnd: 20 }]
    expect(carryReception({ rows: [row], tracks: { [fp]: track(fp, 100.5) } }, from, { ...to, dvw: { plays: [play(1)] } }, tight, [serve(play(1).fingerprint, 1.5)])).toEqual({ rows: [], tracks: {} })
    expect(carryReception({ rows: [row], tracks: {} }, from, to, segs, [serve(cut, 8)]).rows).toEqual([])
    expect(carryReception({ rows: [row], tracks: {} }, from, to, segs, [serve(cut, 5.5, false)]).rows).toEqual([])
  })
})
