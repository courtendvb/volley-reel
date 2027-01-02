import type { PlayRef } from './filter'
import type { Case, Ctx, Spec } from './insightSituations'
import { groupBy, pct, TARGET_ZONES } from './insightStats'
import { personOf, playerLabel } from './rotationSplit'
import { setTarget, setTargetName, type SetTarget } from './setChart'
import { t } from './i18n'

type Tactic = 'servePair' | 'attackPair' | 'comboCall' | 'comboKill' | 'pressureSet' | 'pressureKill' | 'pressureServe'

// Scores are recorded before the rally. Only a tied score is deuce;
// a one-point lead after deuce is another set point.
export function pressureOf(r: PlayRef): string | null {
  const { score, setNum } = r.play
  const side = r.side
  if (!score || (side !== '*' && side !== 'a')) return null
  const us = side === '*' ? score.home : score.away
  const them = side === '*' ? score.away : score.home
  const target = setNum === 5 ? 15 : 25
  const high = Math.max(us, them)
  if (high >= target && Math.abs(us - them) >= 2) return null
  if (high >= target - 1) return us === them ? 'deuce' : us > them ? 'for' : 'against'
  return high === target - 2 && Math.abs(us - them) <= 2 ? 'close' : null
}

function pressureName(value: string) {
  if (value === 'for') return t('自チームのセットポイント')
  if (value === 'against') return t('相手のセットポイント')
  if (value === 'deuce') return t('デュース')
  return t('23点（第5セットは13点）で2点差以内')
}

function makeSpec(kind: Tactic, person: string, cases: Case[], names: Map<string, string>): Spec {
  const base = {
    kind, person, subject: `${kind}|${person}`, who: playerLabel(cases[0].ref), cases, checkRepeat: true,
    combos: [['situation']], twoSided: [],
    label: (_: string, v: string) => {
      if (kind === 'servePair') return t('{0} がレセプション', names.get(v) ?? v)
      if (kind === 'attackPair') return t('{0} からのトス', names.get(v) ?? v)
      if (kind === 'comboKill') return t('攻撃コンビ {0}', v)
      if (kind === 'comboCall') return t('セッターコール {0}', v)
      return pressureName(v)
    },
  }
  if (kind === 'pressureSet') {
    const target = (o: string) => setTargetName(o as SetTarget)
    return { ...base, low: true, mark: target, phrase: (o, sh) => t('{0} へ {1}', target(o), pct(sh)),
      paint: o => ({ zones: TARGET_ZONES[o] ?? [], side: 'own' }) }
  }
  if (kind === 'comboCall') return { ...base, low: true, mark: o => o,
    phrase: (o, sh) => t('攻撃コンビ {0} が {1}', o, pct(sh)) }
  if (kind === 'servePair' || kind === 'pressureServe') {
    const what = kind === 'servePair' ? t('崩れたレセプション') : t('サーブミス')
    return { ...base, yes: 'yes', mark: o => o === 'yes' ? what : t('それ以外'),
      phrase: (o, sh) => t('{0} の割合 {1}', what, pct(o === 'yes' ? sh : 1 - sh)) }
  }
  return { ...base, yes: 'yes',
    phrase: (o, sh) => o === 'yes' ? t('決定率 {0}', pct(sh)) : t('決定率が {0} に落ちる', pct(1 - sh)),
    mark: o => o === 'yes' ? t('決まったアタック') : t('決まらなかったアタック') }
}

export function tacticalSpecs(c: Ctx): Spec[] {
  const buckets: Record<Tactic, Case[]> = { servePair: [], attackPair: [], comboCall: [], comboKill: [], pressureSet: [], pressureKill: [], pressureServe: [] }
  const names = new Map<string, string>()
  const add = (kind: Tactic, ref: PlayRef, situation: string | null, out: string) =>
    buckets[kind].push({ ref, out, dims: { situation } })
  for (const rows of c.byMatch.values()) {
    for (const [i, r] of rows.entries()) {
      if (!c.mine(r)) continue
      const p = r.play, next = rows[i + 1]
      const linked = next && p.rallyId != null && p.rallyId === next.play.rallyId && p.setNum === next.play.setNum
      if (p.skill === 'S') {
        if (p.effect) add('pressureServe', r, pressureOf(r), p.effect === '=' ? 'yes' : 'no')
        if (!linked || c.mine(next) || next.play.skill !== 'R' || !['#', '+', '!', '-', '/', '='].includes(next.play.effect)) continue
        const receiver = JSON.stringify([next.teamCode, next.personKey])
        names.set(receiver, `${next.teamCode} ${playerLabel(next)}`)
        add('servePair', r, receiver, ['-', '/', '='].includes(next.play.effect) ? 'yes' : 'no')
      }
      if (p.skill === 'A' && p.effect) {
        const kill = p.effect === '#' ? 'yes' : 'no'
        add('pressureKill', r, pressureOf(r), kill)
        if (r.combo) add('comboKill', r, r.combo, kill)
      }
      if (p.skill !== 'E' || !linked || !c.mine(next) || next.play.skill !== 'A') continue
      if (next.play.effect) {
        const setter = personOf(r)
        names.set(setter, playerLabel(r))
        add('attackPair', next, setter, next.play.effect === '#' ? 'yes' : 'no')
      }
      if (r.combo && next.combo) add('comboCall', r, r.combo, next.combo)
      const target = setTarget(next.play, p.playerKey, p)
      if (target) add('pressureSet', r, pressureOf(r), target)
    }
  }
  const specs: Spec[] = []
  for (const kind of Object.keys(buckets) as Tactic[]) {
    for (const [person, cases] of groupBy(buckets[kind], x => personOf(x.ref))) {
      specs.push(makeSpec(kind, person, cases, names))
    }
  }
  return specs
}
