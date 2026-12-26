'use client'

import { useEffect, useState } from 'react'
import { Check, Inbox, MessageCircle, MessageSquareWarning, ShieldAlert, Star } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, formatDate, panel, secondaryButton } from '@/components/admin/ui'

type InboxData = {
  unread: { chat: number; feedback: number; complaints: number }
  conversations: { id: number; client_name: string; status: string | null; updated_at: string | null; unread: number; last_message_at: string | null; last_message: string | null }[]
}

type FlagRow = { id: number; conversationId: number | null; direction: string; kind: string; actorId: number | null; actorName: string | null; maskedExcerpt: string | null; blocked: boolean; reviewedAt: string | null; createdAt: string }

export function InboxesPanel({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const [flags, setFlags] = useState<FlagRow[]>([])
  const [repeatCounts, setRepeatCounts] = useState<Record<string, number>>({})
  const loadFlags = () => {
    fetch('/api/admin/chat-flags')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) { setFlags(Array.isArray(d.flags) ? d.flags : []); setRepeatCounts(d.repeatCounts || {}) } })
      .catch(() => {})
  }
  const [reviewingId, setReviewingId] = useState<number | null>(null)
  const reviewFlag = async (flagId: number) => {
    if (reviewingId === flagId) return
    setReviewingId(flagId)
    await fetch('/api/admin/chat-flags', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flagId, action: 'review' }),
    }).catch(() => null)
    setReviewingId(null)
    loadFlags()
  }
  const [data, setData] = useState<InboxData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    fetch('/api/admin/inboxes')
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || 'Could not load inboxes.')
        setData(body)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load inboxes.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load(); loadFlags() }, [])

  const cards = [
    { key: 'chat', label: 'Client chat', count: data?.unread.chat ?? 0, icon: MessageCircle, tab: 'Chats', tone: 'text-cyan-300 bg-cyan-400/10' },
    { key: 'feedback', label: 'Feedback to moderate', count: data?.unread.feedback ?? 0, icon: Star, tab: 'Feedback', tone: 'text-amber-300 bg-amber-300/10' },
    { key: 'complaints', label: 'Open complaints', count: data?.unread.complaints ?? 0, icon: MessageSquareWarning, tab: 'Complaints', tone: 'text-rose-300 bg-rose-400/10' },
  ]

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <h2 className="text-base font-bold text-white">Inboxes</h2>
        <p className="mt-1 text-xs leading-5 text-slate-400">Unread client messages, testimonials, and complaints that still need a reply.</p>
      </section>

      {loading ? <LoadingState label="Loading inboxes…" /> : error ? <ErrorState message={error} onRetry={load} /> : !data ? null : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {cards.map((card) => {
              const Icon = card.icon
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => onNavigate?.(card.tab)}
                  className={`${panel} flex items-center gap-3 p-4 text-left transition hover:border-cyan-300/30`}
                >
                  <span className={`flex size-11 items-center justify-center rounded-xl ${card.tone}`}><Icon className="size-5" /></span>
                  <span>
                    <span className="block text-2xl font-bold text-white">{card.count}</span>
                    <span className="block text-xs text-slate-400">{card.label}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <section className={`${panel} overflow-hidden`}>
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
              <h3 className="text-sm font-bold text-white">Recent conversations</h3>
              {onNavigate && <button type="button" onClick={() => onNavigate('Chats')} className={`${secondaryButton} !min-h-9 !px-3 !text-xs`}>Open chat</button>}
            </div>
            {data.conversations.length === 0 ? (
              <div className="p-4"><EmptyState title="No conversations yet" hint="Client chats will appear here." icon={<Inbox className="size-5" />} /></div>
            ) : (
              <ul className="divide-y divide-white/[.06]">
                {data.conversations.map((conversation) => (
                  <li key={conversation.id}>
                    <button type="button" onClick={() => onNavigate?.('Chats')} className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#34B8E5]">
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-white">{conversation.client_name || 'Client'}</span>
                          {conversation.unread > 0 && <span className="rounded-full bg-cyan-400 px-1.5 text-[10px] font-bold text-[var(--ink)]">{conversation.unread}</span>}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-400">{conversation.last_message || 'No messages yet'}</span>
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-500">{formatDate(conversation.last_message_at || conversation.updated_at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${panel} overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
              <ShieldAlert className="size-4 text-amber-300" />
              <h3 className="text-sm font-bold text-white">Contact-detail flags</h3>
              <span className="text-[11px] text-slate-500">Messages containing phone numbers, emails or external contact links. Staff messages are blocked; client messages are masked.</span>
            </div>
            {flags.length === 0 ? (
              <p className="px-4 py-3 text-xs text-slate-500">No flags. Anything detected in chat or notes appears here for review.</p>
            ) : (
              <ul className="divide-y divide-white/[.06]">
                {flags.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-xs">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${f.blocked ? 'border-rose-300/30 bg-rose-300/10 text-rose-200' : 'border-amber-300/30 bg-amber-300/10 text-amber-200'}`}>{f.blocked ? 'blocked' : 'masked'}</span>
                    <span className="font-semibold capitalize text-slate-200">{f.kind}</span>
                    <span className="text-slate-400">{f.direction.replace(/_/g, ' → ')}</span>
                    <span className="text-slate-500">{f.maskedExcerpt || ''}</span>
                    <span className="text-slate-500">
                      {f.actorName || 'Client'}{f.actorId ? '' : ''}
                      {f.actorId != null && repeatCounts[String(f.actorId)] ? ` · ${repeatCounts[String(f.actorId)]} flags` : ''}
                    </span>
                    {f.reviewedAt ? (
                      <span className="ml-auto text-emerald-300">Reviewed {formatDate(f.reviewedAt)}</span>
                    ) : (
                      <button type="button" disabled={reviewingId === f.id} onClick={() => void reviewFlag(f.id)} className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold text-cyan-300 hover:bg-white/5 disabled:opacity-50">
                        <Check className="size-3.5" /> {reviewingId === f.id ? 'Reviewing…' : 'Mark reviewed'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
