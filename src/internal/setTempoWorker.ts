// セットのタイミング: the working out (setTempo.ts) on a thread of its own, for the main process also serves the
// video. Rallies come one at a time with the ball's places; asked for, the sets measured from those so far.
import { parentPort, workerData } from 'node:worker_threads'
import { frameOf, measure, readRally, type ReadRally, type TempoRally } from './setTempo.ts'

const frame = frameOf(workerData.corners)
const rallies: ReadRally[] = []
parentPort!.on('message', (m: { rally: TempoRally; places: Float32Array; from: number } | 'measure') => {
  try {
    if (m === 'measure') parentPort!.postMessage({ found: measure(rallies, frame, workerData.corners) })
    else { rallies.push(readRally(m.rally, m.places, m.from, frame)); parentPort!.postMessage({ found: [] }) }
  } catch (e) { parentPort!.postMessage({ error: String((e as Error).message || e) }) }
})
