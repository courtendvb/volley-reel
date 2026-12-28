// Asks a thread one thing at a time. A thread that is gone, even before it was first asked, answers with an error:
// waited for, it would leave the reading standing still with nothing to say why.
import type { Worker } from 'node:worker_threads'

export function askThread<T>(worker: Pick<Worker, 'on' | 'postMessage'>): (msg: unknown) => Promise<T> {
  let waiting: { done: (found: T) => void; fail: (e: Error) => void } | null = null, gone: Error | null = null
  const lose = (e: Error) => { waiting?.fail(e); waiting = null }
  worker.on('message', ({ found, error }: { found?: T; error?: string }) => { if (error) lose(new Error(error)); else { waiting?.done(found!); waiting = null } })
  worker.on('error', e => { gone ??= new ThreadGone(e); lose(gone) })
  worker.on('exit', () => { gone ??= new ThreadGone(); lose(gone) })
  return msg => new Promise((done, fail) => {
    if (gone) { fail(gone); return }
    waiting = { done, fail }
    worker.postMessage(msg)
  })
}

export class ThreadGone extends Error {
  constructor(cause?: unknown) { super('the thread stopped', { cause }) }
}
