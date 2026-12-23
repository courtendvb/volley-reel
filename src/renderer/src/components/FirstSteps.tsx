// The way in, for someone who has not made a project yet: the three steps from an empty app to a
// project (pick the library folder, bring matches in, make a project), each ticked once done, the
// next one's button the only primary one, and one line on how the words relate. It goes once a
// project exists, or when closed (kept on this computer).
import { useState } from 'react'
import { t } from '../../../shared/i18n'
import { UiIcon } from './UiIcon'

const HIDDEN_KEY = 'vr.firstStepsHidden'
const hiddenHere = () => { try { return localStorage.getItem(HIDDEN_KEY) === '1' } catch { return false } }

interface Props {
  hasLibrary: boolean
  matches: number
  projects: number // recent projects: one made or opened before
  busy: boolean
  onChooseLibrary: () => void
  onScan: () => void
  onNewProject: () => void
}

// Shown at all only while some step is left.
export const firstStepsLeft = (p: { hasLibrary: boolean; matches: number; projects: number }) => !p.hasLibrary || !p.matches || !p.projects

export function FirstSteps({ hasLibrary, matches, projects, busy, onChooseLibrary, onScan, onNewProject }: Props) {
  const [hidden, setHidden] = useState(hiddenHere)
  if (hidden || !firstStepsLeft({ hasLibrary, matches, projects })) return null
  const steps = [
    { done: hasLibrary, title: t('倉庫のフォルダを選ぶ'), text: t('試合を登録しておく場所です。動画と DVW / VSM はコピーせず、元の場所を使います。'), label: t('倉庫を選ぶ'), run: onChooseLibrary },
    { done: matches > 0, title: t('試合を取り込む'), text: t('動画と DVW / VSM のあるフォルダを選ぶと、日付とチームコードで組にします。'), label: t('フォルダから一括取り込み'), run: onScan },
    { done: projects > 0, title: t('プロジェクトを作る'), text: t('分析するチームと、使う試合を選びます。中でプレーを探してシーンにし、シーンを並べて動画にします。'), label: t('新しいプロジェクト'), run: onNewProject },
  ]
  const now = steps.findIndex(s => !s.done)
  const close = () => { try { localStorage.setItem(HIDDEN_KEY, '1') } catch { /* shown again next time */ } setHidden(true) }
  return (
    <section className="first-steps" aria-label={t('はじめかた')}>
      <header className="home-head">
        <h2>{t('はじめかた')}</h2>
        <span className="muted small">{t('倉庫 → 試合 → プロジェクト（チームごと）→ シーン（プレーの集まり）→ 動画（シーンを並べたもの）')}</span>
        <span className="spacer" />
        <button className="link" onClick={close} title={t('この案内を閉じる（もう出しません）')}>{t('閉じる')}</button>
      </header>
      <ol className="first-steps-list">
        {steps.map((s, i) => (
          <li key={i} className={s.done ? 'done' : i === now ? 'now' : ''}>
            <span className="first-steps-mark" aria-hidden="true">{s.done ? <UiIcon name="check" size={14} /> : i + 1}</span>
            <div>
              <b>{s.title}</b>
              <p className="muted small">{s.text}</p>
              {!s.done && <button className={i === now ? 'primary' : ''} disabled={busy || i !== now} onClick={s.run}>{s.label}</button>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
