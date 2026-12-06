'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import { Modal, input, label, primaryButton, secondaryButton } from '@/components/admin/ui'
import { fillCanned, type CannedTemplate } from '@/lib/canned'

type TicketLike = {
  ticketId: string
  clientContact?: string | null
  priceGhs?: string | null
  dueAt?: string | null
}

function shortDate(iso: string | null | undefined) {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function CannedRepliesSection({ ticket, clientCode, presetTitle, presetBody }: {
  ticket: TicketLike
  clientCode?: string | null
  presetTitle?: string | null
  presetBody?: string | null
}) {
  const [templates, setTemplates] = useState<CannedTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | number>('')
  const [filled, setFilled] = useState('')
  const [copied, setCopied] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/canned-replies')
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load templates.')
      const rows = (Array.isArray(data) ? data : []) as CannedTemplate[]
      setTemplates(rows)
      setSelectedId((current) => current || rows[0]?.id || '')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load templates.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (presetBody) {
      setFilled(presetBody)
      setCopied(false)
    }
  }, [presetBody])

  useEffect(() => {
    if (!presetTitle || !templates.length) return
    const match = templates.find((t) => t.title === presetTitle)
    if (match) setSelectedId(match.id)
  }, [presetTitle, templates])

  useEffect(() => {
    const template = templates.find((t) => String(t.id) === String(selectedId))
    if (!template) return
    setFilled(fillCanned(template.body, {
      clientCode,
      ticketId: ticket.ticketId,
      price: ticket.priceGhs,
      deadline: shortDate(ticket.dueAt),
    }))
    setCopied(false)
    // Refill only when the template or ticket facts change, not on each keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, templates, ticket.ticketId, ticket.priceGhs, ticket.dueAt, clientCode])

  const digits = (ticket.clientContact || '').replace(/\D/g, '')
  const whatsappHref = digits.length >= 7 ? `https://wa.me/${digits}?text=${encodeURIComponent(filled)}` : null

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(filled)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section id="canned-replies" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Canned replies</h3>
        <button type="button" onClick={() => setManageOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-cyan-200 hover:bg-white/5">
          <Pencil className="size-3.5" /> Manage templates
        </button>
      </div>

      {loading ? (
        <p className="mt-3 text-xs text-slate-500">Loading templates…</p>
      ) : error ? (
        <div className="mt-3">
          <p role="alert" className="text-xs leading-5 text-rose-200">{error}</p>
          <button type="button" onClick={load} className={`${secondaryButton} mt-2 !min-h-11`}>Retry</button>
        </div>
      ) : templates.length === 0 ? (
        <p className="mt-3 text-xs leading-5 text-slate-500">No templates yet. Use “Manage templates” to add your first reply.</p>
      ) : (
        <>
          <label className="mt-3 block">
            <span className={label}>Template</span>
            <select value={String(selectedId)} onChange={(e) => setSelectedId(e.target.value)} className={`${input} mt-1`} aria-label="Choose a canned reply template">
              {templates.map((t) => <option key={String(t.id)} value={String(t.id)}>{t.title}</option>)}
            </select>
          </label>
          <label className="mt-3 block">
            <span className={label}>Message (placeholders filled for this ticket)</span>
            <textarea
              value={filled}
              onChange={(e) => setFilled(e.target.value)}
              rows={5}
              className="mt-1 w-full resize-y rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm leading-6 text-white outline-none focus:border-cyan-400/60"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={copy} disabled={!filled} className={primaryButton}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy message'}
            </button>
            {whatsappHref ? (
              <a href={whatsappHref} target="_blank" rel="noreferrer" className={secondaryButton}>
                <MessageCircle className="size-4" /> Open in WhatsApp
              </a>
            ) : (
              <span className={secondaryButton} title="No WhatsApp number on this brief" aria-disabled="true">
                <MessageCircle className="size-4 opacity-50" /> WhatsApp unavailable
              </span>
            )}
          </div>
          {!whatsappHref && <p className="mt-2 text-[11px] leading-4 text-slate-500">This brief has no phone number to open in WhatsApp.</p>}
        </>
      )}

      <TemplateManager open={manageOpen} onClose={() => setManageOpen(false)} templates={templates} onChanged={load} />
    </section>
  )
}

function TemplateManager({ open, onClose, templates, onChanged }: {
  open: boolean
  onClose: () => void
  templates: CannedTemplate[]
  onChanged: () => void
}) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const act = async (run: () => Promise<Response>) => {
    setBusy(true)
    setError('')
    try {
      const response = await run()
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save the template.')
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the template.')
    } finally {
      setBusy(false)
    }
  }

  const create = () => act(async () => {
    const response = await fetch('/api/admin/canned-replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body }),
    })
    if (response.ok) { setTitle(''); setBody('') }
    return response
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Manage canned replies"
      description="Placeholders: {{client_code}}, {{ticket_id}}, {{price}}, {{deadline}}. The five defaults are editable templates once saved in the database (run SQL section 15)."
      footer={<button type="button" onClick={onClose} className={secondaryButton}>Close</button>}
    >
      <div className="space-y-2">
        {error && <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
        {templates.map((t) => (
          <div key={String(t.id)} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            {editingId === t.id ? (
              <div className="space-y-2">
                <label className="block"><span className={label}>Title</span><input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className={`${input} mt-1`} /></label>
                <label className="block"><span className={label}>Message</span><textarea value={editBody} onChange={(e) => setEditBody(e.target.value)} rows={4} className="mt-1 w-full resize-y rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/60" /></label>
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => act(async () => {
                    const response = await fetch(`/api/admin/canned-replies/${t.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: editTitle, body: editBody }) })
                    if (response.ok) setEditingId(null)
                    return response
                  })} className={primaryButton}>Save</button>
                  <button type="button" onClick={() => setEditingId(null)} className={secondaryButton}>Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{t.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-400">{t.body}</p>
                </div>
                {typeof t.id === 'number' ? (
                  <span className="flex shrink-0 gap-1">
                    <button type="button" disabled={busy} aria-label={`Edit ${t.title}`} onClick={() => { setEditingId(t.id as number); setEditTitle(t.title); setEditBody(t.body) }} className="flex size-11 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"><Pencil className="size-4" /></button>
                    <button type="button" disabled={busy} aria-label={`Delete ${t.title}`} onClick={() => { if (window.confirm(`Delete template “${t.title}”?`)) act(async () => fetch(`/api/admin/canned-replies/${t.id}`, { method: 'DELETE' })) }} className="flex size-11 items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/10"><Trash2 className="size-4" /></button>
                  </span>
                ) : (
                  <span className="shrink-0 rounded-lg bg-white/[0.04] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Default</span>
                )}
              </div>
            )}
          </div>
        ))}

        <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/[0.04] px-3 py-3">
          <p className="flex items-center gap-2 text-sm font-bold text-white"><Plus className="size-4 text-cyan-300" /> New template</p>
          <label className="mt-2 block"><span className={label}>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Payment reminder" className={`${input} mt-1`} /></label>
          <label className="mt-2 block"><span className={label}>Message</span><textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="Use {{ticket_id}}, {{price}}…" className="mt-1 w-full resize-y rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/60" /></label>
          <button type="button" disabled={busy || !title.trim() || !body.trim()} onClick={create} className={`${primaryButton} mt-3`}>Add template</button>
        </div>
      </div>
    </Modal>
  )
}
