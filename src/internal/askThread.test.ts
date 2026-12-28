import { EventEmitter } from 'node:events'
import { Worker } from 'node:worker_threads'
import { describe, expect, it } from 'vitest'
import { askThread, ThreadGone } from './askThread'

const thread = (answer: (msg: unknown) => unknown) => {
  const w = Object.assign(new EventEmitter(), { postMessage: (msg: unknown) => { const a = answer(msg); if (a) queueMicrotask(() => w.emit('message', a)) } })
  return w as unknown as Worker & EventEmitter
}

describe('askThread', () => {
  it('gives the answer, or the error it was answered with, and can be asked again', async () => {
    const ask = askThread<number>(thread(m => (m === 'bad' ? { error: 'no' } : { found: 7 })))
    await expect(ask('x')).resolves.toBe(7)
    await expect(ask('bad')).rejects.toThrow('no')
    await expect(ask('x')).resolves.toBe(7)
  })

  it('fails what is being waited for when the thread stops', async () => {
    const w = thread(() => null), asked = askThread(w)('x')
    w.emit('exit', 1)
    await expect(asked).rejects.toBeInstanceOf(ThreadGone)
  })

  it('fails at once when the thread was gone before it was asked', async () => {
    const w = new Worker('./no-such-file.js'), ask = askThread(w)
    await new Promise(done => w.once('exit', done))
    await expect(ask('x')).rejects.toBeInstanceOf(ThreadGone)
  })
})
