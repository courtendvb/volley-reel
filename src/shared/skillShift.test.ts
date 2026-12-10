import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { cleanMatchShift, cleanSkillShift, mergeSkillShift, shiftPlays } from './skillShift'
import { addClips, newReel, relink } from './reel'

const DVW = `[3TEAMS]
HTH;HOME;;;;
OPP;AWAY;;;;
[3SCOUT]
*01SQ-~~~16A;;;;;;;;1;1;1;1;100;;
a09RQ+~~~16AR;;;;;;;;1;1;1;1;102;;
a01AQ#PA~36BH1;;;;;;;;1;1;1;1;104;;
ap00:01;;;;;;;;1;1;1;1;114;;
`
const d = parseDVW(DVW)

describe('key time correction by skill', () => {
  it('keeps known skills with a non-zero shift of at most 5 s', () => {
    expect(cleanSkillShift({ A: 0.8, S: 0, R: 6, D: -1.2, X: 1, B: '1' }, ['S', 'R', 'A', 'B', 'D'])).toEqual({ A: 0.8, D: -1.2 })
    expect(cleanSkillShift(null, ['A'])).toEqual({})
  })

  it('lays a match own corrections over the settings', () => {
    expect(cleanMatchShift({ A: 0, S: 0.44, R: 9, X: 1 }, ['S', 'R', 'A'])).toEqual({ A: 0, S: 0.4 })
    const base = { A: 0.8, S: -0.5 }
    expect(mergeSkillShift(base, undefined)).toBe(base)
    expect(mergeSkillShift(base, {})).toBe(base)
    expect(mergeSkillShift(base, { A: 0 })).toEqual({ A: 0, S: -0.5 })
    expect(shiftPlays(d, mergeSkillShift(base, { A: 0 })).plays.map(p => p.time)).toEqual([99.5, 102, 104])
  })

  it('moves each play by its skill and the rally with them, keeping the fingerprints', () => {
    expect(shiftPlays(d, {})).toBe(d)
    const s = shiftPlays(d, { S: -0.5, A: 0.8 })
    expect(s.plays.map(p => p.time)).toEqual([99.5, 102, 104.8])
    expect(s.plays.map(p => p.fingerprint)).toEqual(d.plays.map(p => p.fingerprint))
    expect(s.rallies[0]).toMatchObject({ serveTime: 99.5, lastActionTime: 104.8 })
  })

  it('leaves the clips on their plays when relinked', () => {
    const { reel, ids } = addClips(newReel('r'), [{ matchId: 'A', play: d.plays[2] }])
    const edited = parseDVW(DVW.replace('*01SQ-', '*01SQ-~~~16A;;;;;;;;1;1;1;1;99;;\n*03SQ-'))
    const r = relink(reel, { A: shiftPlays(edited, { A: 0.8 }) })
    expect(r.missing.size).toBe(0)
    expect(edited.plays[r.reel.clips[ids[0]].playId].code).toBe(d.plays[2].code)
  })
})
