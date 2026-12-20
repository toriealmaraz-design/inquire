// PublicShell - minimal header/footer shell for public pages
"use client"
// Uses brand tokens from AGENTS.md

import { ReactNode, useState } from 'react'
import { Logo } from '@/components/brand/Logo'

/** Brand colors */
const BRAND = {
  bg: 'var(--gn-bg)',
  border: 'var(--gn-border)',
  accent: 'var(--gn-accent)',
  ink: 'var(--gn-ink)',
  muted: 'var(--gn-muted)',
}

/** PublicShellHeader - sticky header with mobile menu */
export function PublicShellHeader({
  title,
  showChat = true,
  showStartBrief = true,
  children,
}: {
  title?: string
  showChat?: boolean
  showStartBrief?: boolean
  children?: ReactNode
}): ReactNode {
  const [mobileMenu, setMobileMenu] = useState(false)

  return (
    <>
      <header
        className="
          sticky top-0 z-50 h-16 border-b border-[var(--gn-border)]/50
          bg-[var(--gn-bg)]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md
        "
      >
        <div className="max-w-[1200px] mx-auto flex h-16 items-center justify-between gap-4 px-5 lg:px-8">
          <a href="/" className="flex items-center gap-3 text-left">
            <span className="size-6 rounded-full border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-accent)/10]">
              <Logo variant="horizontal" width={20} height={20} />
            </span>
            <span>
              <strong className="text-sm font-bold text-[var(--gn-ink)]">Gemini Nexus</strong>
              <small className="block text-[9px] uppercase tracking-[.2em] text-[var(--gn-muted)]">
                Digital operations network
              </small>
            </span>
          </a>

          <nav className="hidden items-center gap-2 text-sm text-[var(--gn-muted)] md:flex">
            <a href="/workflow" className="hover:text-[var(--gn-accent)]">How it works</a>
            <a href="/about" className="hover:text-[var(--gn-accent)]">About</a>
            <a href="/faq" className="hover:text-[var(--gn-accent)]">FAQ</a>
            {showChat && (
              <a href="/chat" className="hover:text-[var(--gn-accent)]">Chat with us</a>
            )}
            {showStartBrief && (
              <a href="/intake" className="rounded-full bg-[var(--gn-accent)] px-4 py-2 text-xs font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]">
                Start a brief
              </a>
            )}
          </nav>
        </div>
      </header>

      {mobileMenu && (
        <nav className="flex flex-col gap-2 border-t border-[var(--gn-border)] px-5 py-4 text-sm text-[var(--gn-ink)] md:hidden">
          <a href="/intake" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">Start a brief</a>
          {showChat && (
            <a href="/chat" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">Chat with us</a>
          )}
          <a href="/track" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">Ticket lookup</a>
          <a href="/about" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">About</a>
          {showChat && (
            <a href="/chat" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">Agent chat</a>
          )}
          <a href="/workflow" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">How it works</a>
          {showStartBrief && (
            <a href="/intake" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">Start a brief</a>
          )}
          <a href="/auth/signin" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-[var(--gn-bg)]/20">Staff sign in</a>
        </nav>
      )}
    </>
  )
}

/** PublicShellFooter - footer with links only */
export function PublicShellFooter(): ReactNode {
  return (
    <footer
      className="
        relative z-10 border-t border-[var(--gn-border)]/50
        bg-[var(--gn-bg)]/80 mt-auto
      "
    >
      <div className="max-w-[1200px] mx-auto grid grid-cols-2 lg:grid-cols-4 px-5 py-12 gap-8">
        <div>
          <div className="flex items-center gap-3 mb-3">
            <span className="size-6 rounded-full border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-accent)/10]" />
            <strong className="text-sm font-normal text-white">Gemini Nexus</strong>
          </div>
          <p className="text-xs text-[var(--gn-muted)]">
            One secure intake line for academic research, visual media, and technical systems support.
          </p>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[.1em] text-[var(--gn-muted)]">Explore</p>
          <ul className="mt-2 space-y-1 text-sm text-[var(--gn-muted)]">
            <li><a href="/workflow" className="hover:text-[var(--gn-accent)]">How it works</a></li>
            <li><a href="/about" className="hover:text-[var(--gn-accent)]">About</a></li>
            <li><a href="/faq" className="hover:text-[var(--gn-accent)]">FAQ</a></li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[.1em] text-[var(--gn-muted)]">Legal</p>
          <ul className="mt-2 space-y-1 text-sm text-[var(--gn-muted)]">
            <li><a href="/terms" className="hover:text-[var(--gn-accent)]">Terms of Service</a></li>
            <li><a href="/privacy" className="hover:text-[var(--gn-accent)]">Privacy Policy</a></li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[.1em] text-[var(--gn-muted)]">Get in touch</p>
          <a href="/chat" className="mt-2 inline-flex items-center gap-2 rounded-xl border border-[var(--gn-accent)/40] bg-[var(--gn-accent)/10] px-3 text-xs font-bold text-[var(--gn-accent)] hover:bg-[var(--gn-accent)/20">
            <span className="size-4" /> Live chat
          </a>
        </div>
      </div>

      <div className="border-t border-[var(--gn-border)]/50 px-5 py-5 text-xs text-[var(--gn-muted)]">
        <p>{new Date().getFullYear()} Gemini Nexus. All rights reserved.</p>
        <div className="mt-2 flex gap-4">
          <a href="/terms" className="hover:text-[var(--gn-accent)]">Terms</a>
          <a href="/privacy" className="hover:text-[var(--gn-accent)]">Privacy</a>
        </div>
      </div>
    </footer>
  )
}

/** PublicShell - complete shell with header, children, footer */
export function PublicShell({ title, showChat = true, showStartBrief = true, children }: {
  title?: string
  showChat?: boolean
  showStartBrief?: boolean
  children?: ReactNode
}): ReactNode {
  return (
    <>
      <PublicShellHeader
        title={title}
        showChat={showChat}
        showStartBrief={showStartBrief}
      />
      {children}
      <PublicShellFooter />
    </>
  )
}
