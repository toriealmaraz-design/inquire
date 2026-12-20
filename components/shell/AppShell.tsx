import { ReactNode, useState, useEffect } from 'react'
import { Logo } from '@/components/brand/Logo'

/** AppShell - responsive layout:
 *  - Mobile (<768px): bottom tab bar
 *  - Tablet (768-1199px): icon rail + list/detail
 *  - Desktop (>=1200px): full sidebar
 */
export function AppShell({
  children,
  title,
  showChat = true,
  showStartBrief = true,
}: {
  children: ReactNode
  title?: string
  showChat?: boolean
  showStartBrief?: boolean
}): ReactNode {
  const [mobileMenu, setMobileMenu] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Sync sidebar state with window width on mount/resize
  useEffect(() => {
    const updateSidebar = () => {
      setSidebarOpen(window.innerWidth >= 1200)
    }
    updateSidebar()
    const handler = () => {
      updateSidebar()
    }
    window.addEventListener('resize', handler)
    return () => {
      window.removeEventListener('resize', handler)
    }
  }, [])

  const navLinks = [
    { href: '/', label: 'Home', hiddenMobile: false },
    { href: '/workflow', label: 'How it works', hiddenMobile: false },
    { href: '/track', label: 'Ticket lookup', hiddenMobile: false },
    { href: '/intake', label: 'Start a brief', hiddenMobile: false, primary: true },
    { href: '/chat', label: 'Chat with us', hiddenMobile: showChat },
    { href: '/about', label: 'About', hiddenMobile: false },
  ]

  return (
    <div className="overflow-hidden">
      {/* Header - visible on desktop only, hidden on mobile/tablet */}
      <header
        className="hidden md:block sticky top-0 z-50 h-16 border-b border-[var(--gn-border)]/50 bg-[var(--gn-bg)]/90 backdrop-blur-md"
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

          <nav className="hidden gap-2 text-sm text-[var(--gn-muted)] md:flex">
            {navLinks.filter((link) => !link.hiddenMobile).map((link) => (
              <a key={link.href} href={link.href} className="hover:text-[var(--gn-accent)]">
                {link.label}
              </a>
            ))}
            {showStartBrief && (
              <a href="/intake" className="rounded-full bg-[var(--gn-accent)] px-4 py-2 text-xs font-bold text-[var(--gn-bg)] hover:bg-[var(--gn-bg)]">
                Start a brief
              </a>
            )}
          </nav>
        </div>
      </header>

      {/* Mobile Bottom Nav */}
      <nav
        className={sidebarOpen ? 'hidden' : 'fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--gn-border)]/50 bg-[var(--gn-bg)]/90 backdrop-blur-md'}
        aria-label="Bottom navigation">
        <div className="max-w-[1200px] mx-auto flex h-16 items-center justify-between px-5 lg:px-8">
          {navLinks.filter((link) => link.hiddenMobile).map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`flex flex-1 items-center justify-center rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${showChat ? '' : ''}`}
            >
              {link.label}
            </a>
          ))}
          {showStartBrief && (
            <a
              href="/intake"
              className="flex-1 rounded-full bg-[var(--gn-accent)] px-4 py-2 text-xs font-bold text-[var(--gn-bg)]"
            >
              Start a brief
            </a>
          )}
        </div>
      </nav>

      {/* Tablet Side Rail (768-1199px) */}
      {window.innerWidth >= 768 && window.innerWidth < 1200 && (
        <aside
          className="fixed left-0 top-16 bottom-0 w-24 z-40 border-r border-[var(--gn-border)]/50 bg-[var(--gn-bg)]/90 backdrop-blur-md transition-transform ${
            sidebarOpen ? 'transform: translateX(0)' : 'transform: translateX(-100%)'
          }">
          <div className="p-4 pt-6">
            <a href="/" className="flex items-center gap-3 mb-4 text-sm text-[var(--gn-muted)] hover:text-[var(--gn-accent)]">
              <span className="size-6 rounded-full border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-accent)/10]" />
              <span>Home</span>
            </a>
            {navLinks.filter((link) => !link.hiddenMobile).map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="flex items-center gap-3 mb-4 text-sm text-[var(--gn-muted)] hover:text-[var(--gn-accent)]"
              >
                <span className="size-5 rounded-md bg-[var(--gn-bg)]/50" />
                <span>{link.label}</span>
              </a>
            ))}
            {showStartBrief && (
              <a
                href="/intake"
                className="flex items-center gap-3 mb-4 text-sm rounded-full bg-[var(--gn-accent)]/10 text-[var(--gn-accent)]"
              >
                <span className="size-5" />
                Start a brief
              </a>
            )}
          </div>
        </aside>
      )}

      {/* Desktop Full Sidebar (>=1200px) */}
      {window.innerWidth >= 1200 && (
        <aside
          className="fixed left-0 top-16 bottom-0 w-64 z-40 border-r border-[var(--gn-border)]/50 bg-[var(--gn-bg)]/90 backdrop-blur-md transition-transform ${
            sidebarOpen ? 'transform: translateX(0)' : 'transform: translateX(-100%)'
          }">
          <div className="p-6 pt-6">
            <a href="/" className="flex items-center gap-3 mb-6 text-lg font-bold text-[var(--gn-ink)]">
              <span className="size-8 rounded-full border border-[rgba(var(--gn-accent)/0.14)] bg-[var(--gn-accent)/10]" />
              <span>Gemini Nexus</span>
            </a>
            <nav className="space-y-3">
              {navLinks.filter((link) => !link.hiddenMobile).map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-3 rounded-md px-4 py-2 text-sm font-medium transition-colors hover:bg-[var(--gn-bg-elevated)] hover:text-[var(--gn-accent)]"
                >
                  <span className="size-5 rounded-md bg-[var(--gn-bg)]/50" />
                  <span>{link.label}</span>
                </a>
              ))}
              {showStartBrief && (
                <a
                  href="/intake"
                  className="w-full rounded-full bg-[var(--gn-accent)] mt-3 py-2 text-xs font-bold text-[var(--gn-bg)]"
                >
                  Start a brief
                </a>
              )}
            </nav>
          </div>
        </aside>
      )}

      {/* Main content area */}
      <main className="ml-24 flex-1 p-6 pt-12">
        {window.innerWidth < 768 && (
          <button
            onClick={() => setSidebarOpen(true)}
            className="fixed left-4 top-4 z-50 rounded-full bg-[var(--gn-accent)]/20 p-1.5 hover:bg-[var(--gn-accent)] transition-colors"
            aria-label="Open sidebar"
          >
            <span className="size-4" />
          </button>
        )}
        {children}
      </main>

      {/* Mobile Menu Button (tablet/desktop hidden) */}
      {window.innerWidth < 768 && (
        <button
          onClick={() => setMobileMenu(true)}
          className="fixed left-4 top-4 z-50 rounded-full bg-[var(--gn-accent)]/20 p-1.5 hover:bg-[var(--gn-accent)] transition-colors"
          aria-label="Open menu"
        >
          <span className="size-4" />
        </button>
      )}

      {mobileMenu && (
        <nav
          className="fixed inset-0 z-40 bg-[var(--gn-bg)]/95 flex flex-col pt-20 pt-safe-area-inset-top p-6 gap-4"
          aria-label="Main navigation">
          <a href="/" className="font-bold text-[var(--gn-ink)]">Home</a>
          {navLinks.filter((link) => !link.hiddenMobile).map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="font-medium text-[var(--gn-ink)] hover:text-[var(--gn-accent)]"
            >
              {link.label}
            </a>
          ))}
          {showStartBrief && (
            <a href="/intake" className="mt-4 rounded-full bg-[var(--gn-accent)] px-4 py-2 text-xs font-bold text-[var(--gn-bg)]">
              Start a brief
            </a>
          )}
          <a href="/auth/signin" className="mt-4 rounded-full bg-[var(--gn-bg-elevated)] px-4 py-2 text-xs font-bold text-[var(--gn-ink)]">
            Staff sign in
          </a>
        </nav>
      )}
    </div>
  )
}