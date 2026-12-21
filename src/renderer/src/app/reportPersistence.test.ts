import { describe, expect, it, vi } from 'vitest'
import { reportPersistence } from './reportPersistence'

describe('report persistence', () => {
  it('writes complete report states in order and does not mark a newer save finished early', async () => {
    const status = vi.fn(), write = vi.fn<(value: string) => Promise<void>>()
    let finish!: () => void, next!: () => void
    write.mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockImplementationOnce(() => new Promise(resolve => { next = resolve }))
    const save = reportPersistence(write, status)
    const first = save('a'), second = save('ab')
    await Promise.resolve()
    expect(write.mock.calls).toEqual([['a']])
    finish(); await first; await Promise.resolve()
    expect(status.mock.calls).toEqual([['saving'], ['saving']])
    expect(write.mock.calls).toEqual([['a'], ['ab']])
    next(); await second
    expect(status).toHaveBeenLastCalledWith('saved')
  })
  it('reports failure and can retry a complete state', async () => {
    const status = vi.fn(), write = vi.fn<(value: string) => Promise<void>>().mockRejectedValueOnce(new Error('disk full')).mockResolvedValueOnce(undefined)
    const save = reportPersistence(write, status)
    await save('draft')
    expect(status).toHaveBeenLastCalledWith('failed')
    await save('draft')
    expect(status).toHaveBeenLastCalledWith('saved')
    expect(write.mock.calls).toEqual([['draft'], ['draft']])
  })
})
