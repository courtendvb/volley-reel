import { describe, expect, it } from 'vitest'
import { boardObjects, boardValue, courtLines, inkValue, readInk } from './reportBoard'

describe('writing over a figure', () => {
  it('keeps the objects with the size of the cell, and nothing when there are none', () => {
    const mark = { id: 'a', kind: 'circle' as const, color: '#f00', x: 0.1, y: 0.1, w: 0.2, h: 0.2, width: 4 }
    expect(readInk(inkValue(300, 200, [mark]))).toEqual({ w: 300, h: 200, list: [mark] })
    expect(inkValue(300, 200, [])).toBe('')
    expect(readInk('{"w":0,"h":1,"list":[]}')).toBeNull()
  })
})

describe('a report’s court drawing', () => {
  it('keeps what was drawn and not the court under it', () => {
    const drawn = { id: 'a', kind: 'arrow' as const, color: '#f00', x1: 0, y1: 0, x2: 1, y2: 1, width: 4 }
    const value = boardValue([...courtLines(), drawn])
    expect(boardObjects(value)).toEqual([drawn])
    expect(boardValue(courtLines())).toBe('')
    expect(boardObjects('{broken')).toEqual([])
    expect(boardObjects('[null,{"id":"x","kind":"video"}]')).toEqual([])
  })
})
