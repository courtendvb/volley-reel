import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { follow, receptionPaths, spotAt } from '../../src/internal/receptionSpots.ts'

// Input prefixes refer to local per-rally {k,three,t} and fresh 41-frame tracks.
// Use the actual playback fallback for a guessed slot, even in the baseline.
const [dir, seedPrefix, trackPrefix, baseline, mode] = process.argv.slice(2)
const previous = baseline ? await import(pathToFileURL(baseline).href) : undefined
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const tasks = read(join(dir, 'tasks.json'))
const rows = []
for (const r of read(join(dir, 'review.json')).results.filter(r => ['S', 'R'].includes(r.phase))) {
  const task = tasks.find(t => t.fp === r.fp && t.match === r.match && t.phase === r.phase)
  if (!task?.frames.some(f => f.image === r.frame && f.t === r.time)) throw Error('Unmatched annotation')
  const { k, three, t } = read(seedPrefix + task.id + '.json')
  const track = read(trackPrefix + task.id + '.json')
  if (track.fp !== k.fp || k.fp !== r.fp || k.near !== r.near || track.at !== k.at) throw Error('Wrong track')
  if (mode === 'reuse') {
    if (Math.abs(track.from - t.from - 1.5) > .001 || t.frames.length !== 41) throw Error('Unexpected grid')
    track.frames.splice(0, 26, ...t.frames.slice(15))
  }
  if (r.time < track.from || r.time > track.from + track.step * (track.frames.length - 1)) throw Error('Outside tracking window')
  const old = previous?.receptionPaths ? previous.receptionPaths(track, three, k) : (previous?.follow ?? follow)(track, three, k.opBack)
  const current = receptionPaths(track, three, k)
  for (const { key, court } of r.players) {
    if (!court) continue
    const distance = p => Math.hypot(p.x - (k.near ? court.fromCameraLeftM : 9 - court.fromCameraLeftM), p.d - court.fromNetM)
    rows.push({ id: task.id, phase: r.phase, key,
      before: distance(!previous?.receptionPaths && three[key].guess ? three[key] : spotAt(old[key], track, r.time)),
      after: distance(spotAt(current[key], track, r.time)) })
  }
}
for (const version of ['before', 'after']) {
  for (const phase of ['S', 'R']) {
    const errors = rows.filter(r => r.phase === phase).map(r => r[version])
    console.log(version, phase, errors.filter(e => e <= .5).length, '/', errors.length,
      'mean cm', (100 * errors.reduce((a, b) => a + b, 0) / errors.length).toFixed(1))
  }
  const ids = [...new Set(rows.map(r => r.id))]
  const expected = tasks[0].outsideOnly ? 3 : 4
  console.log(version, 'complete rallies within 50cm', ids.filter(id => {
    const group = rows.filter(r => r.id === id)
    return group.length === expected && group.every(r => r[version] <= .5)
  }).length, '/', ids.length)
}
