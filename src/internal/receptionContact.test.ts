import { expect, it } from 'vitest'
import { receptionContact, type ReceiverPath } from './receptionContact'
import { FPS, HEIGHT, WIDTH } from './serveMotion'

function ball(turn: boolean) {
  const video = new Uint8Array(40 * WIDTH * HEIGHT * 3)
  for (let i = 0; i < 40; i++) {
    const top = 150 - (turn ? Math.abs(i - 20) : 20 - i) * 6
    for (let y = top; y < top + 5; y++) {
      for (let x = 238; x < 243; x++) video.set([25, 185, 230], ((i * HEIGHT + y) * WIDTH + x) * 3)
    }
  }
  return video
}

const player = (slot: ReceiverPath['slot'], x: number, jersey: number): ReceiverPath => ({
  slot, jersey, points: Array.from({ length: 40 }, () => ({ x, y: 190 })),
})

it('finds a reception a few frames before the flight estimate', async () => {
  const paths = [player('F', 240, 7), player('L', 310, 10), player('B', 170, 5)]
  const contact = await receptionContact(ball(true), 10, 10, 10.8, true, paths, 'F')
  expect(contact?.time).toBeCloseTo(10 + 20 / FPS, 2)
  expect(contact?.receiver).toBe(7)
})

it('does not assign a jersey when two players overlap at contact', async () => {
  const paths = [player('F', 239, 7), player('L', 242, 10)]
  const contact = await receptionContact(ball(true), 10, 10, 10.8, true, paths, 'F')
  expect(contact?.time).toBeCloseTo(10 + 20 / FPS, 2)
  expect(contact?.receiver).toBeUndefined()
})

it('ignores a ball passing through the search area without a turn', async () => {
  const paths = [player('F', 240, 7), player('L', 310, 10)]
  expect(await receptionContact(ball(false), 10, 10, 10.8, true, paths, 'F')).toBeUndefined()
})

it('does not replace the flight estimate when two distant turns are equally plausible', async () => {
  const video = ball(true)
  const bytes = WIDTH * HEIGHT * 3
  const joined = new Uint8Array(60 * bytes)
  joined.set(video.subarray(10 * bytes, 30 * bytes), 10 * bytes)
  joined.set(video.subarray(10 * bytes, 30 * bytes), 30 * bytes)
  const paths = [player('F', 240, 7), player('L', 310, 10)]
  for (const path of paths) path.points.push(...path.points.slice(0, 20))
  expect(await receptionContact(joined, 10, 10, 11, true, paths, 'F')).toBeUndefined()
})
