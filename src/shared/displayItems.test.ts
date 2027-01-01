import { describe, expect, it } from 'vitest'
import { DEFAULT_GRID_STYLE, cleanClipCourtStyle, cleanGridStyle, pinClipStyle, type GridStyle } from './courtStyle'
import { GRADE_ITEMS, MARK_ITEMS, PLAY_ITEMS, changeCourt, clearPlayerItems, clipLook, copyItem, itemDiffers, itemFits, itemOn, rescope, sameLook, sharedLook, turnItem, type CourtItem, type CourtLayers } from './displayItems'

const tab = cleanGridStyle(DEFAULT_GRID_STYLE)
const on = (id: CourtItem, skill: string) => (s: GridStyle) => turnItem(id, true, s, skill)
const off = (id: CourtItem, skill: string) => (s: GridStyle) => turnItem(id, false, s, skill)

describe('items', () => {
  it('goes on and off again for every kind of play it fits, leaving the style as it was', () => {
    for (const skill of ['S', 'A', 'E', 'R', 'D']) for (const id of [...PLAY_ITEMS, ...MARK_ITEMS, ...GRADE_ITEMS, 'grid'] as CourtItem[]) {
      if (!itemFits(id, skill)) continue
      const start = turnItem(id, false, tab, skill), shown = turnItem(id, true, start, skill)
      expect([id, skill, itemOn(id, start, skill), itemOn(id, shown, skill)]).toEqual([id, skill, false, true])
      expect(sameLook(turnItem(id, false, shown, skill), start)).toBe(true)
      expect(itemOn(id, cleanGridStyle(JSON.parse(JSON.stringify(shown))), skill)).toBe(true) // as saved and read back
    }
  })
  it('offers what the kind of play can show', () => {
    const list = (skill: string | null) => ([...PLAY_ITEMS, ...MARK_ITEMS, ...GRADE_ITEMS] as CourtItem[]).filter(id => itemFits(id, skill))
    expect(list('S')).toEqual(['playZones', 'ripple', 'zoom', 'heat', 'serveFlights', 'landings', 'chart'])
    expect(list('D')).toEqual(['playZones', 'zoom', 'touchGrade', 'dots', 'gradeZones'])
    expect(list('R')).toEqual(['playZones', 'zoom', 'touchGrade', 'setChart', 'setCourt', 'dots', 'gradeZones']) // the set it was played for
    expect(list('B')).toEqual(['playZones', 'zoom'])
    expect(list(null)).toEqual([...PLAY_ITEMS])
  })
  it('keeps the marks of each kind of play apart', () => {
    const s = on('heat', 'A')(tab)
    expect([itemOn('heat', s, 'A'), itemOn('heat', s, 'S')]).toEqual([true, false])
  })
  it('clears the player\'s marks of this kind of play only, keeping which plays they are made from', () => {
    let s = [on('heat', 'A'), on('cones', 'A'), on('heat', 'S'), on('ripple', 'A'), on('dots', 'R')].reduce((x, f) => f(x), tab)
    s = { ...s, bySkill: { ...s.bySkill, A: { ...s.bySkill!.A, range: 'match' } } }
    const cut = clearPlayerItems(s, 'A')
    expect(cut.bySkill!.A).toEqual({ range: 'match' })
    expect([itemOn('heat', cut, 'S'), itemOn('ripple', cut, 'A'), itemOn('dots', cut, 'R')]).toEqual([true, true, true])
  })
})

describe('where a change goes', () => {
  it('to every clip: nothing is pinned', () => {
    const l = changeCourt({ tab }, 'A', 'all', on('heat', 'A'))
    expect([itemOn('heat', l.tab, 'A'), l.marker, l.clip]).toEqual([true, undefined, undefined])
  })
  it('to the clip: only the part that differs is kept, and the rest follows the video', () => {
    let l = changeCourt({ tab }, 'A', 'clip', on('heat', 'A'))
    expect(l.tab).toEqual(tab)
    expect(Object.keys(l.clip!)).toEqual(['marks'])
    expect(cleanClipCourtStyle(JSON.parse(JSON.stringify(l.clip)))).toEqual(l.clip)
    l = changeCourt(l, 'A', 'all', s => ({ ...s, detail: 'point' }))
    expect([clipLook(l, 'A').detail, itemOn('heat', clipLook(l, 'A'), 'A'), itemOn('heat', l.tab, 'A')]).toEqual(['point', true, false])
    expect(changeCourt(l, 'A', 'clip', off('heat', 'A')).clip).toBeUndefined()
  })
  it('taken off one clip and put back', () => {
    const start = { tab: on('chart', 'A')(tab) }
    const cut = changeCourt(start, 'A', 'clip', off('chart', 'A'))
    expect([itemOn('chart', cut.tab, 'A'), itemOn('chart', clipLook(cut, 'A'), 'A'), itemDiffers('chart', clipLook(cut, 'A'), sharedLook(cut), 'A')]).toEqual([true, false, true])
    expect(changeCourt(cut, 'A', 'clip', s => copyItem('chart', sharedLook(cut), s, 'A'))).toEqual(start)
  })
  it('to every clip while the clip has its own: shows on the clip too', () => {
    let l: CourtLayers = changeCourt({ tab }, 'S', 'clip', on('ripple', 'S'))
    l = changeCourt(l, 'S', 'all', on('ripple', 'S'))
    expect([itemOn('ripple', l.tab, 'S'), l.clip]).toEqual([true, undefined])
    expect(itemOn('ripple', clipLook(changeCourt(l, 'S', 'all', off('ripple', 'S')), 'S'), 'S')).toBe(false)
  })
  it('to the marker: the video stays, the clip follows the marker, and other kinds of play too', () => {
    const l = changeCourt({ tab: on('heat', 'S')(tab) }, 'A', 'marker', on('cones', 'A'))
    expect([itemOn('cones', l.tab, 'A'), itemOn('cones', clipLook(l, 'A'), 'A'), itemOn('heat', sharedLook(l), 'S')]).toEqual([false, true, true])
    expect(Object.keys(l.marker!.bySkill!)).toEqual(['A'])
    expect(changeCourt(l, 'A', 'marker', off('cones', 'A')).marker).toBeUndefined()
    const own = changeCourt(l, 'A', 'clip', off('cones', 'A'))
    expect([itemOn('cones', sharedLook(own), 'A'), itemOn('cones', clipLook(own, 'A'), 'A')]).toEqual([true, false])
  })
  it('a look pinned whole, as saved before, draws the same after a change of something else', () => {
    const l: CourtLayers = { tab, clip: pinClipStyle(on('landings', 'A')(tab), 'A') }
    const next = changeCourt(l, 'A', 'clip', on('ripple', 'A'))
    expect([itemOn('landings', clipLook(next, 'A'), 'A'), clipLook(next, 'A').detail, itemOn('ripple', next.tab, 'A')]).toEqual([true, 'zone', false])
  })
})

describe('the scope chosen after a change', () => {
  const before: CourtLayers = { tab }
  it('takes what was put on for every clip to this clip alone', () => {
    const all = changeCourt(before, 'S', 'all', s => turnItem('heat', true, s, 'S'))
    const own = rescope(all, before, 'S', 'heat', 'clip')
    expect(itemOn('heat', own.tab, 'S')).toBe(false)
    expect(itemOn('heat', clipLook(own, 'S'), 'S')).toBe(true)
    const back = rescope(own, before, 'S', 'heat', 'all')
    expect(itemOn('heat', back.tab, 'S')).toBe(true)
    expect(back.clip).toBeUndefined()
  })
  it('takes what was put off for every clip off this clip alone, or the marker', () => {
    const on: CourtLayers = { tab: turnItem('ripple', true, tab, 'S') }
    const off = changeCourt(on, 'S', 'all', s => turnItem('ripple', false, s, 'S'))
    const clip = rescope(off, on, 'S', 'ripple', 'clip')
    expect([itemOn('ripple', clip.tab, 'S'), itemOn('ripple', clipLook(clip, 'S'), 'S')]).toEqual([true, false])
    const marker = rescope(off, on, 'S', 'ripple', 'marker')
    expect([itemOn('ripple', marker.tab, 'S'), itemOn('ripple', sharedLook(marker), 'S'), marker.clip]).toEqual([true, false, undefined])
  })
  it('keeps what else was changed on the video since', () => {
    const all = changeCourt(before, 'S', 'all', s => ({ ...turnItem('heat', true, s, 'S'), heatOpacity: 0.3 }))
    expect(rescope(all, before, 'S', 'heat', 'clip').tab.heatOpacity).toBe(0.3)
  })
  it('gives the zones their own detail, on or off staying the video’s', () => {
    const on: CourtLayers = { tab: { ...tab, playZones: true, detail: 'zone' } }
    const sub = changeCourt(on, 'A', 'all', s => ({ ...s, detail: 'sub' }))
    const own = rescope(sub, on, 'A', 'playZones', 'clip')
    expect([own.tab.detail, clipLook(own, 'A').detail, own.tab.playZones]).toEqual(['zone', 'sub', true])
  })
})
