import { useState } from 'react'
import { t } from '../../../shared/i18n'
import { AccountNote } from './AccountDialog'

export interface ExportTarget {
  key: string // 'video', 'scene', 'marker:<n>'
  label: string
  detail: string // what it holds, e.g. "3 シーン・12 クリップ・2分10秒"
  empty: boolean // nothing to export
  hint?: string // more about it, on hover (the row itself stays one short line)
}

interface Props {
  targets: ExportTarget[]
  info: string // the output: size, frame rate, fade, cards
  chapters: boolean // YouTube chapters beside the MP4 of the whole video (the video's setting)
  onChapters: (on: boolean) => void
  quality: { can1080: boolean; height: 720 | 1080 } // 1080p is offered only when every source is at least that high
  onHeight: (h: 720 | 1080) => void
  portrait: boolean // a 9:16 MP4 for phones: the whole picture in the middle, a blurred copy around it
  onPortrait: (on: boolean) => void
  state: { status: string; ratio: number; message: string; outPath?: string } | null
  onExport: (key: string) => void
  onCancel: () => void
  onShowFile: (path: string) => void
  onOpenOverlay: () => void
}

// Export, the last tab of the right column: pick what to export (the whole video, the open
// scene, or one marker group), see what comes out, then one large button. Progress stays here too.
export function ExportPanel({ targets, info, chapters, onChapters, quality, onHeight, portrait, onPortrait, state, onExport, onCancel, onShowFile, onOpenOverlay }: Props) {
  const [pick, setPick] = useState('video')
  const chosen = targets.find(t => t.key === pick) ?? targets[0]
  const busy = state?.status === 'running' || state?.status === 'preparing'
  return (
    <section className="export-panel" data-export>
      <div className="export-body">
        <AccountNote what="export" />
        <div className="export-targets" role="radiogroup" aria-label={t('書き出す範囲')}>
          {targets.map(t => (
            <label key={t.key} className={`export-target${t.key === chosen?.key ? ' on' : ''}${t.empty ? ' empty' : ''}`} title={t.hint}>
              <input type="radio" name="export-target" checked={t.key === chosen?.key} disabled={t.empty || busy} onChange={() => setPick(t.key)} />
              <span className="export-label">{t.label}</span>
              <span className="export-detail">{t.detail}</span>
            </label>
          ))}
        </div>
        <p className="hint">{t('動画の上に見えているもの（コートのグリッド・ゾーン・チャート・セット配分など、表示タブの設定）をそのまま書き出します')}</p>
        {chosen?.key === 'video' && (
          <label className="check export-court" title={t('シーンの先頭を YouTube のチャプターにしたテキスト（.txt）を MP4 の隣に書き出す（この動画の設定）')}>
            <input type="checkbox" checked={chapters} disabled={busy} onChange={e => onChapters(e.target.checked)} /> {t('YouTube のチャプターも書き出す')}</label>
        )}
        {quality.can1080 && (
          <div className="filter-row export-quality" title={t('元の動画がすべて 1080p 以上なので選べます。720p より大きいファイルになり、書き出しにも時間がかかります（この動画の設定）')}>
            <span className="field-label">{t('画質')}</span>
            <div className="segmented" role="radiogroup" aria-label={t('画質')}>
              {([720, 1080] as const).map(h => <button key={h} role="radio" aria-checked={quality.height === h} className={quality.height === h ? 'on' : ''} disabled={busy} onClick={() => onHeight(h)}>{h}p</button>)}
            </div>
          </div>
        )}
        <label className="check export-court" title={t('カメラは動かさず、コートを合わせた試合はコートぎりぎりまで切って拡大し、上下はその映像をぼかして埋めます。合わせていない試合は画面全体を中央に置きます。スコアボードは切らずに上に置きます（スマホで見る用・この動画の設定）')}>
          <input type="checkbox" checked={portrait} disabled={busy} onChange={e => onPortrait(e.target.checked)} /> {t('縦動画（9:16）で書き出す')}</label>
        <p className="export-info">{info} <button className="link" onClick={onOpenOverlay}>{t('動画の設定')}</button></p>
        {busy ? (
          <div className="export-progress">
            <progress value={state!.ratio} max={1} />
            <span>{Math.round(state!.ratio * 100)}%</span>
            <button onClick={onCancel}>{t('キャンセル')}</button>
          </div>
        ) : (
          <button className="primary export-go" disabled={!chosen || chosen.empty} onClick={() => chosen && onExport(chosen.key)}>
            {t('⤓ MP4 に書き出す')}
          </button>
        )}
        {state && !busy && (
          <p className={`export-result ${state.status}`}>{state.message}
            {state.status === 'done' && state.outPath && <button className="link" onClick={() => onShowFile(state.outPath!)}>{t('フォルダを開く')}</button>}
          </p>
        )}
      </div>
    </section>
  )
}
