'use client'

import { useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ArrowUpRight, BookOpen, HelpCircle, Home, LogOut, Menu, X } from 'lucide-react'
import { BrandLogo } from '@/components/branding'
import { NotificationBell } from '@/components/notification-bell'
import { ManualDrawer } from '@/components/admin/manual-drawer'

const TAB_HELP: Record<string, string> = {
  Overview: 'quick-start',
  Tickets: 'ticket-lifecycle',
  'My tickets': 'ticket-lifecycle',
  Clients: 'reports-exports-data',
  Specialists: 'money',
  Reports: 'reports-exports-data',
  Exports: 'reports-exports-data',
  Inboxes: 'chat-notifications-shortcuts',
  'Audit log': 'security',
  People: 'participation-modes',
  Agents: 'security',
  'User Management': 'participation-modes',
  Submissions: 'ticket-lifecycle',
  Chats: 'chat-notifications-shortcuts',
  Complaints: 'troubleshooting',
  Feedback: 'chat-notifications-shortcuts',
  Leaderboard: 'money',
  Announcements: 'chat-notifications-shortcuts',
  Settings: 'settings-reference',
  'Pricing & alerts': 'settings-reference',
}

export type DashboardNavItem = {
  label: string
  icon: LucideIcon
  badge?: number
  hint?: string
}

type DashboardUser = {
  name?: string | null
  email?: string | null
  image?: string | null
  role?: string | null
}

type DashboardShellProps = {
  /** Small product name under the brand, e.g. "Agent console". */
  product: string
  /** Eyebrow above the page title, e.g. "Super Admin". */
  roleLabel: string
  title: string
  subtitle: string
  nav: DashboardNavItem[]
  active: string
  onSelect: (label: string) => void
  user: DashboardUser
  onSignOut: () => void
  /** Extra controls rendered in the top bar, e.g. the notification bell. */
  topbarExtra?: ReactNode
  /** Optional primary actions rendered on the right of the page hero. */
  actions?: ReactNode
  children: ReactNode
}

function initials(name?: string | null, email?: string | null) {
  const source = (name || email || 'GN').trim()
  const parts = source.split(/\s+/)
  if (parts.length > 1) return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

/**
 * Brand-consistent staff chrome inspired by the Adminator layout:
 * persistent rail navigation, a compact top bar, and a welcome hero.
 */
export function DashboardShell({
  product,
  roleLabel,
  title,
  subtitle,
  nav,
  active,
  onSelect,
  user,
  onSignOut,
  topbarExtra,
  actions,
  children,
}: DashboardShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [manualSlug, setManualSlug] = useState('quick-start')

  const select = (label: string) => {
    onSelect(label)
    setDrawerOpen(false)
  }

  const rail = (
    <>
      <div className="flex h-full flex-col">
        <a href="/" className="flex items-center gap-3 px-5 py-6">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[rgba(0,240,255,0.22)] bg-[var(--c3)]/10 shadow-[0_0_24px_rgba(0,240,255,0.22)]">
            <BrandLogo width={28} height={28} className="size-7 rounded-lg object-cover" />
          </span>
          <span className="min-w-0">
            <strong className="block truncate text-sm font-bold tracking-tight text-[var(--ice)]">Gemini Nexus</strong>
            <small className="block truncate text-[10px] font-semibold uppercase tracking-[.18em] text-[#94A3B8]">{product}</small>
          </span>
        </a>

        <nav aria-label={`${product} navigation`} className="flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-3 pb-2 pt-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#64748B]">Workspace</p>
          <ul className="flex flex-col gap-1">
            {nav.map((item) => {
              const Icon = item.icon
              const current = item.label === active
              return (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => select(item.label)}
                    aria-current={current ? 'page' : undefined}
                    title={item.hint || item.label}
                    className={`portal-focus group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34B8E5] ${
                      current
                        ? 'bg-[var(--c3)]/10 font-semibold text-[var(--ice)]'
                        : 'text-[#94A3B8] hover:bg-white/[.04] hover:text-[var(--ice)]'
                    }`}
                  >
                    {current && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-[var(--c3)] shadow-[0_0_12px_rgba(0,240,255,0.8)]" aria-hidden="true" />}
                    <Icon className={`size-[18px] shrink-0 ${current ? 'text-[var(--c4)]' : 'text-[#64748B] group-hover:text-[var(--c4)]'}`} />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">{item.badge}</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>

          <p className="px-3 pb-2 pt-6 text-[10px] font-bold uppercase tracking-[.2em] text-[#64748B]">Shortcuts</p>
          <ul className="flex flex-col gap-1">
            <li>
              <a href="/" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#94A3B8] transition hover:bg-white/[.04] hover:text-[var(--ice)]">
                <Home className="size-[18px] text-[#64748B]" /> View site
              </a>
            </li>
            <li>
              <a href="/dashboard/help" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#94A3B8] transition hover:bg-white/[.04] hover:text-[var(--ice)]">
                <HelpCircle className="size-[18px] text-[#64748B]" /> Help centre
              </a>
            </li>
          </ul>
        </nav>

        <div className="border-t border-[rgba(120,208,237,0.22)] p-3">
          <div className="flex items-center gap-3 rounded-xl bg-white/[.03] p-3">
            {user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt="" className="size-9 shrink-0 rounded-full object-cover" loading="lazy" />
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#34B8E5] to-[#0EA5E9] text-xs font-bold text-[var(--ink)]">{initials(user.name, user.email)}</span>
            )}
            <span className="min-w-0 flex-1">
              <strong className="block truncate text-xs font-semibold text-[var(--ice)]" title={user.name || ''}>{user.name || 'Signed in'}</strong>
              <small className="block truncate text-[10px] uppercase tracking-[.12em] text-[#94A3B8]">{user.role?.replace(/_/g, ' ') || product}</small>
            </span>
            <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#94A3B8] transition hover:bg-white/5 hover:text-[var(--ice)]">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  )

  return (
    <div className="portal-page relative min-h-screen overflow-x-hidden bg-[var(--c1)] text-[var(--ice)]">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-40 top-0 h-96 w-96 rounded-full bg-[var(--c3)]/[.06] blur-[120px]" />
        <div className="absolute right-0 top-40 h-[34rem] w-[34rem] rounded-full bg-[#0EA5E9]/[.07] blur-[150px]" />
      </div>

      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] border-r border-[rgba(120,208,237,0.22)] bg-[#0A0F1C]/95 backdrop-blur-xl lg:block">
        {rail}
      </aside>

      {/* Mobile drawer */}
      <div className={`fixed inset-0 z-50 lg:hidden ${drawerOpen ? '' : 'pointer-events-none'}`} aria-hidden={!drawerOpen}>
        <div className={`absolute inset-0 bg-[#02060D]/70 backdrop-blur-sm transition-opacity ${drawerOpen ? 'opacity-100' : 'opacity-0'}`} onClick={() => setDrawerOpen(false)} />
        <aside className={`absolute inset-y-0 left-0 w-[280px] border-r border-[rgba(120,208,237,0.22)] bg-[#0A0F1C] shadow-2xl shadow-black/50 transition-transform duration-300 ${drawerOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation" className="absolute right-3 top-5 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/5 hover:text-[var(--ice)]">
            <X className="size-5" />
          </button>
          {rail}
        </aside>
      </div>

      <div className="relative lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open navigation" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[rgba(120,208,237,0.22)] text-[#94A3B8] transition hover:text-[var(--ice)] lg:hidden">
                <Menu className="size-5" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <span className="hidden text-[#64748B] sm:inline">{product}</span>
                <span className="hidden text-[#1A6078] sm:inline">/</span>
                <span className="truncate font-semibold text-[var(--ice)]">{active}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/[.07] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-emerald-200 sm:inline-flex">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" /> Live
              </span>
              <button
                type="button"
                onClick={() => { setManualSlug(TAB_HELP[active] || 'quick-start'); setManualOpen(true) }}
                aria-label={`Help for ${active}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.075] px-3 text-xs font-semibold text-slate-300 backdrop-blur-2xl transition hover:border-cyan-300/40 hover:text-cyan-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#34B8E5]"
              >
                <BookOpen className="size-4" /> <span className="hidden sm:inline">Help</span>
              </button>
              <NotificationBell showSummary />
              {topbarExtra}
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.image} alt="" className="size-9 rounded-full object-cover ring-1 ring-[#1A6078]" />
              ) : (
                <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[#34B8E5] to-[#0EA5E9] text-xs font-bold text-[var(--ink)]">{initials(user.name, user.email)}</span>
              )}
            </div>
          </div>
        </header>
        <ManualDrawer open={manualOpen} initialSlug={manualSlug} onClose={() => setManualOpen(false)} />

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8">
          <section className="relative overflow-hidden rounded-3xl border border-[rgba(120,208,237,0.22)] bg-[#0A0F1C]/80 p-5 shadow-[0_24px_80px_-48px_rgba(0,240,255,0.5)] sm:p-6 lg:p-7">
            <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[var(--c3)]/10 blur-3xl" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-0 opacity-[.18]" style={{ backgroundImage: 'linear-gradient(rgba(0,240,255,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(0,240,255,.12) 1px, transparent 1px)', backgroundSize: '48px 48px' }} aria-hidden="true" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.22em] text-[var(--c4)]">
                  <span className="size-1.5 rounded-full bg-[var(--c3)] shadow-[0_0_10px_rgba(0,240,255,0.9)]" />
                  {roleLabel}
                </p>
                <h1 className="mt-3 text-2xl font-bold tracking-[-.03em] text-[var(--ice)] sm:text-3xl">{title}</h1>
                <p className="mt-2 max-w-[68ch] text-sm leading-[1.65] text-[#94A3B8]">{subtitle}</p>
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
          </section>

          {children}

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(120,208,237,0.22)] pt-5 text-[11px] text-[#64748B]">
            <span>Gemini Nexus · {product}</span>
            <a href="/" className="inline-flex min-h-11 items-center gap-1 text-[#94A3B8] transition hover:text-[var(--c4)]">Back to site <ArrowUpRight className="size-3.5" /></a>
          </footer>
        </main>
      </div>

      {/* Mobile bottom tab bar replaces the rail on small screens. */}
      <nav aria-label={`${product} quick navigation`} className="fixed inset-x-0 bottom-0 z-40 border-t border-[rgba(120,208,237,0.22)] bg-[#0A0F1C]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${Math.min(4, nav.length) + 1}, minmax(0, 1fr))` }}>
          {nav.slice(0, 4).map((item) => {
            const Icon = item.icon
            const current = item.label === active
            return (
              <li key={`bottom-${item.label}`}>
                <button
                  type="button"
                  onClick={() => select(item.label)}
                  aria-current={current ? 'page' : undefined}
                  className={`relative flex min-h-14 w-full flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#34B8E5] ${current ? 'text-[var(--c4)]' : 'text-[#94A3B8]'}`}
                >
                  {current && <span className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-[var(--c3)]" aria-hidden="true" />}
                  <Icon className="size-5" />
                  <span className="max-w-full truncate">{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute right-2 top-2 flex size-4 items-center justify-center rounded-full bg-amber-300 text-[9px] font-bold text-[var(--ink)]">{item.badge > 9 ? '9+' : item.badge}</span>
                  )}
                </button>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex min-h-14 w-full flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold text-[#94A3B8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#34B8E5]"
            >
              <Menu className="size-5" />
              More
            </button>
          </li>
        </ul>
      </nav>
    </div>
  )
}

export default DashboardShell
