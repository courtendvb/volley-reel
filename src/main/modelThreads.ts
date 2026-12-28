// The threads that run a model (onnxruntime-node), so the app can leave without crashing: taken down with a
// frame in the model, the process dies. Each is told to stop, finishes the frame it is on and ends by itself.
import type { Worker } from 'node:worker_threads'

export const STOP = 'stop' // what a thread is sent; it closes its port on it
const live = new Set<Pick<Worker, 'postMessage' | 'once'>>()
let stopping = false

// Called for each thread as it is made.
export function watchThread(w: Pick<Worker, 'postMessage' | 'once'>): void {
  live.add(w)
  w.once('exit', () => live.delete(w))
}
export const threadsRunning = (): boolean => live.size > 0
// The app is leaving: no new thread is to be started.
export const threadsStopping = (): boolean => stopping

// Resolves once every thread has ended, or after `ms`: quitting never hangs on one.
export async function stopThreads(ms = 5000): Promise<void> {
  stopping = true
  const ended = [...live].map(w => new Promise<void>(done => { w.once('exit', () => done()); w.postMessage(STOP) }))
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([Promise.all(ended), new Promise<void>(done => { timer = setTimeout(done, ms) })])
  clearTimeout(timer)
}
