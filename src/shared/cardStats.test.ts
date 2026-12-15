import { describe, expect, it } from 'vitest'
import { cardStats, editStat, fillPlanStats, shownStats, statFields, statKey } from './cardStats'
import type { ParsedDVW, Play } from './types'

// An attack, serve or reception: who, what evaluation and code, and whether their team won the rally.
type P = [jersey: number, skill: string, effect: string, won?: boolean, combo?: string, side?: '*' | 'a']
function dvw(list: P[]): ParsedDVW {
  const plays = list.map(([jersey, skill, effect, , combo, side = '*'], i) => ({
    id: i, rallyId: i, side, jersey, playerKey: `${side}${jersey}`, skill, effect,
    code: `${side}${String(jersey).padStart(2, '0')}${skill}Q${effect}${combo ?? '~~'}`,
  } as Play))
  const rallies = list.map(([, , , won, , side = '*'], i) => ({ id: i, wonBy: won ? side : side === '*' ? 'a' : '*' }))
  return { plays, rallies, teams: [{ code: 'AAA' }, { code: 'BBB' }], players: {} } as unknown as ParsedDVW
}
const at = (matchId: string, ...ids: number[]) => ids.map(playId => ({ matchId, playId }))
const row = (s: ReturnType<typeof cardStats>, label: string) => s?.rows.find(r => r.label === label)

describe('cardStats', () => {
  // #9: kill, positive, error, blocked. #5: two kills. BBB's attack is not the team's.
  const one = dvw([[9, 'A', '#', true, 'X5'], [9, 'A', '+', false, 'X5'], [9, 'A', '=', false, 'V5'], [9, 'A', '/', false, 'V5'],
    [5, 'A', '#', true, 'X1'], [5, 'A', '#', true, 'X1'], [1, 'A', '#', true, 'X5', 'a']])

  it('counts all the attacks of the player, not the clips alone', () => {
    const s = cardStats(at('m', 0), { m: one })!
    expect(s.head).toBe('1 MATCH')
    expect(s.rows.map(r => `${r.label} ${r.value} ${r.count}`.trim())).toEqual([
      'ATTACKS 4', 'KILL% 25% 1', 'ERR+BLO% 50% 2', 'EFF% -25%', 'POSITIVE% 25% 1', 'SHARE 67% 4/6'])
  })

  it('narrows to the attack code of the clips when Share is by code', () => {
    const s = cardStats(at('m', 0, 1), { m: one }, 'combo')!
    expect(s.head).toBe('1 MATCH · X5')
    expect(row(s, 'ATTACKS')?.value).toBe('2')
    expect(row(s, 'SHARE')?.count).toBe('2/6')
    // Two codes among the clips: all the attacks.
    expect(cardStats(at('m', 0, 2), { m: one }, 'combo')?.head).toBe('1 MATCH')
  })

  it('adds up the matches of the clips, and gives the team its figures for several players', () => {
    const s = cardStats([...at('m', 0, 4), ...at('n', 0)], { m: one, n: { ...one } })!
    expect(s.head).toBe('2 MATCHES')
    expect(row(s, 'ATTACKS')?.value).toBe('12')
    expect(row(s, 'SHARE')).toBeUndefined()
  })

  it('counts the whole project when given, each match once', () => {
    const s = cardStats(at('m', 0), { m: one }, 'all', [one, dvw([[9, 'A', '#']]), dvw([[5, 'A', '#']])])!
    // #9 played two of the three matches.
    expect(s.head).toBe('2 MATCHES')
    expect(row(s, 'ATTACKS')?.value).toBe('5')
    expect(row(s, 'SHARE')?.count).toBe('5/8')
  })

  it('shows serves and receptions', () => {
    const d = dvw([[3, 'S', '#', true], [3, 'S', '=', false], [3, 'S', '-', true], [3, 'S', '+', false], [7, 'R', '#'], [7, 'R', '+'], [7, 'R', '=']])
    expect(cardStats(at('m', 1), { m: d })!.rows.map(r => `${r.label} ${r.value}`)).toEqual(['SERVES 4', 'BP% 50%', 'ACE 1', 'ERR% 25%'])
    expect(cardStats(at('m', 4), { m: d })!.rows.map(r => `${r.label} ${r.value}`)).toEqual(['RECEPTIONS 3', '#+% 67%', '#% 33%', 'ERR% 33%'])
  })

  it('shows nothing for mixed skills, both teams or a match not loaded', () => {
    const d = dvw([[3, 'S', '#'], [3, 'A', '#'], [1, 'A', '#', true, 'X5', 'a'], [3, 'D', '#']])
    expect(cardStats(at('m', 0, 1), { m: d })).toBeNull()
    expect(cardStats(at('m', 1, 2), { m: d })).toBeNull()
    expect(cardStats(at('m', 3), { m: d })).toBeNull()
    expect(cardStats([...at('m', 1), ...at('x', 0)], { m: d })).toBeNull()
    expect(cardStats([], { m: d })).toBeNull()
  })

  it('shows what was typed over the counted figures', () => {
    const counted = cardStats(at('m', 0), { m: one })!
    let set = editStat({}, statKey('A', 'KILL%'), { value: '30%' })
    set = editStat(set, statKey('A', 'SHARE'), { value: '' })
    set = editStat(set, 'head', { value: '3 SETS' })
    const shown = shownStats(set, counted)!
    expect(shown.head).toBe('3 SETS')
    expect(row(shown as never, 'KILL%')).toEqual({ label: 'KILL%', value: '30%', count: '' })
    expect(row(shown as never, 'SHARE')).toBeUndefined()
    expect(statFields(set, counted)!.rows.find(r => r.label === 'SHARE')?.edited).toBe(true)
    // Back to the counted value.
    expect(row(shownStats(editStat(set, statKey('A', 'KILL%'), null), counted) as never, 'KILL%')).toEqual({ label: 'KILL%', value: '25%', count: '1' })
  })

  it('is filled by hand when the clips cannot be counted', () => {
    expect(statFields({}, null)).toBeNull()
    expect(shownStats({ kind: 'S' }, null)).toBeNull()
    const set = editStat({ kind: 'S' }, statKey('S', 'BP%'), { value: '40%', count: '2/5' })
    expect(shownStats(set, null)).toEqual({ head: '', rows: [{ label: 'BP%', value: '40%', count: '2/5' }] })
  })

  it('leaves the video card and slides alone', () => {
    const stats = { head: '1 MATCH', rows: [] }
    const plan = fillPlanStats([
      { kind: 'card', card: { marker: 1, name: '', match: null }, durationSec: 2 },
      { kind: 'card', card: { marker: null, video: true, name: '', match: null }, durationSec: 2 },
    ], () => stats)
    expect(plan.map(p => p.kind === 'card' && p.card.stats)).toEqual([stats, undefined])
  })
})
