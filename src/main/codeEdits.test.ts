import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Library } from './library'

let dir = ''
afterEach(() => rm(dir, { recursive: true, force: true }))
const saved = async () => JSON.parse(await readFile(join(dir, 'matches', 'm1.json'), 'utf8')).codeEdits

describe('several corrections at once', () => {
  it('saves them together, takes them back, and saves none when one is not in order', async () => {
    dir = await mkdtemp(join(tmpdir(), 'vr-edits-'))
    await mkdir(join(dir, 'matches'))
    await writeFile(join(dir, 'matches', 'm1.json'), JSON.stringify({ id: 'm1', name: 'm', date: '2026-01-01', videoPath: join(dir, 'v.mp4'), sourceVideoPath: join(dir, 'v.mp4'), dvwPath: join(dir, 'none.dvw'), offsetSec: 0 }))
    const lib = await Library.open(dir)
    const put = [{ line: 5, from: 'a08EO+', to: 'a08EO+~~~~3B', start: '4954' }, { line: 2, from: '*21EH+KAF', to: '*21EH+KAF~4C' }]
    await lib.setCodeEdits('m1', put)
    expect(await saved()).toEqual([{ line: 2, from: '*21EH+KAF', to: '*21EH+KAF~4C' }, put[0]])
    await expect(lib.setCodeEdits('m1', [{ line: 9, from: '*21EQ+', to: '*21EQ+~~~~3C' }, { line: 11, from: '*21EQ+', to: 'zone 3' }])).rejects.toThrow()
    expect(await saved()).toHaveLength(2)
    await lib.setCodeEdits('m1', put.map(({ line, from }) => ({ line, from, to: from, start: null, end: null })))
    expect(await saved()).toBeUndefined()
  })
})
