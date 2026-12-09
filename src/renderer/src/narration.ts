// Voice-over files in the renderer: each recorded take turned into a blob URL once, so the player
// (playback.ts) and a through-play can start it at once, and the recorder that makes a take.
import { hasNarration, type Narration } from '../../shared/narration'

const urls = new Map<string, string>()

// Whether this computer shows voice-overs (settings: ナレーション); App keeps it current. Off: no clip has one.
let enabled = false
export const setNarrationEnabled = (on: boolean): void => { enabled = on }
export const narrationEnabled = (): boolean => enabled
// The same for the clips' own sound (settings: 元の音).
let soundOn = false
export const setSoundEnabled = (on: boolean): void => { soundOn = on }
export const soundEnabled = (): boolean => soundOn

// The part of a play item (playback.ts) for a clip's voice-over; nothing while the setting is off or the file isn't loaded.
export function narrationItem(n: Narration | undefined): { narration: { url: string; sec: number } } | Record<string, never> {
  const url = enabled && hasNarration(n) ? urls.get(n.file) : undefined
  return url && n ? { narration: { url, sec: n.sec } } : {}
}

export const narrationUrl = (file: string): string | undefined => urls.get(file)

// Reads the files that aren't loaded yet. A file that can't be read is left out (its clip plays without it).
export async function ensureNarration(files: string[]): Promise<void> {
  await Promise.all(files.filter(f => !urls.has(f)).map(async f => {
    try { urls.set(f, URL.createObjectURL(new Blob([await window.api.readNarration(f)], { type: 'audio/webm' }))) } catch { /* missing file */ }
  }))
}

export interface Take { file: string; sec: number }

// One recording: the microphone into a webm, with the input level for a meter. stop() saves the take
// into the project and returns it; cancel() throws it away.
export class Recorder {
  private rec: MediaRecorder
  private chunks: Blob[] = []
  private began = 0
  private ctx: AudioContext
  private analyser: AnalyserNode
  private buf: Uint8Array<ArrayBuffer>

  private constructor(private stream: MediaStream) {
    this.rec = new MediaRecorder(stream, MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? { mimeType: 'audio/webm;codecs=opus' } : undefined)
    this.rec.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data) }
    this.ctx = new AudioContext()
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 512
    this.ctx.createMediaStreamSource(stream).connect(this.analyser)
    this.buf = new Uint8Array(this.analyser.fftSize)
  }

  // Opens the microphone (a given device, or the default one); rejects when it can't be used.
  static async open(deviceId?: string): Promise<Recorder> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { deviceId: { exact: deviceId } } : true })
    return new Recorder(stream)
  }

  start(): void {
    this.began = performance.now()
    this.rec.start(250)
  }

  get elapsedSec(): number { return this.began ? (performance.now() - this.began) / 1000 : 0 }

  // The input level now, 0 to 1.
  level(): number {
    this.analyser.getByteTimeDomainData(this.buf)
    let peak = 0
    for (const v of this.buf) peak = Math.max(peak, Math.abs(v - 128))
    return Math.min(1, peak / 100)
  }

  async stop(clipId: string): Promise<Take | null> {
    const sec = this.elapsedSec
    const done = new Promise<void>(resolve => { this.rec.onstop = () => resolve() })
    if (this.rec.state !== 'inactive') this.rec.stop()
    await done
    this.release()
    if (!this.chunks.length || sec <= 0) return null
    const data = await new Blob(this.chunks, { type: 'audio/webm' }).arrayBuffer()
    const file = await window.api.saveNarration(clipId, data)
    urls.set(file, URL.createObjectURL(new Blob([data], { type: 'audio/webm' })))
    return { file, sec }
  }

  cancel(): void {
    this.rec.onstop = null
    if (this.rec.state !== 'inactive') this.rec.stop()
    this.release()
  }

  private release(): void {
    this.stream.getTracks().forEach(t => t.stop())
    void this.ctx.close()
  }
}

// The microphones to pick from (names show only once the microphone has been allowed).
export async function microphones(): Promise<{ id: string; label: string }[]> {
  try {
    return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications')
      .map((d, i) => ({ id: d.deviceId, label: d.label || `${i + 1}` }))
  } catch { return [] }
}
