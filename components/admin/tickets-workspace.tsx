'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CalendarClock, Check, ChevronLeft, ChevronRight, Copy, Download, FileText, Filter, Loader2, MessageCircle, Save, Search, Send, Trash2, Upload, UserCheck, X } from 'lucide-react'
import type { Capability } from '@/lib/authz'
import { PAYMENT_METHODS, TICKET_STATUSES, hasExtraRevisions } from '@/lib/ticket-status'
import { TicketsBoard } from '@/components/admin/tickets-board'
import { TicketsCalendar } from '@/components/admin/tickets-calendar'
import { CannedRepliesSection } from '@/components/admin/canned-replies'
import { TriagePanel } from '@/components/admin/triage-panel'
import { DeliverablesPanel } from '@/components/admin/deliverables-panel'
import { BriefHelperPanel } from '@/components/admin/brief-helper'
import { GUIDANCE_TEMPLATE_TITLE } from '@/lib/canned'
import { idempotencyHeaders, newIdempotencyKey } from '@/lib/idempotency-key'
import { prepareImageFile } from '@/lib/image-prep'
import {
  EmptyState, ErrorState, LoadingState, Modal, StatusPill, dangerButton, formatDate, formatGhs,
  input, label, panel, primaryButton, relativeHours, secondaryButton,
} from '@/components/admin/ui'

type TicketRow = {
  id: number
  ticketId: string
  category: string
  serviceType: string
  title: string | null
  scope: string | null
  urgency: string | null
  clientContact: string | null
  briefDetails: string | null
  fileUrls: string | null
  status: string | null
  assignedTo: number | null
  assigneeName: string | null
  priceGhs: string | null
  paidAt: string | null
  dueAt: string | null
  deadlineLabel?: string | null
  deadlineRelative?: string | null
  createdAt: string | null
  quoteLane?: string | null
  quoteHours?: string | null
  quotePages?: string | null
  quoteDeadline?: string | null
  quoteBreakdown?: Record<string, unknown> | null
  quoteSentAt?: string | null
  paymentMethod?: string | null
  specialistFeeGhs?: string | null
  commissionGhs?: string | null
  referralCommissionGhs?: string | null
  integrityFlag?: boolean | null
  integrityReason?: string | null
  integrityReviewedAt?: string | null
  integrityReviewedBy?: number | null
  refundStatus?: string | null
  refundAmountGhs?: string | null
  refundReason?: string | null
  refundedAt?: string | null
  consentAt?: string | null
  consentVersion?: string | null
  referredBy?: number | null
  selfReferralFlag?: boolean | null
  selfReferralReason?: string | null
  revisionCount?: number | null
  submittedAt?: string | null
  submittedBy?: number | null
  reviewRound?: number | null
  source?: string | null
  campaign?: string | null
}

type Staff = { id: number; name: string; email: string; role: string | null }
type Note = { id: number; body: string; createdAt: string; authorName: string | null }
type EventRow = { id: number; type: string; fromValue: string | null; toValue: string | null; detail: string | null; actorName: string | null; createdAt: string }
type Payment = { id: number; amountGhs: string; method: string; status: string; reference: string | null; note: string | null; paidAt: string | null; createdAt: string }
type FileRow = { id: number; fileName: string; fileUrl: string; fileType: string | null; fileSize: number | null; createdAt: string }
type SavedFilter = { id: number; name: string; query: Record<string, string> }

type Detail = {
  ticket: TicketRow & { handoffNote?: string | null; assignedAt?: string | null; revisionCount?: number | null; qaChecklist?: unknown; qaSignedOffAt?: string | null; submittedAt?: string | null; submittedBy?: number | null; reviewedBy?: number | null; reviewedAt?: string | null; reviewNote?: string | null; reviewRound?: number | null }
  notes: Note[]
  events: EventRow[]
  payments: Payment[]
  files: FileRow[]
  clientCode?: string | null
  revisionRoundsIncluded?: number
  degraded?: string
  assignable: Staff[]
}

type Filters = { q: string; status: string; lane: string; specialist: string; deadlineFrom: string; deadlineTo: string }

const EMPTY: Filters = { q: '', status: '', lane: '', specialist: '', deadlineFrom: '', deadlineTo: '' }
const LANES = ['academic', 'media', 'systems']

function downloadUrl(url: string) {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

export function TicketsWorkspace({ capabilities, userId }: { capabilities: Capability[]; userId?: number | null }) {
  const can = (capability: Capability) => capabilities.includes(capability)
  const canManage = can('manage_tickets')
  const canAssign = can('assign_tickets')
  const canPay = can('record_payments')

  const initialSearch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()
  const initialFilters: Filters = {
    q: initialSearch.get('q') || '', status: initialSearch.get('status') || '',
    lane: initialSearch.get('lane') || '', specialist: initialSearch.get('specialist') || '',
    deadlineFrom: initialSearch.get('deadlineFrom') || '', deadlineTo: initialSearch.get('deadlineTo') || '',
  }
  const [rows, setRows] = useState<TicketRow[]>([])
  const [total, setTotal] = useState(0)
  const [assignable, setAssignable] = useState<Staff[]>([])
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [draft, setDraft] = useState<Filters>(initialFilters)
  const [loading, setLoading] = useState(true)
  const [degraded, setDegraded] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [openId, setOpenId] = useState<number | null>(null)
  const [saved, setSaved] = useState<SavedFilter[]>([])
  const [filterName, setFilterName] = useState('')
  const [bulkAssign, setBulkAssign] = useState('')
  const [bulkStatus, setBulkStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [page, setPage] = useState(() => Math.max(0, Number(initialSearch.get('page')) || 0))
  const [viewMode, setViewMode] = useState<'table' | 'board' | 'calendar'>(() => { const v = initialSearch.get('view'); return v === 'board' || v === 'calendar' ? v : 'table' })
  const [boardRows, setBoardRows] = useState<TicketRow[]>([])
  const [boardLoading, setBoardLoading] = useState(false)
  const [boardError, setBoardError] = useState('')
  const [movingId, setMovingId] = useState<number | null>(null)
  const [includedRounds, setIncludedRounds] = useState(2)
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  // Keep filters/page/view in the URL so views are shareable and Back restores them.
  useEffect(() => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
    if (page > 0) params.set('page', String(page))
    if (viewMode !== 'table') params.set('view', viewMode)
    const qs = params.toString()
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname)
  }, [filters, page, viewMode])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
    params.set('limit', '100')
    params.set('offset', String(page * 100))
    try {
      const response = await fetch(`/api/admin/tickets?${params.toString()}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load tickets.')
      setDegraded(data.degraded ? String(data.missing || 'unknown column') : null)
      setRows(Array.isArray(data.rows) ? data.rows : [])
      setTotal(Number(data.total ?? 0))
      setAssignable(Array.isArray(data.assignable) ? data.assignable : [])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load tickets.')
    } finally {
      setLoading(false)
    }
  }, [filters, page])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('nexus:ticket-open', { detail: { id: openId } }))
  }, [openId])

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => { if (data?.operationsConfig?.revisionRoundsIncluded !== undefined) setIncludedRounds(Number(data.operationsConfig.revisionRoundsIncluded)) })
      .catch(() => {})
  }, [])

  const loadBoard = useCallback(async () => {
    setBoardLoading(true)
    setBoardError('')
    try {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
      params.set('limit', '200')
      params.set('offset', '0')
      const response = await fetch(`/api/admin/tickets?${params.toString()}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load the board.')
      setBoardRows(Array.isArray(data.rows) ? data.rows : [])
    } catch (caught) {
      setBoardError(caught instanceof Error ? caught.message : 'Could not load the board.')
    } finally {
      setBoardLoading(false)
    }
  }, [filters])

  useEffect(() => { if (viewMode !== 'table') loadBoard() }, [viewMode, loadBoard])

  const moveTicket = async (id: number, status: string) => {
    setMovingId(id)
    setNotice('')
    try {
      const response = await fetch(`/api/admin/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not move this ticket.')
      setNotice(`Ticket moved to ${status}.`)
      await loadBoard()
      load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not move this ticket.')
    } finally {
      setMovingId(null)
    }
  }

  useEffect(() => {
    fetch('/api/admin/filters?scope=tickets')
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => setSaved(Array.isArray(data) ? data : []))
      .catch(() => {})
  }, [])

  const applyFilters = (next: Filters) => {
    setPage(0)
    setFilters(next)
    setDraft(next)
    setSelected(new Set())
  }

  const saveFilter = async () => {
    if (!filterName.trim()) {
      setNotice('Name the filter before saving.')
      return
    }
    const response = await fetch('/api/admin/filters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: filterName.trim(), scope: 'tickets', query: filters }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setNotice(data.error || 'Could not save that filter.')
      return
    }
    setSaved((current) => [data, ...current])
    setFilterName('')
    setNotice('Filter saved.')
  }

  const removeFilter = async (id: number) => {
    const response = await fetch(`/api/admin/filters?id=${id}`, { method: 'DELETE' })
    if (response.ok) setSaved((current) => current.filter((filter) => filter.id !== id))
  }

  const toggle = (id: number) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const runBulk = async (action: 'assign' | 'status') => {
    if (!selected.size) return
    setBusy(true)
    setNotice('')
    try {
      const body: Record<string, unknown> = { action, ids: [...selected] }
      if (action === 'assign') {
        if (!bulkAssign) throw new Error('Choose a specialist first.')
        body.assignedTo = Number(bulkAssign)
      } else {
        if (!bulkStatus) throw new Error('Choose a status first.')
        body.status = bulkStatus
      }
      const response = await fetch('/api/admin/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not update the selected tickets.')
      setNotice(`${data.updated ?? selected.size} ticket(s) updated.`)
      setSelected(new Set())
      setBulkAssign('')
      setBulkStatus('')
      load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not update the selected tickets.')
    } finally {
      setBusy(false)
    }
  }

  const exportSelection = () => {
    if (!selected.size || exporting) return
    setExporting(true)
    downloadUrl(`/api/admin/exports?type=tickets&format=csv&ids=${[...selected].join(',')}`)
    setExportOpen(false)
    setNotice(`Exporting ${selected.size} selected ticket(s). The download is logged.`)
    window.setTimeout(() => setExporting(false), 4000)
  }

  const alertCount = useMemo(() => rows.filter((row) => row.dueAt && !row.paidAt && new Date(row.dueAt).getTime() - Date.now() < 24 * 3_600_000).length, [rows])

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Tickets</h2>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              {total} ticket{total === 1 ? '' : 's'} match this view. {alertCount > 0 && <span className="text-amber-200">{alertCount} due within 24 hours.</span>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <button type="button" onClick={() => setExportOpen(true)} disabled={!selected.size || exporting} className={secondaryButton}>
                <Download className="size-4" /> Export selection
              </button>
            )}
            <a href="/intake" className={primaryButton}><FileText className="size-4" /> New brief</a>
          </div>
        </div>

        <form
          className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-6"
          onSubmit={(event) => { event.preventDefault(); applyFilters(draft) }}
        >
          <label className="sm:col-span-2">
            <span className={label}>Search</span>
            <span className="relative mt-1 block">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              <input value={draft.q} onChange={(event) => setDraft({ ...draft, q: event.target.value })} placeholder="Ticket, client, service…" className={`${input} pl-9`} />
            </span>
          </label>
          <label>
            <span className={label}>Status</span>
            <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })} className={`${input} mt-1`}>
              <option value="">Any status</option>
              {TICKET_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <label>
            <span className={label}>Lane</span>
            <select value={draft.lane} onChange={(event) => setDraft({ ...draft, lane: event.target.value })} className={`${input} mt-1`}>
              <option value="">Any lane</option>
              {LANES.map((lane) => <option key={lane} value={lane}>{lane}</option>)}
            </select>
          </label>
          {canAssign && (
            <label>
              <span className={label}>Specialist</span>
              <select value={draft.specialist} onChange={(event) => setDraft({ ...draft, specialist: event.target.value })} className={`${input} mt-1`}>
                <option value="">Anyone</option>
                {assignable.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
          )}
          <label>
            <span className={label}>Deadline from</span>
            <input type="date" value={draft.deadlineFrom} onChange={(event) => setDraft({ ...draft, deadlineFrom: event.target.value })} className={`${input} mt-1`} />
          </label>
          <label>
            <span className={label}>Deadline to</span>
            <input type="date" value={draft.deadlineTo} onChange={(event) => setDraft({ ...draft, deadlineTo: event.target.value })} className={`${input} mt-1`} />
          </label>
          <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-2">
            <button type="submit" className={primaryButton}><Filter className="size-4" /> Apply</button>
            <button type="button" onClick={() => applyFilters(EMPTY)} className={secondaryButton}>Clear</button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <span className="text-[11px] font-semibold uppercase tracking-[.14em] text-slate-500">Saved filters</span>
          {saved.length === 0 && <span className="text-xs text-slate-500">None yet.</span>}
          {saved.map((filter) => (
            <span key={filter.id} className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 pl-3 text-xs text-slate-300">
              <button type="button" onClick={() => applyFilters({ ...EMPTY, ...(filter.query as Partial<Filters>) })} className="min-h-9 hover:text-cyan-200">{filter.name}</button>
              <button type="button" onClick={() => removeFilter(filter.id)} aria-label={`Delete saved filter ${filter.name}`} className="flex min-h-9 min-w-9 items-center justify-center text-slate-500 hover:text-rose-300"><X className="size-3.5" /></button>
            </span>
          ))}
          <span className="ml-auto flex items-center gap-2">
            <input value={filterName} onChange={(event) => setFilterName(event.target.value)} placeholder="Name this filter" className={`${input} !h-9 w-40`} aria-label="Saved filter name" />
            <button type="button" onClick={saveFilter} className={`${secondaryButton} !min-h-9 !px-3 !text-xs`}><Save className="size-3.5" /> Save</button>
          </span>
        </div>
        {degraded && (
          <p role="alert" className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3 py-2 text-xs leading-5 text-amber-100">
            Running in degraded mode: schema out of date (missing column: {degraded}). Some ticket fields are unavailable — run SQL §21 in Supabase, then reload.
          </p>
        )}
        {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs text-cyan-100">{notice}</p>}
      </section>

      {canManage && selected.size > 0 && (
        <section className={`${panel} flex flex-wrap items-center gap-2 p-4`} aria-label="Bulk actions">
          <span className="text-xs font-semibold text-white">{selected.size} selected</span>
          {canAssign && (
            <>
              <select value={bulkAssign} onChange={(event) => setBulkAssign(event.target.value)} className={`${input} !h-10 w-44`} aria-label="Assign selected to">
                <option value="">Assign to…</option>
                {assignable.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
              <button type="button" disabled={busy} onClick={() => runBulk('assign')} className={`${secondaryButton} !min-h-10`}><UserCheck className="size-4" /> Assign</button>
            </>
          )}
          <select value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)} className={`${input} !h-10 w-40`} aria-label="Change status of selected">
            <option value="">Set status…</option>
            {TICKET_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
          <button type="button" disabled={busy} onClick={() => runBulk('status')} className={`${secondaryButton} !min-h-10`}><Check className="size-4" /> Update</button>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto min-h-10 rounded-xl px-3 text-xs font-semibold text-slate-400 hover:text-white">Clear</button>
        </section>
      )}

      {canManage && rows.some((r) => r.status === 'In review') && (
        <section className={`${panel} p-4`} aria-label="Review queue">
          <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Review queue — submitted work, oldest first</h3>
          <ul className="mt-2 divide-y divide-white/[.06]">
            {rows.filter((r) => r.status === 'In review')
              .sort((a, b) => new Date(a.submittedAt || a.createdAt || 0).getTime() - new Date(b.submittedAt || b.createdAt || 0).getTime())
              .map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <button type="button" onClick={() => setOpenId(row.id)} className="min-h-11 rounded-lg px-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#34B8E5]">
                    <span className="font-mono text-xs font-bold text-cyan-200">{row.ticketId}</span>
                    <span className="ml-2 text-xs text-slate-300">{row.title || row.serviceType}</span>
                  </button>
                  <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold capitalize text-slate-300">{row.category}</span>
                  <span className={`text-[11px] ${row.dueAt && new Date(row.dueAt).getTime() < Date.now() ? 'font-semibold text-rose-300' : 'text-slate-500'}`}>
                    Deadline {row.deadlineRelative || (row.dueAt ? relativeHours((new Date(row.dueAt).getTime() - Date.now()) / 3_600_000) : 'not set')}
                  </span>
                  <span className="text-[11px] text-slate-500">Waiting {row.submittedAt ? relativeHours((Date.now() - new Date(row.submittedAt).getTime()) / 3_600_000) : '—'}</span>
                </li>
              ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ticket view">
        {(['table', 'board', 'calendar'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={viewMode === mode}
            onClick={() => setViewMode(mode)}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold capitalize transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#34B8E5] ${viewMode === mode ? 'bg-[var(--c3)] text-[var(--ink)]' : 'border border-white/15 bg-white/[0.04] text-slate-200 hover:border-cyan-300/40 hover:text-cyan-200'}`}
          >
            {mode === 'table' ? 'Table' : mode === 'board' ? 'Board' : 'Calendar'}
          </button>
        ))}
        <span className="text-[11px] leading-4 text-slate-500">Board and calendar use the filters above.</span>
      </div>

      {viewMode === 'board' ? (
        <TicketsBoard tickets={boardRows} loading={boardLoading} error={boardError} onRetry={loadBoard} onOpen={setOpenId} onMove={moveTicket} movingId={movingId} revisionRoundsIncluded={includedRounds} />
      ) : viewMode === 'calendar' ? (
        <TicketsCalendar tickets={boardRows} loading={boardLoading} error={boardError} onRetry={loadBoard} onOpen={setOpenId} />
      ) : loading ? (
        <LoadingState label="Loading tickets…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <EmptyState title="No tickets match this view" hint="Try clearing a filter or search for a ticket ID." icon={<FileText className="size-5" />} />
      ) : (
        <section className={`${panel} overflow-hidden`}>
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <caption className="sr-only">Tickets with status, specialist, deadline, and value</caption>
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500">
                  <th scope="col" className="w-10 px-3 py-3">{canManage ? <input type="checkbox" aria-label="Select all visible tickets" checked={rows.every((row) => selected.has(row.id))} onChange={(event) => setSelected(event.target.checked ? new Set(rows.map((row) => row.id)) : new Set())} className="size-4 accent-cyan-400" /> : null}</th>
                  <th scope="col" className="px-3 py-3">Ticket</th>
                  <th scope="col" className="px-3 py-3">Lane</th>
                  <th scope="col" className="px-3 py-3">Status</th>
                  <th scope="col" className="px-3 py-3">Specialist</th>
                  <th scope="col" className="px-3 py-3">Deadline</th>
                  <th scope="col" className="px-3 py-3 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-white/[.06] transition hover:bg-white/[.035]">
                    <td className="px-3 py-3 align-top">
                      {canManage && <input type="checkbox" aria-label={`Select ${row.ticketId}`} checked={selected.has(row.id)} onChange={() => toggle(row.id)} className="size-4 accent-cyan-400" />}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <button type="button" onClick={() => setOpenId(row.id)} className="text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34B8E5]">
                        <span className="block font-mono text-[11px] font-bold text-cyan-200">{row.ticketId}</span>
                        <span className="mt-0.5 block max-w-[30ch] truncate font-semibold text-white">{row.title || row.serviceType}</span>
                        {(row.integrityFlag || hasExtraRevisions(row.revisionCount, includedRounds, row.status)) && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {row.integrityFlag && <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200"><AlertTriangle className="size-3" /> Review needed</span>}
                            {hasExtraRevisions(row.revisionCount, includedRounds, row.status) && <span className="inline-flex rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">Extra revision rounds</span>}
                          </span>
                        )}
                        <span className="mt-0.5 block text-[11px] text-slate-500">{row.clientContact || 'No contact'} · {formatDate(row.createdAt)}</span>
                      </button>
                    </td>
                    <td className="px-3 py-3 align-top capitalize text-slate-300">{row.category}</td>
                    <td className="px-3 py-3 align-top"><StatusPill status={row.status} /></td>
                    <td className="px-3 py-3 align-top text-slate-300">{row.assigneeName || <span className="text-slate-500">Unassigned</span>}</td>
                    <td className="px-3 py-3 align-top">
                      <span className={`inline-flex items-center gap-1 text-xs ${row.dueAt && new Date(row.dueAt).getTime() < Date.now() && !row.paidAt ? 'text-rose-300' : 'text-slate-300'}`}>
                        <CalendarClock className="size-3.5" /> {row.deadlineRelative || (row.dueAt ? relativeHours((new Date(row.dueAt).getTime() - Date.now()) / 3_600_000) : 'Not set')}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top text-right">
                      <span className="block font-semibold text-white">{formatGhs(row.priceGhs)}</span>
                      <span className={`mt-0.5 block text-[10px] font-bold uppercase tracking-[.1em] ${row.paidAt ? 'text-emerald-300' : 'text-amber-200'}`}>{row.paidAt ? 'Paid' : 'Unpaid'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-slate-400">
            <span>Showing {page * 100 + 1}–{page * 100 + rows.length} of {total}</span>
            <span className="flex gap-2">
              <button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} className={`${secondaryButton} !min-h-9 !px-3 !text-xs`}><ChevronLeft className="size-3.5" /> Previous</button>
              <button type="button" disabled={page * 100 + rows.length >= total} onClick={() => setPage((value) => value + 1)} className={`${secondaryButton} !min-h-9 !px-3 !text-xs`}>Next <ChevronRight className="size-3.5" /></button>
            </span>
          </div>
        </section>
      )}

      {openId !== null && (
        <TicketDrawer
          id={openId}
          userId={userId ?? null}
          capabilities={capabilities}
          assignable={assignable}
          onClose={() => setOpenId(null)}
          onChanged={() => { load(); }}
        />
      )}

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export selected tickets"
        description={`This downloads one CSV file containing ${selected.size} ticket record(s): ticket ID, lane, service, status, specialist, price, payment method, paid date, deadline, and created date. It contains no passwords, tokens, or API keys.`}
        footer={<>
          <button type="button" onClick={() => setExportOpen(false)} className={secondaryButton}>Cancel</button>
          <button type="button" onClick={exportSelection} disabled={exporting} className={primaryButton}><Download className="size-4" /> {exporting ? 'Preparing…' : 'Download CSV'}</button>
        </>}
      />
    </div>
  )
}

function TicketDrawer({
  id,
  userId,
  capabilities,
  assignable,
  onClose,
  onChanged,
}: {
  id: number
  userId: number | null
  capabilities: Capability[]
  assignable: Staff[]
  onClose: () => void
  onChanged: () => void
}) {
  const can = (capability: Capability) => capabilities.includes(capability)
  const canManage = can('manage_tickets')
  const canPay = can('record_payments')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [specialistFee, setSpecialistFee] = useState('')
  const [cannedPreset, setCannedPreset] = useState<string | null>(null)
  const [cannedPresetBody, setCannedPresetBody] = useState<string | null>(null)
  const [refundStatus, setRefundStatus] = useState('none')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [note, setNote] = useState('')
  const [payment, setPayment] = useState({ amount: '', method: 'Mobile Money', reference: '' })
  const fileRef = useRef<HTMLInputElement>(null)
  const noteKeyRef = useRef(newIdempotencyKey())
  const paymentKeyRef = useRef(newIdempotencyKey())
  useEffect(() => { noteKeyRef.current = newIdempotencyKey() }, [note])
  useEffect(() => { paymentKeyRef.current = newIdempotencyKey() }, [payment])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/tickets/${id}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load this ticket.')
      setDetail(data)
      setStatus(data.ticket?.status || '')
      setAssignedTo(data.ticket?.assignedTo ? String(data.ticket.assignedTo) : '')
      setSpecialistFee(data.ticket?.specialistFeeGhs ? String(Number(data.ticket.specialistFeeGhs)) : '')
      setRefundStatus(data.ticket?.refundStatus || 'none')
      setRefundAmount(data.ticket?.refundAmountGhs ? String(Number(data.ticket.refundAmountGhs)) : '')
      setRefundReason(data.ticket?.refundReason || '')
      setPayment((current) => ({ ...current, amount: data.ticket?.priceGhs || current.amount }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load this ticket.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const patch = async (body: Record<string, unknown>, success: string) => {
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch(`/api/admin/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not update this ticket.')
      setNotice(success)
      await load()
      onChanged()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not update this ticket.')
    } finally {
      setBusy(false)
    }
  }

  const addNote = async () => {
    if (!note.trim()) return
    setBusy(true)
    try {
      const response = await fetch(`/api/admin/tickets/${id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...idempotencyHeaders(noteKeyRef.current) },
        body: JSON.stringify({ body: note }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not add the note.')
      setNote('')
      setNotice('Internal note added.')
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not add the note.')
    } finally {
      setBusy(false)
    }
  }

  const recordPayment = async (paid: boolean) => {
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch(`/api/admin/tickets/${id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...idempotencyHeaders(paymentKeyRef.current) },
        body: JSON.stringify({ paid, amountGhs: payment.amount, method: payment.method, reference: payment.reference }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not record the payment.')
      if (paid) paymentKeyRef.current = newIdempotencyKey()
      setNotice(paid ? 'Payment recorded.' : 'Payment reversed.')
      await load()
      onChanged()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not record the payment.')
    } finally {
      setBusy(false)
    }
  }

  const upload = async (file: File) => {
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      const prepared = await prepareImageFile(file)
      const preparedFile = prepared instanceof File ? prepared : new File([prepared], file.name, { type: prepared.type || file.type, lastModified: file.lastModified })
      const form = new FormData()
      form.append('file', preparedFile)
      const response = await fetch(`/api/admin/tickets/${id}/attachments`, { method: 'POST', body: form })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not attach the file.')
      setNotice('Attachment uploaded.')
      if (fileRef.current) fileRef.current.value = ''
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not attach the file.')
    } finally {
      setBusy(false)
    }
  }

  const removeFile = async (uploadId: number) => {
    const response = await fetch(`/api/admin/tickets/${id}/attachments?uploadId=${uploadId}`, { method: 'DELETE' })
    if (response.ok) {
      setNotice('Attachment removed.')
      await load()
    }
  }

  const ticket = detail?.ticket
  const files = (ticket?.fileUrls || '').split(/\s+/).filter((value) => /^https?:\/\//.test(value))

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-[#02060D]/70 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <aside role="dialog" aria-modal="true" aria-label={ticket ? `Ticket ${ticket.ticketId}` : 'Ticket details'} className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-white/10 bg-[#080E19] shadow-2xl shadow-black/60">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-white/10 bg-[#080E19]/95 px-5 py-4 backdrop-blur-xl">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold text-cyan-200">{ticket?.ticketId || 'Ticket'}</p>
            <h2 className="mt-1 truncate text-lg font-bold text-white">{ticket?.title || ticket?.serviceType || 'Loading…'}</h2>
            {ticket && <div className="mt-2 flex flex-wrap items-center gap-2"><StatusPill status={ticket.status} /><span className="text-xs text-slate-400">{formatGhs(ticket.priceGhs)} · {ticket.paidAt ? 'Paid' : 'Unpaid'}</span></div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close ticket" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"><X className="size-5" /></button>
        </header>

        <div className="flex-1 space-y-5 px-5 py-5">
          {notice && <p role="status" className="rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs text-cyan-100">{notice}</p>}
          {loading ? <LoadingState label="Loading ticket…" /> : error ? <ErrorState message={error} onRetry={load} /> : ticket ? (
            <>
              {detail?.degraded && (
                <p role="alert" className="rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3 py-2 text-xs leading-5 text-amber-100">
                  Running in degraded mode: schema out of date (missing column: {detail.degraded}). Some fields are unavailable — run SQL §21 in Supabase.
                </p>
              )}
              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Brief</h3>
                <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                  <div><dt className="text-slate-500">Client contact</dt><dd className="mt-0.5 font-semibold text-white">{ticket.clientContact || 'Not provided'}</dd></div>
                  <div><dt className="text-slate-500">Service</dt><dd className="mt-0.5 text-slate-200">{ticket.serviceType}</dd></div>
                  <div><dt className="text-slate-500">Scope</dt><dd className="mt-0.5 text-slate-200">{ticket.scope || 'Not set'}</dd></div>
                  <div><dt className="text-slate-500">Deadline</dt><dd className="mt-0.5 text-slate-200">{ticket.urgency || 'Standard'}</dd></div>
                  <div><dt className="text-slate-500">Due</dt><dd className="mt-0.5 text-slate-200">{ticket.deadlineLabel ? `${ticket.deadlineLabel}${ticket.deadlineRelative ? ` · ${ticket.deadlineRelative}` : ''}` : formatDate(ticket.dueAt)}</dd></div>
                  <div><dt className="text-slate-500">Created</dt><dd className="mt-0.5 text-slate-200">{formatDate(ticket.createdAt)}</dd></div>
                  <div><dt className="text-slate-500">Source</dt><dd className="mt-0.5 text-slate-200">{ticket.source || 'Direct'}{ticket.campaign ? ` · ${ticket.campaign}` : ''}</dd></div>
                  <div><dt className="text-slate-500">Consent</dt><dd className="mt-0.5 text-slate-200">{ticket.consentAt ? `${formatDate(ticket.consentAt)} · v${ticket.consentVersion || '—'}` : 'Not recorded'}</dd></div>
                  <div>
                    <dt className="text-slate-500">Revision rounds</dt>
                    <dd className="mt-0.5 text-slate-200">
                      {ticket.revisionCount ?? 0} ({detail?.revisionRoundsIncluded ?? 2} included free)
                      {hasExtraRevisions(ticket.revisionCount, detail?.revisionRoundsIncluded ?? 2, ticket.status) && (
                        <span className="ml-2 inline-flex rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">Extra rounds requested</span>
                      )}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 border-t border-white/10 pt-3">
                  <p className="text-slate-500">Full brief</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-6 text-slate-200">{ticket.briefDetails || 'No brief text supplied.'}</p>
                </div>
                {files.length > 0 && (
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <p className="text-slate-500">Client files</p>
                    <ul className="mt-1 space-y-1">
                      {files.map((url) => <li key={url}><a href={url} target="_blank" rel="noreferrer" className="break-all text-xs text-cyan-300 hover:underline">{url.split('/').pop()}</a></li>)}
                    </ul>
                  </div>
                )}
              </section>

              <BriefHelperPanel ticketId={id} />

              <section className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className={label}>Status</span>
                  <select value={status} onChange={(event) => setStatus(event.target.value)} className={`${input} mt-1`}>
                    {TICKET_STATUSES.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                  <button type="button" disabled={busy || status === ticket.status} onClick={() => patch({ status }, 'Status updated.')} className={`${secondaryButton} mt-2 w-full`}><Check className="size-4" /> Save status</button>
                </label>
                {can('assign_tickets') && (
                  <label>
                    <span className={label}>Specialist</span>
                    <select value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)} className={`${input} mt-1`}>
                      <option value="">Unassigned</option>
                      {assignable.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                    </select>
                    <button type="button" disabled={busy} onClick={() => patch({ assignedTo: assignedTo ? Number(assignedTo) : null }, 'Assignment updated.')} className={`${secondaryButton} mt-2 w-full`}><UserCheck className="size-4" /> Save assignment</button>
                  </label>
                )}
              </section>

              {ticket.selfReferralFlag && (
                <section className="rounded-2xl border border-rose-300/30 bg-rose-300/[0.06] p-4" aria-label="Self-referral review">
                  <h3 className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-rose-200">
                    <AlertTriangle className="size-4" /> Suspected self-referral
                    <span className="rounded-full border border-rose-300/40 bg-rose-300/15 px-2 py-0.5 text-[10px] font-bold text-rose-100">Payout paused</span>
                  </h3>
                  <p className="mt-2 text-sm text-slate-200">{ticket.selfReferralReason || 'Referrer and client/worker details appear to be linked.'}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-400">This ticket is excluded from the payout batch until an admin clears it. The work itself is unaffected.</p>
                  {canManage && (
                    <button type="button" disabled={busy} onClick={() => patch({ selfReferralClear: true }, 'Self-referral flag cleared.')} className={`${secondaryButton} mt-3`}>
                      <Check className="size-4" /> Clear flag (legitimate — pay out)
                    </button>
                  )}
                </section>
              )}

              {(ticket.integrityFlag || ticket.integrityReviewedAt) && (
                <section className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-4" aria-label="Integrity review">
                  <h3 className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-amber-200">
                    <AlertTriangle className="size-4" /> Integrity review
                    {ticket.integrityFlag ? (
                      <span className="rounded-full border border-amber-300/40 bg-amber-300/15 px-2 py-0.5 text-[10px] font-bold text-amber-100">Review needed</span>
                    ) : (
                      <span className="rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-bold text-slate-300">Reviewed</span>
                    )}
                  </h3>
                  {ticket.integrityReason && <p className="mt-2 text-sm font-medium text-slate-100">{ticket.integrityReason}</p>}
                  <p className="mt-1 text-xs leading-5 text-slate-300">
                    This brief appears to ask for complete finished work. Gemini Nexus offers guidance, structuring, debugging and formatting — not finished work to submit as one's own. An admin decides; nothing is auto-rejected.
                  </p>
                  {ticket.integrityReviewedAt && (
                    <p className="mt-1 text-xs text-slate-400">Reviewed {formatDate(ticket.integrityReviewedAt)} — flag {ticket.integrityFlag ? 'confirmed' : 'cleared'}.</p>
                  )}
                  {canManage && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => setCannedPreset(GUIDANCE_TEMPLATE_TITLE)} className={secondaryButton}>Use guidance reply</button>
                      {ticket.integrityFlag && (
                        <>
                          <button type="button" disabled={busy} onClick={() => patch({ integrityDecision: 'confirm' }, 'Integrity flag confirmed.')} className={secondaryButton}>Confirm flag</button>
                          <button type="button" disabled={busy} onClick={() => patch({ integrityDecision: 'clear' }, 'Integrity flag cleared.')} className={dangerButton}>Clear flag</button>
                        </>
                      )}
                    </div>
                  )}
                </section>
              )}

              {canManage && (
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Specialist payout</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-500">What the assigned specialist earns on this ticket. Net margin = price − payout − commissions.</p>
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="min-w-[180px] flex-1">
                      <span className={label}>Payout (GHS)</span>
                      <input type="number" min="0" step="0.01" value={specialistFee} onChange={(event) => setSpecialistFee(event.target.value)} placeholder="0.00" className={`${input} mt-1`} />
                    </label>
                    <button type="button" disabled={busy} onClick={() => patch({ specialistFeeGhs: specialistFee.trim() === '' ? 0 : Number(specialistFee) }, 'Specialist payout saved.')} className={secondaryButton}><Check className="size-4" /> Save payout</button>
                  </div>
                  {ticket.priceGhs && (
                    <p className="mt-2 text-xs text-slate-400">
                      Net margin on this ticket:{' '}
                      <span className="font-semibold text-slate-200">
                        {formatGhs(Math.max(0, Number(ticket.priceGhs || 0) - Number(specialistFee || ticket.specialistFeeGhs || 0) - Number(ticket.commissionGhs || 0) - Number(ticket.referralCommissionGhs || 0)))}
                      </span>
                    </p>
                  )}
                </section>
              )}

              {canManage && (
                <QuoteBuilder
                  ticket={ticket}
                  busy={busy}
                  onSave={(quote, markSent) => patch({ quote, markSent }, markSent ? 'Quote saved and marked sent.' : 'Quote saved.')}
                />
              )}

              {canPay && (
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Payments</h3>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <label><span className={label}>Amount (GHS)</span><input type="number" min="0" step="0.01" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} className={`${input} mt-1`} /></label>
                    <label><span className={label}>Method</span><select value={payment.method} onChange={(event) => setPayment({ ...payment, method: event.target.value })} className={`${input} mt-1`}>{PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}</select></label>
                    <label><span className={label}>Reference</span><input value={payment.reference} onChange={(event) => setPayment({ ...payment, reference: event.target.value })} placeholder="MoMo / receipt" className={`${input} mt-1`} /></label>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => recordPayment(true)} className={primaryButton}><Check className="size-4" /> {busy ? 'Recording…' : 'Record paid'}</button>
                    <button type="button" disabled={busy || !ticket.paidAt} onClick={() => recordPayment(false)} className={dangerButton}><Trash2 className="size-4" /> Mark unpaid</button>
                    {ticket.paidAt && ticket.refundStatus !== 'refunded' && (
                      <a href={`/api/admin/tickets/${id}/receipt`} download className={secondaryButton}><Download className="size-4" /> Download receipt</a>
                    )}
                  </div>
                  <ul className="mt-3 divide-y divide-white/10 border-t border-white/10 text-xs">
                    {(detail?.payments || []).length === 0 && <li className="py-3 text-slate-500">No payments recorded.</li>}
                    {(detail?.payments || []).map((row) => (
                      <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span className="text-slate-200">{formatGhs(row.amountGhs)} · {row.method}{row.reference ? ` · ${row.reference}` : ''}</span>
                        <span className="text-slate-500">{formatDate(row.paidAt || row.createdAt)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 border-t border-white/10 pt-3">
                    <h4 className="text-xs font-bold text-white">Refunds &amp; disputes</h4>
                    {ticket.refundStatus && ticket.refundStatus !== 'none' && (
                      <p className="mt-2 inline-block rounded-full border border-rose-300/30 bg-rose-300/10 px-3 py-1 text-[11px] font-bold text-rose-200">
                        {ticket.refundStatus === 'refunded' ? 'Refunded' : 'Disputed'} · {formatGhs(ticket.refundAmountGhs)}{ticket.refundReason ? ` — ${ticket.refundReason}` : ''}
                      </p>
                    )}
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <label>
                        <span className={label}>Status</span>
                        <select value={refundStatus} onChange={(e) => setRefundStatus(e.target.value)} className={`${input} mt-1`}>
                          <option value="none">None</option>
                          <option value="refunded">Refunded</option>
                          <option value="disputed">Disputed</option>
                        </select>
                      </label>
                      <label><span className={label}>Amount (GHS)</span><input type="number" min="0" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder={ticket.priceGhs || '0.00'} className={`${input} mt-1`} /></label>
                      <label><span className={label}>Reason</span><input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="e.g. Client withdrew" className={`${input} mt-1`} /></label>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => patch({ refund: { status: refundStatus, amountGhs: refundAmount.trim() === '' ? 0 : Number(refundAmount), reason: refundReason } }, 'Refund status saved.')}
                      className={`${secondaryButton} mt-3`}
                    >
                      {busy ? 'Saving…' : 'Save refund status'}
                    </button>
                    <p className="mt-2 text-[11px] leading-4 text-slate-500">Refunded and disputed amounts are excluded from revenue totals.</p>
                  </div>
                </section>
              )}

              {canManage && (
                <TriagePanel
                  ticketId={id}
                  assignable={detail?.assignable || []}
                  onUseDraft={(title, body) => {
                    setCannedPreset(title)
                    setCannedPresetBody(body)
                    window.setTimeout(() => document.getElementById('canned-replies')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
                  }}
                  onChanged={() => load()}
                />
              )}

              {canManage && (
                <CannedRepliesSection ticket={ticket} clientCode={detail?.clientCode} presetTitle={cannedPreset} presetBody={cannedPresetBody} />
              )}

              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Attachments</h3>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input ref={fileRef} type="file" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file) }} aria-label="Attach a file to this ticket" className="block w-full text-xs text-slate-400 file:mr-3 file:min-h-10 file:rounded-xl file:border-0 file:bg-white/10 file:px-3 file:text-xs file:font-semibold file:text-white" />
                </div>
                <ul className="mt-3 divide-y divide-white/10 border-t border-white/10 text-xs">
                  {(detail?.files || []).length === 0 && <li className="py-3 text-slate-500">No attachments yet.</li>}
                  {(detail?.files || []).map((file) => (
                    <li key={file.id} className="flex items-center justify-between gap-2 py-2">
                      <a href={file.fileUrl} target="_blank" rel="noreferrer" className="min-w-0 truncate text-cyan-300 hover:underline">{file.fileName}</a>
                      <span className="flex items-center gap-2 text-slate-500">
                        <span>{file.fileSize ? `${Math.round(file.fileSize / 1024)} KB` : ''}</span>
                        {canManage && <button type="button" disabled={busy} onClick={() => removeFile(file.id)} aria-label={`Remove ${file.fileName}`} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"><Trash2 className="size-3.5" /></button>}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <DeliverablesPanel
                ticketId={id}
                ticketRef={ticket.ticketId}
                status={ticket.status}
                assignedTo={ticket.assignedTo}
                submittedBy={ticket.submittedBy ?? null}
                reviewNote={ticket.reviewNote ?? null}
                reviewRound={ticket.reviewRound ?? 1}
                qaChecklist={ticket.qaChecklist}
                qaSignedOffAt={ticket.qaSignedOffAt ?? null}
                handoffNote={ticket.handoffNote ?? null}
                currentUserId={userId}
                canManage={canManage}
                onChanged={() => { void load(); onChanged() }}
              />

              {can('view_clients') && (
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Internal notes</h3>
                  <div className="mt-3 flex gap-2">
                    <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a note only staff can see" className={input} aria-label="Internal note" />
                    <button type="button" disabled={busy || !note.trim()} onClick={addNote} className={`${secondaryButton} shrink-0`}><Send className="size-4" /> Add</button>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {(detail?.notes || []).length === 0 && <li className="text-xs text-slate-500">No internal notes.</li>}
                    {(detail?.notes || []).map((row) => (
                      <li key={row.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                        <p className="whitespace-pre-wrap text-slate-200">{row.body}</p>
                        <p className="mt-1 text-[10px] text-slate-500">{row.authorName || 'Staff'} · {formatDate(row.createdAt)}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Change timeline</h3>
                <ol className="mt-3 space-y-2 border-l border-white/10 pl-4">
                  {(detail?.events || []).length === 0 && <li className="text-xs text-slate-500">No changes recorded.</li>}
                  {(detail?.events || []).map((event) => (
                    <li key={event.id} className="relative text-xs">
                      <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-cyan-300" aria-hidden="true" />
                      <p className="font-semibold capitalize text-slate-200">{event.type.replace(/_/g, ' ')} {event.toValue ? <span className="font-normal text-slate-400">→ {event.toValue}</span> : null}</p>
                      {event.detail && <p className="mt-0.5 text-slate-400">{event.detail}</p>}
                      <p className="mt-0.5 text-[10px] text-slate-500">{event.actorName || 'Staff'} · {formatDate(event.createdAt)}</p>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  )
}

function QuoteBuilder({ ticket, busy, onSave }: { ticket: TicketRow; busy: boolean; onSave: (quote: Record<string, unknown>, markSent: boolean) => void }) {
  const [config, setConfig] = useState<{ categories: { id: string; title: string; unit: string }[]; deadlines: { value: string; multiplier: number }[]; levels: Record<string, number> } | null>(null)
  const [form, setForm] = useState({
    lane: ticket.quoteLane || ticket.serviceType,
    hours: ticket.quoteHours || '',
    pages: ticket.quotePages || (ticket.quoteHours ? '' : ticket.scope?.split(' ')[0] || ''),
    deadline: ticket.quoteDeadline || ticket.urgency || 'Standard',
    academicLevel: 'Undergraduate',
    citationAudit: false,
  })
  const [result, setResult] = useState<{ low: number; high: number; total: number; unit: string; volume: number; message: string } | null>(null)
  const [error, setError] = useState('')
  const [copying, setCopying] = useState(false)

  useEffect(() => {
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({
        lane: form.lane,
        deadline: form.deadline,
        academicLevel: form.academicLevel,
        hours: String(form.hours || ''),
        pages: String(form.pages || ''),
        citationAudit: form.citationAudit ? '1' : '0',
        ticketId: ticket.ticketId,
      })
      try {
        const response = await fetch(`/api/admin/quote?${params.toString()}`)
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'Could not calculate the quote.')
        setConfig(data.config)
        setResult({ ...data.result, message: data.message })
        setError('')
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not calculate the quote.')
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [form, ticket.ticketId])

  const unit = config?.categories.find((category) => category.title === form.lane)?.unit || (form.hours ? 'hours' : 'pages')

  const copy = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.message)
      setCopying(true)
      setTimeout(() => setCopying(false), 1500)
    } catch {
      setError('Copy failed. Select the message and copy it manually.')
    }
  }

  const contact = (ticket.clientContact || '').replace(/\D/g, '')
  const email = ticket.clientContact?.includes('@') ? `mailto:${ticket.clientContact}?body=${encodeURIComponent(result?.message || '')}` : ''

  return (
    <section className="rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.035] p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-[.14em] text-cyan-200">Quote builder</h3>
        {ticket.quoteSentAt && <span className="text-[10px] font-semibold text-emerald-300">Sent {formatDate(ticket.quoteSentAt)}</span>}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className={label}>Lane</span>
          <select value={form.lane} onChange={(event) => setForm({ ...form, lane: event.target.value })} className={`${input} mt-1`}>
            {(config?.categories || []).map((category) => <option key={category.id} value={category.title}>{category.title} ({category.unit})</option>)}
            {!config && <option value={form.lane}>{form.lane}</option>}
          </select>
        </label>
        <label>
          <span className={label}>{unit === 'hours' ? 'Hours' : 'Pages / units'}</span>
          <input type="number" min="1" max="200" value={unit === 'hours' ? form.hours : form.pages} onChange={(event) => setForm({ ...form, [unit === 'hours' ? 'hours' : 'pages']: event.target.value })} className={`${input} mt-1`} />
        </label>
        <label>
          <span className={label}>Deadline</span>
          <select value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} className={`${input} mt-1`}>
            {(config?.deadlines || [{ value: 'Standard', multiplier: 1 }]).map((deadline) => <option key={deadline.value} value={deadline.value}>{deadline.value} (×{deadline.multiplier})</option>)}
          </select>
        </label>
        <label>
          <span className={label}>Academic level</span>
          <select value={form.academicLevel} onChange={(event) => setForm({ ...form, academicLevel: event.target.value })} className={`${input} mt-1`}>
            {Object.keys(config?.levels || { Diploma: 0.9, Undergraduate: 1, Masters: 1.2, Doctoral: 1.4 }).map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 self-end text-xs text-slate-300">
          <input type="checkbox" checked={form.citationAudit} onChange={(event) => setForm({ ...form, citationAudit: event.target.checked })} className="size-4 accent-cyan-400" /> Citation audit
        </label>
      </div>

      {error ? <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p> : result ? (
        <div className="mt-3 rounded-xl border border-white/10 bg-[#0C475A] p-3">
          <p className="text-[10px] uppercase tracking-[.14em] text-slate-500">Estimator range (same formula as the public page)</p>
          <p className="mt-1 text-lg font-bold text-white">{formatGhs(result.low)} – {formatGhs(result.high)}</p>
          <p className="mt-1 text-xs text-slate-400">Agreed total stored on the ticket: <strong className="text-cyan-200">{formatGhs(result.total)}</strong> for {result.volume} {result.unit}.</p>
        </div>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-400"><Loader2 className="size-3.5 animate-spin" /> Calculating…</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || !result} onClick={() => result && onSave({ ...form, hours: form.hours || null, pages: form.pages || null, citationAudit: form.citationAudit }, false)} className={secondaryButton}><Save className="size-4" /> Save quote</button>
        <button type="button" disabled={busy || !result} onClick={() => result && onSave({ ...form, hours: form.hours || null, pages: form.pages || null, citationAudit: form.citationAudit }, true)} className={primaryButton}><Send className="size-4" /> Save and mark sent</button>
        <button type="button" disabled={!result} onClick={copy} className={secondaryButton}><Copy className="size-4" /> {copying ? 'Copied' : 'Copy message'}</button>
        {email && <a href={email} className={secondaryButton}><Send className="size-4" /> Email</a>}
      </div>
      {result && <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-[#0C475A] p-3 text-[11px] leading-5 text-slate-300">{result.message}</pre>}
    </section>
  )
}
