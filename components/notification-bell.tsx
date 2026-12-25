'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck, Trash2 } from 'lucide-react'

type Item = { id: number; conversationId: number | null; entityType: string; title: string; body: string | null; url: string | null; read: boolean; readAt: string | null; createdAt: string }
type Summary = { briefs: number; overdue: number; dueSoon: number; feedback: number | null; chat: number }

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} minute${Math.floor(s / 60) === 1 ? '' : 's'} ago`
  if (s < 86400) return `${Math.floor(s / 3600)} hour${Math.floor(s / 3600) === 1 ? '' : 's'} ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/**
 * Live notification bell for staff. Refreshes when the tab regains focus and
 * instantly when a push arrives (the service worker pings open tabs). There is
 * no background interval, so an idle or hidden tab makes zero requests.
 * Also shows the unread count in the browser tab title.
 */
export function NotificationBell({ className = '', showSummary = false }: { className?: string; showSummary?: boolean }) {
  const [items, setItems] = useState<Item[]>([])
  const [unread, setUnread] = useState(0)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [open, setOpen] = useState(false)
  const [pulse, setPulse] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const lastUnread = useRef(0)
  const baseTitle = useRef('')
  const lastFetch = useRef(0)

  const load = useCallback(async () => {
    lastFetch.current = Date.now()
    try {
      const r = await fetch('/api/notifications', { cache: 'no-store' })
      if (!r.ok) return
      const d = await r.json()
      setItems(d.items || [])
      setUnread(d.unread || 0)
      if (d.summary) setSummary(d.summary)
      if ((d.unread || 0) > lastUnread.current) {
        setPulse(true)
        setTimeout(() => setPulse(false), 1500)
      }
      lastUnread.current = d.unread || 0
    } catch {}
  }, [])

  useEffect(() => {
    baseTitle.current = document.title.replace(/^\(\d+\)\s*/, '')
    // No fixed interval: refresh on mount, when the tab regains focus, and on
    // a push. Background fetches are throttled to at most once a minute and
    // never run while the tab is hidden, so an idle page makes zero requests.
    const refresh = (force = false) => {
      if (document.visibilityState !== 'visible') return
      if (!force && Date.now() - lastFetch.current < 60_000) return
      void load()
    }
    refresh(true)
    const onVis = () => refresh()
    const onFocus = () => refresh()
    const onSw = (e: MessageEvent) => e.data?.type === 'push' && refresh(true)
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', onFocus)
    navigator.serviceWorker?.addEventListener('message', onSw)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('focus', onFocus)
      navigator.serviceWorker?.removeEventListener('message', onSw)
    }
  }, [load])

  useEffect(() => {
    document.title = unread ? `(${unread}) ${baseTitle.current}` : baseTitle.current
  }, [unread])

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return
    const click = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', click)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const mark = async (payload: Record<string, unknown>) => {
    await fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {})
    load()
  }

  const openItem = async (n: Item) => {
    if (!n.read) {
      setItems((l) => l.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      setUnread((u) => Math.max(0, u - 1))
      await mark({ ids: [n.id] })
    }
    if (n.url) window.location.assign(n.url)
  }

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className={`relative flex size-11 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.075] text-slate-300 backdrop-blur-2xl hover:text-white ${pulse ? 'animate-bounce' : ''}`}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-[calc(var(--header-height,64px)+var(--safe-area-inset-top,0))] z-40 overflow-hidden rounded-2xl border border-white/15 bg-[#0a1929] shadow-2xl shadow-black/50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(var(--header-height,64px)+var(--safe-area-inset-top,0))] sm:mt-1 sm:w-[380px]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <p className="text-sm font-semibold text-white">Notifications</p>
            <div className="flex gap-3 text-[11px]">
              {unread > 0 && <button onClick={() => mark({ all: true })} className="flex items-center gap-1 text-cyan-300 hover:text-cyan-200"><CheckCheck className="size-3.5" /> Mark all read</button>}
              {items.some((i) => i.read) && <button onClick={() => mark({ clear: true })} className="flex items-center gap-1 text-slate-400 hover:text-rose-300"><Trash2 className="size-3.5" /> Clear read</button>}
            </div>
          </div>
          {showSummary && summary && (
            <nav className="flex flex-wrap gap-1.5 border-b border-white/10 px-3 py-2.5" aria-label="Attention counts">
              {[
                { label: 'New briefs (24h)', count: summary.briefs, href: '/dashboard?tab=Tickets' },
                { label: 'Overdue', count: summary.overdue, href: '/dashboard?tab=Tickets' },
                { label: 'Due soon (48h)', count: summary.dueSoon, href: '/dashboard?tab=Tickets' },
                ...(summary.feedback === null ? [] : [{ label: 'Feedback to review', count: summary.feedback, href: '/dashboard?tab=Inboxes' }]),
                { label: 'Unread chat', count: summary.chat, href: '/dashboard?tab=Chats' },
              ].map((chip) => (
                <a
                  key={chip.label}
                  href={chip.href}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold ${chip.count > 0 ? 'border-cyan-300/40 bg-cyan-300/10 text-cyan-100 hover:bg-cyan-300/20' : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'}`}
                >
                  {chip.label} <span className="tabular-nums font-bold">{chip.count}</span>
                </a>
              ))}
            </nav>
          )}
          <ul className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 ? (
              <li className="px-4 py-10 text-center text-sm text-slate-500">You&apos;re all caught up.</li>
            ) : (
              items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openItem(n)} className={`flex w-full gap-3 border-b border-white/5 px-4 py-3 text-left hover:bg-white/5 ${n.read ? 'opacity-60' : ''}`}>
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-cyan-400'}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-white">{n.title}</span>
                      {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-slate-400">{n.body}</span>}
                      <span className="mt-1 block text-[10px] text-slate-500">{ago(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
