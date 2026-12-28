import { readFileSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { follow } from '../src/internal/receptionSpots.ts'

// Replay the very same missing detections for both versions. No hand-made trajectory labels.
const [, , root, reference] = process.argv
if (!root || !reference) throw Error('Expected data folder and baseline receptionSpots.ts path')
const { follow: before } = await import(pathToFileURL(resolve(reference)).href)
const cache = new Map()
const distance = (a, b) => Math.hypot(a.x - b.x, a.d - b.d)
const samples = []
const json = file => JSON.parse(readFileSync(file, 'utf8'))
for (const batch of ['reception-truth', 'reception-truth2']) {
  for (const q of json(join(root, batch, 'items.json'))) {
    const file = join(root, 'reception', q.id + '.tracks.json')
    if (!existsSync(file)) continue
    if (!cache.has(file)) cache.set(file, json(file).tracks)
    const t = cache.get(file)[q.fp]
    if (!t || Math.abs(q.at - t.at) > 0.15 || !Object.values(q.three).every(Boolean)) continue
    const raw = before(t, q.three)
    for (const slot of ['F', 'L', 'B']) {
      for (let i = 3; i < t.frames.length - 3; i += 3) {
        if (Math.abs(t.from + i * t.step - t.at) < 0.3) continue
        const visible = t.frames[i].filter(p => distance(raw[slot][i], p) < 0.08)
        if (visible.length !== 1) continue
        const frames = t.frames.slice()
        frames[i] = frames[i].filter(p => p !== visible[0])
        samples.push([before, follow].map(fn => distance(fn({ ...t, frames }, q.three)[slot][i], visible[0])))
      }
    }
  }
}
if (!samples.length) throw Error('No matching detections')
console.table(['before', 'current'].map((version, j) => ({
  version, samples: samples.length, within30cm: samples.filter(p => p[j] <= 0.3).length,
  meanErrorMetres: samples.reduce((sum, p) => sum + p[j], 0) / samples.length,
})))
