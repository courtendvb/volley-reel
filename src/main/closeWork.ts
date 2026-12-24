// Closing the window while a video is being written: asked first, and what was left half made is cleared
// away before the app goes.
export interface Work { running: () => boolean; cancel: () => void }

// Lets the window close only when nothing is being written or the user says to stop it.
export class CloseQuestion {
  private asking = false
  constructor(private busy: () => boolean, private ask: () => Promise<boolean>, private go: () => void) {}
  async request(): Promise<void> {
    if (this.asking) return // the close button pressed again behind the question
    if (this.busy()) {
      this.asking = true
      try { if (!await this.ask()) return } finally { this.asking = false }
    }
    this.go()
  }
}

// Stops the work and waits until each has cleared its unfinished files (atMost: never holds the window for long).
export async function stopWork(work: readonly Work[], atMost = 5000): Promise<void> {
  const running = work.filter(w => w.running())
  for (const w of running) w.cancel()
  for (const until = Date.now() + atMost; running.some(w => w.running()) && Date.now() < until;) await new Promise(r => setTimeout(r, 50))
}
