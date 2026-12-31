import * as safety from './outputSafety'
import { execFileSync, spawn } from 'node:child_process'
import { ffmpegBin, ffprobeBin } from './ffmpegPath'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { clearOldWork, Exporter } from './export'
import * as checks from './exportCheck'
import { stopWork } from './closeWork'
import type { ExportJob } from '../shared/types'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
const dirs: string[] = []
afterEach(async () => { vi.restoreAllMocks(); for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }) })

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'vr-export-'))
  dirs.push(dir)
  const outPath = join(dir, 'old.mp4')
  await writeFile(outPath, 'original')
  const exporter = new Exporter()
  const events = vi.fn()
  const job: ExportJob = { outPath, items: [{ kind: 'card', durationSec: 2, png: Buffer.from('test') }], fpsStr: '30', width: 1280, height: 720 }
  const run = (work = join(dir, 'work')) => exporter.run(job, work, () => undefined, { narration: () => undefined, sound: () => undefined }, events)
  const side = { file: 'fake', width: 1280, height: 720, durationSec: 5, startSec: 0, view: { zoom: 1, x: 0, y: 0 } }
  const compare = () => exporter.runCompare({ left: side, right: side, layout: 'side', durationSec: 2, overlayAlpha: 0.5, outPath }, events)
  return { exporter, events, run, compare, dir, outPath, job, side }
}

it('preserves the previous export on immediate cancellation', async () => {
  const { exporter, events, run, outPath, dir } = await fixture()
  const pending = run()
  exporter.cancel()
  await pending
  expect(events).toHaveBeenLastCalledWith({ type: 'cancelled' })
  expect(await readFile(outPath, 'utf8')).toBe('original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
})

it('releases the exporter and reports a failed setup', async () => {
  const { exporter, events, run, outPath } = await fixture()
  await run(join(outPath, 'work'))
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error' }))
  expect(exporter.running).toBe(false)
  const retry = run()
  exporter.cancel()
  await retry
  expect(events).toHaveBeenLastCalledWith({ type: 'cancelled' })
})

it.each(['done', 'error', 'cancelled'])('publishes a comparison only on success (%s)', async status => {
  const { exporter, events, compare, dir, outPath } = await fixture()
  vi.spyOn(checks, 'verifyVideo').mockResolvedValue(undefined)
  Object.assign(exporter, { ffmpeg: async (args: string[]) => {
    await writeFile(args[args.length - 1], 'new')
    if (status === 'error') throw Error('encoder failed')
    if (status === 'cancelled') exporter.cancel()
  } })
  await compare()
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: status }))
  expect(await readFile(outPath, 'utf8')).toBe(status === 'done' ? 'new' : 'original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
})

it('refuses to overwrite a normal export input or another library source', async () => {
  const { exporter, events, job, dir, outPath } = await fixture()
  job.items = [{ kind: 'clip', matchId: 'source', in: 0, out: 1, layers: [] }]
  const files = { narration: () => undefined, sound: () => undefined }
  await exporter.run(job, join(dir, 'work'), () => outPath, files, events)
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error' }))
  expect(await readFile(outPath, 'utf8')).toBe('original')
  await exporter.run(job, join(dir, 'work'), () => 'another.mp4', files, events, () => [outPath])
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error' }))
  expect(await readdir(dir)).toEqual(['old.mp4'])
})

it('refuses to overwrite either comparison source', async () => {
  const { exporter, events, compare, outPath, side, dir } = await fixture()
  side.file = outPath
  const encode = vi.fn()
  Object.assign(exporter, { ffmpeg: encode })
  await compare()
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error' }))
  expect(encode).not.toHaveBeenCalled()
  expect(await readFile(outPath, 'utf8')).toBe('original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
})

it('leaves an existing export work folder intact', async () => {
  const { exporter, run, dir } = await fixture()
  const existing = join(dir, 'work')
  await writeFile(existing, 'user file')
  const pending = run(existing)
  exporter.cancel()
  await pending
  expect(await readFile(existing, 'utf8')).toBe('user file')
})

it.runIf(process.env.FFMPEG_DIR)('replaces existing files with playable normal and comparison MP4s', async () => {
  const { events, run, compare, dir, outPath, job, side } = await fixture()
  const png = execFileSync(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=320x180', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'])
  job.items = [{ kind: 'card', png, durationSec: 0.5 }]
  const width = () => Number(execFileSync(ffprobeBin(), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', outPath]))
  await run()
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'done' }))
  expect(width()).toBe(1280)
  side.file = join(dir, 'source.mp4')
  await writeFile(side.file, await readFile(outPath))
  await compare()
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'done' }))
  expect(width()).toBe(1920)
  expect((await readdir(dir)).sort()).toEqual(['old.mp4', 'source.mp4'])
}, 20000)

describe('Work folders left by an export that never finished', () => {
  it('removes those a day old, and nothing else', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vr-work-'))
    try {
      for (const f of ['.vr-export-work-old', '.vr-export-work-new', 'export-work']) await mkdir(join(root, f))
      const day = new Date(Date.now() - 25 * 3600 * 1000)
      for (const f of ['.vr-export-work-old', 'export-work']) await utimes(join(root, f), day, day)
      await clearOldWork(root)
      expect((await readdir(root)).sort()).toEqual(['.vr-export-work-new', 'export-work'])
    } finally { await rm(root, { recursive: true, force: true }) }
  })
})

async function holdOutput(outPath: string) {
  // Held as a player that shares reading and writing holds it: only replacing the file fails.
  const ps = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${outPath}','Open','Read','ReadWrite'); 'ok'; Start-Sleep 30; $f.Close()`])
  const closed = new Promise<void>(r => ps.once('close', () => r()))
  await new Promise(r => ps.stdout.once('data', r))
  return () => { ps.kill(); return closed }
}

it.runIf(process.platform === 'win32')('stops before encoding when another program has the output open', async () => {
  const { exporter, events, run, compare, dir, outPath } = await fixture()
  const encode = vi.fn()
  Object.assign(exporter, { ffmpeg: encode })
  const release = await holdOutput(outPath)
  try {
    for (const start of [() => run(), compare]) {
      await start()
      expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error', message: expect.stringContaining('old.mp4') }))
    }
  } finally { await release() }
  expect(encode).not.toHaveBeenCalled()
  expect(await readFile(outPath, 'utf8')).toBe('original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
}, 20000)

it.runIf(process.platform === 'win32')('cancels while waiting to replace a locked output without publishing under another name', async () => {
  const { exporter, events, compare, dir, outPath } = await fixture()
  let release: (() => Promise<void>) | undefined
  vi.spyOn(checks, 'verifyVideo').mockResolvedValue(undefined)
  Object.assign(exporter, { ffmpeg: async (args: string[]) => {
    await writeFile(args[args.length - 1], 'new')
    release = await holdOutput(outPath)
    setTimeout(() => exporter.cancel(), 300)
  } })
  try { await compare() } finally { await release?.() }
  expect(events).toHaveBeenLastCalledWith({ type: 'cancelled' })
  expect(await readFile(outPath, 'utf8')).toBe('original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
}, 20000)

it.runIf(process.env.FFMPEG_DIR)('leaves nothing half made when an encode is stopped to close the app', async () => {
  const { exporter, events, run, dir, job } = await fixture()
  const png = execFileSync(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=320x180', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'])
  job.items = [{ kind: 'card', png, durationSec: 3600 }]
  const pending = run()
  await vi.waitFor(() => expect(events.mock.calls.some(([e]) => e.type === 'progress' && e.ratio > 0)).toBe(true), { timeout: 10000 })
  await stopWork([{ running: () => exporter.running, cancel: () => exporter.cancel() }])
  expect(exporter.running).toBe(false)
  await pending
  expect(await readdir(dir)).toEqual(['old.mp4'])
}, 20000)

it.each(['ENOSPC', 'EDQUOT'])('keeps the old movie on a write failure (%s)', async code => {
  const { exporter, run, outPath, dir, events } = await fixture()
  Object.assign(exporter, { ffmpeg: async (args: string[]) => {
    await writeFile(args.at(-1)!, 'partial')
    throw Object.assign(new Error('write failed'), { code })
  } })
  await run()
  expect(events).toHaveBeenLastCalledWith({ type: 'error', message: expect.stringContaining('空き容量') })
  expect(await readFile(outPath, 'utf8')).toBe('original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
})

it('rechecks destination space after encoding and stops before concatenation', async () => {
  const { exporter, run, outPath, dir, events } = await fixture()
  const encode = vi.fn(async (args: string[]) => writeFile(args.at(-1)!, Buffer.alloc(10000)))
  Object.assign(exporter, { ffmpeg: encode })
  vi.spyOn(checks, 'checkSpace').mockImplementation(async (_, bytes) => {
    if (bytes && bytes > 8000) throw Object.assign(new Error(), { code: 'ENOSPC' })
  })
  await run()
  expect(encode).toHaveBeenCalledTimes(1)
  expect(events).toHaveBeenLastCalledWith({ type: 'error', message: expect.stringContaining('空き容量') })
  expect(await readFile(outPath, 'utf8')).toBe('original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
})

it.runIf(process.env.FFMPEG_DIR)('rejects a nonempty but unreadable MP4 even when the encoder reports success', async () => {
  const { exporter, compare, outPath, dir, events } = await fixture()
  Object.assign(exporter, { ffmpeg: async (args: string[]) => writeFile(args.at(-1)!, 'broken') })
  await compare()
  expect(events).toHaveBeenLastCalledWith({ type: 'error', message: expect.stringContaining('確認できなかった') })
  expect(await readFile(outPath, 'utf8')).toBe('original')
  expect(await readdir(dir)).toEqual(['old.mp4'])
})

it('reports insufficient capacity and recognizes encoder disk errors', async () => {
  const { dir } = await fixture()
  await expect(checks.checkSpace(dir, Number.MAX_SAFE_INTEGER)).rejects.toThrow('空き容量')
  expect(checks.outOfSpace('Error writing trailer: No space left on device')).toBe(true)
  expect(checks.outOfSpace('Error opening input: Invalid data')).toBe(false)
})

it('shows recovery instructions instead of cancellation when rollback fails', async () => {
  const { exporter, events, run, outPath } = await fixture()
  vi.spyOn(checks, 'verifyVideo').mockResolvedValue(undefined)
  Object.assign(exporter, { ffmpeg: async (args: string[]) => writeFile(args.at(-1)!, 'new') })
  vi.spyOn(safety, 'publishOrKeep').mockImplementation(async () => {
    exporter.cancel()
    throw new safety.OutputRecoveryError('check backup.txt')
  })
  await run()
  expect(events).toHaveBeenLastCalledWith({ type: 'error', message: 'check backup.txt' })
  expect(await readFile(outPath, 'utf8')).toBe('original')
})
