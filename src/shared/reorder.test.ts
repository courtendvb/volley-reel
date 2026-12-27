import { expect, it } from 'vitest'
import { movedTo } from './reorder'

it('puts an item in the gap it was dropped in', () => {
  const l = ['a', 'b', 'c', 'd']
  expect(movedTo(l, 0, 3)).toEqual(['b', 'c', 'a', 'd'])
  expect(movedTo(l, 3, 0)).toEqual(['d', 'a', 'b', 'c'])
  expect(movedTo(l, 1, 4)).toEqual(['a', 'c', 'd', 'b'])
  expect(movedTo(l, 1, 1)).toEqual(l)
  expect(movedTo(l, 1, 2)).toEqual(l)
})
