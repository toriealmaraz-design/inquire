'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, MessageCircle, Send } from 'lucide-react'
import { formatDate, input, primaryButton, secondaryButton } from '@/components/admin/ui'

type Msg = { id: number; senderType: string; content: string; createdAt: string }
type ThreadSummary = { id: number; userId: number | null; userName: string; unread: number; updatedAt: string }

/**
 * Staff-to-Owner channel (Stage C). Roles with the owner.contact
 * capability get a direct thread with the Owner; the Owner gets the
 * inbox with unread counts. Everyone else sees an “Ask for help” card
 * that routes to the admin queue (complaints). The server enforces
 * access — this widget renders nothing privileged on its own.
 */
export function OwnerThreadWidget({ principal }: { principal: string }) {
  const isOwner = principal === 'owner'
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [messages, setMessages] = useState<Msg[]>([])
  const [threads, setThreads] = useState<ThreadSummary[]>([])
  const [totalUnread, setTotalUnread] = useState(0)
  const [activeThread, setActiveThread] = useState<number | null>(null)
  const [inputText, setInputText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadStaffThread = useCallback(async () => {
    try {
      const res = await fetch('/api/owner-thread')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return
      setAllowed(data.allowed === true)
      if (data.allowed) setMessages(Array.isArray(data.messages) ? data.messages : [])
    } catch {
      setAllowed(false)
    }
  }, [])

  const loadInbox = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/owner-inbox')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return
      setAllowed(true)
      setThreads(Array.isArray(data.threads) ? data.threads : [])
      setTotalUnread(Number(data.totalUnread || 0))
    } catch {
      setAllowed(false)
    }
  }, [])

  const openThread = useCallback(async (id: number) => {
    setActiveThread(id)
    setError('')
    try {
      const res = await fetch(`/api/admin/owner-inbox?conversationId=${id}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load that thread.')
      setMessages(Array.isArray(data.messages) ? data.messages : [])
      void loadInbox()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load that thread.')
    }
  }, [loadInbox])

  useEffect(() => {
    if (isOwner) void loadInbox()
    else void loadStaffThread()
  }, [isOwner, loadInbox, loadStaffThread])

  const send = async () => {
    const content = inputText.trim()
    if (!content || busy) return
    setBusy(true)
    setError('')
    try {
      const res = isOwner
        ? await fetch('/api/admin/owner-inbox', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reply', conversationId: activeThread, content }),
          })
        : await fetch('/api/owner-thread', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content }),
          })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not send that message.')
      setInputText('')
      if (isOwner && activeThread) await openThread(activeThread)
      else void loadStaffThread()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send that message.')
    } finally {
      setBusy(false)
    }
  }

  if (allowed === null) return null

  if (!allowed) {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Ask for help">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white"><MessageCircle className="size-4 text-cyan-300" /> Ask for help</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Your request goes to the admin queue and an admin will reply here in the dashboard.</p>
        <a href="/complaints" className={`${secondaryButton} mt-2`}>Ask for help</a>
      </section>
    )
  }

  if (isOwner) {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Owner inbox">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <MessageCircle className="size-4 text-cyan-300" /> Owner inbox
          {totalUnread > 0 && <span className="rounded-full bg-cyan-400 px-1.5 text-[10px] font-bold text-[var(--ink)]">{totalUnread}</span>}
        </h3>
        {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
        {activeThread ? (
          <div className="mt-3">
            <button type="button" onClick={() => { setActiveThread(null); setMessages([]) }} className="min-h-11 rounded-lg px-2 text-xs font-semibold text-cyan-300 hover:bg-white/5">← All threads</button>
            <ThreadMessages messages={messages} ownerView />
            <Composer value={inputText} onChange={setInputText} onSend={send} busy={busy} placeholder="Reply…" />
          </div>
        ) : threads.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No staff messages yet. Threads appear here when someone with direct Owner access writes.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/[.06]">
            {threads.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => void openThread(t.id)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-left hover:bg-white/[0.03]">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-white">{t.userName}</span>
                    <span className="block text-[11px] text-slate-500">{formatDate(t.updatedAt)}</span>
                  </span>
                  {t.unread > 0 && <span className="rounded-full bg-cyan-400 px-1.5 text-[10px] font-bold text-[var(--ink)]">{t.unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Message the Owner">
      <h3 className="flex items-center gap-2 text-sm font-bold text-white"><MessageCircle className="size-4 text-cyan-300" /> Message the Owner</h3>
      {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
      <ThreadMessages messages={messages} ownerView={false} />
      <Composer value={inputText} onChange={setInputText} onSend={send} busy={busy} placeholder="Write to the Owner…" />
    </section>
  )
}

function ThreadMessages({ messages, ownerView }: { messages: Msg[]; ownerView: boolean }) {
  if (!messages.length) return <p className="mt-2 text-xs text-slate-500">No messages yet.</p>
  return (
    <ul className="mt-3 flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
      {messages.map((m) => {
        const mine = ownerView ? m.senderType === 'owner' : m.senderType !== 'owner'
        return (
          <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
            <span className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-5 ${mine ? 'bg-cyan-500 text-slate-950' : 'border border-white/10 bg-white/[0.05] text-slate-200'}`}>
              {m.content}
              <span className={`mt-0.5 block text-[10px] ${mine ? 'text-slate-700' : 'text-slate-500'}`}>{formatDate(m.createdAt)}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function Composer({ value, onChange, onSend, busy, placeholder }: { value: string; onChange: (v: string) => void; onSend: () => void; busy: boolean; placeholder: string }) {
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => { e.preventDefault(); void onSend() }}
    >
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${input} flex-1`} />
      <button type="submit" disabled={busy || !value.trim()} className={primaryButton}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send
      </button>
    </form>
  )
}
