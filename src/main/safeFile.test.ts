import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { replaceFileNow } from './safeFile'

let dir = ''
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'vr-safe-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

it('replaces the file and leaves nothing beside it', () => {
  const f = join(dir, 'account.json')
  writeFileSync(f, 'a much longer old text')
  replaceFileNow(f, 'new')
  expect(readFileSync(f, 'utf8')).toBe('new')
  expect(readdirSync(dir)).toEqual(['account.json'])
})
it('keeps the old file when the new one cannot be written', () => {
  const f = join(dir, 'account.json')
  writeFileSync(f, 'old')
  mkdirSync(`${f}.tmp`) // in the way of the temporary file
  expect(() => replaceFileNow(f, 'new')).toThrow()
  expect(readFileSync(f, 'utf8')).toBe('old')
})
