import { useMemo } from 'react'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import type { Match, PlayerRole } from '../shared/types'
import { formation, receptionTargets, settle, SLOTS, type ServeTarget, type Slot, type Three, ROW_VERSION } from './receptionSpots.ts'
import { useReceptionFixes } from './useReceptionFixes.ts'
import { useReceptionRows, useReceptionView } from './useReceptionSpots.ts'
import { stopAutoRead } from './useAutoRead.ts'

// 「トラッキング」 › レセプション: the target team's three passers, rotation by rotation, seen from behind its end
// line. A match is read from its video first (in the background).

export const SLOT_COLORS: Record<Slot, string> = { F: '#DC2626', L: '#0891B2', B: '#D97706' }
const ROTATIONS = [1, 6, 5, 4, 3, 2]

export function ReceptionSpots({ list, matches, roles }: { list: ReportMatch[]; matches: Match[]; roles?: Record<string, PlayerRole> }) {
  const [view, setView] = useReceptionView()
  const ids = list.flatMap(o => (o.id ? [o.id] : []))
  const { rows, running, error } = useReceptionRows(ids)
  const [fixes] = useReceptionFixes()
  const read = useMemo(() => list.map(o => {
    const match = matches.find(m => m.id === o.id)
    const targets = match?.court ? receptionTargets(o.d, match.court, match.offsetSec, roles, match.serveMarks) : []
    const mine = targets.filter(k => k.side === o.side)
    // Both teams are settled: telling the shirts apart takes both, though only one team is drawn.
    return { o, match, targets: mine, three: settle(targets, rows[o.id ?? ''] ?? [], fixes[o.id ?? '']) }
  }), [list, matches, roles, rows, fixes])

  const all: { k: ServeTarget; three: Three }[] = read.flatMap(m => m.targets.flatMap(k => {
    const three = m.three.get(k.fp)
    return three && SLOTS.some(s => !three[s].guess) && (!view.nearOnly || k.near) ? [{ k, three }] : [] // all guessed adds nothing here
  }))
  const start = (id: string) => void window.api.receptionStart(id)
  // Stopped by hand, the going through the library stops too.
  const stop = () => { stopAutoRead(); void window.api.receptionCancel() }

  return (
    <div className="reception-spots">
      <div className="reception-spots-options">
        <label><input type="checkbox" checked={view.nearOnly} onChange={e => setView({ nearOnly: e.target.checked })} /> {t('カメラの手前側だけを使う（低いカメラの映像向け）')}</label>
        <span className="muted">{t('映像の印の出し方は「表示」タブで選びます')}</span>
      </div>
      {running && !list.some(o => o.id === running.matchId) && (
        <p>{t('倉庫の別の試合を読み取り中… {0}/{1}', running.done, running.total)} <button onClick={stop}>{t('中止')}</button></p>
      )}
      <table className="analysis-table">
        <tbody>
          {read.map(({ o, match, targets }) => {
            const done = targets.filter(k => (rows[o.id ?? ''] ?? []).some(r => r.fp === k.fp && r.v === ROW_VERSION)).length
            const now = running?.matchId === o.id ? running : null
            return (
              <tr key={o.id}>
                <th>{o.label}</th>
                <td>{!match?.court ? t('コートが未設定です') : now ? t('読み取り中… {0}/{1}', now.done, now.total) : t('{0}/{1} 本を読み取り済み', done, targets.length)}</td>
                <td>{match?.court && (now ? <button onClick={stop}>{t('中止')}</button>
                  : <button disabled={!!running || done === targets.length} onClick={() => start(match.id)}>{t('映像から読み取る')}</button>)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {error && <p className="error">{error}</p>}
      {all.length > 0 && (
        <>
          <div className="reception-spots-grid">
            {ROTATIONS.map(z => <Rotation key={z} title={`S${z}`} list={all.filter(o => o.k.rotation === z)} />)}
          </div>
          <p className="hint">{t('大きい丸は中央値、小さい点は1本ごと。どの選手がアウトサイドかは、映像の背番号ではなくスカウトと立ち位置から当てはめています。')} {t('映像の点線と「?」の円は、検出できず同じローテーションの他のサーブから推定した位置です。')}</p>
        </>
      )}
    </div>
  )
}

function Rotation({ title, list }: { title: string; list: { k: ServeTarget; three: Three }[] }) {
  const f = formation(list)
  return (
    <figure>
      <figcaption><strong>{title}</strong> {t('{0}本', list.length)}{f && <> ・ {t('間隔')} {f.gaps.map(g => `${g.toFixed(1)}m`).join(' / ')}</>}</figcaption>
      <svg viewBox="-0.6 -0.6 10.2 10.4" role="img" aria-label={title}>
        <rect x="-0.6" y="-0.6" width="10.2" height="10.4" fill="#C4955F" />
        <rect width="9" height="9" fill="#D9A066" stroke="#FFF" strokeWidth="0.06" />
        <path d="M0 3H9M3 0V9M6 0V9" stroke="#FFF" strokeWidth="0.03" opacity="0.7" />
        <path d="M0 0H9" stroke="#FFF" strokeWidth="0.18" />
        {list.map(o => SLOTS.map(s => !o.three[s].guess && <circle key={`${o.k.fp} ${s}`} cx={o.three[s].x} cy={o.three[s].d} r="0.1" fill={SLOT_COLORS[s]} opacity="0.5" />))}
        {f && <path d={`M${f.order.map(s => `${f.at[s].x} ${f.at[s].d}`).join('L')}`} fill="none" stroke="#111" strokeWidth="0.05" strokeDasharray="0.15 0.1" />}
        {f && SLOTS.map(s => (
          <g key={s}>
            <circle cx={f.at[s].x} cy={f.at[s].d} r="0.45" fill={SLOT_COLORS[s]} stroke="#FFF" strokeWidth="0.06" />
            <text x={f.at[s].x} y={f.at[s].d + 0.17} fontSize={f.numbers[s].length > 2 ? 0.34 : 0.48} textAnchor="middle" fill="#FFF">{f.numbers[s]}</text>
            <text x={f.at[s].x} y={f.at[s].d + 0.95} fontSize="0.38" textAnchor="middle" fill="#111">{t('ネットから{0}m', f.at[s].d.toFixed(1))}</text>
          </g>
        ))}
      </svg>
    </figure>
  )
}
