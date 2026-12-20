import { execFileSync } from 'node:child_process'
import { ffmpegBin, ffprobeBin } from './ffmpegPath'
import { afterEach, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Exporter } from './export'
import type { ExportJob } from '../shared/types'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
const dirs: string[] = []
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }) })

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
