import type { PlayRef } from './filter'
import type { Case, Ctx, Spec } from './insightSituations'
import { groupBy, pct, SERVE_ZONE, TARGET_ZONES } from './insightStats'
import { personOf, playerLabel } from './rotationSplit'
import { serveZoneMarker } from './presets'
import { setTarget, setTargetName, type SetTarget } from './setChart'
import { t } from './i18n'

type Chain = 'nextSet' | 'serveAttack' | 'transition' | 'digQuality' | 'blockTouch'

function condition(kind: Chain, value: string): string {
  if (kind === 'nextSet') return value === '#' ? t('前の自チーム攻撃が決定') : value === '/' ? t('前の自チーム攻撃が被ブロック') : value === '=' ? t('前の自チーム攻撃がミス') : t('前の自チーム攻撃が継続')
  if (kind === 'serveAttack') return value === '4' ? t('ショートサーブ') : t('{0} へのサーブ', SERVE_ZONE()[+value])
  if (kind === 'transition') return value === 'F' ? t('チャンスボール後') : value === 'D' ? t('ディグ後') : t('ブロックタッチ後のディグ')
  return t('相手が Zone{0} から攻撃', value)
}

function spec(kind: Chain, person: string, cases: Case[]): Spec {
  const base = {
    kind, person, checkRepeat: true, subject: `${kind}|${person}`, cases, who: playerLabel(cases[0].ref),
    combos: [['source']], twoSided: [], label: (_: string, v: string) => condition(kind, v),
  }
  if (kind === 'digQuality' || kind === 'blockTouch') {
    const what = kind === 'digQuality' ? t('良好なディグ（#・+）') : t('タッチ後に自チームが攻撃')
    return { ...base, yes: 'yes', mark: o => o === 'yes' ? what : t('それ以外'),
      phrase: (o, sh) => t('{0} の割合 {1}', what, pct(o === 'yes' ? sh : 1 - sh)) }
  }
  const target = (o: string) => setTargetName(o as SetTarget)
  return { ...base, low: true, mark: target,
    phrase: (o, sh) => kind === 'serveAttack' ? t('相手の初回攻撃は {0} が {1}', target(o), pct(sh)) : t('{0} へ {1}', target(o), pct(sh)),
    paint: o => ({ zones: TARGET_ZONES[o] ?? [], side: kind === 'serveAttack' ? 'other' : 'own' }) }
}

// Only link recorded contacts within one rally. The previous attacking result
// alone survives a rally boundary, and never a change of match or set.
export function chainSpecs(c: Ctx): Spec[] {
  const buckets: Record<Chain, Case[]> = { nextSet: [], serveAttack: [], transition: [], digQuality: [], blockTouch: [] }
  function add(kind: Chain, ref: PlayRef, source: string, out: string) {
    buckets[kind].push({ ref, out, dims: { source } })
  }
  for (const refs of c.byMatch.values()) {
    let previous: string | null = null, set = -1
    for (const rs of groupBy(refs, r => r.play.rallyId == null ? null : `${r.play.setNum}:${r.play.rallyId}`).values()) {
      if (set !== rs[0].play.setNum) { set = rs[0].play.setNum; previous = null }
      for (const [i, r] of rs.entries()) {
        if (!c.mine(r)) continue
        const p = r.play, prev = rs[i - 1], next = rs[i + 1]
        if (p.skill === 'A') previous = ['#', '/', '='].includes(p.effect) ? p.effect : ['+', '-', '!'].includes(p.effect) ? 'play' : null
        if (p.skill === 'E' && next && c.mine(next) && next.play.skill === 'A') {
          const target = setTarget(next.play, p.playerKey, p)
          if (!target) continue
          if (previous) add('nextSet', r, previous, target)
          if (prev && c.mine(prev) && (prev.play.skill === 'D' || prev.play.skill === 'F')) {
            const block = rs[i - 2]
            const touched = prev.play.skill === 'D' && block && c.mine(block) && block.play.skill === 'B'
            add('transition', r, touched ? 'BD' : prev.play.skill, target)
          }
        }
        if (p.skill === 'S' && next && !c.mine(next) && next.play.skill === 'R') {
          const zone = serveZoneMarker(p), second = rs[i + 2]
          if (zone == null || !second || c.mine(second)) continue
          const setter = second.play.skill === 'E' ? second.play : null
          const attack = setter ? rs[i + 3] : second
          if (!attack || c.mine(attack) || attack.play.skill !== 'A' || attack.play.phase === 't') continue
          const target = setTarget(attack.play, setter?.playerKey ?? '', setter)
          if (target) add('serveAttack', r, String(zone), target)
        }
        if (p.skill !== 'B' && p.skill !== 'D') continue
        const origin = prev && c.mine(prev) && prev.play.skill === 'B' ? rs[i - 2] : prev
        if (!origin || c.mine(origin) || origin.play.skill !== 'A' || !origin.play.startZone) continue
        const zone = String(origin.play.startZone)
        if (p.skill === 'D' && ['#', '+', '!', '-', '/', '='].includes(p.effect)) {
          add('digQuality', r, zone, ['#', '+'].includes(p.effect) ? 'yes' : 'no')
        }
        if (p.skill === 'B' && ['+', '!', '-'].includes(p.effect) && next) {
          const first = rs.slice(i + 1).find(x => !c.mine(x) || x.play.skill === 'A' || x.play.skill === 'F')
          if (first) add('blockTouch', r, zone, c.mine(first) && first.play.skill === 'A' ? 'yes' : 'no')
          else if (rs[rs.length - 1].play.effect === '=') add('blockTouch', r, zone, 'no')
        }
      }
    }
  }
  const out: Spec[] = []
  for (const kind of Object.keys(buckets) as Chain[]) {
    for (const [person, cases] of groupBy(buckets[kind], x => personOf(x.ref))) out.push(spec(kind, person, cases))
  }
  return out
}

// Compare recorded outcomes within each match, excluding the situation from
// its own baseline. This is a descriptive count, not another significance test.
export function repeatCount(cases: Case[], context: Case[], matchesOutcome: (x: Case) => boolean): string {
  const selected = new Set(context)
  const matches = groupBy(cases, x => x.ref.matchId)
  let same = 0, total = 0
  for (const rows of matches.values()) {
    let n = 0, hits = 0, base = 0
    for (const x of rows) {
      if (selected.has(x)) {
        n++
        if (matchesOutcome(x)) hits++
      } else if (matchesOutcome(x)) base++
    }
    if (n < 3 || rows.length - n < 3) continue
    total++
    if (hits * (rows.length - n) > base * n) same++
  }
  return total >= 2 ? ' · ' + t('同じ傾向が {0}/{1} 試合', same, total) : ''
}
