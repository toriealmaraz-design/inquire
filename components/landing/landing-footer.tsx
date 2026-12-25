'use client'

import Link from 'next/link'
import { BrandLogo } from '@/components/branding'

type LandingFooterProps = {
  onStartBrief: () => void
  onOpenProof: () => void
  onOpenPalette: () => void
  onReplayLoader: () => void
}

const linkClass = 'inline-flex min-h-9 items-center text-sm text-landing-muted transition hover:text-landing-cyan'
const headingClass = 'font-mono text-xs uppercase tracking-[0.2em] text-landing-subtle'

export function LandingFooter({ onStartBrief, onOpenProof, onOpenPalette, onReplayLoader }: LandingFooterProps) {
  return (
    <footer className="landing-footer relative overflow-hidden bg-landing-surface/40 pt-10">
      <div className="landing-footer-glow pointer-events-none absolute inset-x-0 bottom-0 h-56" aria-hidden="true" />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <a href="#top" className="inline-flex min-h-10 items-center gap-2.5" aria-label="Gemini Nexus home">
              <BrandLogo width={32} height={32} className="size-8 shrink-0 rounded-lg object-cover" />
              <span className="font-display text-sm font-semibold text-landing-ink">Gemini Nexus</span>
            </a>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-landing-muted">
              Secure intake, anonymized routing, and transparent GHS quotes across Ghana.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:gap-8 md:col-span-7">
            <div>
              <h2 className={headingClass}>Platform</h2>
              <ul className="mt-3 flex flex-col gap-1">
                <li>
                  <button type="button" onClick={onStartBrief} className={linkClass}>
                    Start a brief
                  </button>
                </li>
                <li>
                  <Link href="/track" className={linkClass}>
                    Track a ticket
                  </Link>
                </li>
                <li>
                  <button type="button" onClick={onOpenProof} className={linkClass}>
                    Proof samples
                  </button>
                </li>
                <li>
                  <Link href="/faq" className={linkClass}>
                    FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className={headingClass}>Operations</h2>
              <ul className="mt-3 flex flex-col gap-1">
                <li>
                  <Link href="/auth/signin" className={linkClass}>
                    Staff Sign-In
                  </Link>
                </li>
                <li>
                  <Link href="/chat" className={linkClass}>
                    Live Chat
                  </Link>
                </li>
                <li>
                  <button type="button" onClick={onOpenPalette} className={linkClass}>
                    Command Palette
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onReplayLoader} className={linkClass}>
                    Replay Loader
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-landing-line/70 pt-5 text-xs text-landing-subtle">
          <span>© 2026 Gemini Nexus</span>
          <span className="font-mono">Zero exposed phone numbers</span>
        </div>
      </div>
    </footer>
  )
}
