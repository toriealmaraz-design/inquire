'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Circle, Loader2, PackageCheck, Search } from 'lucide-react'
import { PageShell } from '@/components/page-shell'

type Result =
  | { found: true; ticketId: string; serviceType: string; title: string; status: string; createdAt: string }
  | { found: false; ticketId: string }

const steps = ['Received', 'Quoted', 'In progress', 'Completed']

function stageOf(status: string) {
  const value = status.toLowerCase()
  if (value.includes('paid') || value.includes('complete') || value.includes('delivered')) return 3
  if (value.includes('progress') || value.includes('assigned') || value.includes('working')) return 2
  if (value.includes('quote') && !value.includes('pending')) return 1
  return 0
}

export default function TrackPage() {
  const [ticket, setTicket] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')

  const run = async (id: string) => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const response = await fetch(`/api/ticket?id=${encodeURIComponent(id)}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Enter a valid ticket number.')
      setResult(data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not check that ticket.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id')
    if (id) { setTicket(id.toUpperCase()); run(id) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stage = result?.found ? stageOf(result.status) : 0
  return (
    <PageShell title="Track a ticket" subtitle="Enter your ticket number to see its status.">
      <form onSubmit={(event) => { event.preventDefault(); if (!busy && ticket.trim()) run(ticket.trim()) }} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label htmlFor="ticket-number" className="flex flex-1 flex-col gap-2 text-base font-semibold text-white">Ticket number
          <input id="ticket-number" required value={ticket} onChange={(event) => setTicket(event.target.value.toUpperCase())} placeholder="e.g. AC-2610-001" className="min-h-12 min-w-0 rounded-xl border border-white/15 bg-black/20 px-4 text-base text-white outline-none placeholder:text-slate-400 focus:border-cyan-300/60" />
        </label>
        <button type="submit" disabled={busy || !ticket.trim()} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 text-base font-bold text-slate-950 disabled:opacity-50">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Track
        </button>
      </form>
      {error && <p role="alert" className="flex items-center gap-2 text-base text-rose-200"><AlertCircle className="size-4 shrink-0" />{error}</p>}
      {result && !result.found && <p role="status" className="rounded-xl border border-white/10 bg-white/[.04] p-4 text-base text-slate-200">Ticket {result.ticketId} wasn&apos;t found. Check the number and try again.</p>}
      {result?.found && (
        <section aria-label="Ticket status" className="rounded-xl border border-white/10 bg-white/[.04] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="font-mono text-base text-cyan-200">{result.ticketId}</p><h2 className="mt-1 text-xl font-bold text-white">{result.title}</h2><p className="mt-1 text-base text-slate-300">{result.serviceType}</p></div>
            <span className="rounded-full bg-cyan-300/10 px-3 py-2 text-base font-semibold text-cyan-100">{result.status}</span>
          </div>
          <ol className="mt-6 flex flex-col gap-3">
            {steps.map((label, index) => {
              const done = index < stage
              const current = index === stage
              return <li key={label} className="flex min-h-8 items-center gap-3 text-base">
                {done ? <CheckCircle2 className="size-5 text-cyan-200" /> : current ? <PackageCheck className="size-5 text-cyan-200" /> : <Circle className="size-5 text-slate-600" />}
                <span className={done || current ? 'text-white' : 'text-slate-400'}>{label}</span>
              </li>
            })}
          </ol>
          <p className="mt-5 border-t border-white/10 pt-4 text-base text-slate-300">Sent {new Date(result.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
        </section>
      )}
    </PageShell>
  )
}
