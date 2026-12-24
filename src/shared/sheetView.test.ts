import { expect, it } from 'vitest'
import { SHEET_VIEW, cleanSheetView } from './sheetView'

it('keeps what the window was left with', () => {
  const v = { kind: 'attack', split: 'code', attackView: 'fan', zoom: 1.5 }
  expect(cleanSheetView(JSON.parse(JSON.stringify(v)))).toEqual(v)
})
it('falls back part by part on anything unknown', () => {
  for (const x of [null, undefined, 'x', 3, []]) expect(cleanSheetView(x)).toEqual(SHEET_VIEW)
  expect(cleanSheetView({ kind: 'gone', split: 'pass', zoom: 9 })).toEqual({ ...SHEET_VIEW, split: 'pass' })
})
