import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import { decodeScout } from '../shared/scoutText'
import { parseScout } from '../shared/vsm'
import { floorAt, homography, project, type CourtFit } from '../shared/courtGeometry'
import { follow, readRow, stepAt, NET, type BlockTrack, type BlockTarget } from './blockSpots'
import { receptionTargets } from './receptionSpots'
import { openDetector as blocks } from './blockDetect'
import { openDetector as serves } from './receptionDetect'

const root = process.env.VR_TRUTH
const vendor = process.env.VR_BENCH_VENDOR
const read = (file: string) => readFileSync(join(root!, file), 'utf8')
type Match = { court: CourtFit; videoPath: string; dvwPath: string; offsetSec: number }
type Item = { id: string; near: boolean; fp: string; crop: { x: number; W: number; h: number }
  shown: { time: number; at: { across: number }[] }[] }

function score(errors: number[][], limit: number) {
  const ok = (v: number) => v <= limit
  return { limit, circles: errors.flat().filter(ok).length, total: errors.flat().length,
    plays: errors.filter(e => e.length === 6 && e.every(ok)).length, reviewed: errors.length }
}

it('counts missing positions and incomplete plays as failures', () => {
  expect(score([[0,0,0,0,0,0.3],[0,0,0,0,0,Infinity],[0]], 0.3))
    .toEqual({ limit: 0.3, circles: 12, total: 13, plays: 1, reviewed: 3 })
})

// Local review data only. Uncorrected circles are accepted positions, not independent ground truth.
it.skipIf(!root)('replays reviewed block positions and optionally times both detectors', async () => {
  const matches: Record<string, Match> = JSON.parse(read('courts.json'))
  const items: Item[] = JSON.parse(read('items.json'))
  const review = process.env.VR_REVIEW_FFMPEG
  let out = ''
  const cards: string[] = []
  if (review) {
    mkdirSync('vendor', { recursive: true })
    out = mkdtempSync('vendor/review-')
  }
  const errors: number[][] = [], half: number[][] = []
  const samples = new Map<string, BlockTarget>()
  const scouts = new Map<string, ReturnType<typeof parseScout>>()
  for (const entry of read('answers.txt').trim().split(';').filter(Boolean)) {
    const [id, ...tokens] = entry.trim().split(/[: ]+/)
    const q = items[Number(id) - 1], m = matches[q.id]
    const { k, track }: { k: BlockTarget; track: BlockTrack } = JSON.parse(readFileSync(join(process.env.VR_READS ?? root!, 'reads', id.padStart(2,'0') + '.json'), 'utf8'))
    expect(track.fp).toBe(q.fp)
    if (!scouts.has(q.id)) scouts.set(q.id, parseScout(decodeScout(readFileSync(m.dvwPath)).text))
    k.zone = scouts.get(q.id)!.plays.find(p => p.fingerprint === k.fp)!.startZone
    samples.set(q.id, k)

    const y = project(homography(m.court.corners), .5, .5 + (q.near ? .5 : -.5) / 18).y
    for (const token of tokens) {
      const [slot, ...clicks] = token.split('@')
      for (const click of clicks) {
        const [x, cy] = click.split(',').map(Number)
        q.shown[Number(cy >= q.crop.h)].at['ABC'.indexOf(slot)].across =
          floorAt(m.court, { x: (q.crop.x + x) / q.crop.W, y })!.x * NET
      }
    }
    function measure(input: BlockTrack) {
      const paths = follow(k, input, readRow(k, input))
      return q.shown.flatMap(s => s.at.map(({ across }, i) =>
        paths[i] ? Math.abs(stepAt(paths[i].path, input, s.time).across - across) : Infinity))
    }
    const distances = measure(track)
    // Keep the 10 Hz time grid. Simulate reusing the last detection on odd frames.
    half.push(measure({ ...track, frames: track.frames.map((_, i) => track.frames[i - i % 2]) }))
    errors.push(distances)
    if (review && distances.some(d => d > .3)) {
      for (const [index, moment] of q.shown.entries()) {
        const frame = Math.round((moment.time - track.from) / track.step)
        const name = Number(id) + '-' + index
        const boxes = track.frames[frame].map(p => p.box.map(x => Math.max(0, Math.min(1,x))))
        execFileSync(review, ['-v','error','-ss',String(track.from),'-i',m.videoPath,
          '-vf','fps=' + (1/track.step) + ':round=up,scale=1280:720,select=eq(n\\,' + frame + ')',
          '-frames:v','1','-q:v','2',join(out,name+'.jpg')])
        expect(readFileSync(join(out,name+'.jpg')).length).toBeGreaterThan(0)
        const labels = boxes.map(([l,t,r,b]) => [0,(l+r)/2,(t+b)/2,r-l,b-t].join(' '))
        writeFileSync(join(out,name+'.txt'), labels.join('\n'))
        const rects = boxes.map(([l,t,r,b]) =>
          '<rect x="'+l*1280+'" y="'+t*720+'" width="'+(r-l)*1280+'" height="'+(b-t)*720+'"/>')
        const diff = distances.slice(index*3,index*3+3).map(d => Math.round(d*100)).join(' / ')
        cards.push('<h3>'+Number(id)+(index?' ブロック':' トス')+'　左右誤差 A / B / C（cm） '+diff+'</h3>'+
          '<svg viewBox="0 0 1280 720" fill="none" stroke="#00ffbc" stroke-width="2"><image href="'+name+'.jpg" width="1280" height="720"/>'+rects.join('')+'</svg>')
      }
    }
  }
  expect(errors.length).toBeGreaterThan(0)
  console.log('Horizontal only', [0.3, 0.6].map(limit => score(errors, limit)))
  if (review) {
    writeFileSync(join(out,'index.html'), '<meta charset="utf-8"><title>ブロック検証</title><style>body{background:#182130;color:white;max-width:1080px;margin:auto;font:16px sans-serif}svg{width:100%}</style><h1>ブロックの位置確認</h1>緑枠は検出候補です。未確認のため学習には使わないでください。'+cards.join(''))
    console.log(out, cards.length)
  }
  console.log('Alternate frame reuse', [0.3, 0.6].map(limit => score(half, limit)))
  if (!vendor) return
  const dir = resolve(vendor, 'detector', process.platform + '-' + process.arch)
  const ff = resolve(vendor, 'ffmpeg/bin/ffmpeg.exe')
  const block = await blocks(dir), serve = await serves(dir)
  const signal = new AbortController().signal
  for (const [id, k] of [...samples].slice(0, Number(process.env.VR_BENCH_MATCHES ?? samples.size))) {
    const { videoPath, court, offsetSec } = matches[id]
    const target = receptionTargets(scouts.get(id)!, court, offsetSec)[0]
    const start = performance.now()
    const b = await block(ff, videoPath, court, k, signal)
    const mid = performance.now()
    const r = await serve.track(ff, videoPath, court, target, signal)
    console.log('block ms, reception ms', Math.round(mid-start), Math.round(performance.now()-mid))
    expect([b.frames.length, r.frames.length]).toEqual([66,41])
  }
}, 900000)
