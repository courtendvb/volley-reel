import { execFileSync } from 'node:child_process'
import { afterEach, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ffmpegBin } from './ffmpegPath'
import { RallyCutter } from './rallyCutJob'
import type { Library } from './library'
import type { RallyCutEvent } from '../shared/rallyCut'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
const dirs: string[] = []
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }) })
const text = ['[3DATAVOLLEYSCOUT]', 'FILEFORMAT: 2.0', '[3SCOUT]', '*01SQ-;;;;;;;;1;6;6;1;2;;', 'a01AT#;;;;;;;;1;6;6;1;3;;', 'ap00:01;;;;;;;;1;6;6;1;3;;'].join('\r\n')

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'vr-rally-job-'))
  dirs.push(dir)
  const src = join(dir, 'original.mp4'), scout = join(dir, 'original.dvw'), outPath = join(dir, 'cut.mp4')
  await writeFile(scout, text)
  const outputs = [outPath, join(dir, 'cut.dvw'), join(dir, 'cut.segments.json')]
  for (const file of outputs) await writeFile(file, 'old output')
  const m = { sourceVideoPath: src, videoPath: src, dvwPath: scout, durationSec: 6, offsetSec: 0 }
  const lib = { getMatch: () => m, list: () => [m], correctedScout: async () => ({ text, kind: 'dvw', encoding: 'utf8' }) } as unknown as Library
  const job = { matchId: 'fixture', pre: 1, post: 1, outPath, addToProject: false }
  const cutter = new RallyCutter(), events = vi.fn()
  const run = (cancelAt?: string) => cutter.run(job, lib, (e: RallyCutEvent) => {
    events(e)
    if (e.kind === 'progress' && e.stage === cancelAt) cutter.cancel()
  })
  return { dir, src, scout, outputs, lib, job, events, run, cutter }
}

it.runIf(process.env.FFMPEG_DIR).each(['cut', 'scout'])('preserves all previous rally outputs when cancelled at %s', async stage => {
  const { dir, src, outputs, events, run, cutter } = await fixture()
  execFileSync(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=160x90:r=15', '-t', '6', '-c:v', 'libx264', '-g', '15', '-pix_fmt', 'yuv420p', src])
  await run(stage)
  expect(events).toHaveBeenLastCalledWith({ kind: 'cancelled' })
  for (const file of outputs) expect(await readFile(file, 'utf8')).toBe('old output')
  expect((await readdir(dir)).some(f => f.startsWith('.vr-rallycut-'))).toBe(false)
  expect(cutter.running).toBe(false)
}, 20000)

it.runIf(process.env.FFMPEG_DIR)('publishes the remapped scout, report and video together on success', async () => {
  const { src, outputs, events, run } = await fixture()
  execFileSync(ffmpegBin(), ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=160x90:r=15', '-t', '6', '-c:v', 'libx264', '-g', '15', '-pix_fmt', 'yuv420p', src])
  await run()
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'done' }))
  expect((await readFile(outputs[0])).subarray(4, 8).toString()).toBe('ftyp')
  expect(await readFile(outputs[1], 'utf8')).toContain('[3SCOUT]')
  expect(JSON.parse(await readFile(outputs[2], 'utf8')).output.mp4).toBe(outputs[0])
}, 20000)
