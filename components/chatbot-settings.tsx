'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useEffect, useState } from 'react'
import { Bot, Plus, Trash2, Save, Check, ChevronUp, ChevronDown } from 'lucide-react'
import { deriveKeywords } from '@/lib/nexa-core'

type Item = { question: string; keywords: string; reply: string; enabled: boolean }

const glass = 'border border-white/15 bg-white/[0.075] shadow-2xl shadow-black/20 backdrop-blur-2xl'
const field = 'w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-500/50'

/** Super admin editor for the chatbot + live-chat automatic replies */
export function ChatbotSettings() {
  const [greeting, setGreeting] = useState('')
  const [away, setAway] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [misses, setMisses] = useState<{ id: number; question: string; hits: number; suggestedReply?: string | null; status?: string }[]>([])
  const [convertedMissIds, setConvertedMissIds] = useState<number[]>([])

  useEffect(() => {
    fetch('/api/chatbot/miss')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setMisses(Array.isArray(rows) ? rows : []))
      .catch(() => {})
  }, [])

  const dismissMiss = (id: number) => {
    setMisses((m) => m.filter((x) => x.id !== id))
    fetch('/api/chatbot/miss', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [id], status: 'rejected' }) }).catch(() => {})
  }

  // Turn an unanswered question into a new answer (pre-filled). The miss is
  // only marked approved after the knowledge base itself saves successfully.
  const answerMiss = (m: { id: number; question: string; suggestedReply?: string | null }) => {
    const keywords = deriveKeywords(m.question, 6)
    setItems((l) => [...l, {
      question: m.question.charAt(0).toUpperCase() + m.question.slice(1),
      keywords: keywords.join(', '),
      reply: m.suggestedReply || '',
      enabled: true,
    }])
    setConvertedMissIds((ids) => [...ids, m.id])
    setMisses((list) => list.filter((x) => x.id !== m.id))
  }

  useEffect(() => {
    fetch('/api/chatbot?scope=admin')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setGreeting(d.greeting || '')
        setAway(d.awayMessage || '')
        setEnabled(d.autoReplyEnabled !== false)
        setItems((d.replies || []).map((r: Item) => ({ question: r.question, keywords: r.keywords, reply: r.reply, enabled: r.enabled })))
      })
      .finally(() => setLoading(false))
  }, [])

  const update = (i: number, patch: Partial<Item>) => setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)))
  const move = (i: number, dir: -1 | 1) =>
    setItems((list) => {
      const j = i + dir
      if (j < 0 || j >= list.length) return list
      const next = [...list]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const save = async () => {
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      const res = await fetch('/api/chatbot', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ greeting, awayMessage: away, autoReplyEnabled: enabled, replies: items }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Could not save.')
      if (convertedMissIds.length) {
        await fetch('/api/chatbot/miss', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: convertedMissIds, status: 'approved' }),
        }).catch(() => {})
        setConvertedMissIds([])
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`${glass} rounded-3xl p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <AnimatedHeading as="h2" className="flex items-center gap-2 font-bold"><Bot className="size-4 text-cyan-300" /> Chatbot &amp; automatic replies</AnimatedHeading>
          <p className="mt-1 text-xs text-slate-500">
            Nexa uses these approved answers on the homepage and in Live Chat. When admins are away, it replies while alerting all active admins every 3 minutes until a human responds.
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-cyan-500" />
          Nexa replies when admins are away
        </label>
      </div>

      {loading ? (
        <p className="mt-5 text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          <label className="mt-5 block text-xs font-medium text-slate-400">Greeting (sent automatically on a client's first message)</label>
          <textarea value={greeting} onChange={(e) => setGreeting(e.target.value)} rows={2} maxLength={600} className={`${field} mt-2 py-2`} />
          <label className="mt-4 block text-xs font-medium text-slate-400">Fallback message (used if Nexa cannot answer)</label>
          <textarea value={away} onChange={(e) => setAway(e.target.value)} rows={2} maxLength={600} className={`${field} mt-2 py-2`} />

          {misses.length > 0 && (
            <div className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] p-4">
              <p className="text-sm font-semibold text-amber-100">Questions the chatbot couldn&apos;t answer</p>
              <p className="mt-1 text-[11px] text-slate-400">Add an answer so the bot handles them next time. Remember to save.</p>
              <ul className="mt-3 flex flex-col gap-2">
                {misses.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 text-slate-200">
                      &ldquo;{m.question}&rdquo; <span className="text-[11px] text-slate-500">· asked {m.hits}×</span>
                      {m.suggestedReply && <span className="mt-1 block text-xs leading-5 text-slate-400">Suggested draft: {m.suggestedReply}</span>}
                    </span>
                    <button onClick={() => answerMiss(m)} className="min-h-11 rounded-lg bg-cyan-500/20 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30">Add answer</button>
                    <button onClick={() => dismissMiss(m.id)} className="min-h-11 rounded-lg px-3 text-xs text-slate-400 hover:text-white">Dismiss</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            {items.map((it, i) => (
              <div key={i} className={`rounded-2xl border p-4 ${it.enabled ? 'border-white/10 bg-white/5' : 'border-white/5 bg-white/[0.02] opacity-60'}`}>
                <div className="flex items-center gap-2">
                  <input value={it.question} onChange={(e) => update(i, { question: e.target.value })} placeholder="Question shown as a button" maxLength={120} className={`${field} h-10 flex-1 font-medium`} />
                  <button onClick={() => move(i, -1)} aria-label="Move up" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5"><ChevronUp className="size-4" /></button>
                  <button onClick={() => move(i, 1)} aria-label="Move down" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5"><ChevronDown className="size-4" /></button>
                  <button onClick={() => setItems((l) => l.filter((_, j) => j !== i))} aria-label="Delete answer" className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/10"><Trash2 className="size-4" /></button>
                </div>
                <input value={it.keywords} onChange={(e) => update(i, { keywords: e.target.value })} placeholder="Keywords, comma separated: price, cost, how much" className={`${field} mt-2 h-10 font-mono text-xs`} />
                <textarea value={it.reply} onChange={(e) => update(i, { reply: e.target.value })} placeholder="Answer" rows={3} maxLength={1500} className={`${field} mt-2 py-2`} />
                <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
                  <input type="checkbox" checked={it.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} className="accent-cyan-500" /> Active
                </label>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button onClick={() => setItems((l) => [...l, { question: '', keywords: '', reply: '', enabled: true }])} className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm hover:border-cyan-300/50">
              <Plus className="size-4" /> Add answer
            </button>
            <button onClick={save} disabled={saving} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50">
              <Save className="size-4" /> {saving ? 'Saving…' : 'Save chatbot'}
            </button>
            {saved && <span className="flex items-center gap-1 text-xs text-emerald-400"><Check className="size-4" /> Saved</span>}
            {error && <span role="alert" className="text-xs text-rose-300">{error}</span>}
          </div>
        </>
      )}
    </div>
  )
}
