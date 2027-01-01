import { expect, it } from 'vitest'
import { darkLegs } from './blockDetect'

// Someone 20 wide and 100 high in a picture of 40 by 120, on a light floor: each row's colour by how far down them it is.
const drawn = (legs: (down: number) => number) => {
  const px = new Uint8Array(40 * 120 * 3).fill(180)
  for (let y = 10; y < 110; y++) for (let x = 14; x < 26; x++) px.fill(legs((y - 10) / 100), (y * 40 + x) * 3, (y * 40 + x) * 3 + 3)
  return darkLegs(px, 40, 120, { x0: 10, y0: 10, x1: 30, y1: 110 })
}

it('tells long dark trousers from shorts and knee pads', () => {
  expect(drawn(d => (d < 0.5 ? 150 : 30))).toBe(1)
  expect(drawn(d => (d < 0.62 ? 30 : 150))).toBeLessThan(0.15)
  expect(drawn(d => (d < 0.62 || (d > 0.7 && d < 0.8) ? 30 : 150))).toBeLessThan(0.6)
})

it('stays in the picture where someone is cut off', () => {
  const px = new Uint8Array(40 * 120 * 3).fill(20)
  expect(darkLegs(px, 40, 120, { x0: -10, y0: 60, x1: 15, y1: 170 })).toBe(1)
})
