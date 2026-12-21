import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { archiveJSON, fileQueueKey, jsonNames, readJSON, retryBusy, writeJSON } from './store'

let dir: string
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'vr-store-')) })
afterEach(async () => { await rm(dir, { recursive: true, force: true }) })

it('serializes Mac filesystem aliases with different case and Unicode normalization', () => {
  expect(fileQueueKey('Équipe.json', 'darwin')).toBe(fileQueueKey('e\u0301quipe.JSON', 'darwin'))
  expect(fileQueueKey('Match.json', 'win32')).toBe(fileQueueKey('match.JSON', 'win32'))
  expect(fileQueueKey('Match.json', 'linux')).not.toBe(fileQueueKey('match.JSON', 'linux'))
})

describe('writeJSON', () => {
  it('runs saves to one file in order, so the last one asked wins', async () => {
    const f = join(dir, 'a.json')
    await Promise.all(Array.from({ length: 20 }, (_, i) => writeJSON(f, { n: i, pad: 'x'.repeat(i * 5000) })))
    expect((await readJSON<{ n: number }>(f)).data.n).toBe(19)
    expect(JSON.parse(await readFile(`${f}.bak`, 'utf8')).n).toBe(18)
  })

  it('saves what the data was when asked, not when its turn came', async () => {
    const f = join(dir, 'b.json'), obj = { n: 1 }
    const first = writeJSON(f, { big: 'x'.repeat(100000) })
    const second = writeJSON(f, obj)
    obj.n = 2
    await Promise.all([first, second])
    expect((await readJSON<{ n: number }>(f)).data.n).toBe(1)
  })

  it('keeps going after a failed save', async () => {
    const f = join(dir, 'missing-folder', 'c.json')
    await expect(writeJSON(f, { n: 1 })).rejects.toThrow()
    const g = join(dir, 'c.json')
    await writeJSON(g, { n: 2 })
    expect((await readJSON<{ n: number }>(g)).data.n).toBe(2)
  })

  it('keeps the good backup when writing a new version over broken JSON', async () => {
    const f = join(dir, 'broken.json')
    await writeJSON(f, { n: 1 }); await writeJSON(f, { n: 2 })
    await writeFile(f, '{broken')
    await writeJSON(f, { n: 3 })
    expect(JSON.parse(await readFile(`${f}.bak`, 'utf8'))).toEqual({ n: 1 })
    expect(await readFile(`${f}.broken`, 'utf8')).toBe('{broken')
  })

  it('lists and restores a backup whose primary is missing', async () => {
    const f = join(dir, 'a.json')
    await writeJSON(f, { n: 1 }); await writeJSON(f, { n: 2 })
    await rm(f)
    expect(await jsonNames(dir)).toEqual(['a.json'])
    expect(await readJSON(f)).toEqual({ data: { n: 1 }, fromBackup: true })
    expect(JSON.parse(await readFile(f, 'utf8'))).toEqual({ n: 1 })
  })

  it('queues archive after pending writes, with no backup left to resurrect', async () => {
    const f = join(dir, 'a.json'), archive = join(dir, 'archive.json')
    await writeJSON(f, { n: 0 })
    const pending = writeJSON(f, { n: 1 })
    const deletion = archiveJSON(f, archive)
    await Promise.all([pending, deletion])
    expect(await jsonNames(dir)).toEqual(['archive.json'])
    expect((await readJSON(archive)).data).toEqual({ n: 1 })
    await expect(readJSON(f)).rejects.toThrow()
  })
})

describe('retryBusy', () => {
  const busy = (code: string) => Object.assign(new Error(code), { code })

  it('retries a file briefly held by another program', async () => {
    let calls = 0
    expect(await retryBusy(async () => { if (++calls < 3) throw busy('EPERM'); return 'ok' })).toBe('ok')
    expect(calls).toBe(3)
  })

  it('does not retry other errors', async () => {
    let calls = 0
    await expect(retryBusy(async () => { calls++; throw busy('ENOENT') })).rejects.toThrow('ENOENT')
    expect(calls).toBe(1)
  })
})
