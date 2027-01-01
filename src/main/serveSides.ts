// Which team is near the camera, read from the video: the ball is looked for in the frames round the first
// serves of each set, and which end they come from settles the sides (shared/serveSide.ts). The ball model is
// VballNet (MIT), 50 KB; it ships with the detector (scripts/fetch-detector.mjs). Where that is missing (Intel
// Macs) nothing is read and the user is asked, as before.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { BALL_FPS, ballPaths, CLIP_BEFORE, CLIP_FRAMES, serveFeatures, servesToRead, settled, sidesFromServes, type CourtSides, type Seen, type ServeRead } from '../shared/serveSide.ts'
import { serveLean } from '../shared/serveSideModel.ts'
import type { Match, ParsedDVW } from '../shared/types'
import { ModelProcess, modelsStopping } from './modelProcess.ts'
import { runTool } from './rallyCut.ts'

const W = 512, H = 288 // the model's picture
const THREADS = 4

export const ballModel = (dir: string) => join(dir, 'model', 'ball.onnx')
const runtimeOf = (dir: string) => join(dir, 'runtime', 'package.json')
export const canReadServes = (dir: string, model = ballModel(dir)) => existsSync(model) && existsSync(runtimeOf(dir)) && existsSync(join(dir, 'runtime', 'node_modules', 'onnxruntime-node'))

export async function readServes(ffmpeg: string, dir: string, m: Match, dvw: Pick<ParsedDVW, 'plays'>, model = ballModel(dir)): Promise<ServeRead[]> {
  const proc = new ModelProcess<Seen[][]>({ kind: 'ballClip', from: runtimeOf(dir), model, plain: model, threads: THREADS, cpu: true, W, H })
  try {
    const reads: ServeRead[] = []
    for (const round of servesToRead(dvw.plays)) {
      for (const play of round) {
        const from = play.time + m.offsetSec - CLIP_BEFORE
        if (from < 0 || from > m.durationSec) continue
        if (modelsStopping()) throw new Error('the app is leaving')
        const px = await runTool(ffmpeg, ['-v', 'error', '-ss', from.toFixed(3), '-t', String(Math.ceil(CLIP_FRAMES / BALL_FPS)), '-i', m.videoPath, '-map', '0:v:0',
          '-vf', `fps=30000/1001,scale=${W}:${H}:flags=bilinear:out_range=pc`, '-frames:v', String(CLIP_FRAMES), '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { binary: true })
        const seen = await proc.ask(px)
        const paths = ballPaths(seen)
        reads.push({ play, lean: paths.length ? serveLean(serveFeatures(paths)) : 0 })
      }
      if (settled(reads)) break
    }
    return reads
  } finally { proc.close() }
}

// One reading of a match at a time, shared by those who ask while it runs.
const running = new Map<string, Promise<CourtSides | null>>()
export function readSides(ffmpeg: string, dir: string, m: Match, dvw: Pick<ParsedDVW, 'plays'>, model?: string): Promise<CourtSides | null> {
  const key = `${m.id}|${m.videoPath}|${m.offsetSec}`
  let made = running.get(key)
  if (!made) {
    made = readServes(ffmpeg, dir, m, dvw, model).then(reads => sidesFromServes(reads))
    running.set(key, made)
    made.catch(() => running.delete(key)) // kept when read: 完了 comes after it
  }
  return made
}
