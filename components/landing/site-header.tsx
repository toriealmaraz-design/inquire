'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { BrandLogo } from '@/components/branding'

type SiteHeaderProps = {
  onStartBrief: () => void
  onOpenPalette: () => void
}

const NAV_LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#services', label: 'Services' },
  { href: '#estimator', label: 'Estimator' },
]

export function SiteHeader({ onStartBrief, onOpenPalette }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const toggleRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!menuOpen) return
    const menu = menuRef.current
    const focusables = menu?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
    focusables?.[0]?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMenuOpen(false); toggleRef.current?.focus(); return }
      if (event.key !== 'Tab' || !focusables || focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (event.shiftKey && active === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="landing-header sticky top-0 z-40 bg-landing-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <a href="#top" className="group flex min-h-12 shrink-0 items-center gap-2.5" aria-label="Gemini Nexus home">
          <BrandLogo width={36} height={36} className="size-9 rounded-xl object-cover" />
          <span className="leading-tight">
            <span className="block font-display text-sm font-semibold tracking-tight text-landing-ink transition group-hover:text-landing-cyan">
              Gemini Nexus
            </span>
            <span className="hidden font-mono text-xs uppercase tracking-[0.18em] text-landing-subtle sm:block">
              Operations Network
            </span>
          </span>
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-6 text-[13px] font-medium tracking-[0.01em] text-landing-muted md:flex lg:gap-7">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="rounded-md px-1 py-2 transition duration-200 hover:text-landing-ink">
              {link.label}
            </a>
          ))}
          <Link href="/faq" className="rounded-md px-1 py-2 transition duration-200 hover:text-landing-ink">
            FAQ
          </Link>
          <Link href="/track" className="rounded-md px-1 py-2 transition duration-200 hover:text-landing-ink">
            Track a ticket
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open command palette"
            title="Command palette (⌘K)"
            className="hidden min-h-10 items-center gap-1.5 rounded-md border border-landing-line bg-landing-surface px-2.5 font-mono text-xs text-landing-muted transition hover:border-landing-cyan/50 hover:text-landing-cyan md:inline-flex"
          >
            ⌘K
          </button>
          <Link
            href="/auth/signin"
            className="hidden min-h-10 items-center rounded-md border border-landing-line bg-landing-surface px-3 text-sm font-medium text-landing-ink transition hover:border-landing-cyan/50 hover:text-landing-cyan sm:inline-flex"
          >
            Staff Sign-In
          </Link>
          <button
            type="button"
            onClick={onStartBrief}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-gradient-to-r from-landing-cyan to-landing-blue px-3.5 text-sm font-semibold text-landing-bg shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_30px_-12px_rgba(52,184,229,0.85)] transition duration-200 hover:brightness-110 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_14px_36px_-10px_rgba(52,184,229,0.95)] active:scale-[0.98] sm:px-4"
          >
            Start a brief
          </button>
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            className="flex size-11 items-center justify-center rounded-md border border-landing-line text-landing-muted transition hover:border-landing-cyan/50 hover:text-landing-ink md:hidden"
          >
            {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div ref={menuRef} id="landing-mobile-menu" className="border-t border-landing-line bg-landing-surface px-4 py-3 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={closeMenu}
                className="flex min-h-12 items-center text-base text-landing-muted transition hover:text-landing-ink"
              >
                {link.label}
              </a>
            ))}
            <Link href="/faq" onClick={closeMenu} className="flex min-h-12 items-center text-base text-landing-muted transition hover:text-landing-ink">
              FAQ
            </Link>
            <Link href="/track" onClick={closeMenu} className="flex min-h-12 items-center text-base text-landing-muted transition hover:text-landing-ink">
              Track a ticket
            </Link>
            <Link href="/auth/signin" onClick={closeMenu} className="flex min-h-12 items-center text-base font-medium text-landing-cyan transition hover:text-landing-ink">
              Staff Sign-In
            </Link>
            <button
              type="button"
              onClick={() => {
                closeMenu()
                onOpenPalette()
              }}
              className="flex min-h-12 items-center text-left text-base text-landing-muted transition hover:text-landing-ink"
            >
              Command palette
            </button>
          </nav>
        </div>
      )}
    </header>
  )
}
