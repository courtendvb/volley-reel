import { describe, expect, it } from 'vitest'
import { parseDVW } from './dvw'
import { DEFAULT_OVERLAY, can1080, captionData, exportHeight, lookTheme, overlaySettings, playTeamColor, scoreboardData, telopTeamColors, withAccent, withTeamColors , pulseAt, closeScore, PULSE_LEAD_SEC, PULSE_COUNT } from './overlay'
import { localName, type PackInfo } from './pack'

// HTH away in this made-up match; SATO appears twice on HTH so names get an initial.
const D = parseDVW(`[3TEAMS]
OPP;OPPONENT;;;;
HTH;HIROSHIMA;;;;
[3PLAYERS-H]
0;9;1;;;;;;LEE-KIM-90;LEE;Kim;
[3PLAYERS-V]
1;1;15;;;;;;SAT-JIR-99;SATO;Jiro;
1;2;16;;;;;;SAT-KEN-00;SATO;Kenta;
[3SCOUT]
*09SQ-~~~16A;;;;;;;;1;1;1;1;100;;
a01RQ#~~~16AR;;;;;;;;1;1;1;1;102;;
ap00:01;;;;;;;;1;1;1;1;110;;
a02SQ#~~~16A;;;;;;;;1;1;1;1;120;;
ap00:02;;;;;;;;1;1;1;1;130;;
**1set;;;;;;;;1;1;1;1;131;;
*09SQ=~~~16A;;;;;;;;1;1;1;1;200;;
ap00:01;;;;;;;;1;1;1;1;210;;
`)
const OURS = ['HTH']

describe('the points before a rally', () => {
  // A set to 12-1 in made-up rallies; the seventh point went to the away side without a serve.
  const lines: string[] = []
  let h = 0, a = 0
  const point = (side: '*' | 'a', serve = true) => {
    if (serve) lines.push(`*09SQ-~~~16A;;;;;;;;1;1;1;1;${100 + lines.length};;`)
    if (side === '*') h++; else a++
    lines.push(`${side}p${String(h).padStart(2, '0')}:${String(a).padStart(2, '0')};;;;;;;;1;1;1;1;${100 + lines.length};;`)
  }
  for (let i = 0; i < 6; i++) point('*')
  point('a', false)
  for (let i = 0; i < 6; i++) point('*')
  lines.push('**1set;;;;;;;;1;1;1;1;900;;', 'a02SQ-~~~16A;;;;;;;;2;1;1;1;910;;')
  const d = parseDVW(`[3TEAMS]\nOPP;OPPONENT;;;;\nHTH;HIROSHIMA;;;;\n[3SCOUT]\n${lines.join('\n')}\n`)
  const of = (i: number) => scoreboardData(d, d.plays[i], OURS).points!.map(p => `${p.side}${p.n}`).join(' ')
  it('grows from nothing, without the rally\'s own point, and starts again in the next set', () => {
    expect(of(0)).toBe('')
    expect(of(2)).toBe('R1 R2')
    expect(of(12)).toBe('')
  })
  it('has every point of the set, one given without a serve among them', () => {
    expect(of(6)).toBe('R1 R2 R3 R4 R5 R6 L1')
    expect(of(11)).toBe('R1 R2 R3 R4 R5 R6 L1 R7 R8 R9 R10 R11')
  })
})

describe('scoreboard data', () => {
  it('gives both rotations at the serve, ours on the left, and who serves', () => {
    const d = parseDVW(`[3TEAMS]
OPP;OPPONENT;;;;
HTH;HIROSHIMA;;;;
[3SCOUT]
*09SQ-~~~16A;;;;;;;;1;1;4;1;100;;
a01RQ#~~~16AR;;;;;;;;1;1;4;1;102;;
ap00:01;;;;;;;;1;1;4;1;110;;
a02SQ#~~~16A;;;;;;;;1;1;3;1;120;;
ap00:02;;;;;;;;1;1;3;1;130;;
`)
    expect(scoreboardData(d, d.plays[1], OURS).rot).toEqual({ left: 4, right: 1, serving: 'R' }) // on the reception too
    expect(scoreboardData(d, d.plays[2], OURS).rot).toEqual({ left: 3, right: 1, serving: 'L' })
    expect(scoreboardData(d, d.plays[2], []).rot).toEqual({ left: 1, right: 3, serving: 'R' })
  })
  it('puts our team on the left even when we are away, with the score before the rally', () => {
    expect(scoreboardData(D, D.plays[2], OURS)).toEqual({ left: 'HTH', right: 'OPP', ptsL: 1, ptsR: 0, setsL: 0, setsR: 0, winner: 'L', rot: { left: 1, right: 1, serving: 'L' }, points: [{ side: 'L', n: 1 }] })
  })

  it('carries sets won and the rally winner per side', () => {
    expect(scoreboardData(D, D.plays[3], OURS)).toMatchObject({ setsL: 1, setsR: 0, ptsL: 0, ptsR: 0, winner: 'L' })
  })

  it('keeps home on the left when neither team is ours', () => {
    expect(scoreboardData(D, D.plays[0], [])).toMatchObject({ left: 'OPP', right: 'HTH', winner: 'R' })
  })
})

describe('lineup data', () => {
  it('has none when the rally has no lineups (this file has none)', () => {
    expect(scoreboardData(D, D.plays[0], OURS).lineup).toBeUndefined()
  })

  it('puts our team on the left, each side\'s jerseys P1 to P6', () => {
    const home = [1, 2, 3, 4, 5, 6], away = [11, 12, 13, 14, 15, 16]
    const d = { ...D, rallies: D.rallies.map(r => ({ ...r, court: { home, away } })) }
    // HTH is away here, so it is the left side with the away jerseys.
    expect(scoreboardData(d, d.plays[0], OURS).lineup).toEqual({ left: { code: 'HTH', jerseys: away }, right: { code: 'OPP', jerseys: home } })
    expect(scoreboardData(d, d.plays[0], []).lineup).toEqual({ left: { code: 'OPP', jerseys: home }, right: { code: 'HTH', jerseys: away } })
  })

  it('says which team is by the camera, from the grid\'s near team and the set', () => {
    const d = { ...D, rallies: D.rallies.map(r => ({ ...r, court: { home: [1, 2, 3, 4, 5, 6], away: [11, 12, 13, 14, 15, 16] } })) }
    const play = (setNum: number) => ({ ...d.plays[0], setNum, score: { home: 0, away: 0 } })
    // HTH (ours, left) is away; home near in set 1: the right-hand team is by the camera, then the left in set 2.
    expect(scoreboardData(d, play(1), OURS, { nearSet1: '*' }).lineup?.near).toBe('right')
    expect(scoreboardData(d, play(2), OURS, { nearSet1: '*' }).lineup?.near).toBe('left')
    expect(scoreboardData(d, play(1), OURS, { nearSet1: 'a' }).lineup?.near).toBe('left')
    expect(scoreboardData(d, play(1), OURS).lineup?.near).toBeUndefined() // no grid: ours below, as before
    expect(withTeamColors(scoreboardData(d, play(1), OURS, { nearSet1: '*' }), { HTH: '#C8102E' }).lineup?.near).toBe('right') // kept with the colors
  })

  it('carries the teams\' library colors by team code', () => {
    const d = { ...D, rallies: D.rallies.map(r => ({ ...r, court: { home: [1, 2, 3, 4, 5, 6], away: [11, 12, 13, 14, 15, 16] } })) }
    const sb = scoreboardData(d, d.plays[0], OURS)
    expect(withTeamColors(sb, { HTH: '#C8102E' }).lineup).toMatchObject({ left: { code: 'HTH', color: '#C8102E' }, right: { code: 'OPP' } })
    expect(withTeamColors(sb, {}).lineup?.left.color).toBeUndefined()
    expect(withTeamColors(scoreboardData(D, D.plays[0], OURS), { HTH: '#C8102E' }).lineup).toBeUndefined()
  })

  it("puts each team's color on its scoreboard plate, and the play's team color on its caption", () => {
    const sb = withTeamColors(scoreboardData(D, D.plays[0], OURS), { HTH: '#C8102E', OPP: '#1D4ED8' })
    expect(sb).toMatchObject({ left: 'HTH', colorL: '#C8102E', colorR: '#1D4ED8' })
    expect(withTeamColors(scoreboardData(D, D.plays[0], OURS), {}).colorL).toBeUndefined()
    const p = D.plays[0], code = D.teams[p.side === '*' ? 0 : 1].code
    expect(playTeamColor(D, p, { [code]: '#123456' })).toBe('#123456')
    expect(playTeamColor(D, p, {})).toBeUndefined()
    expect(withAccent({ base: '#000000', accent: '#FF0000' }, '#00FF00').accent).toBe('#00FF00')
    expect(withAccent({ base: '#000000', accent: '#FF0000' }, undefined).accent).toBe('#FF0000')
  })

  it('uses the team colors unless the video has its own colors', () => {
    expect(overlaySettings({ palette: 'video' }).palette).toBe('video')
    expect(overlaySettings({}).palette).toBeUndefined()
    expect(telopTeamColors(overlaySettings({}), { HTH: '#C8102E' })).toEqual({ HTH: '#C8102E' })
    expect(telopTeamColors(overlaySettings({ palette: 'video' }), { HTH: '#C8102E' })).toEqual({})
  })

  it('is off until switched on', () => {
    expect(DEFAULT_OVERLAY.lineup.enabled).toBe(false)
    expect(overlaySettings({ lineup: { enabled: true } }).lineup).toEqual({ enabled: true, anchor: 'br', scale: 1 })
  })
})

describe('caption data', () => {
  const s = DEFAULT_OVERLAY.playerCaption
  it('builds number, name with initial on a clash, and an upper-case skill line', () => {
    expect(captionData(D, D.plays[1], s)).toEqual({ number: 1, name: 'SATO J.', line: 'RECEPTION · PERFECT' })
  })

  it('drops parts that are switched off', () => {
    expect(captionData(D, D.plays[2], { ...s, showEvaluation: false, showNumber: false })).toEqual({ number: null, name: 'SATO K.', line: 'SERVE' })
    expect(captionData(D, D.plays[2], { ...s, showSkill: false, showEvaluation: false }).line).toBeNull()
  })

  it('uses per-clip overrides for name and line, ignoring blanks', () => {
    expect(captionData(D, D.plays[2], s, { name: 'Kenta', line: 'great serve' })).toMatchObject({ name: 'Kenta', line: 'GREAT SERVE' })
    expect(captionData(D, D.plays[2], s, { line: '  ' }).line).toBe('SERVE · ACE')
  })

  it("uses the video's name for the player in every clip, unless the clip has its own", () => {
    const key = D.plays[2].playerKey, names = { [key]: 'Kenta Sato' }
    expect(captionData(D, D.plays[2], s, undefined, names).name).toBe('Kenta Sato')
    expect(captionData(D, D.plays[2], s, { name: 'K. SATO' }, names).name).toBe('K. SATO') // the clip's own wins
    expect(captionData(D, D.plays[1], s, undefined, names).name).toBe('SATO J.') // another player
    expect(captionData(D, D.plays[2], s, undefined, { [key]: '  ' }).name).toBe('SATO K.') // blank: the DVW's
  })

  it("uses the player's name from a pack in every video, under the video's and the clip's", () => {
    const p = D.players[`${D.plays[2].side}${D.plays[2].jersey}`]
    const packs: PackInfo[] = [{ id: 'local', name: 'local', players: [], names: [localName({ key: p.key, team: D.teams[D.plays[2].side === '*' ? 0 : 1].code, jersey: p.jersey, lastName: p.lastName, firstName: p.firstName }, 'Kenta')] }]
    expect(captionData(D, D.plays[2], s, undefined, undefined, packs).name).toBe('Kenta')
    expect(captionData(D, D.plays[2], s, undefined, { [D.plays[2].playerKey]: 'K. Sato' }, packs).name).toBe('K. Sato') // the video's wins
    expect(captionData(D, D.plays[2], s, { name: 'KS' }, undefined, packs).name).toBe('KS') // the clip's wins
    expect(captionData(D, D.plays[1], s, undefined, undefined, packs).name).toBe('SATO J.') // another player
  })
})

describe('settings', () => {
  it('fills missing parts from the defaults', () => {
    const s = overlaySettings({ theme: { base: '#000000', accent: '#FFFFFF' }, scoreboard: { anchor: 'tr' } as never })
    expect(s.theme).toEqual({ base: '#000000', accent: '#FFFFFF' })
    expect(s.scoreboard).toMatchObject({ anchor: 'tr', enabled: true, showSets: true })
    expect(overlaySettings(undefined)).toEqual(DEFAULT_OVERLAY)
  })
})

describe('drawing helpers', () => {
  it('places elements by anchor with a 2.5% margin', async () => {
    const { place } = await import('./overlayDraw')
    expect(place('tl', 100, 50, 1280, 720)).toEqual({ x: 18, y: 18 })
    expect(place('br', 100, 50, 1280, 720)).toEqual({ x: 1162, y: 652 })
    expect(place('tc', 100, 50, 1280, 720)).toEqual({ x: 590, y: 18 })
  })

  it('mixes colors and picks readable text on the accent', async () => {
    const { mix, onColor } = await import('./overlayDraw')
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080')
    expect(onColor('#C8102E')).toBe('#FFFFFF')
    expect(onColor('#FACC15')).toBe('#111111')
  })
})

describe('the design of the overlays', () => {
  it('keeps a design picked, and leaves the first one unsaved', () => {
    expect(overlaySettings({ look: 'light' }).look).toBe('light')
    expect('look' in overlaySettings({ look: 'slant' })).toBe(false)
    expect('look' in overlaySettings(undefined)).toBe(false)
  })
  it('hands the drawing the colors with the design', () => {
    expect(lookTheme(overlaySettings({ look: 'float' }))).toEqual({ ...DEFAULT_OVERLAY.theme, look: 'float' })
    expect(lookTheme(DEFAULT_OVERLAY).look).toBe('slant')
  })
})

describe('export height', () => {
  const at = (h: 720 | 1080) => ({ output: { height: h } })
  it('offers 1080p only when every source is at least 1080 high', () => {
    expect(can1080([1080, 1080])).toBe(true)
    expect(can1080([2160])).toBe(true)
    expect(can1080([1080, 720])).toBe(false)
    expect(can1080([undefined])).toBe(false)
    expect(can1080([])).toBe(false)
  })
  it('makes 1080p only when picked and the sources allow it', () => {
    expect(exportHeight(at(1080), [1080])).toBe(1080)
    expect(exportHeight(at(1080), [1080, 720])).toBe(720)
    expect(exportHeight(at(720), [1080])).toBe(720)
  })
  it('reads a saved height, 720 when missing or odd', () => {
    expect(overlaySettings(undefined).output.height).toBe(720)
    expect(overlaySettings({ output: { height: 1080 } }).output.height).toBe(1080)
    expect(overlaySettings({ output: { height: 480 as 720 } }).output.height).toBe(720)
  })
})

describe('scoreboard pulse before a serve', () => {
  it('rests outside the lead, swells in it, and is gone at the contact', () => {
    expect(pulseAt(null, 10)).toBe(0)
    expect(pulseAt(10, 10 - PULSE_LEAD_SEC - 0.1)).toBe(0)
    expect(pulseAt(10, 10)).toBeCloseTo(0, 5)
    expect(pulseAt(10, 10 - PULSE_LEAD_SEC + PULSE_LEAD_SEC / (PULSE_COUNT * 2))).toBeCloseTo(1, 5) // the first peak
    expect(pulseAt(10, 10 - PULSE_LEAD_SEC + PULSE_LEAD_SEC / PULSE_COUNT)).toBeCloseTo(0, 5) // between the first and the second
  })
})

describe('close score', () => {
  const at = (ptsL: number, ptsR: number, sets = 0) => ({ ptsL, ptsR, setsL: sets, setsR: sets })
  it('is 20 points or more with at most 2 between', () => {
    expect(closeScore(at(20, 19), 20, 2)).toBe(true)
    expect(closeScore(at(22, 24), 20, 2)).toBe(true)
    expect(closeScore(at(21, 24), 20, 2)).toBe(false)
    expect(closeScore(at(18, 18), 20, 2)).toBe(false)
    expect(closeScore(at(12, 11, 2), 20, 2)).toBe(true) // a deciding set
    expect(closeScore(at(15, 12), 15, 3)).toBe(true) // the settings' own numbers
    expect(closeScore(at(15, 11), 15, 3)).toBe(false)
  })
})
