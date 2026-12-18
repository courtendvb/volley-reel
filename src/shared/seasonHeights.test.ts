import { describe, expect, it } from 'vitest'
import { changedHeights } from './court'

describe('a season\'s strike heights', () => {
  it('takes only the changed ones, the usual included', () => {
    expect(changedHeights(undefined, { attack: 2.8 }, { attack: 2.8, set: 2.2 })).toEqual({ set: 2.2 })
    expect(changedHeights({ set: 2.2 }, { attack: 2.8, set: 2.2 }, {})).toEqual({ set: 2.4, attack: 3.15 })
    expect(changedHeights(undefined, {}, {})).toBeUndefined()
  })
})
