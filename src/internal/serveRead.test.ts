import { describe, expect, it } from 'vitest'
import { codeWithClickZones, pointOf, zoneOfClick } from '../shared/codeEdit'
import type { Play } from '../shared/types'
import { readNext, readPath, serveFix, serveItems, serveValues, type ServeRead } from './serveRead'

const play = (id: number, code: string, rallyId: number, end = '', start = '') => ({
  id, code, rallyId, fingerprint: `f${id}`, line: id, skill: code[3], side: code[0], jersey: Number(code.slice(1, 3)), time: id,
  cells: { start, end }, endClick: pointOf(end)
}) as unknown as Play
const S = play(0, '*04SM-~~~18D', 0, '7356'), R = play(1, 'a11RM+~~~18DL', 0, '4450', '2645')
const read: ServeRead = { hit: 10, touch: 11, source: 'video', contact: true, spot: { u: 0.1, v: 0.1 } }
const both = { S: true, R: true }
const item = (r: ServeRead | null | undefined = read, marks = {}, s = S) => serveItems({ plays: [s, R] }, marks, r === undefined ? {} : { f0: r })[0]

describe('serves to check', () => {
  it('lists only those received by the other team, each with what it needs', () => {
    expect(serveItems({ plays: [S, R, play(2, '*04SM=~~~18D', 1), play(3, 'a07SQ#~~~16A', 2)] }, {}, {}).map(i => i.play.id)).toEqual([0])
    expect(serveItems({ plays: [S, R] }, {}, {})[0].kind).toBe('waiting')
    expect(item(null).kind).toBe('unread')
    expect(item().kind).toBe('read')
    expect(item({ ...read, contact: false }).kind).toBe('doubt')
    expect(item({ ...read, source: 'scout' }).kind).toBe('doubt')
    expect(item({ ...read, receiver: 11 }).kind).toBe('read')
    expect(item({ ...read, receiver: 7 }).kind).toBe('doubt')
    expect(item(read, { f0: { hit: 9, touch: 10 } }).kind).toBe('marked')
  })

  it('writes the times and leaves the scouted place alone', () => {
    expect(serveFix(item(), undefined, both)).toEqual({ fp: 'f0', mark: { hit: 10, touch: 11 }, codes: [] })
  })

  it('writes only the time that is not marked, and nothing once all is as it was', () => {
    expect(serveFix(item(read, { f0: { hit: 9.9 } }), undefined, both)?.mark).toEqual({ touch: 11 })
    expect(serveFix(item(read, { f0: { hit: 9.9, touch: 11 } }), undefined, both)).toBeNull()
  })

  it('puts a corrected place in both codes, the clicks each from its own end', () => {
    const codes = serveFix(item(), { zone: '5D', spot: { u: 0.1, v: 0.05 } }, both)!.codes
    expect(codes.map(c => c.to)).toEqual(['*04SM-~~~15D', 'a11RM+~~~15DL'])
    const [s, r] = [pointOf(codes[0].end)!, pointOf(codes[1].start)!]
    expect('end' in codes[1]).toBe(false) // where the pass went is the reception's other click
    expect(zoneOfClick(s)).toEqual(zoneOfClick(r))
    expect(s.v).toBeGreaterThan(0.5)
    expect(r.v).toBeLessThan(0.5)
    expect(codeWithClickZones(codes[0].to, undefined, codes[0].end)).toBeNull() // the code and its click agree
  })

  it('leaves clicks out where the scout has none', () => {
    const codes = serveFix(item(), { zone: '5D', spot: null }, { S: true, R: false })!.codes
    expect(codes.map(c => 'end' in c || 'start' in c)).toEqual([true, false])
  })

  it('fills a missing place from the video', () => {
    const blank = item(read, {}, play(0, '*04SM-~~~1', 0))
    expect(serveValues(blank).zone).toBe('5C')
    expect(serveFix(blank, undefined, both)!.codes[0].to).toBe('*04SM-~~~15C')
  })

  it('writes where it was hit from to both codes, and a click behind the line to the serve', () => {
    const codes = serveFix(item(), { start: '9' }, both)!.codes
    expect(codes.map(c => c.to)).toEqual(['*04SM-~~~98D', 'a11RM+~~~98DL'])
    expect(pointOf(codes[0].start)!.u).toBeCloseTo(0.7, 1)
    expect(pointOf(codes[0].start)!.v).toBeLessThan(0.02)
    expect('end' in codes[0] || 'start' in codes[1]).toBe(false)
  })

  it('keeps the scouted start, and takes the one read only where there is none', () => {
    const seen = { ...read, start: { u: 0.7 } }
    expect(serveValues(item(seen)).start).toBe('1')
    const blank = item(seen, {}, play(0, '*04SM-~~~~8D', 0))
    expect(serveFix(blank, undefined, both)!.codes.map(c => c.to)).toEqual(['*04SM-~~~98D']) // the reception has its own
  })

  it('takes the path read from the video, both ends at once, at the very spots', () => {
    const i = item({ ...read, start: { u: 0.65 } }), path = readPath(i)!
    expect([path.from, path.to]).toEqual(['9', '5C'])
    const codes = serveFix(i, path.edit, both)!.codes
    expect(codes.map(c => c.to)).toEqual(['*04SM-~~~95C', 'a11RM+~~~95CL'])
    expect(pointOf(codes[0].start)!.u).toBeCloseTo(0.65, 1)
    expect(pointOf(codes[0].start)!.u).toBeLessThan(0.69) // not the zone's middle, 0.7
    expect(pointOf(codes[1].start)!.u).toBeCloseTo(0.1, 1)
    expect(readPath(i, path.edit)).toBeNull() // taken
  })

  it('takes only the end that differs, and gives a marked serve its path without touching the times', () => {
    const i = item({ ...read, start: { u: 0.95 } }, { f0: { hit: 9, touch: 10 } }), path = readPath(i)!
    expect(path.edit).toEqual({ zone: '5C', spot: read.spot })
    expect(serveFix(i, path.edit, both)).toMatchObject({ mark: null, codes: [{ to: '*04SM-~~~15C' }, { to: 'a11RM+~~~15CL' }] })
    expect(readPath(item(null))).toBeNull()
  })

  it('writes nothing that is not in order', () => {
    expect(serveFix(item(), { touch: 9 }, both)).toBeNull()
    expect(serveFix(item(), { zone: '0' }, both)).toBeNull()
  })

  it('reads the one looked at first, then those after it', () => {
    const known = (...k: string[]) => (fp: string) => k.includes(fp)
    expect(readNext(['a', 'b', 'c'], 'b', known())).toBe('b')
    expect(readNext(['a', 'b', 'c'], 'b', known('b', 'c'))).toBe('a')
    expect(readNext(['a'], null, known('a'))).toBeUndefined()
  })
})
