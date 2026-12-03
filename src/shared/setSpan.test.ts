import { describe, expect, it } from 'vitest'
import { setSetSpan, type Reel } from './reel'

const reel = { clips: { a: { id: 'a' } }, updatedAt: '' } as unknown as Reel

describe('setSetSpan', () => {
  it('keeps each end, refuses crossed ends and drops an empty span', () => {
    const one = setSetSpan(reel, 'a', { to: 12 })
    expect(one.clips.a.setSpan).toEqual({ to: 12 })
    const two = setSetSpan(one, 'a', { from: 10 })
    expect(two.clips.a.setSpan).toEqual({ from: 10, to: 12 })
    expect(setSetSpan(two, 'a', { from: 13 }).clips.a.setSpan).toEqual({ from: 10, to: 12 })
    expect(setSetSpan(setSetSpan(two, 'a', { from: null }), 'a', { to: null }).clips.a.setSpan).toBeUndefined()
  })
})
