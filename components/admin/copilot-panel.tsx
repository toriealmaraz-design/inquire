'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bot, Check, Copy, Flag, Send, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { secondaryButton } from '@/components/admin/ui'

type Proposal = {
  proposalId: number
  actionType: string
  ticketId: string
  title: string
  changes: string[]
  affected: string
  draftText?: string
}

type Msg = { role: 'user' | 'assistant'; content: string; proposal?: Proposal }

const PROMPTS: Record<string, string[]> = {
  Overview: ['Which tickets need action first today?', 'What changed this week?'],
  Tickets: ['What should I do next here?', 'Which tickets are overdue?'],
  'My tickets': ['What should I do next here?', 'Which of my tickets are overdue?'],
  Reports: ['Revenue this month by source', 'What changed this week?'],
  Exports: ['How do I export tickets?'],
  Inboxes: ['Anything waiting on me?'],
  People: ['Any applications waiting?'],
  Agents: ['What did the agents cost this month?'],
}

const DEFAULT_PROMPTS = ["What's overdue right now?", 'Revenue this month by source', 'Who has the biggest workload?', 'Summarise the latest ticket']

function linkify(text: string): ReactNode[] {
  const parts = text.split(/(\[[^\]]+\]\(\/[^)\s]+\))/g)
  return parts.map((part, i) => {
    const match = part.match(/^\[([^\]]+)\]\((\/[^)\s]+)\)$/)
    if (match) {
      return (
        <a key={i} href={match[2]} className="font-semibold text-cyan-300 underline hover:text-cyan-100">
          {match[1]}
        </a>
      )
    }
    return <span key={i}>{part}</span>
  })
}

function RichText({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim().startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells)
        i++
      }
      if (rows.length) {
        blocks.push(
          <span key={`t${i}`} className="my-2 block overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/15">{rows[0].map((cell, ci) => <th key={ci} className="px-2 py-1.5 text-left font-bold text-slate-200">{linkify(cell)}</th>)}</tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row, ri) => (
                  <tr key={ri} className="border-b border-white/[.06]">{row.map((cell, ci) => <td key={ci} className="px-2 py-1.5 tabular-nums text-slate-300">{linkify(cell)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </span>,
        )
      }
      continue
    }
    if (line.trim()) blocks.push(<span key={i} className="block">{linkify(line)}</span>)
    i++
  }
  return <>{blocks}</>
}

export function CopilotPanel({ open, onClose, page, ticketId }: { open: boolean; onClose: () => void; page?: string | null; ticketId?: number | string | null }) {
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<Record<number, string>>({})
  const [reportOpen, setReportOpen] = useState<number | null>(null)
  const [reportReason, setReportReason] = useState('')
  const [proposalState, setProposalState] = useState<Record<number, string>>({})
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages, busy])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const prompts = PROMPTS[page || ''] || DEFAULT_PROMPTS

  const send = async (raw: string) => {
    const q = raw.trim()
    if (!q || busy) return
    setError('')
    setInput('')
    const history: Msg[] = [...messages, { role: 'user', content: q } as Msg].slice(-16)
    setMessages((m) => [...m, { role: 'user', content: q }, { role: 'assistant', content: '' }])
    const botIndex = messages.length + 1
    setBusy(true)
    try {
      const res = await fetch('/api/admin/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.map((m) => ({ role: m.role, content: m.content })), context: { page: page || null, ticketId: ticketId ?? null } }),
      })
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Copilot unavailable right now.')
      }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      const patch = (fn: (m: Msg) => Msg) => setMessages((ms) => ms.map((m, idx) => (idx === botIndex ? fn(m) : m)))
      const handle = (lineRaw: string) => {
        const line = lineRaw.trim()
        if (!line.startsWith('data:')) return
        const payload = line.slice(5).trim()
        if (payload === '[DONE]') return
        let data: { type?: string; delta?: string; toolName?: string; output?: Record<string, unknown> }
        try { data = JSON.parse(payload) } catch { return }
        if (data.type === 'text-delta' && typeof data.delta === 'string') {
          const delta = data.delta
          patch((m) => ({ ...m, content: m.content + delta }))
        } else if (data.type === 'tool-output-available' && data.toolName === 'propose_action' && data.output && typeof data.output.proposalId === 'number') {
          const proposal = data.output as unknown as Proposal
          patch((m) => ({ ...m, proposal }))
        }
      }
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split('\n')
        buffer = parts.pop() || ''
        for (const part of parts) handle(part)
      }
      if (buffer.trim()) handle(buffer)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Copilot unavailable right now.')
      setMessages((m) => m.filter((_, idx) => idx !== botIndex))
    } finally {
      setBusy(false)
    }
  }

  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user')?.content || ''

  const sendFeedback = async (idx: number, rating: 'up' | 'down' | 'report', reason?: string) => {
    const msg = messages[idx]
    if (!msg) return
    setFeedback((cur) => ({ ...cur, [idx]: rating }))
    if (rating === 'report') setReportOpen(null)
    try {
      await fetch('/api/admin/copilot/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: lastQuestion, answer: msg.content, rating, reason: reason || undefined }),
      })
    } catch {}
  }

  const decideProposal = async (proposal: Proposal, decision: 'confirm' | 'dismiss') => {
    setProposalState((cur) => ({ ...cur, [proposal.proposalId]: 'working' }))
    try {
      const response = await fetch('/api/admin/copilot/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId: proposal.proposalId, decision }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not apply that action.')
      if (decision === 'confirm' && typeof data.draftText === 'string' && data.draftText) {
        await navigator.clipboard.writeText(data.draftText).catch(() => {})
      }
      setProposalState((cur) => ({ ...cur, [proposal.proposalId]: decision === 'confirm' ? 'done' : 'dismissed' }))
    } catch (caught) {
      setProposalState((cur) => ({ ...cur, [proposal.proposalId]: 'error' }))
      setError(caught instanceof Error ? caught.message : 'That action could not be applied.')
    }
  }

  const copyAnswer = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIdx(idx)
      window.setTimeout(() => setCopiedIdx(null), 2000)
    } catch {}
  }

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Admin copilot">
      <button aria-label="Close copilot" onClick={onClose} className="absolute inset-0 cursor-default bg-[#02060D]/70 backdrop-blur-sm" />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-white/15 bg-[#080E19] shadow-2xl shadow-black/60">
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-300/30"><Bot className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white">Copilot</p>
            <p className="truncate text-[11px] text-slate-400">Read-only until you confirm · AI-generated — check important details</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close copilot" className="flex size-11 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"><X className="size-5" /></button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
          {messages.length === 0 && (
            <div className="pt-4 text-center">
              <p className="text-sm leading-6 text-slate-400">Ask about tickets, revenue, workload or how something works. I only read data — changes need your confirmation.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {prompts.map((q) => (
                  <button key={q} type="button" onClick={() => send(q)} className="inline-flex min-h-11 items-center rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 text-xs font-medium text-cyan-100 hover:bg-cyan-300/20">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i}>
              <div className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'rounded-br-md border border-cyan-300/25 bg-[#083344] text-slate-50'
                    : 'rounded-bl-md border border-white/10 bg-[#0F2847] text-slate-100'
                }`}>
                  {m.role === 'assistant' ? <RichText text={m.content} /> : m.content}
                  {m.role === 'assistant' && busy && i === messages.length - 1 && !m.content && !m.proposal && <span className="text-slate-400">Thinking…</span>}
                </div>
              </div>

              {m.proposal && (
                <div className="mt-2 rounded-2xl border border-cyan-300/30 bg-cyan-300/[0.06] p-3" aria-label="Proposed action">
                  <p className="text-xs font-bold uppercase tracking-wide text-cyan-200">Proposed action</p>
                  <p className="mt-1 text-sm font-semibold text-white">{m.proposal.title} · {m.proposal.ticketId}</p>
                  <ul className="mt-1 list-disc pl-5 text-xs leading-5 text-slate-300">
                    {m.proposal.changes.map((c) => <li key={c}>{c}</li>)}
                  </ul>
                  {proposalState[m.proposal.proposalId] === 'done' ? (
                    <p role="status" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><Check className="size-4" /> Applied{m.proposal.actionType === 'draft_reply' ? ' — draft copied to your clipboard' : ''}.</p>
                  ) : proposalState[m.proposal.proposalId] === 'dismissed' ? (
                    <p className="mt-2 text-xs text-slate-400">Dismissed — nothing was changed.</p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" disabled={proposalState[m.proposal.proposalId] === 'working'} onClick={() => decideProposal(m.proposal!, 'confirm')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--c3)] px-3 text-xs font-bold text-[var(--ink)] hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:opacity-50">
                        <Check className="size-4" /> Confirm
                      </button>
                      <button type="button" disabled={proposalState[m.proposal.proposalId] === 'working'} onClick={() => decideProposal(m.proposal!, 'dismiss')} className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-50">
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              )}

              {m.role === 'assistant' && m.content && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => copyAnswer(i, m.content)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold text-slate-400 hover:bg-white/5 hover:text-cyan-200">
                    {copiedIdx === i ? <Check className="size-3.5 text-emerald-300" /> : <Copy className="size-3.5" />} {copiedIdx === i ? 'Copied' : 'Copy'}
                  </button>
                  <button type="button" aria-pressed={feedback[i] === 'up'} onClick={() => sendFeedback(i, 'up')} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold hover:bg-white/5 ${feedback[i] === 'up' ? 'text-emerald-300' : 'text-slate-400'}`}>
                    <ThumbsUp className="size-3.5" /> Helpful
                  </button>
                  <button type="button" aria-pressed={feedback[i] === 'down'} onClick={() => sendFeedback(i, 'down')} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold hover:bg-white/5 ${feedback[i] === 'down' ? 'text-rose-300' : 'text-slate-400'}`}>
                    <ThumbsDown className="size-3.5" /> Not helpful
                  </button>
                  <button type="button" onClick={() => setReportOpen(reportOpen === i ? null : i)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold text-slate-400 hover:bg-white/5 hover:text-amber-200">
                    <Flag className="size-3.5" /> Report wrong answer
                  </button>
                </div>
              )}
              {reportOpen === i && (
                <div className="mt-1.5 flex max-w-md flex-wrap items-center gap-2">
                  <input
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="What was wrong? (optional)"
                    aria-label="What was wrong (optional)"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60"
                  />
                  <button type="button" onClick={() => sendFeedback(i, 'report', reportReason)} className="inline-flex min-h-11 items-center rounded-xl bg-cyan-300 px-3 text-xs font-bold text-slate-950 hover:bg-cyan-200">
                    Send report
                  </button>
                </div>
              )}
            </div>
          ))}
          {error && (
            <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs leading-5 text-rose-200">
              {error}{' '}
              <button type="button" onClick={() => setError('')} className="font-bold underline">Dismiss</button>
            </div>
          )}
        </div>

        <form
          className="border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          onSubmit={(e) => { e.preventDefault(); send(input) }}
        >
          <div className="flex items-end gap-2">
            <label className="sr-only" htmlFor="copilot-input">Ask the copilot</label>
            <textarea
              id="copilot-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) } }}
              placeholder="Ask about tickets, KPIs, sources, workload…"
              rows={2}
              className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-white/10 bg-[#0F2847] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60"
            />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Send to copilot" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--c3)] text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:opacity-50">
              {busy ? <span className="size-4 animate-spin rounded-full border-2 border-[#0C475A]/30 border-t-[#0C475A]" /> : <Send className="size-5" />}
            </button>
          </div>
          <p className="mt-1.5 text-[10px] leading-4 text-slate-500">AI-generated — check important details. Actions need your confirmation; nothing is sent to clients.</p>
        </form>
      </aside>
    </div>
  )
}
