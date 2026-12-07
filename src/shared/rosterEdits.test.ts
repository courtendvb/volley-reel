import { describe, expect, it } from 'vitest'
import { playerIndex, unifyPlayers } from './players'
import { applyRosterEdits, cleanRosterEdits, dvwWithRoster, rosterOut, rosterSheet, withAdded, type RosterEdits } from './rosterEdits'
import type { ParsedDVW, Play, Player, Side } from './types'

const player = (side: Side, jersey: number, key: string, lastName = 'IKEDA', firstName = ''): Player => ({ key, side, jersey, lastName, firstName })
const play = (side: Side, jersey: number, playerKey: string): Play => ({ side, jersey, playerKey, skill: 'S', effect: '#' }) as Play
const match = (home: string, away: string, players: Player[], plays: Play[] = []): ParsedDVW => ({
  date: null, teams: [{ code: home, name: `${home} name` }, { code: away, name: away }],
  players: Object.fromEntries(players.map(p => [`${p.side}${p.jersey}`, p])), plays, rallies: [], allHome: false, codeNames: {},
})
// As Library.parse reads a match.
const read = (d: ParsedDVW, all: ParsedDVW[], e: RosterEdits) => applyRosterEdits(unifyPlayers(d, withAdded(playerIndex(all), e)), e)

describe('roster edits', () => {
  it('writes a name otherwise in every match', () => {
    const a = match('HYS', 'SAK', [player('*', 11, 'HYS-11', 'IKEDA', 'Taro')])
    const b = match('SAK', 'HYS', [player('a', 11, 'HYS-11', 'IKEDA', 'Taro')])
    const e: RosterEdits = { names: { 'HYS-11': { lastName: '池田', firstName: '太郎' } } }
    expect(read(a, [a, b], e).players['*11']).toMatchObject({ lastName: '池田', firstName: '太郎', key: 'HYS-11' })
    expect(read(b, [a, b], e).players.a11.lastName).toBe('池田')
    expect(a.players['*11'].lastName).toBe('IKEDA') // the parsed file is left as it was
  })

  it('names a jersey that played under no name, and moves its plays to that player', () => {
    const a = match('HYS', 'SAK', [player('*', 1, 'HYS-01')], [play('a', 4, 'a4')])
    const e: RosterEdits = { added: { 'SAK#4': { lastName: 'SATO', firstName: '' } } }
    const r = read(a, [a], e)
    expect(r.players.a4).toMatchObject({ key: 'SAK#4', side: 'a', lastName: 'SATO' })
    expect(r.plays[0].playerKey).toBe('SAK#4')
  })

  it('lists an added player for their team even where they did not play', () => {
    const a = match('HYS', 'SAK', [])
    const r = read(a, [a], { added: { 'HYS#9': { lastName: 'NEW', firstName: '' } } })
    expect(r.players['*9']).toMatchObject({ key: 'HYS#9', lastName: 'NEW' })
    expect(read(a, [a], { added: { 'FGK#9': { lastName: 'NEW', firstName: '' } } }).players).toEqual({})
  })

  it('leaves an added player to the file once a roster lists the jersey', () => {
    const a = match('HYS', 'SAK', [player('*', 9, 'HYS-09', 'REAL')])
    expect(read(a, [a], { added: { 'HYS#9': { lastName: 'NEW', firstName: '' } } }).players['*9']).toMatchObject({ key: 'HYS-09', lastName: 'REAL' })
  })

  it('takes a removed player off the roster but keeps their plays', () => {
    const a = match('HYS', 'SAK', [player('*', 11, 'HYS-11'), player('*', 2, 'HYS-02')], [play('*', 11, 'HYS-11')])
    const r = read(a, [a], { removed: ['HYS-11'] })
    expect(Object.keys(r.players)).toEqual(['*2'])
    expect(r.plays[0].playerKey).toBe('HYS-11')
  })

  it('reads back only what makes sense', () => {
    expect(cleanRosterEdits({ names: { a: { lastName: ' X ', firstName: 3 }, b: { lastName: '', firstName: '' } }, added: { 'hys#4': { lastName: 'Y' }, 'HYS#4': { lastName: 'Z' }, bad: { lastName: 'W' } }, removed: ['k', 'k', 2] }))
      .toEqual({ names: { a: { lastName: 'X', firstName: '' } }, added: { 'HYS#4': { lastName: 'Z', firstName: '' } }, removed: ['k'] })
    expect(cleanRosterEdits(null)).toEqual({})
  })

  it('lists the files’ players, the edits and the jerseys with no name', () => {
    const a = match('HYS', 'SAK', [player('*', 11, 'HYS-11', 'IKEDA')], [play('a', 4, 'a4'), play('a', 4, 'a4'), play('a', 6, 'a6'), play('*', 11, 'HYS-11')])
    const e: RosterEdits = { names: { 'HYS-11': { lastName: '池田', firstName: '' } }, added: { 'SAK#6': { lastName: 'SATO', firstName: '' } } }
    const s = rosterSheet([unifyPlayers(a, playerIndex([a]))], e)
    expect(s.teams).toEqual([{ code: 'HYS', name: 'HYS name' }, { code: 'SAK', name: 'SAK' }])
    expect(s.players).toEqual([
      { key: 'HYS-11', team: 'HYS', jersey: 11, lastName: 'IKEDA', firstName: '', name: { lastName: '池田', firstName: '' }, removed: false, added: false, plays: 1 },
      { key: 'SAK#6', team: 'SAK', jersey: 6, lastName: 'SATO', firstName: '', name: null, removed: false, added: true, plays: 1 },
    ])
    expect(s.unnamed).toEqual([{ team: 'SAK', jersey: 4, plays: 2 }])
  })
})

describe('roster written out', () => {
  const file = match('HOM', 'AWY', [player('*', 1, 'H-ONE', 'ONE', 'Home'), player('*', 2, 'H-TWO', 'TWO', 'Home'), player('a', 3, 'A-THR', 'THR', 'Away')],
    [play('*', 1, 'H-ONE'), play('a', 3, 'A-THR'), play('a', 7, 'a7')])
  const text = ['[3PLAYERS-H]', '0;1;1;5;;;;;H-ONE;ONE;Home;;;2;False;', '0;2;2;;;;;;H-TWO;TWO;Home;;;;False;', '[3PLAYERS-V]',
    '1;3;1;1;;;;;A-THR;THR;Away;;;4;False;', '', '[3SCOUT]', '*01SH#;;;;;;;'].join('\r\n')

  it('names, added and removed players change only their lines', () => {
    const e: RosterEdits = { names: { 'H-ONE': { lastName: 'UNO', firstName: 'Ichi' } }, removed: ['H-TWO', 'A-THR'], added: { 'AWY#7': { lastName: 'SEVEN', firstName: '' } } }
    const r = rosterOut(file, read(file, [file], e))
    expect(r.kept).toBe(1) // #3 played: stays in the file
    const out = dvwWithRoster(text, r).split('\r\n')
    expect(out).toEqual(['[3PLAYERS-H]', '0;1;1;5;;;;;H-ONE;UNO;Ichi;;;2;False;', '[3PLAYERS-V]',
      '1;3;1;1;;;;;A-THR;THR;Away;;;4;False;', '1;7;2;;;;;;;SEVEN;;;;;False;', '', '[3SCOUT]', '*01SH#;;;;;;;'])
  })

  it('leaves the text alone when the roster is as the file has it', () => {
    expect(dvwWithRoster(text, rosterOut(file, read(file, [file], {})))).toBe(text)
  })
})
