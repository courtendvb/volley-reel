import { describe, expect, it } from 'vitest'
import { addChart, mergeCodes, moveChart, readCodeCharts, removeChart, splitChart } from './attackCodeCharts'

describe('the charts chosen by attack code', () => {
  const list = [['V5'], ['X5'], ['P8']]
  it('takes one off, adds one and moves one', () => {
    expect(removeChart(list, 1)).toEqual([['V5'], ['P8']])
    expect(addChart(list, 'V6')).toEqual([['V5'], ['X5'], ['P8'], ['V6']])
    expect(moveChart(list, 0, 2)).toEqual([['X5'], ['P8'], ['V5']])
    expect(moveChart(list, 2, 0)).toEqual([['P8'], ['V5'], ['X5']])
  })
  it('counts codes together, whether they had a chart or not, and splits them again', () => {
    expect(mergeCodes(list, 0, ['P8'])).toEqual([['V5', 'P8'], ['X5']])
    expect(mergeCodes(list, 2, ['V5'])).toEqual([['X5'], ['P8', 'V5']])
    expect(mergeCodes(list, 1, ['V6'])).toEqual([['V5'], ['X5', 'V6'], ['P8']])
    expect(splitChart([['V5', 'P8'], ['X5']], 0)).toEqual([['V5'], ['P8'], ['X5']])
  })
  it('reads back what was kept, and drops anything else', () => {
    const kept = { JPN: { a: [['V5', 'X5'], ['P8']], b: [] } }
    expect(readCodeCharts(JSON.parse(JSON.stringify(kept)))).toEqual(kept)
    expect(readCodeCharts({ JPN: { a: [['V5', 3, 'V5'], 'x', []], b: 'x' }, IRI: null, ITA: {} })).toEqual({ JPN: { a: [['V5']] } })
    expect(readCodeCharts(undefined)).toBeUndefined()
  })
})
