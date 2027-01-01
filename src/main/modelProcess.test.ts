import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host, ModelSetup } from './modelProcess'

// What each process started does with what it is sent, in turn: 'ok', 'error' (it answers with one), 'die', 'hang'.
type Does = 'ok' | 'error' | 'die' | 'hang'
let M: typeof import('./modelProcess'), scripts: Does[][], started: { cpu?: boolean; ended: boolean; die?: () => void }[], told: string[]
const setup: ModelSetup = { kind: 'people', from: 'x', model: 'half', plain: 'plain', threads: 1, cpu: false }
const px = Uint8Array.of(7)

beforeEach(async () => {
  vi.resetModules() // which models left the graphics chip is kept for the whole run
  M = await import('./modelProcess')
  scripts = []; started = []; told = []
  M.onModelTrouble(w => told.push(w))
  M.setModelLauncher((): Host => {
    const does = scripts.shift() ?? [], me: (typeof started)[number] = { ended: false }
    let say: (m: { id: number; value?: unknown; error?: string }) => void = () => {}, gone: (w: string) => void = () => {}
    me.die = () => gone('crashed')
    started.push(me)
    return {
      onMessage: cb => { say = cb }, onGone: cb => { gone = cb },
      end: () => { me.ended = true; queueMicrotask(() => gone('ended')) },
      postMessage: m => {
        const { id, setup: s, input } = m as { id: number; setup?: ModelSetup; input?: Uint8Array }
        if (s) me.cpu = s.cpu
        const act = does.shift() ?? 'ok'
        queueMicrotask(() => { if (act === 'ok') say({ id, value: s ? s.cpu : input![0] }); if (act === 'error') say({ id, error: 'device removed' }); if (act === 'die') gone('crashed') })
      },
    }
  })
})
afterEach(() => vi.useRealTimers())

describe('ModelProcess', () => {
  it('answers in the order asked, from one process', async () => {
    const p = new M.ModelProcess<number>(setup)
    expect(await Promise.all([1, 2, 3].map(n => p.ask(Uint8Array.of(n))))).toEqual([1, 2, 3])
    expect(started).toHaveLength(1)
  })
  it.each(['die', 'error'] as const)('starts another and gives it the same input when one is lost (%s)', async how => {
    scripts = [['ok', 'ok', how]]
    const p = new M.ModelProcess<number>(setup)
    expect(await Promise.all([1, 2, 3].map(n => p.ask(Uint8Array.of(n))))).toEqual([1, 2, 3])
    expect(started.map(s => s.cpu)).toEqual([false, false])
    expect(told).toHaveLength(1)
  })
  it('counts one failure for all the inputs a lost process had, and gives each to the next', async () => {
    scripts = [['ok', 'ok', 'hang', 'die']]
    const p = new M.ModelProcess<number>(setup, 2)
    expect(await Promise.all([1, 2, 3, 4].map(n => p.ask(Uint8Array.of(n))))).toEqual([1, 2, 3, 4])
    expect([started.map(s => s.cpu), told.length]).toEqual([[false, false], 1])
  })
  it('goes on with the processor after two failures running, and so do later ones of that model', async () => {
    scripts = [['ok', 'die'], ['die']]
    expect(await new M.ModelProcess<number>(setup).ask(px)).toBe(7)
    expect(started.map(s => s.cpu)).toEqual([false, false, true])
    await new M.ModelProcess<number>(setup).ask(px)
    await new M.ModelProcess<number>({ ...setup, model: 'another' }).ask(px)
    expect(started.map(s => s.cpu)).toEqual([false, false, true, true, false])
  })
  it('leaves a chip that keeps failing now and again', async () => {
    scripts = Array.from({ length: 4 }, () => ['ok', 'ok', 'die'])
    const p = new M.ModelProcess<number>(setup)
    for (let i = 0; i < 12; i++) expect(await p.ask(px)).toBe(7)
    expect(started.map(s => s.cpu)).toEqual([false, false, false, false, true])
  })
  it('gives up on the processor after the second, and can be asked again', async () => {
    scripts = [['ok', 'error'], ['ok', 'error']]
    const p = new M.ModelProcess<number>({ ...setup, cpu: true })
    await expect(p.ask(px)).rejects.toThrow('解析の処理が止まりました')
    expect(await p.ask(px)).toBe(7)
  })
  it('replaces one that never answers', async () => {
    scripts = [['ok', 'hang']]
    expect(await new M.ModelProcess<number>(setup, 1, { open: 50, answer: 20 }).ask(px)).toBe(7)
    expect(started.map(s => s.ended)).toEqual([true, false])
  })
  it('starts another when the process ended while nothing was asked', async () => {
    const p = new M.ModelProcess<number>(setup)
    await p.ask(px)
    started[0].die!()
    expect(await p.ask(px)).toBe(7)
    expect([started.length, told]).toEqual([2, []])
  })
  it('stops at once when closed, without a new process', async () => {
    scripts = [['ok', 'hang']]
    const p = new M.ModelProcess<number>(setup), asked = p.ask(px)
    await new Promise(r => setTimeout(r, 5))
    p.close()
    await expect(asked).rejects.toThrow('closed')
    expect(started).toHaveLength(1)
    expect(told).toEqual([])
  })
  it('ends them all as the app leaves, and starts no more', async () => {
    scripts = [['ok', 'hang']]
    const p = new M.ModelProcess<number>(setup), asked = p.ask(px)
    asked.catch(() => {})
    await new Promise(r => setTimeout(r, 5))
    expect(M.modelsRunning()).toBe(true)
    await M.stopModels()
    await expect(asked).rejects.toThrow()
    expect([M.modelsRunning(), M.modelsStopping(), started.length, told]).toEqual([false, true, 1, []])
  })
})
