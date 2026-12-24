import { afterEach, beforeEach, expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { saveFile } from './saveFile'

let dir = '', file = ''
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'vr-save-')); file = join(dir, 'report.pdf') })
afterEach(async () => { await rm(dir, { recursive: true, force: true }) })

it('writes a new file and replaces an old one, leaving nothing else', async () => {
  await saveFile(file, Buffer.from('one'))
  await saveFile(file, Buffer.from('two'))
  expect(await readFile(file, 'utf8')).toBe('two')
  expect(await readdir(dir)).toEqual(['report.pdf'])
})

it('keeps the old file when writing the new one fails', async () => {
  await writeFile(file, 'old')
  await expect(saveFile(file, { bad: true } as unknown as Uint8Array)).rejects.toThrow()
  expect(await readFile(file, 'utf8')).toBe('old')
  expect(await readdir(dir)).toEqual(['report.pdf'])
})

it('never replaces a folder', async () => {
  await mkdir(file)
  await expect(saveFile(file, Buffer.from('new'))).rejects.toThrow()
  expect(await readdir(dir)).toEqual(['report.pdf'])
})

it.runIf(process.platform === 'win32')('says so when another program has the old file open', async () => {
  await writeFile(file, 'old')
  const ps = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${file}','Open','Read','Read'); 'ok'; Start-Sleep 15; $f.Close()`])
  const closed = new Promise(r => ps.once('close', r))
  await new Promise(r => ps.stdout.once('data', r))
  try { await expect(saveFile(file, Buffer.from('new'))).rejects.toThrow('report.pdf') } finally { ps.kill(); await closed }
  expect(await readFile(file, 'utf8')).toBe('old')
  expect(await readdir(dir)).toEqual(['report.pdf'])
}, 20000)
