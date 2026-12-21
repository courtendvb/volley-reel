// Owns only the renderer preparation phase. Once handed to main, the existing IPC cancellation
// owns the encoder. A cancelled preparation can never hand off an already-built job later.
export class ExportPreparation {
  private current: AbortController | null = null
  begin(): AbortSignal | null {
    if (this.current) return null
    this.current = new AbortController()
    return this.current.signal
  }
  cancel(): boolean {
    if (!this.current) return false
    const c = this.current
    this.current = null
    c.abort()
    return true
  }
  finish(signal: AbortSignal): boolean {
    if (this.current?.signal !== signal || signal.aborted) return false
    this.current = null
    return true
  }
}
