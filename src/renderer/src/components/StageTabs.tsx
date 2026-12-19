// The panels under the video, one at a time so the video keeps its size, each for one job: the clip
// (its IN/OUT, slow and hold, sound), the objects and comments drawn on it, what shows on the picture
// (the overlays and the court), and fixing the scout data of the selected play (its time, its
// coordinates, the match's time offset). The open tab again closes it, for the biggest video.
import type { ReactNode } from 'react'
import { cap, t } from '../../../shared/i18n'

export const STAGE_PANELS = ['edit', 'objects', 'view', 'data'] as const
export type StagePanel = typeof STAGE_PANELS[number]

const LABELS: Record<StagePanel, string> = { edit: cap(t('クリップ')), objects: t('図形・コメント'), view: t('表示'), data: t('データ修正') }
const TIPS: Record<StagePanel, string> = {
  edit: t('IN / OUT、スロー・停止、図形の表示時間'),
  objects: t('テキスト・矢印・図形・画像と書式'),
  view: t('スコアボード・テロップ、コートのグリッドとプレーの表示'),
  data: t('選んだプレーの時刻・座標と、この試合の時刻合わせ（スカウトのデータを直す）'),
}

const EMPTY: Record<StagePanel, string> = {
  edit: t('シーンのクリップを選ぶと、ここで IN / OUT・スロー・停止を直せます'),
  objects: t('シーンのクリップを選ぶと、ここでテキストや矢印を描けます'),
  view: '',
  data: t('左の一覧でプレーを選ぶと、ここで時刻と座標を直せます'),
}

// clip: a clip of the scene is open (クリップ, 図形・コメント); play: a play is selected (データ修正).
// children: shown at the right of the tabs (the headline, so it can be written with either clip tab open).
export function StageTabs({ panel, onPanel, clip, play, fitting, children }: { panel: StagePanel | null; onPanel: (p: StagePanel | null) => void; clip: boolean; play: boolean; fitting: boolean; children?: ReactNode }) {
  const can = (p: StagePanel) => (p === 'view' ? true : p === 'data' ? play : clip)
  const need = (p: StagePanel) => (p === 'data' ? t('プレーを選ぶと使えます') : t('シーンのクリップを選ぶと使えます'))
  return (
    <>
    <div className="stage-tabs" role="tablist" aria-label={t('動画の下の欄')}>
      {STAGE_PANELS.map(p => {
        const on = fitting ? p === 'view' : panel === p // fitting the court shows 表示
        return (
          <button key={p} role="tab" aria-selected={on} className={on ? 'on' : ''} disabled={!can(p)}
            title={!can(p) ? need(p) : on ? t('閉じて動画を大きく') : TIPS[p]}
            onClick={() => onPanel(panel === p ? null : p)}>{LABELS[p]}</button>
        )
      })}
      {children}
    </div>
    {/* An open tab that has nothing to work on yet says, in the room under it, what to pick first and what it then does. */}
    {panel && !can(panel) && !fitting && <p className="stage-empty">{EMPTY[panel]}</p>}
    </>
  )
}
