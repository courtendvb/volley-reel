// The sound of an export: one track as long as the video, made in one ffmpeg run. Each segment of the
// video (a clip or a card) is a piece of it: the clip's voice-over from the piece's start and/or its own
// sound (made apart by originalSoundArgs), padded or cut to the piece's length; silence for everything else.
import { pieces, type ClipTiming } from '../shared/timing'

// How long a clip with a voice-over lasts: the clip, or the voice when that is longer (the picture repeats).
export const narratedSec = (clipSec: number, voiceSec: number): number => Math.max(clipSec, voiceSec)

// lenSec: the piece's length. file: a voice-over's path. orig: the clip's own sound, made by originalSoundArgs
// (origLoop: the picture repeats under a longer voice, so its sound does too). Neither: silence.
export interface SoundPiece { lenSec: number; file?: string; orig?: string; origLoop?: boolean }

const FORMAT = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo'
const sec = (n: number) => Math.max(0, n).toFixed(3)

// ffmpeg's arguments for the sound of `pieces` in order, written to `out` (AAC). Neighbouring silent
// pieces are one stretch of silence. Needs at least one piece with a voice or a sound of its own.
export function narrationAudioArgs(parts: SoundPiece[], out: string): string[] {
  const inputs: string[] = [], chains: string[] = [], labels: string[] = []
  let silence = 0, nIn = 0
  const flush = () => {
    if (silence <= 0) return
    const l = `s${labels.length}`
    chains.push(`anullsrc=r=48000:cl=stereo,${FORMAT},atrim=duration=${sec(silence)},asetpts=PTS-STARTPTS[${l}]`)
    labels.push(l)
    silence = 0
  }
  for (const p of parts) {
    if (!p.file && !p.orig) { silence += p.lenSec; continue }
    flush()
    const l = `p${labels.length}`, fit = `apad=whole_dur=${sec(p.lenSec)},atrim=duration=${sec(p.lenSec)},asetpts=PTS-STARTPTS`
    const made: string[] = []
    if (p.file) {
      chains.push(`[${nIn}:a]aresample=48000,${FORMAT},${fit}[${l}v]`)
      inputs.push('-i', p.file); nIn++
      made.push(`[${l}v]`)
    }
    if (p.orig) {
      chains.push(`[${nIn}:a]aresample=48000,${FORMAT},${fit}[${l}o]`)
      inputs.push(...(p.origLoop ? ['-stream_loop', '-1'] : []), '-i', p.orig); nIn++
      made.push(`[${l}o]`)
    }
    if (made.length === 2) chains.push(`${made.join('')}amix=inputs=2:duration=longest:normalize=0[${l}]`)
    else chains[chains.length - 1] = chains[chains.length - 1].replace(/\[[a-z0-9]+\]$/, `[${l}]`)
    labels.push(l)
  }
  flush()
  const graph = `${chains.join(';')};${labels.map(l => `[${l}]`).join('')}concat=n=${labels.length}:v=0:a=1[out]`
  const total = parts.reduce((s, p) => s + p.lenSec, 0)
  return [...inputs, '-filter_complex', graph, '-map', '[out]', '-t', sec(total), '-c:a', 'aac', '-b:a', '160k', out]
}

// atempo takes 0.5 to 100 in one step: a slower rate is a chain of halvings.
function tempo(rate: number): string[] {
  const out: string[] = []
  let r = rate
  while (r < 0.5 - 1e-9) { out.push('atempo=0.5'); r /= 0.5 }
  if (Math.abs(r - 1) > 1e-9) out.push(`atempo=${r.toFixed(4)}`)
  return out
}

// A clip's own sound as played: its slow stretches slowed (the pitch kept) and its holds silent, at `volume`
// (0 to 1). `src` is read from the clip's IN for its length; written to `out` as AAC.
export function originalSoundArgs(it: { in: number; out: number; timing?: ClipTiming }, src: string, out: string, volume: number): string[] {
  const ps = pieces(it.in, it.out, it.timing)
  const vol = `volume=${Math.min(1, Math.max(0, volume)).toFixed(3)}`
  const plain = ps.length < 2 && !(ps[0]?.kind === 'play' && ps[0].rate !== 1)
  let graph: string
  if (plain) graph = `[0:a:0]${FORMAT},${vol}[o]`
  else {
    const play = ps.filter(p => p.kind === 'play').length
    const parts = ps.map((p, k) => p.kind === 'play'
      ? `[r${k}]atrim=start=${(p.from - it.in).toFixed(4)}:end=${(p.to - it.in).toFixed(4)},asetpts=PTS-STARTPTS${tempo(p.rate).map(x => `,${x}`).join('')},${FORMAT}[q${k}]`
      : `anullsrc=r=48000:cl=stereo,${FORMAT},atrim=duration=${sec(p.sec)},asetpts=PTS-STARTPTS[q${k}]`)
    const split = play ? `[0:a:0]asplit=${play}${ps.flatMap((p, k) => (p.kind === 'play' ? [`[r${k}]`] : [])).join('')};` : ''
    graph = `${split}${parts.join(';')};${ps.map((_, k) => `[q${k}]`).join('')}concat=n=${ps.length}:v=0:a=1,${vol}[o]`
  }
  return ['-ss', it.in.toFixed(3), '-t', (it.out - it.in).toFixed(3), '-i', src, '-vn', '-filter_complex', graph, '-map', '[o]', '-c:a', 'aac', '-b:a', '160k', out]
}
