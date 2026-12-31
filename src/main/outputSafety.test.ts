import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { afterEach, expect, it } from 'vitest'
import { link, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assertNotInUse, assertSafeOutputs, OutputRecoveryError, publishFiles, publishOrKeep } from './outputSafety'

const dirs: string[] = []
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }) })
async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'vr-output-'))
  dirs.push(dir)
  const source = join(dir, 'source.mp4'), alias = join(dir, 'alias.mp4')
  await writeFile(source, 'original')
  return { dir, source, alias }
}

it('rejects canonically equivalent Unicode names on normalization-insensitive volumes', async () => {
  const { dir } = await fixture()
  const source = join(dir, 'équipe.mp4')
  await writeFile(source, 'original')
  await expect(assertSafeOutputs([join(dir, 'e\u0301quipe.mp4')], [source])).rejects.toThrow()
  expect(await readFile(source, 'utf8')).toBe('original')
})

it('rejects identical, normalized and case-variant source paths', async () => {
  const { dir, source } = await fixture()
  for (const output of [source, join(dir, '..', dir.split(/[\\/]/).pop()!, 'source.mp4'), source.toUpperCase()]) {
    await expect(assertSafeOutputs([output], [source])).rejects.toThrow()
  }
  await expect(assertSafeOutputs([join(dir, 'safe.mp4')], [source])).resolves.toBeUndefined()
  expect(await readFile(source, 'utf8')).toBe('original')
})

it('rejects hard-linked source paths', async ctx => {
  const { source, alias } = await fixture()
  try { await link(source, alias) } catch (e) {
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes((e as NodeJS.ErrnoException).code ?? '')) { ctx.skip(); return }
    throw e
  }
  await expect(assertSafeOutputs([alias], [source])).rejects.toThrow()
})

it('validates every target before publishing any of a set', async () => {
  const { dir, source } = await fixture()
  const a = join(dir, 'a'), b = join(dir, 'b'), blocked = join(dir, 'directory')
  await writeFile(a, 'new video'); await writeFile(b, 'new scout'); await mkdir(blocked)
  await expect(publishFiles([{ staged: a, target: source }, { staged: b, target: blocked }])).rejects.toThrow()
  expect(await readFile(source, 'utf8')).toBe('original')
  expect(await readFile(a, 'utf8')).toBe('new video')
})

it('publishes a complete set and removes old output backups on success', async () => {
  const { dir, source } = await fixture()
  const staged = join(dir, 'new'), scout = join(dir, 'scout.dvw'), stagedScout = join(dir, 'scout-new')
  await writeFile(staged, 'new video'); await writeFile(stagedScout, 'new scout'); await writeFile(scout, 'old scout')
  await publishFiles([{ staged, target: source }, { staged: stagedScout, target: scout }])
  expect(await readFile(source, 'utf8')).toBe('new video')
  expect(await readFile(scout, 'utf8')).toBe('new scout')
  expect((await readdir(dir)).sort()).toEqual(['scout.dvw', 'source.mp4'])
})

it('restores previous outputs if a later rename fails', async () => {
  const { dir, source } = await fixture()
  const staged = join(dir, 'new'), scout = join(dir, 'scout.dvw')
  await writeFile(staged, 'new video'); await writeFile(scout, 'old scout')
  // The second rename fails because the first has consumed the staged path.
  await expect(publishFiles([{ staged, target: source }, { staged, target: scout }])).rejects.toThrow()
  expect(await readFile(source, 'utf8')).toBe('original')
  expect(await readFile(scout, 'utf8')).toBe('old scout')
  expect((await readdir(dir)).sort()).toEqual(['new', 'scout.dvw', 'source.mp4']) // the new video is still there for the caller
})

it('restores the previous video and chapters if cancelled during publication', async () => {
  const { dir, source } = await fixture()
  const text = join(dir, 'source.txt'), staged = join(dir, 'new'), stagedText = join(dir, 'new.txt')
  await writeFile(text, 'old text'); await writeFile(staged, 'new video'); await writeFile(stagedText, 'new text')
  const files = [{ staged, target: source }, { staged: stagedText, target: text }]
  let moves = 0
  await expect(publishOrKeep(files, () => [], () => {
    if (++moves === 3) throw new Error('cancelled') // the new text is in place, just before the video rename
  })).rejects.toThrow('cancelled')
  expect(await readFile(source, 'utf8')).toBe('original')
  expect(await readFile(text, 'utf8')).toBe('old text')
  expect(await readFile(staged, 'utf8')).toBe('new video')
  expect(await readFile(stagedText, 'utf8')).toBe('new text')
  expect((await readdir(dir)).sort()).toEqual(['new', 'new.txt', 'source.mp4', 'source.txt'])
})

// Another program with the file open, as a player has it: Windows then refuses to replace it.
async function hold(file: string, ms: number) {
  const ps = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${file}','Open','Read','Read'); 'ok'; Start-Sleep -Milliseconds ${ms}; $f.Close()`])
  const closed = new Promise<void>(r => ps.once('close', () => r()))
  await new Promise(r => ps.stdout.once('data', r))
  return { release: () => { ps.kill(); return closed }, closed }
}
const windows = process.platform === 'win32'

it.runIf(windows)('replaces a file another program held for a moment', async () => {
  const { dir, source } = await fixture()
  const staged = join(dir, 'new')
  await writeFile(staged, 'new video')
  const h = await hold(source, 15000)
  setTimeout(() => void h.release(), 300) // let go from here: on a busy machine PowerShell's own wait ran past the retries
  expect(await publishOrKeep([{ staged, target: source }], () => { throw new Error('no other name is needed') })).toEqual([source])
  await h.closed
  expect(await readFile(source, 'utf8')).toBe('new video')
}, 20000)

it.runIf(windows)('keeps the new files under a free name while an old one stays open', async () => {
  const { dir, source } = await fixture()
  const text = join(dir, 'source.txt'), staged = join(dir, 'new'), stagedText = join(dir, 'new.txt')
  await writeFile(text, 'old text'); await writeFile(staged, 'new video'); await writeFile(stagedText, 'new text')
  await writeFile(join(dir, 'source (2).txt'), 'taken')
  const names = (n: number) => [join(dir, `source (${n}).mp4`), join(dir, `source (${n}).txt`)]
  const h = await hold(text, 15000)
  try {
    expect(await publishOrKeep([{ staged, target: source }, { staged: stagedText, target: text }], names)).toEqual(names(3))
  } finally { await h.release() }
  expect(await readFile(source, 'utf8')).toBe('original')
  expect(await readFile(text, 'utf8')).toBe('old text')
  expect(await readFile(names(3)[0], 'utf8')).toBe('new video')
  expect(await readFile(names(3)[1], 'utf8')).toBe('new text')
  expect((await readdir(dir)).sort()).toEqual(['source (2).txt', 'source (3).mp4', 'source (3).txt', 'source.mp4', 'source.txt'])
}, 20000)

// The same, held for as long as the test needs (share: what it lets others do meanwhile).
async function holdShare(file: string, share: string) {
  const ps = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${file}','Open','Read','${share}'); 'ok'; Start-Sleep 30; $f.Close()`])
  const closed = new Promise<void>(r => ps.once('close', () => r()))
  await new Promise(r => ps.stdout.once('data', r))
  return () => { ps.kill(); return closed }
}

it.runIf(windows)('refuses an output another program has open, and leaves it as it was', async () => {
  const { dir, source } = await fixture()
  for (const share of ['Read', 'ReadWrite']) {
    const release = await holdShare(source, share)
    try { await expect(assertNotInUse([source])).rejects.toThrow('source.mp4') } finally { await release() }
  }
  expect(await readFile(source, 'utf8')).toBe('original')
  await expect(assertNotInUse([source, join(dir, 'not-there.mp4'), null])).resolves.toBeUndefined()
}, 30000)

it('replaces a single video in one move without a gap at the target path', async () => {
  const { dir, source, alias } = await fixture()
  await writeFile(alias, 'new')
  let moves = 0
  await publishFiles([{ staged: alias, target: source }], 1, () => { moves++ })
  expect(moves).toBe(1)
  expect(await readFile(source, 'utf8')).toBe('new')
  expect(await readdir(dir)).toEqual(['source.mp4'])
})

it.each([1, 2, 3, 4, 5])('keeps the video available and rolls back companions at step %i', async stop => {
  const { dir, source, alias } = await fixture()
  const scout = join(dir, 'source.dvw'), report = join(dir, 'report.json')
  const files = [
    { staged: alias, target: source },
    { staged: join(dir, 'new.dvw'), target: scout },
    { staged: join(dir, 'new.json'), target: report },
  ]
  await writeFile(scout, 'old scout')
  await writeFile(report, 'old report')
  for (const f of files) await writeFile(f.staged, 'new')
  let step = 0
  await expect(publishFiles(files, 1, () => {
    expect(readFileSync(source, 'utf8')).toBe('original')
    expect(readFileSync(scout, 'utf8')).toBe(step < 2 ? 'old scout' : 'new')
    expect(readFileSync(report, 'utf8')).toBe(step < 4 ? 'old report' : 'new')
    if (++step === stop) throw new Error('cancelled')
  })).rejects.toThrow('cancelled')
  expect(await readFile(source, 'utf8')).toBe('original')
  expect(await readFile(scout, 'utf8')).toBe('old scout')
  expect(await readFile(report, 'utf8')).toBe('old report')
  for (const f of files) expect(await readFile(f.staged, 'utf8')).toBe('new')
  expect(await readdir(dir)).toHaveLength(6)
})

it('takes a newly created companion back when the final video move fails', async () => {
  const { dir, source, alias } = await fixture()
  const text = join(dir, 'chapters.txt')
  await writeFile(alias, 'new')
  await expect(publishFiles([{ staged: alias, target: source }, { staged: alias, target: text }])).rejects.toThrow()
  expect(await readFile(source, 'utf8')).toBe('original')
  expect(await readFile(alias, 'utf8')).toBe('new')
  expect(await readdir(dir)).toHaveLength(2)
})

it('restores the original even when the retry path has been taken', async () => {
  const { dir, source, alias } = await fixture()
  const text = join(dir, 'chapter.txt'), staged = join(dir, 'new.txt')
  await writeFile(text, 'old'); await writeFile(staged, 'new'); await writeFile(alias, 'video')
  let step = 0, retries = 0
  await expect(publishOrKeep([{ staged: alias, target: source }, { staged, target: text }], () => {
    retries++
    return [join(dir, 'other.mp4'), join(dir, 'other.txt')]
  }, () => {
    if (++step >= 3) {
      if (step === 3) writeFileSync(staged, 'unrelated')
      throw Object.assign(new Error('locked video'), { code: 'EBUSY' })
    }
  })).rejects.toThrow('locked video')
  expect(retries).toBe(0)
  expect(await readFile(text, 'utf8')).toBe('old')
  expect(await readFile(staged, 'utf8')).toBe('unrelated')
  expect(await readFile(source, 'utf8')).toBe('original')
}, 15000)

it('keeps the backup and reports its path if the target becomes a directory during cancellation', async () => {
  const { dir, source, alias } = await fixture()
  const text = join(dir, 'chapter.txt'), staged = join(dir, 'new.txt')
  await writeFile(text, 'old'); await writeFile(staged, 'new'); await writeFile(alias, 'video')
  let step = 0
  const result = await publishFiles([{ staged: alias, target: source }, { staged, target: text }], 1, () => {
    if (++step === 3) {
      renameSync(text, join(dir, 'moved.txt'))
      mkdirSync(text)
      throw new Error('cancelled')
    }
  }).catch(e => e)
  expect(result).toBeInstanceOf(OutputRecoveryError)
  const backup = (await readdir(dir)).find(name => name.startsWith('chapter.txt.vr-backup-'))!
  expect(result.message).toContain(join(dir, backup))
  expect(await readFile(join(dir, backup), 'utf8')).toBe('old')
  expect(await readFile(source, 'utf8')).toBe('original')
})
