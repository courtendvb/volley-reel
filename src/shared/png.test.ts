import { inflateSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { blankPng } from '../main/layerRuns'
import { encodePng } from './png'

it('writes the pixels as a PNG', () => {
  const rgba = Uint8Array.from({ length: 3 * 2 * 4 }, (_, i) => i * 7), b = Buffer.from(encodePng(rgba, 3, 2))
  const size = b.readUInt32BE(33), rows = inflateSync(b.subarray(41, 41 + size))
  expect(rows.length).toBe(2 * 13)
  expect([...rows.subarray(1, 13), ...rows.subarray(14)]).toEqual([...rgba])
})
it('has the head and check sums of the one the export makes for a gap', () => {
  const b = Buffer.from(encodePng(new Uint8Array(4 * 2 * 4), 4, 2)), blank = blankPng(b.toString('hex', 16, 29))
  expect(b.subarray(0, 33)).toEqual(blank.subarray(0, 33))
  expect(b.subarray(-12)).toEqual(blank.subarray(-12))
})
