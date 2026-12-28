import { useMemo, useState } from 'react'
import type { Match, ParsedDVW, Play } from '../../../shared/types'
import { displayName } from '../../../shared/dvw'
import { scoutSuspects, SUSPECT_KINDS, type Suspect, type SuspectKind } from '../../../shared/scoutCheck'
import { serveMarkOf } from '../../../shared/serveMark'
import { t } from '../../../shared/i18n'

// The suspects said to be all right, by match, kept on this computer.
const OK_KEY = 'vr.scoutCheckOk'
function readOk(): Record<string, string[]> {
  try { const v = JSON.parse(localStorage.getItem(OK_KEY) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Record<string, string[]> : {} } catch { return {} }
}
function writeOk(matchId: string, keys: string[]): void {
  try {
    const { [matchId]: _old, ...rest } = readOk()
    localStorage.setItem(OK_KEY, JSON.stringify(keys.length ? { ...rest, [matchId]: keys } : rest))
  } catch { /* not kept: they are listed again next time */ }
}

const HEADS: Record<SuspectKind, string> = {
  server: t('サーブ順と違う選手のサーブ'),
  touches: t('同じチームの 4 回目の接触'),
  twice: t('同じ選手が続けて触っている'),
  backRow: t('後衛の選手のブロック、または前からのアタック'),
  winner: t('最後のプレーと得点したチームが合わない'),
  time: t('前のプレーより時刻が早い'),
  noEnd: t('最後のプレーでラリーが終わっていない'),
}
const HINTS: Partial<Record<SuspectKind, string>> = {
  time: t('行を押して、上の「このプレー」の赤い線を合わせると直ります'),
  noEnd: t('審判の判定で終わったラリーなら、問題ありません'),
}

// データ修正 › 入力の確認: the plays of this match the rules say can't be right (scoutCheck.ts). A row shows its
// play on the video; 直す opens its code, 問題なし takes it off the list. Worked out again after every correction.
export function ScoutCheckPanel({ match, dvw, selectedId, onPick, onEdit }: {
  match: Match; dvw: ParsedDVW; selectedId: number | null
  onPick: (p: Play) => void; onEdit: (p: Play) => void
}) {
  const [open, setOpen] = useState(false)
  const [ok, setOk] = useState<string[]>(() => readOk()[match.id] ?? [])
  const keep = (keys: string[]) => { setOk(keys); writeOk(match.id, keys) }
  const all = useMemo(() => scoutSuspects(dvw, p => {
    const hit = serveMarkOf({ serveMarks: match.serveMarks }, p)?.hit
    return hit === undefined ? p.time : hit - match.offsetSec
  }), [dvw, match.serveMarks, match.offsetSec])
  const list = all.filter(s => !ok.includes(s.key)), passed = all.length - list.length
  const detail = (s: Suspect) => (s.kind === 'server' ? t('P1 は #{0}', s.p1 ?? '') : s.before ? t('前のプレー: {0}', s.before.code) : '')
  const code = (p: Play) => dvw.teams[p.side === '*' ? 0 : 1].code
  return (
    <div className="scout-check">
      <div className="scout-check-head">
        <span>{list.length ? t('疑わしいプレー {0} 件', list.length) : t('疑わしいプレーはありません')}</span>
        {list.length > 0 && <button className="small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('一覧を閉じる') : t('一覧を開く')}</button>}
        {passed > 0 && <button className="link quiet small" onClick={() => keep([])}>{t('問題なしにした {0} 件を戻す', passed)}</button>}
      </div>
      {open && SUSPECT_KINDS.map(kind => {
        const rows = list.filter(s => s.kind === kind)
        if (!rows.length) return null
        return (
          <section key={kind} aria-label={HEADS[kind]}>
            <div className="scout-check-kind">
              <b>{HEADS[kind]}</b><span className="muted">{rows.length}</span>
              {rows.length > 1 && <button className="link quiet small" onClick={() => keep([...ok, ...rows.map(s => s.key)])}>{t('すべて問題なし')}</button>}
            </div>
            {HINTS[kind] && <p className="muted small">{HINTS[kind]}</p>}
            <ul>
              {rows.map(s => (
                <li key={`${s.key}:${s.play.id}`} className={s.play.id === selectedId ? 'on' : ''}>
                  <button className="scout-check-play" aria-current={s.play.id === selectedId} title={t('動画でこのプレーを見る')} onClick={() => onPick(s.play)}>
                    <span className="score">S{s.play.setNum} {s.play.score.home}-{s.play.score.away}</span>
                    <span className="who">{dvw.allHome ? '' : `${code(s.play)} `}#{s.play.jersey} {displayName(dvw.players, s.play.side, s.play.jersey)}</span>
                    <code>{s.play.code}</code>
                    <span className="muted">{detail(s)}</span>
                  </button>
                  {kind !== 'time' && <button className="small" onClick={() => onEdit(s.play)}>{t('直す…')}</button>}
                  <button className="small" onClick={() => keep([...ok, s.key])}>{t('問題なし')}</button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
