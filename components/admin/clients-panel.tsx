'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, Loader2, Search, Trash2, Users, X } from 'lucide-react'
import {
  EmptyState, ErrorState, LoadingState, Modal, dangerButton, formatDate, formatGhs, input, label, panel, primaryButton, secondaryButton,
} from '@/components/admin/ui'

type ClientRow = {
  client_code: string
  has_contact: boolean
  ticket_count: number
  total_value_ghs: string
  first_ticket_at: string | null
  last_ticket_at: string | null
}

type RevealData = {
  contact: { contact: string | null; ticket_count: number; total_value_ghs: string; first_ticket_at: string | null; last_ticket_at: string | null }
  tickets: { id: number; ticket_id: string; category: string; service_type: string; title: string | null; status: string | null; price_ghs: string | null; paid_at: string | null; created_at: string }[]
}

export function ClientsPanel({ canReveal, canDelete = false }: { canReveal: boolean; canDelete?: boolean }) {
  const [rows, setRows] = useState<ClientRow[]>([])
  const [total, setTotal] = useState(0)
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [openCode, setOpenCode] = useState<string | null>(null)
  const [savedViews, setSavedViews] = useState<{ id: number; name: string; query: { q?: string } }[]>([])
  const [viewName, setViewName] = useState('')
  const [viewNotice, setViewNotice] = useState('')
  const deepLinked = useRef(false)
  const [deleteCode, setDeleteCode] = useState<string | null>(null)

  const load = useCallback(async (query = q) => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/clients?q=${encodeURIComponent(query)}&limit=100`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load clients.')
      setRows(Array.isArray(data.rows) ? data.rows : [])
      setTotal(Number(data.total ?? 0))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load clients.')
    } finally {
      setLoading(false)
    }
  }, [q])

  const loadSavedViews = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/filters?scope=clients')
      const data = response.ok ? await response.json().catch(() => []) : []
      setSavedViews(Array.isArray(data) ? data : [])
    } catch {}
  }, [])

  useEffect(() => { loadSavedViews() }, [loadSavedViews])

  useEffect(() => {
    if (deepLinked.current) return
    deepLinked.current = true
    const linked = new URLSearchParams(window.location.search).get('q') || ''
    if (linked) setQ(linked)
    load(linked)
  }, [load])

  const saveView = async () => {
    if (!viewName.trim()) { setViewNotice('Name the view first.'); return }
    try {
      const response = await fetch('/api/admin/filters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: viewName.trim(), scope: 'clients', query: { q } }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save the view.')
      setViewName('')
      setViewNotice('View saved.')
      loadSavedViews()
    } catch (caught) {
      setViewNotice(caught instanceof Error ? caught.message : 'Could not save the view.')
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Clients</h2>
            <p className="mt-1 text-xs leading-5 text-slate-400">Contacts stay hidden by default. Every reveal is logged with who, when, and IP.</p>
          </div>
          <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); load(q) }}>
            <span className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Code, contact, or ticket" aria-label="Search clients" className={`${input} w-56 pl-9`} />
            </span>
            <button type="submit" className={secondaryButton}>Search</button>
          </form>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="client-saved-view">Saved views</label>
          <select
            id="client-saved-view"
            defaultValue=""
            onChange={(event) => {
              const view = savedViews.find((v) => String(v.id) === event.target.value)
              if (view) { setQ(view.query.q || ''); load(view.query.q || '') }
            }}
            className={`${input} !w-52`}
          >
            <option value="">Saved views…</option>
            {savedViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}
          </select>
          <input value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="View name" aria-label="Saved view name" className={`${input} !w-44`} />
          <button type="button" onClick={saveView} className={secondaryButton}>Save view</button>
          {viewNotice && <span role="status" className="text-xs text-cyan-200">{viewNotice}</span>}
        </div>
      </section>

      {loading ? <LoadingState label="Loading clients…" /> : error ? <ErrorState message={error} onRetry={() => load(q)} /> : rows.length === 0 ? (
        <EmptyState title="No clients yet" hint="Clients appear here as soon as their first brief arrives." icon={<Users className="size-5" />} />
      ) : (
        <section className={`${panel} overflow-hidden`}>
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <caption className="sr-only">Clients identified by anonymised code with ticket counts and value</caption>
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500">
                  <th scope="col" className="px-4 py-3">Client code</th>
                  <th scope="col" className="px-4 py-3">Tickets</th>
                  <th scope="col" className="px-4 py-3 text-right">Value</th>
                  <th scope="col" className="px-4 py-3">First seen</th>
                  <th scope="col" className="px-4 py-3">Last seen</th>
                  <th scope="col" className="px-4 py-3 text-right">Contact</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.client_code} className="border-b border-white/[.06] hover:bg-white/[.035]">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-cyan-200">{row.client_code}</td>
                    <td className="px-4 py-3 text-slate-200">{row.ticket_count}</td>
                    <td className="px-4 py-3 text-right font-semibold text-white">{formatGhs(row.total_value_ghs)}</td>
                    <td className="px-4 py-3 text-xs text-slate-400">{formatDate(row.first_ticket_at)}</td>
                    <td className="px-4 py-3 text-xs text-slate-400">{formatDate(row.last_ticket_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex flex-wrap justify-end gap-2">
                        {canReveal ? (
                          <button type="button" onClick={() => setOpenCode(row.client_code)} className={`${secondaryButton} !min-h-9 !px-3 !text-xs`}><Eye className="size-3.5" /> Reveal</button>
                        ) : (
                          <span className="text-xs text-slate-500">Restricted</span>
                        )}
                        {canDelete && (
                          <button type="button" onClick={() => setDeleteCode(row.client_code)} className={`${dangerButton} !min-h-9 !px-3 !text-xs`}><Trash2 className="size-3.5" /> Delete data</button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">{rows.length} of {total} client{total === 1 ? '' : 's'}.</p>
        </section>
      )}

      {openCode && <RevealModal code={openCode} onClose={() => setOpenCode(null)} />}
      {deleteCode && (
        <DeleteDataModal
          code={deleteCode}
          onClose={() => setDeleteCode(null)}
          onDone={() => { setDeleteCode(null); load(q) }}
        />
      )}
    </div>
  )
}

function DeleteDataModal({ code, onClose, onDone }: { code: string; onClose: () => void; onDone: () => void }) {
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [doneCount, setDoneCount] = useState<number | null>(null)

  const run = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/clients/delete-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientCode: code, confirm: confirmText }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Could not delete this client’s data.')
      setDoneCount(Number(body.updated ?? 0))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this client’s data.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Delete data for ${code}?`}
      description="This erases the client's contact details and brief text on every ticket under this code. Ticket numbers, statuses, prices and dates are kept, so totals still add up. Chat messages are not changed. This cannot be undone and is written to the audit log."
      footer={<>
        <button type="button" onClick={doneCount !== null ? onDone : onClose} className={secondaryButton}>{doneCount !== null ? 'Close' : 'Cancel'}</button>
        {doneCount === null && (
          <button type="button" disabled={busy || confirmText.trim().toUpperCase() !== code} onClick={run} className={dangerButton}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete client data
          </button>
        )}
      </>}
    >
      {doneCount !== null ? (
        <p role="status" className="rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-sm leading-6 text-cyan-100">
          Done — personal details and brief text removed from {doneCount} ticket(s).
        </p>
      ) : (
        <div className="space-y-3">
          {error && <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs leading-5 text-rose-200">{error}</p>}
          <label className="block">
            <span className={label}>Type the client code to confirm</span>
            <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={code} aria-label="Type the client code to confirm" className={`${input} mt-1 font-mono uppercase`} autoComplete="off" />
          </label>
        </div>
      )}
    </Modal>
  )
}

function RevealModal({ code, onClose }: { code: string; onClose: () => void }) {
  const [data, setData] = useState<RevealData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const run = async () => {
      try {
        const response = await fetch('/api/admin/clients/reveal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || 'Could not reveal this client.')
        setData(body)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not reveal this client.')
      } finally {
        setLoading(false)
      }
    }
    run()
  }, [code])

  return (
    <Modal open onClose={onClose} title={`Client ${code}`} description="This reveal has been written to the audit log." width="max-w-2xl" footer={<button type="button" onClick={onClose} className={secondaryButton}>Close</button>}>
      {loading ? <LoadingState label="Revealing contact…" /> : error ? <ErrorState message={error} /> : data ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-amber-200">Contact</p>
            <p className="mt-1 break-all text-sm font-semibold text-white">{data.contact.contact || 'No contact stored'}</p>
            <p className="mt-1 text-xs text-slate-400">{data.contact.ticket_count} ticket(s) · {formatGhs(data.contact.total_value_ghs)}</p>
          </div>
          <div className="max-h-72 overflow-y-auto rounded-2xl border border-white/10">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-[#0A0F1C]">
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.1em] text-slate-500">
                  <th scope="col" className="px-3 py-2">Ticket</th>
                  <th scope="col" className="px-3 py-2">Status</th>
                  <th scope="col" className="px-3 py-2 text-right">Value</th>
                  <th scope="col" className="px-3 py-2">Created</th>
                </tr>
              </thead>
              <tbody>
                {data.tickets.map((ticket) => (
                  <tr key={ticket.id} className="border-b border-white/[.06]">
                    <td className="px-3 py-2"><span className="block font-mono text-[11px] text-cyan-200">{ticket.ticket_id}</span><span className="block text-slate-300">{ticket.title || ticket.service_type}</span></td>
                    <td className="px-3 py-2 text-slate-300">{ticket.status || '—'}</td>
                    <td className="px-3 py-2 text-right text-white">{formatGhs(ticket.price_ghs)}</td>
                    <td className="px-3 py-2 text-slate-400">{formatDate(ticket.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
