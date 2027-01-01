import { describe, expect, it } from 'vitest'
import { DEFAULT_CORNERS, type CourtFit } from '../shared/courtGeometry.ts'
import type { ParsedDVW, Play, Player, PlayerRole } from '../shared/types'
import { blockTargets, defenderX, follow, matchShift, readRow, standsAt, stepAt, unblocked, type BlockTrack, type Person } from './blockSpots.ts'

const court: CourtFit = { corners: DEFAULT_CORNERS, nearSet1: '*' }
const player = (side: '*' | 'a', jersey: number, role: PlayerRole): Player => ({ key: `${side}${jersey}k`, side, jersey, lastName: `P${jersey}`, firstName: '', role })
// Home's front row at P2, P3, P4: a setter, a middle, an outside hitter.
const players = [player('*', 1, 'S'), player('*', 2, 'MB'), player('*', 3, 'OH'), player('a', 4, 'OH')]
const attack = (blockers: string, extra: Partial<Play> = {}): Play => ({
  fingerprint: `f${blockers}`, id: 1, code: `a04AH#V5~49~H${blockers}`, side: 'a', jersey: 4, skill: 'A', setNum: 1, score: { home: 0, away: 0 }, time: 100,
  homeRot: 3, awayRot: 2, front: ['*1k', '*2k', '*3k', 'a4k', 'a5k', 'a6k'], ...extra,
} as Play)
const dvw = (plays: Play[]) => ({ players: Object.fromEntries(players.map(p => [`${p.side}${p.jersey}`, p])), plays }) as unknown as ParsedDVW

describe('ブロック位置の対象', () => {
  it('knows an attack scouted with no blockers, and one with no number given', () => {
    expect(['0', '~', '1', '4'].map(n => unblocked(attack(n)))).toEqual([true, false, false, false])
  })
  it('takes every attack: a hole block is two, and no number is one not to go by', () => {
    const found = blockTargets(dvw([attack('0'), attack('1'), attack('2'), attack('3'), attack('4'), attack('~')]), court, 5)
    expect(found.map(k => k.blockers)).toEqual([0, 1, 2, 3, 2, 0])
    expect(found[0].time).toBe(105)
  })
  it('reads the defending front row from its own left: P4, P3, P2', () => {
    const [k] = blockTargets(dvw([attack('3')]), court, 0)
    expect(k.front?.map(x => x.jersey)).toEqual([3, 2, 1])
    expect(k.near).toBe(true)
  })
  it('gives no order without one of each position', () => {
    expect(blockTargets(dvw([attack('3')]), court, 0, { '*1k': 'OH' })[0].front).toBeNull()
  })
  it("turns the camera's metres into the defending side's", () => {
    expect(defenderX({ near: true }, { across: 2 })).toBe(2)
    expect(defenderX({ near: false }, { across: 2 })).toBe(7)
  })
})

const OURS = [200, 40, 40], THEIRS = [40, 40, 200]
// Someone at the net; up: how far the box has left the floor, of the picture's height.
const at = (across: number, color = OURS, depth = 0.5, up = 0): Person => ({ across, depth, color, box: [across / 9 - 0.02, 0.4 - up, across / 9 + 0.02, 0.6 - up] })
const [k] = blockTargets(dvw([attack('2')]), court, 0) // scouted at 100 s; a high ball
// 45 frames from 98 s. The three stand at 2, 4.5 and 7 m; the right one runs in to block beside the middle, and
// those two jump about 101 s. An opponent is at the net the whole time.
const scene = (hide: (f: number) => boolean = () => false): BlockTrack => ({
  fp: k.fp, from: 98, step: 0.1,
  frames: Array.from({ length: 45 }, (_, f) => {
    const run = Math.min(1, Math.max(0, (f - 18) / 10)), up = f >= 28 && f <= 33 ? 0.08 : 0
    return [at(2), ...(hide(f) ? [] : [at(4.5, OURS, 0.5, up)]), at(7 - 1.8 * run, OURS, 0.5, up), at(4.8, THEIRS, -1)]
  }),
})

describe('ブロッカーを追う', () => {
  it('keeps the blocker when a deeper teammate is closer horizontally', () => {
    const track = scene()
    for (const f of [24, 25]) track.frames[f] = [at(2.3), at(2, OURS, 2), ...track.frames[f].slice(1)]
    const [left] = follow(k, track, { setTime: 100, blockTime: 101 })
    expect(left.path[24]).toMatchObject({ across: 2.3, seen: true })
  })
  it('estimates release time by attack tempo, without moving the jump', () => {
    for (const [hit, delay] of [['H', 1.6], ['M', 1.1], ['U', 1], ['Q', 0.4]] as const) {
      const row = readRow({ ...k, hit }, scene())
      expect(row.blockTime).toBeCloseTo(100.8)
      expect(row.blockTime - row.setTime).toBeCloseTo(delay)
    }
  })
  it('requires a nearby hidden partner and a visible rise to recover a scouted double block', () => {
    const t = scene()
    t.frames = t.frames.map((_, i) => [at(1, OURS, 0.5, i === 28 ? .04 : 0),
      ...(i === 28 ? [] : [at(2.2)]), at(7), at(4.8, THEIRS, -1)])
    const flags = (zone: number) => follow({ ...k, zone, near: true, blockers: 2 }, t, { setTime: 100, blockTime: 100.8 }).map(p => p.jumped)
    expect(flags(2)).toEqual([true, true, false])
    expect(flags(4)).toEqual([false, false, false])
  })
  it('reads the three at the set and those up at the block', () => {
    const row = readRow(k, scene())
    expect(row.blockTime).toBeCloseTo(100.8)
    expect(row.set.map(p => p.across)).toEqual([2, 4.5, 7])
    expect(row.block.map(p => p.across)).toEqual([4.5, 5.2])
  })
  it('follows each of the three, in their order, and says who jumped', () => {
    const track = scene(), three = follow(k, track, readRow(k, track))
    expect(three.map(x => x.jumped)).toEqual([false, true, true])
    expect(stepAt(three[2].path, track, 98.5).across).toBeCloseTo(7)
    expect(stepAt(three[2].path, track, 101).across).toBeCloseTo(5.2)
    expect(three.map(x => x.jersey)).toEqual([3, 2, 1])
  })
  it("holds the jumpers to the scout's count: neighbours, towards where the attack came from", () => {
    // The middle one jumps about the block's time (100.8 s) and comes down; the other two stand.
    const rose: BlockTrack = { fp: k.fp, from: 98, step: 0.1, frames: Array.from({ length: 45 }, (_, f) => { const up = f >= 26 && f <= 31 ? 0.08 : 0; return [at(2), at(4.5, OURS, 0.5, up), at(7), at(4.8, THEIRS, -1)] }) }
    const jumped = (zone: number, blockers: 0 | 1 | 2 | 3 = 2) => follow({ ...k, zone, blockers }, rose, { setTime: 100, blockTime: 100.8 }).map(x => x.jumped)
    // Of the two that jump, only the middle has risen: its neighbour to where the attack meets the block (zone 4: the right) goes with it.
    expect(jumped(4)).toEqual([false, true, true])
    expect(jumped(2)).toEqual([true, true, false])
    expect(jumped(3, 3)).toEqual([true, true, true])
    // One blocker: the one that rose.
    expect(jumped(4, 1)).toEqual([false, true, false])
  })
  it('lets nobody jump when none of them rises, whatever the scout says', () => {
    const still: BlockTrack = { fp: k.fp, from: 98, step: 0.1, frames: Array.from({ length: 45 }, () => [at(2), at(4.5), at(7), at(4.8, THEIRS, -1)]) }
    expect(follow({ ...k, zone: 4, blockers: 2 }, still, { setTime: 100, blockTime: 100.8 }).map(x => x.jumped)).toEqual([false, false, false])
    expect(readRow({ ...k, zone: 4, blockers: 0 }, still).block.map(p => p.across)).toEqual([7])
  })
  it('finds one again who moved along the net while merged into a team-mate', () => {
    // The middle goes unseen as it runs from 4.5 to 2.8 to block beside the left one.
    const track: BlockTrack = { fp: k.fp, from: 98, step: 0.1, frames: Array.from({ length: 45 }, (_, f) => [at(2), ...(f < 24 ? [at(4.5)] : f < 31 ? [] : [at(2.8)]), at(7), at(4.8, THEIRS, -1)]) }
    const three = follow(k, track, { setTime: 100, blockTime: 101.5 })
    expect(stepAt(three[1].path, track, 101.5)).toMatchObject({ seen: true })
    expect(stepAt(three[1].path, track, 101.5).across).toBeCloseTo(2.8)
  })
  it('follows one who drops back from the net, and puts the circle under them', () => {
    // The left one backs off to 5 m while a team-mate waits at the back the whole time.
    const back = (f: number) => 0.5 + 4.5 * Math.min(1, Math.max(0, (f - 24) / 15))
    const track: BlockTrack = { fp: k.fp, from: 98, step: 0.1, frames: Array.from({ length: 45 }, (_, f) => [at(2, OURS, back(f)), at(4.5), at(7), at(8, OURS, 7), at(4.8, THEIRS, -1)]) }
    const three = follow(k, track, { setTime: 100, blockTime: 100.8 })
    const last = stepAt(three[0].path, track, 102.4)
    expect(last).toMatchObject({ seen: true })
    expect(standsAt(court, true, last).off).toBeCloseTo(5)
    expect(standsAt(court, true, stepAt(three[2].path, track, 102.4))).toEqual({ across: 7, off: 0.5 })
  })
  it('keeps a hidden blocker in place without taking a team-mate or the opponent', () => {
    const track = scene(f => f >= 22 && f <= 25), three = follow(k, track, readRow(k, track))
    const middle = stepAt(three[1].path, track, 100.35)
    expect(middle.across).toBeCloseTo(4.5)
    expect(middle.seen).toBe(false)
    expect(stepAt(three[2].path, track, 101).across).toBeCloseTo(5.2)
  })
})

describe('試合ごとのずれ', () => {
  it("is the middle of the blocks' distances from the scout's time, once there are five", () => {
    expect(matchShift([2.3, 2.2, 2.4, 2.1])).toBeUndefined()
    expect(matchShift([2.3, 2.2, 0.1, 2.4, 2.1, 3.5])).toBeCloseTo(2.3)
  })
  it('looks for the block near that distance only', () => {
    // Two groups jump: about 100.2 s (3 frames, 0.08) and about 101.8 s (3 frames, 0.04). Higher is the first; near 1.6 s after the scout's time it is the second.
    const track: BlockTrack = { fp: k.fp, from: 98, step: 0.1, frames: Array.from({ length: 45 }, (_, f) => [at(2), at(4.5, OURS, 0.5, f >= 22 && f <= 24 ? 0.08 : f >= 38 && f <= 40 ? 0.04 : 0), at(7), at(4.8, THEIRS, -1)]) }
    expect(readRow(k, track).blockTime).toBeCloseTo(100.3, 0)
    expect(readRow(k, track, 1.8).blockTime).toBeCloseTo(101.9, 0)
  })
  it('keeps a much stronger jump outside the usual distance: the scout is sometimes off by a second or two', () => {
    // The strong one (about 0.3 for three people at 100.3 s) is 0.3 s after the scout's time; the match's usual is 1.8 s.
    const strong: BlockTrack = { fp: k.fp, from: 98, step: 0.1, frames: Array.from({ length: 45 }, (_, f) => { const a = f >= 22 && f <= 24 ? 0.2 : 0, b = f >= 38 && f <= 40 ? 0.03 : 0; return [at(2, OURS, 0.5, a), at(4.5, OURS, 0.5, a), at(7, OURS, 0.5, a + b), at(4.8, THEIRS, -1)] }) }
    expect(readRow(k, strong, 1.8).blockTime).toBeCloseTo(100.3, 0)
  })
})

describe('block scenes with overlapping players', () => {
  it('looks back for three distinct shirts when the same blocker is detected twice', () => {
    const t = scene(f => f >= 18 && f <= 22)
    for (let i = 18; i <= 22; i++) t.frames[i].push(at(2.06))
    const three = follow(k, t, { setTime: 100, blockTime: 101 })
    expect(three[1].path[20].across).toBeCloseTo(4.5)
  })
  it('accepts a sustained jump just beyond the window only with a known attack zone', () => {
    const t = scene()
    t.frames = t.frames.map((_, i) => [at(2), at(4.5, OURS, .5, i === 21 ? .034 : i >= 33 && i <= 35 ? .08 : 0), at(7), at(4.8, THEIRS, -1)])
    expect(readRow({ ...k, zone: 3 }, t, 0).blockTime).toBeCloseTo(101.3)
    expect(readRow({ ...k, zone: undefined }, t, 0).blockTime).toBeCloseTo(100.1)
  })
})
