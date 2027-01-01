import { useLayoutEffect, useRef } from 'react'

const NAME = 110 // px of the project's name that stay before the rest gives way

// The top bar in a window too narrow for all of it: first without the app's name ('snug'), then with the buttons' icons alone ('icons').
// Measured and not by the window's width: the words are longer in some languages, and the project's name is the user's own.
export function useSnugBar() {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const bar = ref.current
    if (!bar) return
    const full = () => {
      const name = bar.querySelector('strong.project-name'), last = bar.lastElementChild
      if (name && name.clientWidth < Math.min(name.scrollWidth, NAME)) return true
      return !!last && last.getBoundingClientRect().right > bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingRight) + 0.5
    }
    const fit = () => {
      bar.classList.remove('snug', 'icons')
      if (full()) bar.classList.add('snug')
      if (full()) bar.classList.add('icons')
    }
    fit()
    const size = new ResizeObserver(fit), words = new MutationObserver(fit)
    size.observe(bar)
    words.observe(bar, { childList: true, characterData: true, subtree: true })
    return () => { size.disconnect(); words.disconnect() }
  }, [])
  return ref
}
