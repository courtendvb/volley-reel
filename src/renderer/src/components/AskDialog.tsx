// The app's own question before a step that is hard to take back (delete, make again, overwrite), in
// place of the browser's confirm(): a title that says what happens, the details under it, and buttons
// named for what each does. ask() opens it and resolves with the chosen value, or null for Cancel
// (also Esc or a click beside it). One AskHost, mounted once in App, shows it.
import { useEffect, useRef, useState } from 'react'
import { t } from '../../../shared/i18n'

export interface AskChoice {
  label: string
  value: string
  danger?: boolean // deletes or replaces something: shown red
}
export interface AskOptions {
  title: string
  body?: string // the details; a line break starts a new paragraph
  choices: AskChoice[] // left to right, before Cancel
  cancelLabel?: string
}

type Open = AskOptions & { done: (v: string | null) => void }
let show: ((o: Open | null) => void) | null = null
let pending: Open | null = null
// For the smoke runs: answers every question at once with what this returns (null = Cancel).
let auto: ((o: AskOptions) => string | null) | null = null
export const setAskAnswer = (fn: typeof auto) => { auto = fn }

export function ask(o: AskOptions): Promise<string | null> {
  if (auto) return Promise.resolve(auto(o))
  return new Promise(resolve => {
    pending?.done(null) // a new question replaces one still open
    pending = { ...o, done: v => { pending = null; show?.(null); resolve(v) } }
    show?.(pending)
  })
}
// Yes or no, for a question with one action: true when that action was chosen.
export const askYes = async (o: Omit<AskOptions, 'choices'> & { yes: string; danger?: boolean }) =>
  (await ask({ ...o, choices: [{ label: o.yes, value: 'yes', danger: o.danger }] })) === 'yes'

export function AskHost() {
  const [open, setOpen] = useState<Open | null>(pending)
  useEffect(() => { show = setOpen; return () => { show = null } }, [])
  const safe = useRef<HTMLButtonElement>(null)
  // The keys go to the first button that deletes nothing (Cancel when every choice deletes), so Enter
  // pressed out of habit never deletes.
  useEffect(() => { safe.current?.focus() }, [open])
  if (!open) return null
  const firstSafe = open.choices.findIndex(c => !c.danger)
  const cancel = () => open.done(null)
  return (
    // Keys stay here: the app's shortcuts (Delete, Ctrl+Z…) must not act behind the question.
    <div className="modal-backdrop ask-backdrop" onClick={cancel} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') cancel() }}>
      <div className="modal ask-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ask-title" onClick={e => e.stopPropagation()}>
        <h2 id="ask-title">{open.title}</h2>
        {open.body?.split('\n').filter(Boolean).map((p, i) => <p key={i} className="ask-body">{p}</p>)}
        <div className="modal-actions">
          <button ref={firstSafe < 0 ? safe : undefined} onClick={cancel}>{open.cancelLabel ?? t('キャンセル')}</button>
          {open.choices.map((c, i) => (
            <button key={c.value} ref={i === firstSafe ? safe : undefined} className={c.danger ? 'danger' : 'primary'} onClick={() => open.done(c.value)}>{c.label}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
