// error.log, in the app's logs folder beside update.log: what went wrong in this copy, so that "it crashed" can
// be looked into. It stays on this computer; the user sends it by hand. It is written to be sent: no addresses,
// no folders, no file names of matches (scrub). A help, never a reason to fail: nothing here throws.
//
// No Electron imports, so the tests can drive it: index.ts says where the file is.
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, renameSync, statSync } from 'node:fs'
import { dirname } from 'node:path'

const MAX_BYTES = 512 * 1024 // then it becomes <file>.old, replacing the one before
const MAX_ENTRY = 4000 // characters
const MAX_ENTRIES = 300 // of one run: an error in a loop must not fill the disk or hide how it began

const OURS = /(?:file:\/\/\/?)?(?:[A-Za-z]:[\\/]|\\\\|\/)[^\n"'<>|*?]*?[\\/]((?:app\.asar|out|node_modules)[\\/][^\n"'<>|*?\s()]+)/g
const QUOTED_PATH = /(["'])(?:file:\/\/\/?)?(?:[A-Za-z]:[\\/]|\\\\|\/)[^\n]*?\1/g
const BARE_PATH = /(?:file:\/\/\/?)?(?:\b[A-Za-z]:[\\/]|\\\\|(?<![\w.\]>/])\/(?=[^\s/]+\/))[^\n"'<>|*?]*/g
const MEDIA_NAME = /[^\s"'「」\\/:]+\.(mp4|mov|mts|m2ts|m4v|mkv|avi|dvw|vsm|vrpack|pdf|xlsx|pptx|png|jpe?g)\b/gi

// The app's own files keep their place (they say where in the code); everything of the user's goes.
export function scrub(text: string): string {
  const kept: string[] = []
  return text
    .replace(/^.*is not valid JSON.*$/gm, 'invalid JSON') // it quotes the data
    .replace(/[^\s@"'<>()「」]+@[^\s@"'<>()「」]+\.[A-Za-z]{2,}/g, '<email>')
    .replace(OURS, (_m, own: string) => `\u0001${kept.push(own.replace(/\\/g, '/')) - 1}\u0001`)
    .replace(QUOTED_PATH, '<path>')
    .replace(BARE_PATH, '<path>')
    .replace(MEDIA_NAME, '<file>.$1')
    .replace(/「[^」\n]*」/g, '「…」')
    .replace(/"[^"\n]*"/g, '"…"')
    .replace(/\u0001(\d+)\u0001/g, (_m, i: string) => kept[+i])
}

export const errorText = (e: unknown): string => (e instanceof Error ? e.stack || `${e.name}: ${e.message}` : String(e))

export class ErrorLog {
  private entries = 0
  private last = ''
  constructor(readonly file: string, private now: () => Date = () => new Date()) {}

  // The first line of a run. Says so when the run before never wrote its last one: that is the only trace of
  // a crash that takes the whole app, which has no chance to write anything itself.
  start(about: string): void {
    if (this.endedMidway()) this.line('previous run', 'did not end by itself (a crash, a forced end, or the computer going off)')
    this.line('start', about)
  }
  end(): void { this.line('end', '') }

  write(kind: string, what: unknown): void {
    const text = scrub(errorText(what)).slice(0, MAX_ENTRY)
    // The same error over and over (a redraw, a timer) is one entry; a process that died again is another.
    const repeats = kind === 'page' || kind === 'drawing'
    if ((repeats && `${kind} ${text}` === this.last) || this.entries >= MAX_ENTRIES) return
    this.last = `${kind} ${text}`
    this.entries++
    this.line(kind, text)
  }

  // There to be shown in its folder, even before anything was written.
  touch(): void {
    try { mkdirSync(dirname(this.file), { recursive: true }); closeSync(openSync(this.file, 'a')) } catch { /* see above */ }
  }

  private line(kind: string, text: string): void {
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      if ((statSync(this.file, { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES) renameSync(this.file, `${this.file}.old`)
      appendFileSync(this.file, `${this.now().toISOString()} [${kind}] ${text.replace(/\n/g, '\n    ')}\n`)
    } catch { /* see above */ }
  }

  private endedMidway(): boolean {
    try {
      const marks = [...readFileSync(this.file, 'utf8').matchAll(/^\S+ \[(start|end)\]/gm)]
      return marks.at(-1)?.[1] === 'start'
    } catch { return false } // no log yet
  }
}
