import { describe, expect, it } from 'vitest'
import { narratedSec, narrationAudioArgs, originalSoundArgs } from './exportAudio'

describe('narratedSec', () => {
  it('is the voice when it is longer than the clip, else the clip', () => {
    expect(narratedSec(4, 9.5)).toBe(9.5)
    expect(narratedSec(4, 3)).toBe(4)
    expect(narratedSec(4, 0)).toBe(4)
  })
})

describe('narrationAudioArgs', () => {
  const graph = (a: string[]) => a[a.indexOf('-filter_complex') + 1]

  it('puts each voice in its piece and joins every piece in order', () => {
    const a = narrationAudioArgs([{ lenSec: 3 }, { lenSec: 5, file: 'a.webm' }, { lenSec: 2 }, { lenSec: 1 }, { lenSec: 4, file: 'b.webm' }], 'out.m4a')
    expect(a.filter(x => x === '-i')).toHaveLength(2)
    expect(a.slice(0, 4)).toEqual(['-i', 'a.webm', '-i', 'b.webm'])
    const g = graph(a)
    expect(g).toContain('anullsrc=r=48000:cl=stereo,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,atrim=duration=3.000')
    expect(g).toContain('[0:a]aresample=48000')
    expect(g).toContain('apad=whole_dur=5.000,atrim=duration=5.000')
    expect(g).toContain('duration=3.000') // the two silent pieces between the voices are one stretch
    expect(g).toContain('[1:a]aresample=48000')
    expect(g).toContain('concat=n=4:v=0:a=1[out]') // silence, voice, silence, voice
    expect(a.slice(-1)).toEqual(['out.m4a'])
  })

  it('merges neighbouring silent pieces into one stretch', () => {
    const g = graph(narrationAudioArgs([{ lenSec: 2, file: 'a.webm' }, { lenSec: 1.5 }, { lenSec: 2.5 }], 'o.m4a'))
    expect(g).toContain('atrim=duration=4.000') // 1.5 + 2.5
    expect(g).toContain('concat=n=2:v=0:a=1[out]')
  })

  it('writes AAC', () => {
    const a = narrationAudioArgs([{ lenSec: 2, file: 'a.webm' }], 'o.m4a')
    expect(a).toContain('aac')
    expect(a).toContain('[out]')
  })
})

describe('narrationAudioArgs with each clip own sound', () => {
  const graph = (a: string[]) => a[a.indexOf('-filter_complex') + 1]

  it('takes a clip own sound alone as its piece', () => {
    const a = narrationAudioArgs([{ lenSec: 2, orig: 'o.m4a' }], 'out.m4a')
    expect(a.slice(0, 2)).toEqual(['-i', 'o.m4a'])
    expect(graph(a)).toContain('[0:a]aresample=48000')
    expect(graph(a)).toContain('concat=n=1:v=0:a=1[out]')
    expect(graph(a)).not.toContain('amix')
  })

  it('mixes a voice and the own sound, and repeats the sound under a looped picture', () => {
    const a = narrationAudioArgs([{ lenSec: 1 }, { lenSec: 3.2, file: 'v.webm', orig: 'o.m4a', origLoop: true }], 'out.m4a')
    expect(a.slice(0, 6)).toEqual(['-i', 'v.webm', '-stream_loop', '-1', '-i', 'o.m4a'])
    expect(graph(a)).toContain('amix=inputs=2:duration=longest:normalize=0')
    expect(a[a.indexOf('-t') + 1]).toBe('4.200') // never longer than the video
  })
})

describe('originalSoundArgs', () => {
  const graph = (a: string[]) => a[a.indexOf('-filter_complex') + 1]

  it('reads the clip from its IN at the volume given', () => {
    const a = originalSoundArgs({ in: 12.5, out: 15 }, 'src.mp4', 'o.m4a', 0.4)
    expect(a.slice(0, 6)).toEqual(['-ss', '12.500', '-t', '2.500', '-i', 'src.mp4'])
    expect(graph(a)).toContain('volume=0.400')
    expect(a).toContain('-vn')
  })

  it('keeps the volume between 0 and 1', () => {
    expect(graph(originalSoundArgs({ in: 0, out: 1 }, 's', 'o', 3))).toContain('volume=1.000')
    expect(graph(originalSoundArgs({ in: 0, out: 1 }, 's', 'o', -1))).toContain('volume=0.000')
  })

  it('slows a stretch with atempo (chained below half speed) and holds as silence', () => {
    const g = graph(originalSoundArgs({ in: 2, out: 5, timing: { slows: [{ from: 3, to: 4, rate: 0.25 }], holds: [{ at: 4.5, sec: 1 }] } }, 's', 'o', 1))
    expect(g).toContain('atempo=0.5,atempo=0.5')
    expect(g).toContain('anullsrc')
    expect(g).toContain('atrim=duration=1.000')
    expect(g).toContain('concat=n=')
  })
})
