import { describe, expect, it } from 'vitest'
import { alreadyHeld, codesFromName, dateFromName, matchDate, pairFiles, repairedDate, type DvwInfo } from './pairing'

describe('names', () => {
  it('reads dates written several ways', () => {
    expect(dateFromName('C:\\video\\261011HTH-SMT_FM.MP4')).toBe('2026-10-11')
    expect(dateFromName('2026-10-11 HTH-SMT.dvw')).toBe('2026-10-11')
    expect(dateFromName('&260314HTH-SAK_0-3_5th.dvw')).toBe('2026-03-14')
    expect(dateFromName('match 20251115.mp4')).toBe('2025-11-15')
    expect(dateFromName('clip.mp4')).toBeNull()
    expect(dateFromName('991399.mp4')).toBeNull() // month 13
  })

  it('finds three-letter team codes and ignores shorter tags', () => {
    expect(codesFromName('261011HTH-SMT_FM.MP4')).toEqual(['HTH', 'SMT'])
    expect(codesFromName('260207_all home.dvw')).toEqual(['ALL'])
  })

  it('splits codes joined by vs', () => {
    expect(codesFromName('261011HTHvsSMT.mp4')).toEqual(['HTH', 'SMT'])
    expect(codesFromName('261011_HTHVSSMT.mp4')).toEqual(['HTH', 'SMT'])
    expect(codesFromName('261011 HTH vs SMT.mp4')).toEqual(['HTH', 'SMT'])
  })
})

const dvw = (path: string, date: string | null, home: string, away: string): DvwInfo => ({ path, date, home, away })

describe('pairing', () => {
  it('pairs by date and both team codes', () => {
    const r = pairFiles([dvw('2026-10-11 HTH-SMT.dvw', '2026-10-11', 'HTH', 'SMT')],
      ['C:/video/261010HTH-SMT_FM.MP4', 'C:/video/261011HTH-SMT_FM.MP4'])
    expect(r[0]).toMatchObject({ video: 'C:/video/261011HTH-SMT_FM.MP4', score: 5, note: '日付とチーム' })
  })

  it('tells a doubleheader apart by codes', () => {
    const r = pairFiles(
      [dvw('a.dvw', '2026-09-22', 'HTH', 'FGK'), dvw('b.dvw', '2026-09-22', 'OKB', 'SMT')],
      ['260922OKB-SMT.mp4', '260922HTH-FGK_FM.MP4'])
    expect(r.map(p => p.video)).toEqual(['260922HTH-FGK_FM.MP4', '260922OKB-SMT.mp4'])
  })

  it('accepts a date-only match when it is the only video that day, and flags it', () => {
    const r = pairFiles([dvw('scrimmage.dvw', '2026-02-07', 'HTH', 'HTA')], ['260207 紅白戦.mp4'])
    expect(r[0]).toMatchObject({ video: '260207 紅白戦.mp4', score: 1, note: '日付のみ（要確認）' })
  })

  it('does not guess between several same-day videos without codes', () => {
    const r = pairFiles([dvw('x.dvw', '2026-02-07', 'HTH', 'HTA')], ['260207 前半.mp4', '260207 後半.mp4'])
    expect(r[0].video).toBeNull()
  })

  it('uses each video once and reports DVWs left without one', () => {
    const r = pairFiles([dvw('a.dvw', '2026-10-11', 'HTH', 'SMT'), dvw('b.dvw', '2026-10-11', 'HTH', 'SMT')], ['261011HTH-SMT.mp4'])
    expect(r.filter(p => p.video).length).toBe(1)
    expect(r.find(p => !p.video)?.note).toBe('動画なし')
  })

  it('reads a dd/mm vs mm/dd header date the way the file name has it', () => {
    expect(matchDate('2024-10-08', '&2024-08-10 526302 FRA-POL(VM).dvw')).toBe('2024-08-10')
    expect(matchDate('2026-10-11', '2026-10-11 HTH-SMT.dvw')).toBe('2026-10-11')
    expect(matchDate('2026-10-11', 'scout.dvw')).toBe('2026-10-11')
    expect(pairFiles([dvw('&2024-08-10 FRA-POL.dvw', '2024-10-08', 'FRA', 'POL')], ['240810 FRA-POL.mp4'])[0].score).toBe(5)
  })

  it('falls back to the DVW file name for the date', () => {
    expect(pairFiles([dvw('&260314HTH-SAK_0-3_5th.dvw', null, 'HTH', 'SAK')], ['260314HTH-SAK.mp4'])[0].score).toBe(5)
  })
})

describe('folder and trailing dates', () => {
  it('pairs the only scout file and the only video in a folder', () => {
    const r = pairFiles([dvw('D:/m/a/x.vsm', '2026-01-01', 'AAA', 'BBB')], ['D:/m/a/anything.mp4', 'D:/m/b/261011.mp4'])
    expect(r[0]).toMatchObject({ video: 'D:/m/a/anything.mp4', note: '同じフォルダ' })
  })

  it('reads a date written after other numbers', () => {
    expect(dateFromName('C0123 000045 HTH-SMT 261011.mp4')).toBe('2026-10-11')
    expect(dateFromName('HTH-SMT_11-10-2026.mp4')).toBe('2026-10-11')
    const r = pairFiles([dvw('a.dvw', '2026-10-11', 'HTH', 'SMT')], ['HTH-SMT_0001_261011.mp4', 'HTH-SMT_0002_261012.mp4'])
    expect(r[0].video).toBe('HTH-SMT_0001_261011.mp4')
  })
})

describe('a stored date read back', () => {
  it('swaps a month over 12 back to the day, in the name too', () => {
    expect(repairedDate({ date: '2022-28-05', name: '2022-28-05 3563-3559' })).toEqual({ date: '2022-05-28', name: '2022-05-28 3563-3559' })
    const ok = { date: '2022-05-28', name: '2022-05-28 3563-3559' }
    expect(repairedDate(ok)).toBe(ok)
    expect(repairedDate({ date: null, name: 'x' })).toEqual({ date: null, name: 'x' })
    expect(repairedDate({ date: '2022-13-14', name: 'n' }).date).toBe('2022-13-14') // no way round is right: left alone
  })
})

describe('alreadyHeld', () => {
  const held = [{ date: '2026-10-31', teams: [{ code: 'SUN' }, { code: 'SAK' }], sourceVideoPath: 'C:\\video\\a.mp4' }]
  const scan = { date: '2026-10-31', home: 'SUN', away: 'SAK', video: null }
  it('knows a held match from another scout file', () => {
    expect(alreadyHeld(scan, held)).toBe(true)
    expect(alreadyHeld({ ...scan, home: 'sak', away: 'sun' }, held)).toBe(true)
    expect(alreadyHeld({ ...scan, home: 'AAA', away: 'BBB', video: 'c:/video/A.mp4' }, held)).toBe(true)
  })
  it('leaves other matches new', () => {
    expect(alreadyHeld({ ...scan, date: '2026-11-01' }, held)).toBe(false)
    expect(alreadyHeld({ ...scan, date: null }, held)).toBe(false)
    expect(alreadyHeld({ ...scan, away: 'TGB', video: 'C:/video/b.mp4' }, held)).toBe(false)
  })
})
