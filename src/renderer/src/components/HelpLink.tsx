// A small ? beside a control whose use takes more than a tooltip: opens that part of the manual (shipped
// with the app, read in the browser), so the tooltip can stay one short line.
import { t } from '../../../shared/i18n'

// page: the manual's chapter file and the section's id, e.g. '04-find.html#query'.
export function HelpLink({ page, what }: { page: string; what: string }) {
  return (
    <button type="button" className="help-link" onClick={() => void window.api.openManual(page)}
      title={t('{0}をマニュアルで見る', what)} aria-label={t('{0}をマニュアルで見る', what)}>?</button>
  )
}
