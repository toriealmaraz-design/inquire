'use client'

import { useEffect } from 'react'

const FIELD_SELECTOR = 'input, textarea, select'

function isField(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement
}

/**
 * Group 3 keyboard safety: when a form field gains focus (and again when
 * the mobile visual viewport resizes for the keyboard), scroll it clear of
 * the keyboard and any fixed bars so it is never hidden while typing.
 */
export function FocusScroll() {
  useEffect(() => {
    let timer: number | undefined
    const scrollActiveIntoView = (delay: number) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const active = document.activeElement
        if (isField(active)) active.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }, delay)
    }
    const onFocusIn = (event: FocusEvent) => {
      if (isField(event.target as Element | null)) scrollActiveIntoView(350)
    }
    const onResize = () => {
      if (isField(document.activeElement)) scrollActiveIntoView(60)
    }
    document.addEventListener('focusin', onFocusIn)
    window.visualViewport?.addEventListener('resize', onResize)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('focusin', onFocusIn)
      window.visualViewport?.removeEventListener('resize', onResize)
    }
  }, [])
  return null
}
