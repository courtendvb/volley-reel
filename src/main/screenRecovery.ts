// The window's page runs in a process of its own; when that dies the window is left blank. Everything edited is
// saved within moments and the open project is held by the main process, so loading the page again carries on.
// A page that keeps dying is not loaded for ever: from the third time within `within`, the user is asked.
export class ScreenRecovery {
  private times: number[] = []
  constructor(
    private reload: () => void,
    private ask: () => Promise<'reload' | 'quit'>,
    private quit: () => void,
    private now: () => number = Date.now,
    private within = 2 * 60_000,
    private freely = 2,
  ) {}

  async gone(): Promise<void> {
    const at = this.now()
    this.times = [...this.times.filter(t => at - t < this.within), at]
    if (this.times.length <= this.freely) return this.reload()
    if (await this.ask() === 'quit') return this.quit()
    this.times = []
    this.reload()
  }
}
