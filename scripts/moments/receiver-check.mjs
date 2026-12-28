// Reuse the reviewed images without showing the scout's receiver or a prediction.
// Review the original reception frames first, then the clips with only a serve mark.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'
import { parseScout } from '../../src/shared/vsm.ts'
import { decodeScout } from '../../src/shared/scoutText.ts'
import { receptionTargets } from '../../src/internal/receptionSpots.ts'

const [root, out, timing, impact] = process.argv.slice(2)
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const tasks = []
const matches = new Map()
mkdirSync(out, { recursive: true })
for (const dir of [timing, impact]) {
  const raw = readFileSync(join(dir, 'tasks.json'))
  const review = read(join(dir, 'review.json'))
  if (review.batch !== createHash('sha256').update(raw).digest('hex')) throw Error('Wrong image set')
  const confirmed = dir === timing
  const sides = [0, 0]
  for (const [i, task] of JSON.parse(raw).entries()) {
    if (task.phase !== (confirmed ? 'R' : 'S') || review.rows[i].status !== 'done') continue
    if (!confirmed && sides[Number(task.near)] >= 4) continue
    const mark = review.results.find(p => p.match === task.match && p.fp === task.fp && p.phase === task.phase)
    const frame = task.frames[review.rows[i].frame]
    if (!mark || mark.frame !== frame.image || mark.time !== frame.t) throw Error('Wrong frame')
    if (!confirmed) {
      if (!matches.has(task.match)) {
        const m = read(join(root, 'matches', task.match + '.json'))
        const d = parseScout(decodeScout(readFileSync(m.dvwPath)).text)
        matches.set(task.match, receptionTargets(d, m.court, m.offsetSec))
      }
      if (!matches.get(task.match).find(k => k.fp === task.fp)?.receiver) continue
    }
    const time = confirmed ? mark.time : mark.time + 0.8
    const frames = task.frames.filter(f => f.t >= time - 1.3 && f.t <= time + 1).map(f => {
      const file = join(dir, f.image)
      if (!existsSync(file)) throw Error('Missing image')
      return { t: f.t, image: relative(out, file).replaceAll('\\', '/'), points: [null, null, null] }
    })
    if (frames[0].t > time - 0.4 || frames.at(-1).t < time + 0.4) continue
    tasks.push({
      id: String(tasks.length + 1).padStart(2, '0'), kind: 'receive', phase: 'R', match: task.match,
      fp: task.fp, near: task.near, corners: task.corners, time, frames, confirmed, receiverOnly: true,
      blind: true, slots: [{ key: 'R' }],
    })
    sides[Number(task.near)]++
  }
}
if (tasks.length !== 16) throw Error('Expected 16 reviews')
writeFileSync(join(out, 'tasks.json'), JSON.stringify(tasks))
