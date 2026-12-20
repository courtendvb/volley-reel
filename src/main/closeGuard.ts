// Only an acknowledgement for this attempt can authorize closing the window.
export class CloseGuard {
  private sequence = 0
  private waiting?: { id: number; timer: ReturnType<typeof setTimeout> }
  constructor(
    private send: (id: number) => void,
    private ask: () => 'retry' | 'stay' | 'discard',
    private finish: () => void,
  ) {}

  request() {
    if (this.waiting) return
    const id = ++this.sequence
    this.waiting = { id, timer: setTimeout(() => this.reply(id, false), 15000) }
    this.send(id)
  }

  reply(id: number, ok: boolean) {
    if (!this.waiting || this.waiting.id !== id) return
    this.dispose()
    if (ok === true) return this.finish()
    const choice = this.ask()
    if (choice === 'retry') this.request()
    if (choice === 'discard') this.finish()
  }

  dispose() {
    clearTimeout(this.waiting?.timer)
    this.waiting = undefined
  }
}
