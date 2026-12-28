import { EventEmitter } from 'node:events'
import { Worker } from 'node:worker_threads'
import { describe, expect, it } from 'vitest'
import { STOP, stopThreads, threadsRunning, threadsStopping, watchThread } from './modelThreads'

describe('the model threads as the app leaves', () => {
  it('lets a thread finish what it is on, then end by itself', async () => {
    const w = new Worker(`
      const { parentPort } = require('node:worker_threads')
      parentPort.on('message', async m => { if (m === '${STOP}') { parentPort.close(); return } await new Promise(r => setTimeout(r, 200)); parentPort.postMessage('done') })
    `, { eval: true })
    let code: number | null = null
    w.on('exit', c => { code = c })
    watchThread(w)
    expect(threadsRunning()).toBe(true)
    w.postMessage('work')
    await stopThreads()
    expect([code, threadsRunning(), threadsStopping()]).toEqual([0, false, true])
  })
  it('does not wait for ever on one that never ends', async () => {
    const stuck = Object.assign(new EventEmitter(), { postMessage: () => {} })
    watchThread(stuck as unknown as Worker)
    const from = Date.now()
    await stopThreads(50)
    expect(Date.now() - from).toBeLessThan(2000)
    stuck.emit('exit')
    expect(threadsRunning()).toBe(false)
  })
})
