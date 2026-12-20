// Esc closes the dialog on top, the same as a click beside it (every dialog is a .modal-backdrop
// whose click closes it, and does nothing while the dialog is busy or is one that stays open).
// One that stays open on a stray click but asks before closing marks its close button data-esc.
import { composing } from './keys'

// Where Esc first leaves the field, so that it can't throw away a dialog that is being typed in.
const UNTYPED = ['button', 'checkbox', 'radio', 'range', 'color', 'file']
export function typingIn(x: unknown): x is HTMLElement {
  const el = x as (Partial<HTMLInputElement> & { isContentEditable?: boolean }) | null
  return el?.tagName === 'TEXTAREA' || !!el?.isContentEditable || (el?.tagName === 'INPUT' && !UNTYPED.includes(el.type ?? ''))
}

export function installEscape(win: Pick<Window, 'addEventListener'>, doc: Pick<Document, 'querySelectorAll' | 'fullscreenElement' | 'exitFullscreen'>) {
  // The dialog on top is noted on the way down: a dialog's own handler may have closed it by the time
  // the key has bubbled up, and the one under it must then stay.
  let top: HTMLElement | undefined
  win.addEventListener('keydown', e => {
    top = e.key === 'Escape' ? [...doc.querySelectorAll<HTMLElement>('.modal-backdrop')].pop() : undefined
  }, true)
  // Acted on last: a field or a popup inside the dialog that takes Esc stops it before it gets here.
  win.addEventListener('keydown', e => {
    if (!top || e.defaultPrevented || e.repeat || composing(e)) return
    e.preventDefault()
    // A window shown full screen (the report, the sheets): Esc brings it back, and the next one closes it.
    if (doc.fullscreenElement) void doc.exitFullscreen().catch(() => {})
    else if (typingIn(e.target)) e.target.blur()
    else if (top.isConnected) (top.querySelector<HTMLElement>('[data-esc]') ?? top).click()
  })
}
