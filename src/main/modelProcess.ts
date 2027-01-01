// A model that reads the video, each in a process of its own (modelHost.ts). ONNX Runtime holds the thread it is
// called on for as long as a frame takes, and the main process serves the video; and it is native code on top of
// a graphics driver, so when it falls over it takes its process with it, which must not be the app.
//
// A process that ends, answers with an error or doesn't answer is replaced and given the same input again. When
// that happens twice running on the graphics chip, or now and again but too often, the model goes on with the
// processor until the app is closed: slower, but it gets there. On the processor it gives up after the second.
import { fork } from 'node:child_process'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { t } from '../shared/i18n.ts'

export interface InferenceSession { inputNames: string[]; outputNames: string[]; run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array; dims: number[] }>> }
export interface Ort { InferenceSession: { create(file: string, options: object): Promise<InferenceSession> }; Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => unknown }

export interface ModelSetup {
  kind: 'people' | 'ballGrid' | 'ballClip' // modelHost.ts
  from: string // a file beside the node_modules that hold onnxruntime-node
  model: string // for the graphics chip
  plain: string // for the processor
  threads: number // of the processor's, when it comes to that
  cpu: boolean // the processor from the start
  W?: number; H?: number // the ball models' picture
}

export interface Host {
  postMessage(m: unknown): void
  onMessage(cb: (m: { id: number; value?: unknown; error?: string }) => void): void
  onGone(cb: (why: string) => void): void
  end(): void
  busy?(on: boolean): void // a thread at rest doesn't keep a script or a test from ending
}

// `file` (modelHost.js) in a process of its own: this same program, started as plain Node. Not Electron's
// utilityProcess, which gives its script no word when the app is gone (modelHost.ts: 'disconnect').
export function processHost(file: string): Host {
  const p = fork(file, [], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, execArgv: [], serialization: 'advanced', stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true })
  let gone = false
  return {
    postMessage: m => { p.send(m as object, () => {}) }, // one that can't be sent: its end is heard of below
    onMessage: cb => { p.on('message', m => cb(m as Parameters<typeof cb>[0])) },
    onGone: cb => {
      const once = (why: string) => { if (!gone) { gone = true; cb(why) } }
      p.on('error', e => { if (p.pid === undefined) once(String(e)) }) // it never started
      p.on('exit', (code, signal) => once(`ended (${signal ?? code})`))
    },
    end: () => { p.kill('SIGKILL') },
  }
}

// Outside Electron (tests, scripts): a thread. index.ts puts a real process in its place.
let launch = (): Host => {
  const w = new Worker(join(import.meta.dirname, 'modelHost.ts'))
  return {
    postMessage: m => w.postMessage(m), onMessage: cb => { w.on('message', cb) },
    onGone: cb => { w.on('error', e => cb(String(e))); w.on('exit', code => cb(`ended (${code})`)) },
    end: () => w.postMessage('stop'), // taken down with a frame in the model, the whole program would go
    busy: on => (on ? w.ref() : w.unref()),
  }
}
export function setModelLauncher(f: () => Host): void { launch = f }

let tell: (what: string) => void = what => console.warn(`[reading] ${what}`)
export function onModelTrouble(f: (what: string) => void): void { tell = f }

const live = new Map<Host, Promise<void>>() // each with its end
let stopping = false
export const modelsRunning = (): boolean => live.size > 0
export const modelsStopping = (): boolean => stopping // the app is leaving: no new process is to be started

// Ends every process and waits until they are gone, or `ms`: an update can't replace files still in use, and
// quitting never hangs on one.
export async function stopModels(ms = 3000): Promise<void> {
  stopping = true
  const ended = [...live.values()]
  for (const h of live.keys()) h.end()
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([Promise.all(ended), new Promise<void>(done => { timer = setTimeout(done, ms) })])
  clearTimeout(timer)
}

const OPEN_MS = 120_000, ANSWER_MS = 60_000 // far beyond what a slow PC takes: only a stuck driver gets there
const IN_A_ROW = 2, IN_ALL = 4
const offChip = new Set<string>() // the models the graphics chip failed with, until the app is closed

// One process, from its start to its end. Whatever goes wrong with one input, all that it had are lost with it.
interface Run {
  host: Host
  opened: Promise<unknown>
  waiting: Map<number, { done: (v: unknown) => void; fail: (e: Error) => void }>
  over?: 'again' | 'gave up' // set as it is dropped: what becomes of the inputs it had
}

export class ModelProcess<O> {
  private run: Run | null = null
  private free: number
  private readonly line: (() => void)[] = []
  private closed = false
  private n = 0
  private row = 0
  private all = 0

  // atOnce: how many inputs may be on their way. Handing one over takes milliseconds: with two, that is done
  // while the model is at the one before.
  constructor(private readonly setup: ModelSetup, atOnce = 1, private readonly limits = { open: OPEN_MS, answer: ANSWER_MS }) { this.free = atOnce }

  get onCpu(): boolean { return this.setup.cpu || offChip.has(this.setup.model) }

  // Opens the model now, rather than with the first input.
  start(): Promise<void> { return this.insist(async run => { await run.opened }) }

  // Taken up in the order asked.
  async ask(input: Uint8Array): Promise<O> {
    if (this.free > 0) this.free--; else await new Promise<void>(done => this.line.push(done))
    try {
      return await this.insist(async run => { await run.opened; const v = await this.send(run, { input }, this.limits.answer) as O; this.row = 0; return v })
    } finally { const next = this.line.shift(); if (next) next(); else this.free++ }
  }

  close(): void {
    this.closed = true
    if (this.run) this.drop(this.run, new Error('the reading was closed'), 'again')
  }

  private async insist<T>(work: (run: Run) => Promise<T>): Promise<T> {
    for (;;) {
      if (this.closed || stopping) throw new Error('the reading was closed')
      const run = this.run ??= this.launch()
      try { return await work(run) } catch (e) {
        if (this.closed || stopping) throw e
        if (!run.over) this.failed(run, e as Error) // else it was dropped, and counted, for another input
        if (run.over === 'gave up') throw new Error(t('解析の処理が止まりました。もう一度解析し、それでも止まるときはアプリを開き直してください')) // what happened is in the log
      }
    }
  }

  private failed(run: Run, e: Error): void {
    this.row++; this.all++
    const chip = !this.onCpu, tired = this.row >= IN_A_ROW || (chip && this.all >= IN_ALL)
    tell(`${this.setup.kind} on the ${chip ? 'graphics chip' : 'processor'}: ${e.message}${tired ? (chip ? '; going on with the processor' : '; giving up') : '; trying again'}`)
    if (tired) this.row = 0
    if (tired && chip) offChip.add(this.setup.model)
    this.drop(run, e, tired && !chip ? 'gave up' : 'again')
  }

  private launch(): Run {
    const host = launch(), run: Run = { host, opened: Promise.resolve(), waiting: new Map() }
    let gone = () => {}
    live.set(host, new Promise<void>(done => { gone = done }))
    host.onMessage(({ id, value, error }) => {
      const w = run.waiting.get(id)
      if (error === undefined) w?.done(value); else w?.fail(new Error(error))
    })
    host.onGone(why => {
      live.delete(host); gone()
      const e = new Error(`the reading process stopped: ${why}`)
      if (run.over) return
      if (run.waiting.size && !stopping) this.failed(run, e)
      else this.drop(run, e, 'again') // at rest, nothing was lost by it; ended as the app leaves, nothing is wrong
    })
    run.opened = this.send(run, { setup: { ...this.setup, cpu: this.onCpu } }, this.limits.open)
    run.opened.catch(() => {}) // heard of by who asked
    return run
  }

  private send(run: Run, m: object, ms: number): Promise<unknown> {
    if (run.over) return Promise.reject(new Error('the reading process stopped'))
    return new Promise((done, fail) => {
      const id = ++this.n
      const timer = setTimeout(() => run.waiting.get(id)?.fail(new Error(`no answer in ${ms / 1000} s`)), ms)
      const over = () => { clearTimeout(timer); run.waiting.delete(id); if (!run.waiting.size) run.host.busy?.(false) }
      run.waiting.set(id, { done: v => { over(); done(v) }, fail: e => { over(); fail(e) } })
      run.host.busy?.(true)
      run.host.postMessage({ id, ...m })
    })
  }

  private drop(run: Run, why: Error, over: NonNullable<Run['over']>): void {
    run.over = over
    if (this.run === run) this.run = null
    for (const w of [...run.waiting.values()]) w.fail(why)
    run.host.end()
  }
}
