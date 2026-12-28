import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { serveTimingHint } from '../../src/internal/serveTimingHint.ts'
import { decodeScout } from '../../src/shared/scoutText.ts'
import { parseScout } from '../../src/shared/vsm.ts'

const [root, ffmpeg, ...args] = process.argv.slice(2)
const useSound = !args.includes('--silent')
const dirs = args.filter(arg => arg !== '--silent')
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const results = []
for (const dir of dirs) {
  const raw = readFileSync(join(dir, 'tasks.json'))
  const review = read(join(dir, 'review.json'))
  const tasks = JSON.parse(raw)
  if (review.batch !== createHash('sha256').update(raw).digest('hex')) throw Error('Wrong review')
  for (const t of tasks.filter(t => t.phase === 'S')) {
    const find = phase => {
      const index = tasks.findIndex(q => q.fp === t.fp && q.match === t.match && q.phase === phase)
      const row = review.rows[index]
      if (row?.status !== 'done') return undefined
      const point = review.results.find(r => r.fp === t.fp && r.match === t.match && r.phase === phase)
      const frame = tasks[index].frames[row.frame]
      if (!point || frame.image !== point.frame || frame.t !== point.time) throw Error('Wrong frame')
      return point.time
    }
    const hit = find('S'), touch = find('R')
    if (hit === undefined || (!t.impactOnly && touch === undefined)) continue
    const match = read(join(root, 'matches', t.match + '.json'))
    const dvw = parseScout(decodeScout(readFileSync(match.dvwPath)).text)
    const play = dvw.plays.find(p => p.fingerprint === t.fp)
    if (!play || (touch !== undefined && touch <= hit)) throw Error('Wrong play')
    const scout = play.time + match.offsetSec
    // Exclude the evaluated serve from the match calibration.
    const marks = { ...match.serveMarks }
    delete marks[t.fp]
    const start = performance.now()
    const hint = await serveTimingHint(ffmpeg, { ...match, serveMarks: marks }, dvw, t.fp, useSound)
    if (!hint) throw Error('Missing timing suggestion')
    results.push({ duration: performance.now() - start, source: hint.source, server: t.near ? 'far' : 'near',
      before: [Math.abs(scout + 0.5 - hit), touch === undefined ? undefined : Math.abs(scout + 1.5 - touch)],
      after: [Math.abs(hint.hit - hit), touch === undefined ? undefined : Math.abs(hint.touch - touch)] })
  }
}
if (!results.length) throw Error('No reviewed serves')
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length
for (const version of ['before', 'after']) {
  for (const [index, label] of ['hit', 'touch'].entries()) {
    const errors = results.map(r => r[version][index]).filter(Number.isFinite)
    if (!errors.length) continue
    console.log(version, label, 'MAE ms', Math.round(mean(errors) * 1000),
      'within 150ms', errors.filter(e => e <= 0.15).length, '/', errors.length)
  }
  const paired = results.filter(r => r[version][1] !== undefined)
  if (paired.length) console.log(version, 'both within 150ms', paired.filter(r => r[version].every(e => e <= 0.15)).length, '/', paired.length)
}
for (const source of ['audio', 'video', 'scout']) console.log(source, results.filter(r => r.source === source).length)
for (const side of ['near', 'far']) {
  const errors = results.filter(r => r.server === side).map(r => r.after[0])
  if (errors.length) console.log(side, 'server hit MAE ms', Math.round(mean(errors) * 1000),
    'within 150ms', errors.filter(e => e <= 0.15).length, '/', errors.length)
}
console.log('mean runtime ms', Math.round(mean(results.map(r => r.duration))))
