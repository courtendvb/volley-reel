// Whether the app's own player shows a video file as it is: a hidden window opens it the way the editor
// does (through media://), goes to a point a third of the way in and looks at the picture there. Which
// files play depends on the PC (HEVC, for one, needs a graphics chip that decodes it), so this is asked of
// the file itself instead of being told from its codec.
import { BrowserWindow } from 'electron'

const WAIT_MS = 15_000 // longer than this to show one picture is not playing
const IDLE_MS = 30_000 // the hidden window goes when no check has come for this long

// serve: makes the file reachable at a URL for the check, and takes it back afterwards.
export function makePlayCheck(serve: (file: string) => { url: string; release: () => void }) {
  // One hidden window, kept for the checks that follow (a bulk import asks one after another) and used by
  // one check at a time.
  let win: BrowserWindow | null = null
  let ready: Promise<BrowserWindow> | null = null
  let idle: ReturnType<typeof setTimeout> | null = null
  let line: Promise<unknown> = Promise.resolve()

  const open = (): Promise<BrowserWindow> => {
    if (win && !win.isDestroyed() && ready) return ready
    const w = new BrowserWindow({ show: false, paintWhenInitiallyHidden: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
    win = w
    w.on('closed', () => { if (win === w) { win = null; ready = null } })
    ready = w.loadURL('about:blank').then(() => w)
    ready.catch(() => { if (win === w) { w.destroy() } })
    return ready
  }

  const check = async (file: string, durationSec: number): Promise<boolean> => {
    const { url, release } = serve(file)
    try {
      const w = await open()
      const at = Math.max(0, Math.min(durationSec / 3, 60))
      return await w.webContents.executeJavaScript(`new Promise(done => {
        const v = document.createElement('video')
        v.muted = true; v.crossOrigin = 'anonymous'; v.preload = 'auto'
        const end = ok => { clearTimeout(timer); v.removeAttribute('src'); v.load(); v.remove(); done(ok) }
        const timer = setTimeout(() => end(false), ${WAIT_MS})
        v.onerror = () => end(false)
        v.onloadeddata = () => { v.currentTime = ${at} }
        v.onseeked = () => {
          if (!v.videoWidth) return end(false)
          // A picture that is all black is what a decoder that took the file but cannot show it gives.
          try {
            const c = document.createElement('canvas'); c.width = 32; c.height = 18
            const g = c.getContext('2d'); g.drawImage(v, 0, 0, 32, 18)
            const d = g.getImageData(0, 0, 32, 18).data
            let lit = 0
            for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 24) lit++
            end(lit > 0)
          } catch { end(true) }
        }
        v.src = ${JSON.stringify(url)}
        document.body.append(v)
      })`) as boolean
    } catch {
      return false
    } finally {
      release()
    }
  }

  return function canPlay(file: string, durationSec: number): Promise<boolean> {
    if (idle) { clearTimeout(idle); idle = null }
    const turn = line.then(() => check(file, durationSec))
    line = turn.catch(() => undefined).then(() => {
      idle = setTimeout(() => { idle = null; win?.destroy() }, IDLE_MS)
    })
    return turn
  }
}
