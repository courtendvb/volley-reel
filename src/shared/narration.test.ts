import { describe, expect, it } from 'vitest'
import { hasNarration } from './narration'
import { addClips, newReel, setNarration } from './reel'

const clipReel = () => {
  const { reel, ids } = addClips(newReel('r'), [{ matchId: 'm', play: { id: 1, fingerprint: 'f', time: 10, rallyId: 1 } as never }])
  return { reel, id: ids[0] }
}

describe('narration', () => {
  it('is kept on the clip and taken off again', () => {
    const { reel, id } = clipReel()
    const withVoice = setNarration(reel, id, { file: 'a-1.webm', sec: 4.2 })
    expect(withVoice.clips[id].narration).toEqual({ file: 'a-1.webm', sec: 4.2 })
    const without = setNarration(withVoice, id, null)
    expect('narration' in without.clips[id]).toBe(false)
  })

  it('leaves a reel without the clip as it was', () => {
    const { reel } = clipReel()
    expect(setNarration(reel, 'nope', { file: 'a.webm', sec: 1 })).toBe(reel)
  })

  it('counts only a take with a file and a length', () => {
    expect(hasNarration(undefined)).toBe(false)
    expect(hasNarration({ file: '', sec: 3 })).toBe(false)
    expect(hasNarration({ file: 'a.webm', sec: 0 })).toBe(false)
    expect(hasNarration({ file: 'a.webm', sec: 3 })).toBe(true)
  })
})
