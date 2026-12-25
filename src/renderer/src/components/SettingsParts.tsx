// The pieces every page of 設定 is laid out with: its head, a card of rows, a switch, and the long explanation folded away.
import type { ReactNode } from 'react'
import { t } from '../../../shared/i18n'

// Where a page's settings are kept, and when: said the same way at the head of every page.
export type Keeps = 'project' | 'choice' | 'season' | 'seasonNow' | 'seasons' | 'library' | 'computer'
const keepsText = (k: Keeps): string => ({
  project: t('このプロジェクト・「保存」で確定'),
  choice: t('「保存」で確定'),
  season: t('このシーズン・「保存」で確定'),
  seasonNow: t('このシーズン・すぐ保存'),
  seasons: t('表はすぐ保存・プロジェクトのシーズンは「保存」で確定'),
  library: t('倉庫・すぐ保存'),
  computer: t('このパソコン・すぐ保存'),
})[k]

export function PageHead({ title, keeps, children }: { title: string; keeps: Keeps; children?: ReactNode }) {
  return (
    <header className="set-head">
      <div className="set-head-line"><h3>{title}</h3><span className="set-keeps">{keepsText(keeps)}</span></div>
      {children && <p>{children}</p>}
    </header>
  )
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return <div className="set-group">{title && <h4>{title}</h4>}<div className="set-card">{children}</div></div>
}

// One setting: its name (and what it does) on the left, its control on the right.
export function Row({ label, htmlFor, note, children }: { label: string; htmlFor?: string; note?: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-row-text">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {note && <p id={htmlFor && `${htmlFor}-note`}>{note}</p>}
      </div>
      <div className="set-row-control">{children}</div>
    </div>
  )
}

export function SwitchRow({ id, label, note, on, disabled, onChange }: { id: string; label: string; note?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <Row label={label} htmlFor={id} note={note}>
      <input id={id} type="checkbox" role="switch" className="set-switch" checked={on} disabled={disabled} aria-describedby={note && `${id}-note`} onChange={e => onChange(e.target.checked)} />
    </Row>
  )
}

export function More({ children }: { children: ReactNode }) {
  return <details className="set-more"><summary>{t('詳しい説明')}</summary><div>{children}</div></details>
}
