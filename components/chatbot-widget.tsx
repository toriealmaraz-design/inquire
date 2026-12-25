'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Bot, X, Send, MessageCircle, RotateCcw, FileText, BookOpen, ThumbsUp, ThumbsDown } from 'lucide-react'
import { bestReply } from '@/lib/chatbot-match'
import { TICKET_RE } from '@/lib/fields'
import { roleLabelOf } from '@/lib/authz'

type Reply = { id: number; question: string; keywords: string; reply: string }
type QuoteCard = { service: string; unit: string; volume: number; deadline: string; low: number; high: number; total: number }
type Line = { from: 'bot' | 'me'; text: string; handoff?: string; brief?: boolean; manual?: boolean; manualSlug?: string; quote?: QuoteCard; draft?: { ticketId: string; trackUrl: string }; chatUrl?: string; paymentUrl?: string; amountGhs?: number; question?: string; source?: string; confidence?: number; feedback?: 'up' | 'down'; feedbackEligible?: boolean }

const roleLabel = roleLabelOf

const HISTORY_KEY = 'nexa_bot_history'
// Nexa is available everywhere except the sign-in flow and the live-chat page itself.
const HIDDEN_ON = ['/auth', '/chat']

const GREETINGS = /^(hi|hello|hey|good (morning|afternoon|evening)|yo|hiya)\b/i
const THANKS = /\b(thanks|thank you|thx|ok(ay)?|cool|great)\b/i
const HUMAN = /\b(human|person|agent|admin|someone|real person|talk to|speak to|call)\b/i
const BRIEF = /\b(start|submit|new brief|order|request|get started|place an order)\b/i

const match = (text: string, replies: Reply[]) => bestReply(text, replies) as Reply | null

type Me = { signedIn: boolean; role?: string | null }

export function ChatbotWidget() {
  const pathname = usePathname() || '/'
  const [open, setOpen] = useState(false)
  const [replies, setReplies] = useState<Reply[]>([])
  const [agentEnabled, setAgentEnabled] = useState(false)
  const [me, setMe] = useState<Me | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const staff = !!me?.signedIn
  const staffRoleLabel = roleLabel(me?.role)
  const welcome: Line = staff
    ? { from: 'bot', text: `Hi! I'm Nexa, your ${staffRoleLabel} assistant. Ask me how to do anything in your dashboard — assignments, commission, assigning jobs, payments, settings — and I'll answer from the staff manual for your role.` }
    : { from: 'bot', text: "Hi! I'm Nexa, the AI assistant for Gemini Nexus. Ask me about prices, deadlines, files or payment, type your ticket number (like AC-2610-001) to check a brief, or pick a question below." }

  // Who's using Nexa? (drives role-aware answers)
  useEffect(() => {
    fetch('/api/me').then((r) => r.json()).then((d) => setMe({ signedIn: !!d.signedIn, role: d.role })).catch(() => setMe({ signedIn: false }))
  }, [])

  // Keep the conversation while moving around the site
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || 'null')
      if (Array.isArray(saved) && saved.length) setLines(saved)
    } catch {}
  }, [])
  useEffect(() => {
    if (lines.length) sessionStorage.setItem(HISTORY_KEY, JSON.stringify(lines.slice(-40)))
  }, [lines])

  // Show the (role-aware) welcome once we know who's here and there's no saved history
  useEffect(() => {
    if (me && !lines.length) setLines([welcome])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me])

  useEffect(() => {
    if (!open || replies.length) return
    fetch('/api/chatbot').then((r) => (r.ok ? r.json() : { replies: [] })).then((d) => {
      setReplies(d.replies || [])
      setAgentEnabled(!!d.agentEnabled)
      
    }).catch(() => {})
  }, [open, replies.length])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
    if (open) inputRef.current?.focus()
  }, [lines, open, typing])

  if (HIDDEN_ON.some((p) => pathname.startsWith(p))) return null

  const respond = async (q: string, picked?: Reply): Promise<Line> => {
    if (picked) return { from: 'bot', text: picked.reply }

    const ticket = q.match(TICKET_RE)
    if (ticket) {
      try {
        const res = await fetch(`/api/ticket?id=${encodeURIComponent(ticket[0])}`)
        const d = await res.json()
        if (d.found) return { from: 'bot', text: `“${d.title}” (${d.ticketId}) is currently: ${d.status}.`, handoff: `Hi, I'd like an update on my brief ${d.ticketId}.` }
        return { from: 'bot', text: `I couldn't find ${ticket[0]}. Please check the number.`, handoff: `Hi, I can't find my brief ${ticket[0]}.` }
      } catch {
        return { from: 'bot', text: "I couldn't check that ticket right now. Please ask our team in Live Chat.", handoff: `Hi, can you check my brief ${ticket[0]}?` }
      }
    }

    // Signed-in staff: answer from the Markdown manual (own audience) first.
    if (staff) {
      try {
        const searchRes = await fetch(`/api/manual?q=${encodeURIComponent(q)}`)
        if (searchRes.ok) {
          const searchData = await searchRes.json().catch(() => ({}))
          const hit = Array.isArray(searchData.results) ? searchData.results[0] : null
          if (hit) {
            const pageRes = await fetch(`/api/manual/page?slug=${encodeURIComponent(hit.slug)}`)
            if (pageRes.ok) {
              const pageData = await pageRes.json().catch(() => ({}))
              if (typeof pageData.text === 'string' && pageData.text.trim()) {
                return { from: 'bot', text: `${pageData.title}\n\n${pageData.text.trim()}`, manual: true, manualSlug: hit.slug }
              }
            }
          }
        }
      } catch {}
      const hits: never[] = []
      const kb = match(q, replies)
      if (kb) return { from: 'bot', text: kb.reply }
      if (GREETINGS.test(q)) return { from: 'bot', text: 'Hello! Ask me how to do something in your dashboard and I\'ll walk you through it.' }
      if (THANKS.test(q) && q.length < 25) return { from: 'bot', text: 'Anytime! Anything else?' }
      return { from: 'bot', text: "I couldn't find that in the manual for your role. Open the full manual for more, or ask the super admin.", manual: true }
    }

    // Clients / visitors: knowledge base + handoff to live chat.
    const hit = match(q, replies)
    if (hit) return { from: 'bot', text: hit.reply }
    if (HUMAN.test(q)) return { from: 'bot', text: 'Sure, our team is available in Live Chat. Your question will be ready to send.', handoff: q }
    if (BRIEF.test(q)) return { from: 'bot', text: 'You can submit a brief through the intake portal in three quick steps — track, brief, dispatch. You get a custom GHS quote with no deposit.', brief: true }
    if (GREETINGS.test(q)) return { from: 'bot', text: 'Hello! How can I help? You can ask about prices, deadlines, files, payment or your brief status.' }
    if (THANKS.test(q) && q.length < 25) return { from: 'bot', text: "You're welcome! Anything else I can help with?" }

    let answerChecked = false
    try {
      const res = await fetch('/api/chatbot/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      })
      const data = res.ok ? await res.json() : null
      answerChecked = !!data
      if (typeof data?.answer === 'string' && data.answer.trim()) {
        return {
          from: 'bot',
          text: data.answer.trim(),
          source: typeof data.source === 'string' ? data.source : 'grounded_model',
          confidence: typeof data.confidence === 'number' ? data.confidence : undefined,
        }
      }
    } catch {}
    // The answer endpoint records low-confidence misses itself. Only record
    // here when that endpoint could not be reached at all.
    if (!answerChecked) fetch('/api/chatbot/miss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }) }).catch(() => {})
    return { from: 'bot', text: "I'm not sure about that one. Our team can answer it in Live Chat. I'll pass your question along.", handoff: q }
  }

  const askAgent = async (q: string, botIndex: number): Promise<boolean> => {
    const history = [...lines, { from: 'me' as const, text: q }]
      .filter((l) => l.text.trim())
      .slice(-12)
      .map((l) => ({ role: l.from === 'me' ? 'user' : 'assistant', content: l.text }))
    let produced = false
    const patch = (fn: (l: Line) => Line) => setLines((ls) => ls.map((l, i) => (i === botIndex ? fn(l) : l)))
    try {
      const res = await fetch('/api/chatbot/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
      })
      if (!res.ok || !res.body) return false
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      const handle = (raw: string) => {
        const line = raw.trim()
        if (!line.startsWith('data:')) return
        const payload = line.slice(5).trim()
        if (payload === '[DONE]') return
        let data: { type?: string; delta?: string; toolName?: string; output?: Record<string, unknown> }
        try { data = JSON.parse(payload) } catch { return }
        if (data.type === 'text-delta' && typeof data.delta === 'string') {
          if (!produced) setTyping(false)
          produced = true
          patch((l) => ({ ...l, text: l.text + data.delta }))
        } else if (data.type === 'tool-output-available' && data.output) {
          produced = true
          if (data.toolName === 'estimate_quote' && !data.output.error) patch((l) => ({ ...l, quote: data.output as unknown as QuoteCard }))
          else if (data.toolName === 'create_draft_brief' && typeof data.output.ticketId === 'string') patch((l) => ({ ...l, draft: data.output as unknown as { ticketId: string; trackUrl: string } }))
          else if (data.toolName === 'handoff_to_human' && typeof data.output?.chatUrl === 'string') { const url = data.output.chatUrl; patch((l) => ({ ...l, chatUrl: url })) }
          else if (data.toolName === 'create_payment_link' && typeof data.output?.paymentUrl === 'string') { const out = data.output; patch((l) => ({ ...l, paymentUrl: out.paymentUrl as string, amountGhs: typeof out.amountGhs === 'number' ? out.amountGhs : undefined })) }
        } else if (data.type === 'error') {
          throw new Error('agent stream error')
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
      return produced
    } catch {
      return produced
    }
  }

  const sendFeedback = (index: number, rating: 'up' | 'down') => {
    const line = lines[index]
    if (!line || line.from !== 'bot' || line.feedback || !line.question || !line.text.trim()) return
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, feedback: rating } : l)))
    fetch('/api/chatbot/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: line.question, answer: line.text, rating, confidence: line.confidence ?? null }),
    }).catch(() => {})
  }

  const ask = async (text: string, picked?: Reply) => {
    const q = text.trim()
    if (!q || typing) return
    setInput('')
    const botIndex = lines.length + 1
    setLines((l) => [...l, { from: 'me', text: q }])
    if (!staff && !picked && agentEnabled) {
      setLines((l) => [...l, { from: 'bot', text: '', question: q, source: 'agent', feedbackEligible: true }])
      setTyping(true)
      const ok = await askAgent(q, botIndex)
      setTyping(false)
      if (ok) return
      setLines((l) => l.filter((_, i) => i !== botIndex))
    }
    setTyping(true)
    const [reply] = await Promise.all([respond(q, picked), new Promise((r) => setTimeout(r, 350))])
    setTyping(false)
    const feedbackReply: Line = reply.manual
      ? reply
      : { ...reply, question: q, source: reply.source || 'knowledge_base', feedbackEligible: true }
    setLines((l) => [...l, feedbackReply])
  }

  const reset = () => {
    setLines([welcome])
    sessionStorage.removeItem(HISTORY_KEY)
  }

  // Suggestions: staff get common manual topics for their level; clients get KB questions.
  const asked = new Set(lines.filter((l) => l.from === 'me').map((l) => l.text.toLowerCase()))
  const staffSuggest = ['My assignments', 'Commission and earnings', 'Assign a job to an agent', 'Mark a job paid', 'Post an announcement', 'Upload logo and favicon']
  const suggestions: { label: string; reply?: Reply }[] = staff
    ? staffSuggest.filter((s) => !asked.has(s.toLowerCase())).slice(0, 5).map((label) => ({ label }))
    : replies.filter((r) => !asked.has(r.question.toLowerCase())).slice(0, 5).map((r) => ({ label: r.question, reply: r }))

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label="Nexa AI assistant"
          className={`fixed right-4 z-50 flex h-[min(580px,calc(100dvh-8rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a1929] shadow-2xl shadow-black/50 ${
            pathname === '/' ? 'bottom-44 sm:bottom-44 sm:right-6' : 'bottom-24'
          }`}
        >
          <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500"><Bot className="size-5" /></div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-white">Nexa AI</p>
              <p className="text-[11px] text-emerald-300">{staff ? `${staffRoleLabel} assistant` : 'Instant answers, 24/7'}</p>
            </div>
            <button onClick={reset} aria-label="Start over" title="Start over" className="rounded-full p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"><RotateCcw className="size-4" /></button>
            <button onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-full p-1 text-slate-400 hover:bg-white/5 hover:text-white"><X className="size-5" /></button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4" aria-live="polite">
            {lines.map((l, i) => (
              <div key={i} className={`flex ${l.from === 'me' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed ${l.from === 'me' ? 'rounded-br-md bg-[#0c5f4a] text-white' : 'rounded-bl-md bg-[#0f2847] text-slate-100'}`}>
                  {l.text}
                  {l.quote && (
                    <span className="mt-2 block rounded-xl border border-cyan-300/30 bg-cyan-300/[0.08] px-3 py-2 text-xs leading-5">
                      <span className="block font-bold text-cyan-100">{l.quote.service} · {l.quote.volume} {l.quote.unit} · {l.quote.deadline}</span>
                      <span className="block text-slate-100">Estimate: GHS {l.quote.low.toLocaleString()}–{l.quote.high.toLocaleString()}</span>
                      <span className="block text-slate-400">A specialist confirms the final quote.</span>
                    </span>
                  )}
                  {l.draft && (
                    <a href={l.draft.trackUrl} className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-2 text-center text-xs font-bold text-slate-950 hover:bg-cyan-300">
                      <FileText className="size-3.5" /> Track draft brief {l.draft.ticketId}
                    </a>
                  )}
                  {l.paymentUrl && (
                    <a href={l.paymentUrl} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-2 text-center text-xs font-bold text-slate-950 hover:bg-cyan-300">
                      <MessageCircle className="size-3.5" /> Pay securely with Paystack{l.amountGhs ? ` · GHS ${l.amountGhs}` : ''}
                    </a>
                  )}
                  {l.chatUrl && (
                    <a href={l.chatUrl} className="mt-2 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-400/10 px-3 py-2 text-center text-xs font-bold text-emerald-100 hover:bg-emerald-400/20">
                      <MessageCircle className="size-3.5" /> Talk to a person in Live Chat
                    </a>
                  )}
                  {l.handoff !== undefined && (
                    <a href={`/chat?message=${encodeURIComponent(l.handoff)}`} className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300">
                      <MessageCircle className="size-3.5" /> Continue in Live Chat
                    </a>
                  )}
                  {l.brief && (
                    <a href="/intake" onClick={() => setOpen(false)} className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300">
                      <FileText className="size-3.5" /> Start a brief
                    </a>
                  )}
                  {l.manual && (
                    <a href={l.manualSlug ? `/dashboard/help?slug=${encodeURIComponent(l.manualSlug)}` : '/dashboard/help'} className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-cyan-100 hover:bg-white/15">
                      <BookOpen className="size-3.5" /> Open the full manual
                    </a>
                  )}
                  {l.feedbackEligible && l.text.trim() && (
                    <span className="mt-2 flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">{l.feedback ? 'Thanks for the feedback' : 'Was this helpful?'}</span>
                      {!l.feedback && (
                        <>
                          <button type="button" onClick={() => sendFeedback(i, 'up')} aria-label="Yes, this answer was helpful" className="flex size-11 items-center justify-center rounded-full border border-white/15 text-cyan-100 hover:bg-white/10">
                            <ThumbsUp className="size-4" />
                          </button>
                          <button type="button" onClick={() => sendFeedback(i, 'down')} aria-label="No, this answer was not helpful" className="flex size-11 items-center justify-center rounded-full border border-white/15 text-slate-300 hover:bg-white/10">
                            <ThumbsDown className="size-4" />
                          </button>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>
            ))}

            {typing && (
              <div className="flex justify-start">
                <div className="flex gap-1 rounded-2xl rounded-bl-md bg-[#0f2847] px-3 py-3" aria-label="Nexa is typing">
                  {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d}ms` }} />)}
                </div>
              </div>
            )}

            {!typing && suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {suggestions.map((s) => (
                  <button key={s.label} onClick={() => ask(s.label, s.reply)} className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1.5 text-left text-xs text-cyan-100 hover:bg-cyan-300/20">
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-white/10 p-3">
            <form onSubmit={(e) => { e.preventDefault(); ask(input) }} className="flex gap-2">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={staff ? 'Ask how to do something…' : 'Ask a question or type your ticket number…'}
                aria-label="Ask Nexa"
                maxLength={300}
                className="h-10 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500/50"
              />
              <button type="submit" disabled={!input.trim() || typing} aria-label="Send" className="flex size-10 items-center justify-center rounded-xl bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-400">
                <Send className="size-4" />
              </button>
            </form>
            {!staff && (
              <>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px]">
                  <a href="/chat" className="text-slate-400 hover:text-cyan-200">Prefer a person? Open Live Chat →</a>
                </div>
                <p className="mt-1 text-center text-[10px] leading-4 text-slate-500">By creating a brief in this chat you agree to our <a href="/terms" target="_blank" rel="noreferrer" className="underline">Terms</a> &amp; <a href="/privacy" target="_blank" rel="noreferrer" className="underline">Privacy Policy</a>.</p>
              </>
            )}
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close Nexa' : 'Open Nexa AI'}
        aria-expanded={open}
        style={pathname === '/' ? { marginBottom: 'env(safe-area-inset-bottom)' } : undefined}
        className={`fixed right-4 z-50 flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-xl shadow-cyan-500/30 transition duration-200 hover:scale-105 ${
          pathname === '/'
            ? 'bottom-24 ring-1 ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_16px_44px_-12px_rgba(59,130,246,0.8)] sm:bottom-24 sm:right-6'
            : 'bottom-5'
        }`}
      >
        {open ? <X className="size-6" /> : <Bot className="size-6" />}
      </button>
    </>
  )
}
