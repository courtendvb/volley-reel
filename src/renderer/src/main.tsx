import './lang' // first: the interface language, before anything translates its text
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { applyAppearance, loadAppearance } from './appearance'
import './styles.css'
import { installEscape } from './escape'
import { APP_NAME } from '../../shared/edition'

applyAppearance(loadAppearance(), false) // before the first paint, so a dark start doesn't flash light

document.title = APP_NAME
// Errors nothing caught, for error.log (the ones while drawing come from ErrorBoundary).
const stackOf = (e: unknown) => (e instanceof Error ? e.stack || e.message : String(e))
window.addEventListener('error', e => { if (e.error) window.api.logError('page', stackOf(e.error)) })
window.addEventListener('unhandledrejection', e => window.api.logError('page', `promise: ${stackOf(e.reason)}`))
installEscape(window, document) // before the app's own key handlers
createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
