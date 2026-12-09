// The one place that moves the playhead (design §11). Components call these methods and
// subscribe to state; nothing else writes video.currentTime, so jumps can't overwrite each other.
// All times here are video times (DVW time + Match.offsetSec).
import type { Card } from '../../shared/video'
import { rateAt, type ClipTiming } from '../../shared/timing'

interface SeqItem {
  key: string // match id
  in: number
  out: number
  timing?: ClipTiming // slow stretches and holds, played as the export will
  narration?: { url: string; sec: number } // the clip's voice-over: it starts with the clip, and the picture loops until it ends
  sound?: number // the clip's own sound, at this volume (0 to 1); missing: off
}

// A title card in a through-play: shown over the paused video for durationSec, then the next item.
interface CardItem {
  card: Card // marker null = scene card (or the video's opening card)
  durationSec: number
}

export type SequenceItem = SeqItem | CardItem
const isCard = (it: SequenceItem): it is CardItem => 'card' in it

export interface PlaybackState {
  time: number
  duration: number
  paused: boolean
  ready: boolean
  seq: { index: number; total: number } | null // through-play position, when a reel is playing
  loop: SeqItem | null // the clip being trimmed: playback wraps from OUT back to IN
  card: CardItem['card'] | null // title card on screen during a through-play
  cardSec: number // how long that card stays up (0 without one)
  holdAt: number | null // the video time the picture is held at right now (a hold), else null
}

type Listener = (s: PlaybackState) => void

class Playback {
  private video: HTMLVideoElement | null = null
  private key: string | null = null // which match's video is attached
  private pending: { key: string; t: number; play: boolean } | null = null
  private fps = 30
  private listeners = new Set<Listener>()
  private state: PlaybackState = { time: 0, duration: 0, paused: true, ready: false, seq: null, loop: null, card: null, cardSec: 0, holdAt: null }
  private detachEvents: (() => void) | null = null
  private seq: { items: SequenceItem[]; index: number; onIndex: (i: number | null) => void } | null = null
  private cardTimer = 0
  // Slow and hold (shared/timing.ts): the hold running now, and the holds already done in this pass.
  private holdTimer = 0
  private held = new Set<number>()
  // 通し in the list (no clip): stops of its own, in video times of one match's video.
  private listHolds: { key: string; holds: { at: number; sec: number }[] } | null = null
  // The voice-over of the item playing: its audio starts with the picture at IN and runs on its own clock.
  private narr: { url: string; audio: HTMLAudioElement; started: boolean; ended: boolean; passes: number } | null = null // passes: how many times the picture has looped under the voice

  attach(video: HTMLVideoElement | null, fps: number, key: string | null = null): void {
    if (video === this.video) { this.fps = fps || 30; return }
    this.detachEvents?.()
    this.video = video
    this.key = video ? key : null
    this.fps = fps || 30
    this.set({ ...this.state, time: 0, duration: 0, paused: true, ready: false })
    if (!video) return

    const sync = () => this.set({ ...this.state, time: video.currentTime, duration: video.duration || 0, paused: video.paused, ready: video.readyState >= 1 })
    const applyPending = () => {
      const p = this.pending
      if (p && p.key === this.key) { this.pending = null; this.rawSeek(p.t, p.play) }
    }
    video.addEventListener('loadedmetadata', applyPending)
    if (video.readyState >= 1) queueMicrotask(applyPending)
    const events = ['loadedmetadata', 'seeked', 'play', 'pause', 'ended', 'durationchange']
    events.forEach(ev => video.addEventListener(ev, sync))
    // requestVideoFrameCallback gives the presented frame's media time — frame-accurate, unlike timeupdate.
    let handle = 0
    const onFrame = (_now: number, meta: VideoFrameCallbackMetadata) => {
      this.set({ ...this.state, time: meta.mediaTime, paused: video.paused })
      this.applyTiming(meta.mediaTime) // first: a hold at OUT stops before the clip ends
      this.applyNarration(meta.mediaTime)
      this.applySound()
      this.checkSequence(meta.mediaTime)
      handle = video.requestVideoFrameCallback(onFrame)
    }
    handle = video.requestVideoFrameCallback(onFrame)
    this.detachEvents = () => {
      events.forEach(ev => video.removeEventListener(ev, sync))
      video.removeEventListener('loadedmetadata', applyPending)
      video.cancelVideoFrameCallback(handle)
    }
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    fn(this.state)
    return () => { this.listeners.delete(fn) }
  }

  get current(): PlaybackState { return this.state }
  get attachedKey(): string | null { return this.key }
  // Video element state, for smoke-check failure messages.
  get debugVideo(): string {
    const v = this.video
    if (!v) return 'no video'
    const b = v.buffered
    const ranges = Array.from({ length: b.length }, (_, i) => `${b.start(i).toFixed(1)}-${b.end(i).toFixed(1)}`).join(',')
    return `visibility=${document.visibilityState} paused=${v.paused} ready=${v.readyState} net=${v.networkState} seeking=${v.seeking} err=${v.error?.code ?? '-'} buffered=[${ranges}]`
  }

  // User seeks (list clicks, scrubber, nudges) end a through-play: the user has taken over.
  seek(t: number, opts: { play?: boolean } = {}): void {
    this.stopSequence()
    this.stopNarration()
    this.rawSeek(t, !!opts.play)
  }

  // Seek in a given match's video. If another match is on screen, the seek waits until that
  // match's video is attached and has metadata, so it can never land on the outgoing video.
  seekIn(key: string, t: number, opts: { play?: boolean } = {}): void {
    this.stopSequence()
    this.stopNarration()
    this.queueSeek(key, t, !!opts.play)
  }

  // Through-play: each item from `in` to `out`, switching matches as needed. onIndex reports the
  // item playing (null when finished or stopped) so the reel panel can follow along.
  playSequence(items: SequenceItem[], onIndex: (i: number | null) => void, startAt = 0): void {
    this.stopSequence()
    if (!items.length) return
    this.seq = { items, index: -1, onIndex }
    this.startItem(Math.max(0, Math.min(startAt, items.length - 1)))
  }

  // Stops for the list's 通し: the picture stops at each `at` for `sec`, once per pass. Null for none.
  setListHolds(h: { key: string; holds: { at: number; sec: number }[] } | null): void {
    this.listHolds = h && h.holds.length ? h : null
  }

  // Loop bounds for trimming (design §3.5). Setting them doesn't move the playhead; while playing,
  // reaching OUT jumps back to IN. A through-play takes precedence over the loop.
  setLoop(item: SeqItem | null): void {
    const l = this.state.loop
    if (l === item || (l && item && l.key === item.key && l.in === item.in && l.out === item.out && l.timing === item.timing && l.narration?.url === item.narration?.url && l.sound === item.sound)) return
    if (!this.seq && this.narr && this.narr.url !== item?.narration?.url) this.stopNarration()
    this.set({ ...this.state, loop: item })
  }

  stopSequence(): void {
    this.endHold()
    if (this.seq) this.stopNarration()
    const s = this.seq
    if (!s) return
    this.seq = null
    clearTimeout(this.cardTimer)
    this.set({ ...this.state, seq: null, card: null, cardSec: 0 })
    s.onIndex(null)
  }

  // Resolves once the frame at `t` is on screen (used by the smoke check).
  async seekAndWait(t: number): Promise<number> {
    const v = this.video
    if (!v) throw new Error('no video')
    this.stopSequence()
    v.pause()
    await new Promise<void>(resolve => {
      v.addEventListener('seeked', () => resolve(), { once: true })
      v.currentTime = this.clamp(t)
    })
    await new Promise<void>(resolve => {
      const timer = setTimeout(resolve, 1000)
      v.requestVideoFrameCallback(() => { clearTimeout(timer); resolve() })
    })
    return v.currentTime
  }

  toggle(): void {
    const v = this.video
    if (!v) return
    this.endHold()
    if (!v.paused) { this.narr?.audio.pause(); v.pause(); return }
    const it = this.timedItem()
    if (it?.narration && !this.narrating()) { this.rewindNarration(); this.rawSeek(it.in, true); return } // a voiced clip plays from its start, with its voice
    if (this.narrating()) void this.narr!.audio.play()
    void v.play()
  }

  pause(): void {
    this.endHold()
    this.narr?.audio.pause()
    this.video?.pause()
  }

  nudge(sec: number): void {
    if (this.video) this.seekWithin(this.video.currentTime + sec)
  }

  // A seek the user makes while a through-play runs (bar, arrows, frame steps) stays inside the clip
  // on screen and keeps the play going: it is a preview of the video, not a hand-over to the clip's loop.
  // On a title card there is nothing to move. Without a through-play it is a plain seek.
  seekWithin(t: number): void {
    const s = this.seq, v = this.video
    if (!s || !v) { this.seek(t); return }
    const it = s.items[s.index]
    if (isCard(it) || it.key !== this.key) return
    this.rawSeek(Math.max(it.in, Math.min(t, it.out - 0.1)), !v.paused)
  }

  // Up / Down during a through-play: the next item, or the previous clip (back over its cards). False
  // when no through-play runs.
  skip(dir: 1 | -1): boolean {
    const s = this.seq
    if (!s) return false
    let i = s.index + dir
    if (dir < 0) { while (i > 0 && isCard(s.items[i])) i--; i = Math.max(0, i) }
    if (i >= s.items.length) return true // the last one: nothing to skip to
    this.startItem(i)
    return true
  }

  stepFrames(n: number): void {
    const v = this.video
    if (!v) return
    v.pause()
    this.seekWithin(v.currentTime + n / this.fps)
  }

  private startItem(i: number): void {
    const s = this.seq!
    s.index = i
    const it = s.items[i]
    clearTimeout(this.cardTimer)
    this.stopNarration()
    this.set({ ...this.state, seq: { index: i, total: s.items.length }, card: isCard(it) ? it.card : null, cardSec: isCard(it) ? it.durationSec : 0 })
    s.onIndex(i)
    if (isCard(it)) {
      this.video?.pause()
      this.cardTimer = window.setTimeout(() => this.advance(), it.durationSec * 1000)
      return
    }
    this.queueSeek(it.key, it.in, true)
  }

  private advance(): void {
    const s = this.seq
    if (!s) return
    if (s.index + 1 < s.items.length) this.startItem(s.index + 1)
    else { this.video?.pause(); this.stopSequence() }
  }

  // Advance when the playing item reaches its OUT. Only trusted once the seek to this item has
  // landed (right video, not seeking, time past IN), so stale frames from the previous clip or
  // the outgoing video can't skip an item.
  private checkSequence(t: number): void {
    const s = this.seq, v = this.video
    if (!v || v.seeking || this.pending) return
    if (!s) {
      const l = this.state.loop
      if (l && l.key === this.key && !v.paused && t >= l.out) {
        if (l.narration && !this.narrating()) this.rewindNarration() // its voice is over: the whole clip again, voice and all
        else if (this.narr) this.narr.passes++
        this.rawSeek(l.in, true)
      }
      return
    }
    const it = s.items[s.index]
    if (isCard(it) || this.key !== it.key || t < it.in - 0.25 || t < it.out) return
    if (it.narration && this.narrating()) { this.narr!.passes++; this.rawSeek(it.in, true); return } // the picture loops until the voice ends
    this.advance()
  }

  // The item playing now (through-play) or the clip looping, when the video is on its match.
  private timedItem(): SeqItem | null {
    const s = this.seq
    const it = s ? s.items[s.index] : this.state.loop
    return it && !isCard(it) && it.key === this.key ? it : null
  }

  // Inside a slow stretch the video plays at its rate; reaching a hold, it stops on that frame for
  // its seconds, then plays on. Each hold once per pass (a seek or a new item starts a new pass).
  private applyTiming(t: number): void {
    const v = this.video
    if (!v || v.seeking || this.pending) return
    const it = this.timedItem()
    const inside = !!it && t >= it.in - 0.05 && t <= it.out + 0.05
    const rate = inside ? rateAt(it!.timing, t) : 1
    if (v.playbackRate !== rate) v.playbackRate = rate
    const lh = this.listHolds
    const holds = inside ? it!.timing?.holds : lh && lh.key === this.key ? lh.holds : undefined
    if (!holds || v.paused || this.holdTimer) return
    const h = holds.find(x => x.at - 0.02 <= t && t < x.at + 0.3 && !this.held.has(x.at))
    if (!h) return
    this.held.add(h.at)
    v.pause()
    v.currentTime = h.at
    this.set({ ...this.state, holdAt: h.at })
    this.holdTimer = window.setTimeout(() => { this.holdTimer = 0; this.set({ ...this.state, holdAt: null }); void this.video?.play() }, h.sec * 1000)
  }

  // The video is silent but for a clip that has its own sound switched on (shared/narration.ts ClipSound).
  private applySound(): void {
    const v = this.video
    if (!v) return
    const vol = this.timedItem()?.sound ?? 0
    const mute = vol <= 0
    if (v.muted !== mute) v.muted = mute
    if (!mute && v.volume !== vol) v.volume = vol
  }

  private narrating(): boolean { return !!this.narr && this.narr.started && !this.narr.ended }

  private rewindNarration(): void {
    if (this.narr) { this.narr.started = false; this.narr.ended = false; this.narr.passes = 0 }
  }

  // The voice ends. If the picture has looped under it, it stops here (the next item, or the clip from its
  // start again); a voice that ends within the clip's first pass lets the pass run out to OUT.
  private narrationEnded(n: { passes: number }): void {
    if (this.narr !== n || n.passes === 0) return
    if (this.seq) { this.advance(); return }
    const l = this.state.loop
    if (l && this.video && !this.video.paused) { this.rewindNarration(); this.rawSeek(l.in, true) }
  }

  private stopNarration(): void {
    const n = this.narr
    if (!n) return
    this.narr = null
    n.audio.onended = null
    n.audio.pause()
  }

  // Starts the voice-over of the item on screen when its picture plays at IN; the voice runs to its end
  // however the picture slows, holds or loops (shared/narration.ts).
  private applyNarration(t: number): void {
    const v = this.video
    const it = this.timedItem()
    const url = it?.narration?.url
    if (!v || !it || !url) { this.stopNarration(); return }
    if (this.narr?.url !== url) {
      this.stopNarration()
      const audio = new Audio(url)
      const n = { url, audio, started: false, ended: false, passes: 0 }
      audio.onended = () => { n.ended = true; this.narrationEnded(n) }
      audio.onerror = () => { n.ended = true }
      this.narr = n
    }
    const n = this.narr!
    if (n.started || v.paused || v.seeking || this.pending || t < it.in - 0.05 || t >= it.out) return
    n.started = true
    n.audio.currentTime = 0
    void n.audio.play().catch(() => { n.ended = true })
  }

  private endHold(): void {
    if (this.holdTimer) { clearTimeout(this.holdTimer); this.holdTimer = 0 }
    if (this.state.holdAt !== null) this.set({ ...this.state, holdAt: null })
  }

  private queueSeek(key: string, t: number, play: boolean): void {
    if (key === this.key && this.video && this.video.readyState >= 1) { this.pending = null; this.rawSeek(t, play); return }
    this.pending = { key, t, play }
  }

  private rawSeek(t: number, play: boolean): void {
    const v = this.video
    if (!v || !Number.isFinite(t)) return // no time to go to (the video would throw)
    this.endHold()
    this.held.clear() // a new pass: its holds play again
    v.currentTime = this.clamp(t)
    if (play) void v.play()
  }

  private clamp(t: number): number {
    const d = this.video?.duration
    return Math.max(0, d && isFinite(d) ? Math.min(t, d - 0.05) : t)
  }

  private set(s: PlaybackState): void {
    this.state = s
    this.listeners.forEach(fn => fn(s))
  }
}

export const playback = new Playback()
