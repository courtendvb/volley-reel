// Sets the interface language before any other module of the interface loads: some translate their
// labels once, when they load (tool lists, the shortcut list). Imported first in main.tsx.
import { setLang } from '../../shared/i18n'

setLang(window.api.lang)
// Told to screen readers on the body only: <html> stays Japanese, because a canvas that is not on the page takes
// its language from there, and the exported videos' Japanese names must keep their Japanese letterforms.
document.body.lang = window.api.lang
