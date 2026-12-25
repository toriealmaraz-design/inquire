'use client'

import { useEffect, useRef } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function getFocusable(panel: HTMLElement | null): HTMLElement[] {
  if (!panel) return []
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (node) => !node.hasAttribute('hidden') && node.getAttribute('aria-hidden') !== 'true'
  )
}

type ModalPosition = 'center' | 'top' | 'sheet'

type ModalShellProps = {
  labelledBy: string
  onClose: () => void
  children: React.ReactNode
  panelClassName?: string
  position?: ModalPosition
}

export function ModalShell({
  labelledBy,
  onClose,
  children,
  panelClassName = '',
  position = 'center',
}: ModalShellProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const panel = panelRef.current
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const frame = window.requestAnimationFrame(() => {
      if (!panel) return
      const target =
        panel.querySelector<HTMLElement>('[data-autofocus]') ?? getFocusable(panel)[0] ?? panel
      target.focus({ preventScroll: true })
    })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !panel) return

      const items = getFocusable(panel)
      if (items.length === 0) {
        event.preventDefault()
        panel.focus({ preventScroll: true })
        return
      }

      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement

      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      } else if (active instanceof Node && !panel.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.({ preventScroll: true })
    }
  }, [])

  const alignment =
    position === 'top'
      ? 'items-start justify-center p-4 pt-20 sm:pt-28'
      : position === 'sheet'
        ? 'items-end justify-center sm:items-center sm:p-4'
        : 'items-center justify-center p-4'

  const shape =
    position === 'sheet'
      ? 'landing-sheet max-h-[92dvh] rounded-t-2xl sm:max-h-[86dvh] sm:rounded-2xl'
      : 'rounded-2xl'

  return (
    <div
      className={`fixed inset-0 z-[80] flex bg-[#040a14]/80 backdrop-blur-md ${alignment}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`relative w-full overflow-hidden border border-landing-line/80 bg-landing-surface/95 text-landing-ink shadow-[0_32px_100px_-24px_rgba(0,0,0,0.85)] ring-1 ring-white/[0.04] outline-none backdrop-blur-xl ${shape} ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  )
}
