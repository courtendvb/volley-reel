import { t } from '../../../shared/i18n'
import type { Match } from '../../../shared/types'

// How far back the plays are taken from: the matches newest first, each standing for itself and the newer ones.
export function MatchScope({ list, since, onChange }: { list: Match[]; since: string; onChange: (id: string) => void }) {
  if (list.length < 2) return null
  const last = list.length - 1 // back to the oldest is every match
  return <label className="check">{t('対象の試合')} <select value={list.findIndex(m => m.id === since) === last ? '' : since} onChange={e => onChange(e.target.value)}>
    <option value="">{t('すべての試合（{0}）', list.length)}</option>
    {list.slice(0, last).map((m, i) => <option key={m.id} value={m.id}>{t('{0} まで（{1} 試合）', `${m.date ?? t('日付なし')}　${m.teams.map(x => x.code).join('–')}`, i + 1)}</option>)}
  </select></label>
}
