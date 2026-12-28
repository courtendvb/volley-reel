import { expect, it } from 'vitest'
import { labels, move, parse, valid } from './boxes'
it('round trips normalized player coordinates and clamps motion', () => {
  const boxes = parse('0 .5 .5 .5 .5')
  expect(move(boxes[0],-1,1)).toEqual([0,.5,.5,1])
  expect(parse(labels({ boxes, status:'done' })!)).toEqual(boxes)
})
it('never exports drafts, exclusions or broken boxes', () => {
  for (const status of ['draft','skip'] as const) expect(labels({ status, boxes:[] })).toBeNull()
  expect(() => labels({status:'done', boxes:[]})).toThrow()
  expect(() => parse('1 .5 .5 .2 .2')).toThrow()
  expect(valid([.5,.1,.4,.6])).toBe(false)
})
