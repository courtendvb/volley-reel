import { useMemo, useState } from 'react'
import type { ReportMatch } from '../../../shared/report'
import { t } from '../../../shared/i18n'
import { repeatOf, type DistShift, type Focus, type Repeat } from '../../../shared/distShift'
import { PLACE_NAMES, SET_PLACES, DEFAULT_SELECT, REC_GRADES, setterProfile, type ProfileLine, SET_BYS, SITUATION_BYS, setShiftGrid, type SituationBy, type SetBy, setShiftReport, setterList, type SetPlace, type SetSelect, type ShiftLine } from '../../../shared/setShift'

// 分析 › セット配分の変化: whether the setter's distribution moves from match to match or stays the same.
// Each match (or rotation) is boiled down to the shift from the project's own distribution (TVD), how
// concentrated it is (HHI) and where it moved most. Drawn as courts (a share in each zone) or as a table;
// by match or by rotation.
type View = 'court' | 'table'

const pct = (v: number) => `${Math.round(v * 100)}%`
const signed = (v: number) => { const r = Math.round(v * 100); return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r)}pt` }
const repeatName = (r: Repeat) => ({ high: t('ほぼ固定'), mid: t('やや変化'), low: t('大きく変化') })[r]
const byName = (b: SetBy) => ({ match: t('試合別'), rotation: t('ローテ別'), score: t('スコア状況別'), prev: t('相手のサーブラン別'), serve: t('相手のサーブ種類別'), oppSetter: t('相手セッターの前衛・後衛別') })[b]
const colTitle = (by: SetBy, k: string) => ({
  rotation: k, early: t('自チーム 0–9 点'), mid: t('自チーム 10–19 点'), late: t('自チーム 20 点〜'),
  first: t('相手サーブ 1本目'), retry: t('相手サーブ 2本目以降'), jump: t('ジャンプサーブ'), float: t('フローター'), front: t('相手セッターが前衛（P2 P3 P4）'), back: t('相手セッターが後衛（P1 P6 P5）'),
})[by === 'rotation' ? 'rotation' : k as 'early'] ?? k
const focusName = (f: Focus) => ({ spread: t('分散'), normal: t('標準'), concentrated: t('集中') })[f]

function Deltas({ s }: { s: DistShift<SetPlace> }) {
  return <>{s.deltas.length ? s.deltas.map(d => <span key={d.key} className={`shift-chip ${d.delta > 0 ? 'up' : 'down'}`}>{PLACE_NAMES[d.key]} {signed(d.delta)}</span>) : <span className="muted">—</span>}</>
}
const Badge = ({ s }: { s: DistShift<SetPlace> }) => (s.small ? <span className="shift-badge" title={t('セット数が少ないので、ズレや偏りは大きく出がちです')}>{t('参考値')}</span> : null)

// A half court, the net on top: where the sets went. Zone4 (left front), Zone3 (middle front), Zone2/1 (the
// whole right side), Pipe (middle back) and SD (the setter's own, left back). Each zone's share, and how far
// it is from the baseline's (the baseline's own court has none).
const CELLS: Record<SetPlace, [number, number, number, number]> = { left: [0, 0, 1, 1], middle: [1, 0, 1, 1], right: [2, 0, 1, 2], pipe: [1, 1, 1, 1], dump: [0, 1, 1, 1] }
function Court({ line, base, name }: { line: ShiftLine; base: ShiftLine | null; name?: string }) {
  const n = SET_PLACES.reduce((a, k) => a + line.counts[k], 0), bn = SET_PLACES.reduce((a, k) => a + (base?.counts[k] ?? 0), 0)
  const W = 150, H = 150, X = 6, Y = 12, cw = (W - X * 2) / 3, ch = (H - Y - 6) / 2
  const s = line.shift
  return (
    <div className={`shift-court${s?.repeat === 'low' ? ' big' : ''}${s ? '' : ' empty'}`}>
      <b className="shift-name" title={line.label || undefined}>{line.label || name || t('基準（全試合）')}</b>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={line.label}>
        <line x1={X} x2={W - X} y1={Y - 3} y2={Y - 3} stroke="#333" strokeWidth={3} />
        {SET_PLACES.map(k => {
          const [cx, cy, w, h] = CELLS[k], v = n ? line.counts[k] / n : null, b = bn ? (base?.counts[k] ?? 0) / bn : null
          const d = v !== null && b !== null && base ? v - b : null
          const x = X + cx * cw, y = Y + cy * ch, mx = x + (w * cw) / 2, my = y + (h * ch) / 2
          return (
            <g key={k}>
              <rect x={x} y={y} width={w * cw} height={h * ch} fill={v === null ? 'none' : `color-mix(in srgb, #38BDF8 ${Math.round(Math.min(1, v / 0.5) * 55)}%, #fff)`} stroke="#888" />
              <text x={mx} y={my - 10} fontSize={9} textAnchor="middle" fill="#555">{PLACE_NAMES[k]}</text>
              <text x={mx} y={my + 6} fontSize={16} fontWeight={700} textAnchor="middle" fill="#111">{v === null ? '—' : pct(v)}</text>
              {d !== null && Math.round(d * 100) !== 0 && <text x={mx} y={my + 20} fontSize={10} textAnchor="middle" fontWeight={600} fill={d > 0 ? '#16a34a' : '#dc2626'}>{signed(d)}</text>}
            </g>
          )
        })}
      </svg>
      {!s ? <span className="muted">{t('対象外')}</span> : (
        <span className="shift-meta">
          {s.tvd !== null && <>{t('ズレ')} <b className={`shift-tvd ${s.repeat}`}>{pct(s.tvd)}</b>（{repeatName(s.repeat!)}）<br /></>}
          {focusName(s.focus)}（HHI {s.hhi.toFixed(2)}）<br /><span className="muted">n={s.n}</span> <Badge s={s} />
        </span>
      )}
    </div>
  )
}

function CompareTable({ lines, base }: { lines: ShiftLine[]; base: ShiftLine }) {
  const shade = (v: number) => ({ background: `color-mix(in srgb, #38BDF8 ${Math.round(Math.min(1, Math.abs(v) / 0.2) * 38)}%, transparent)` })
  const bs = base.shift
  const share = (l: ShiftLine, k: SetPlace) => { const n = SET_PLACES.reduce((a, p) => a + l.counts[p], 0); return n ? l.counts[k] / n : null }
  return (
    <table className="analysis-table shift-table">
      <thead><tr><th>{t('対象')}</th>{SET_PLACES.map(k => <th key={k}>{PLACE_NAMES[k]}</th>)}<th className="key">{t('基準比ズレ')}</th><th>HHI</th><th>n</th><th>{t('ひとこと')}</th></tr></thead>
      <tbody>
        <tr className="total shift-base"><th>{t('基準（全試合）')}</th>{SET_PLACES.map(k => <td key={k}>{share(base, k) === null ? '' : pct(share(base, k)!)}</td>)}<td>{bs?.tvd == null ? '—' : pct(bs.tvd)}</td><td>{bs ? bs.hhi.toFixed(2) : ''}</td><td>{bs?.n ?? 0}</td><td>{bs ? focusName(bs.focus) : ''}</td></tr>
        {lines.map(l => {
          const s = l.shift
          return (
            <tr key={l.label + SET_PLACES.map(k => l.counts[k]).join()}>
              <th title={l.label}>{l.label}</th>
              {SET_PLACES.map(k => { const v = share(l, k), b = share(base, k); return <td key={k} style={v !== null && b !== null ? shade(v - b) : undefined}>{v === null ? '' : pct(v)}</td> })}
              {s ? <>
                <td className="key" style={s.tvd !== null ? shade(s.tvd) : undefined}>{s.tvd === null ? '—' : pct(s.tvd)}</td><td>{s.hhi.toFixed(2)}</td><td>{s.n}</td>
                <td className="shift-say">{[s.repeat ? repeatName(s.repeat) : '', focusName(s.focus)].filter(Boolean).join(' · ')} <Deltas s={s} /> <Badge s={s} /></td>
              </> : <><td className="key">—</td><td /><td>0</td><td className="muted">{t('対象外')}</td></>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// The setter as a whole: how far they move from their own average, seen from each side (click a row to look at it).
function Profile({ lines, by, onPick }: { lines: ProfileLine[]; by: SetBy; onPick: (b: SetBy) => void }) {
  const live = lines.filter(l => l.mean !== null)
  if (!live.length) return null
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null)
  const say = (m: number, real: boolean) => (real ? repeatName(repeatOf(m)) : t('偶然の範囲'))
  const cond = live.filter(l => l.by !== 'match') // the condition views: how far the conditions differ from the whole
  const blurs = live.flatMap(l => l.blur).filter(x => x.mean !== null)
  const allCond = mean(cond.map(l => l.mean!)), allBlur = mean(blurs.map(x => x.mean!))
  return (
    <table className="analysis-table shift-profile">
      <caption>{t('条件による違いと、試合ごとのブレ（見方ごと）')}</caption>
      <thead><tr>
        <th>{t('見方')}</th>
        <th className="key" title={t('条件ごとの配分が、全体の配分からどれだけ違うか')}>{t('条件による違い')}</th><th title={t('同じセット数なら偶然だけで出るズレの目安')}>{t('偶然の目安')}</th><th>{t('判定')}</th>
        <th title={t('同じ条件の中で、試合ごとの配分が、その条件の合計からどれだけ違うか')}>{t('試合ごとのブレ')}</th>
        <th>{t('いちばん動いた所')}</th>
      </tr></thead>
      <tbody>
        {lines.map(l => (
          <tr key={l.by} className={l.by === by ? 'lead' : undefined} onClick={() => onPick(l.by)} style={{ cursor: 'pointer' }}>
            <th>{byName(l.by)}</th>
            {l.mean === null ? <><td className="key">—</td><td /><td className="muted">{t('対象外')}</td><td /><td /></> : <>
              {l.by === 'match' ? <><td className="key">—</td><td /><td /></> : <>
                <td className="key"><span className="shift-bar" style={{ width: `${Math.min(100, (l.mean / 0.3) * 100)}%` }} />{pct(l.mean)}</td>
                <td>{pct(l.chance)}</td><td>{say(l.mean, l.real)}</td></>}
              <td className="shift-say">{l.blur.filter(x => x.mean !== null).map(x => (
                <span key={x.key} className={`shift-chip${x.real ? ' down' : ''}`} title={`${t('偶然の目安')} ${pct(x.chance)}`}>{x.key ? `${colTitle(l.by, x.key)} ` : ''}{pct(x.mean!)}{x.real ? '' : ` ${t('偶然の範囲')}`}</span>
              ))}</td>
              <td className="shift-say">{l.worst && <>{colTitle(l.by, l.worst.key)} {l.worst.shift.tvd !== null && <b>{pct(l.worst.shift.tvd)}</b>} <Deltas s={l.worst.shift} /> <Badge s={l.worst.shift} /></>}</td>
            </>}
          </tr>
        ))}
        <tr className="total"><th>{t('総合')}</th>
          <td className="key">{allCond === null ? '—' : pct(allCond)}</td><td /><td>{allCond === null ? '' : say(allCond, cond.some(l => l.real))}</td>
          <td>{allBlur === null ? '' : <>{pct(allBlur)} {say(allBlur, blurs.some(x => x.real))}</>}</td><td />
        </tr>
      </tbody>
    </table>
  )
}

// For the meeting: the whole's distribution, and where a condition really moves it, in points (only the ones
// beyond what chance gives).
function Meeting({ lines }: { lines: ProfileLine[] }) {
  const share = (c: Record<SetPlace, number>) => { const n = SET_PLACES.reduce((a, k) => a + c[k], 0); return SET_PLACES.filter(k => c[k]).map(k => `${PLACE_NAMES[k]} ${pct(c[k] / n)}`).join('・') }
  const blocks = lines.filter(l => l.mean !== null).map(l => ({
    head: `${byName(l.by)}: ${t('全体')} ${share(l.whole)}`,
    items: l.units.map(u => `${colTitle(l.by, u.key)}（n=${u.n}）: ${u.deltas.filter(d => Math.round(d.delta * 100) !== 0).map(d => `${PLACE_NAMES[d.key]} ${signed(d.delta)}`).join('・')}`),
  })).filter(b => b.items.length)
  const text = blocks.map(b => [b.head, ...b.items.map(i => '  ' + i)].join('\n')).join('\n')
  return (
    <div className="shift-meeting">
      <h4>{t('ミーティング用（全体 → 条件）')}{blocks.length > 0 && <button onClick={() => void navigator.clipboard.writeText(text)}>{t('コピー')}</button>}</h4>
      {blocks.length ? blocks.map(b => <div key={b.head}><b>{b.head}</b><ul>{b.items.map(i => <li key={i}>{i}</li>)}</ul></div>) : <p className="muted">{t('偶然を超えて変わった条件はありません')}</p>}
    </div>
  )
}

export function SetShift({ list, team }: { list: ReportMatch[]; team: string }) {
  const [view, setView] = useState<View>('court')
  const [by, setBy] = useState<SetBy>('match')
  const [sel, setSel] = useState<SetSelect>(DEFAULT_SELECT)
  const [byRot, setByRot] = useState(false) // a situation split, rotation by rotation
  const report = useMemo(() => setShiftReport(list, sel, by), [list, sel, by])
  const profile = useMemo(() => setterProfile(list, sel), [list, sel])
  const ref = (g: { base: ShiftLine; overall: ShiftLine | null }) => (SITUATION_BYS.includes(by as SituationBy) && g.overall ? g.overall : g.base) // what a match's court is compared with: the whole for a situation, the column otherwise
  const situation = SITUATION_BYS.includes(by as SituationBy)
  const grid = useMemo(() => (situation && byRot ? setShiftGrid(list, sel, by as SituationBy) : null), [list, sel, by, situation, byRot])
  const setters = useMemo(() => setterList(list), [list])
  const views: [View, string][] = [['court', t('コート')], ['table', t('比較表')]]
  const tick = (g: string, on: boolean) => setSel(x => ({ ...x, recs: REC_GRADES.filter(r => (r === g ? on : x.recs.includes(r))) }))
  const shown = report.groups[0].lines.map((_, i) => report.groups.some(g => SET_PLACES.some(k => g.lines[i].counts[k]))) // matches the setter played in
  const empty = grid ? !SET_PLACES.some(k => grid.base[0].counts[k]) : !report.groups.some(g => SET_PLACES.some(k => g.base.counts[k]))
  return (
    <div className="set-shift">
      <div className="attack-detail-picker">
        <span className="segmented" role="radiogroup" aria-label={t('表示')}>
          {views.map(([v, label]) => <button key={v} role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{label}</button>)}
        </span>
        <label>{t('分け方')}: <select value={by} onChange={e => setBy(e.target.value as SetBy)}>
          {SET_BYS.map(v => <option key={v} value={v}>{byName(v)}</option>)}
        </select></label>
        {situation && <label className="check" title={t('全ローテーションの合計と、ローテーションごとを並べて見る（試合ごとの行はなくなります）')}><input type="checkbox" checked={byRot} onChange={e => setByRot(e.target.checked)} />{t('ローテ別も見る')}</label>}
        <label>{t('セッター')}: <select value={sel.setter ?? ''} onChange={e => setSel(x => ({ ...x, setter: e.target.value || null }))}>
          <option value="">{t('全員')}</option>{setters.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}
        </select></label>
        <span className="sep" />
        <span className="muted">{t('レセプション')}</span>
        {REC_GRADES.map(g => <label key={g} className="check"><input type="checkbox" checked={sel.recs.includes(g)} onChange={e => tick(g, e.target.checked)} />{g}</label>)}
        <label className="check" title={t('レセプション以外（ディグ・チャンスボールなど）からのセット')}><input type="checkbox" checked={sel.trans} onChange={e => setSel(x => ({ ...x, trans: e.target.checked }))} />{t('切り返し')}</label>
      </div>
      <Profile lines={profile} by={by} onPick={setBy} />
      <Meeting lines={profile} />
      <p className="muted">{by === 'match' ? t('{0} のセットの行き先（全試合の配分と比べる）', team) : t('{0} のセットの行き先（{1}ごとの全試合の配分と比べる）', team, byName(by).replace(/別$/, ''))}</p>
      {empty ? <p className="muted">{t('セットのデータがありません')}</p> : <>
        {grid ? (() => {
          const title = (c: string) => (c === 'all' ? t('全ローテ') : c)
          const cell = (r: typeof grid.rows[number], i: number) => ({ ...r.cells[i], label: colTitle(by, r.key) })
          return view === 'court' ? (
            // a column for all the rotations together and one for each; the baseline on top, a row per condition under it
            <div className="shift-grid" style={{ gridTemplateColumns: `repeat(${grid.cols.length}, max-content)` }}>
              {grid.cols.map(c => <div key={c} className="shift-colhead"><h4>{title(c)}</h4></div>)}
              {grid.base.map((l, i) => <Court key={'b' + i} line={l} base={null} name={t('すべての条件')} />)}
              {grid.rows.map(r => grid.cols.map((c, i) => <Court key={r.key + c} line={cell(r, i)} base={grid.base[i]} />))}
            </div>
          ) : grid.cols.map((c, i) => (
            <div key={c} className="shift-group"><h4>{title(c)}</h4><CompareTable lines={grid.rows.map(r => cell(r, i))} base={grid.base[i]} /></div>
          ))
        })() : <>
        {view === 'court' && by === 'match' ? (
          <div className="shift-courts"><Court line={report.groups[0].base} base={null} />{report.groups[0].lines.map((l, i) => shown[i] && <Court key={i} line={l} base={report.groups[0].base} />).reverse()}</div>
        ) : view === 'court' ? (
          // a column per rotation (score band …): the baseline on top, with its own shift from all the columns together, and the newest match under it
          <div className="shift-grid" style={{ gridTemplateColumns: `repeat(${report.groups.length}, max-content)` }}>
            {report.groups.map(g => <div key={g.title} className="shift-colhead"><h4>{colTitle(by, g.title)}</h4></div>)}
            {report.groups.map(g => <Court key={g.title + 'b'} line={g.base} base={g.overall} name={t('全試合')} />)}
            {report.groups[0].lines.map((_, k) => report.groups[0].lines.length - 1 - k).filter(i => shown[i]).map(i => report.groups.map(g => <Court key={g.title + i} line={g.lines[i]} base={ref(g)} />))}
          </div>
        ) : report.groups.map(g => (
          <div key={g.title} className="shift-group">
            {g.title && <h4>{colTitle(by, g.title)}</h4>}
            <CompareTable lines={[...g.lines].reverse().filter(l => shown[g.lines.indexOf(l)])} base={ref(g)} />
          </div>
        ))}
        </>}
      </>}
      {by !== 'match' && !grid && <p className="hint">{t('各列の一番上は、その条件の全試合の合計で、「ズレ」は全体の配分からのズレです。その下の試合は、条件別では全体の配分と、ローテ別ではその列（そのローテ）の合計と比べています。得点は、そのラリーの前の自チームの得点。相手サーブ 1本目は、相手のサーブランの最初のサーブを受けたとき（直前のラリーが、こちらがレセプションで落としたものではないとき）、2本目以降は、直前のラリーでレセプションから決められなかったときです（切り返しのセットは入りません）。相手のサーブは、ジャンプサーブとフローター（ジャンプフローターを含む）に分けます')}</p>}
      {by === 'oppSetter' && <p className="hint">{t('相手セッターの前衛・後衛は、そのラリーの相手のローテーション（DVW の番号）から決めています。P2・P3・P4 が前衛、P1・P6・P5 が後衛です')}</p>}
      {grid && <p className="hint">{t('一番左の列が全ローテーションの合計で、右にローテーションごとが並びます。各列の一番上は、そのローテの全体の配分（すべてのセット）で、その下の各条件は、これと比べたズレです。試合ごとの行は出ません')}</p>}
      <p className="hint">{t('上の表の「条件による違い」は、条件（ローテ・得点・サーブなど）ごとの配分が、全体の配分からどれだけ違うかを、「試合ごとのブレ」は、同じ条件の中で、試合ごとの配分がその条件の合計からどれだけ違うかを、それぞれセット数で重みを付けて平均したものです。「偶然の目安」は、同じセット数なら偶然だけで出るズレです。判定は、全体の配分どおり（ブレの方は、その条件の合計どおり）に配っていたとして、これだけずれる確率（カイ二乗検定）が5%未満のときだけ「変わっている」とし、それ以外は「偶然の範囲」です。区分が細かいほどセットが少なくなり、変わっていても見つかりにくくなります（目安として、1つの条件に100セットほどあって、ようやく20ポイント前後の違いが見える程度です）')}</p>
      <p className="hint">{t('ズレ（TVD）は、配分の何％分を別の行き先に動かしたか（0〜100%）。5%まではほぼ固定、6〜12%はやや変化、13%以上は大きく変化。偏り（HHI）は各行き先の割合の2乗の和で、大きいほど特定の行き先に集中しています（均等なら 1÷行き先の数）。基準は、試合別なら全試合の配分、ローテ別ならそのローテの全試合の配分です（どちらもその試合を含みます）。セットが {0} 本未満の行は参考値です。表示は四捨五入のため、内訳が1%前後ずれることがあります', 15)}</p>
    </div>
  )
}
