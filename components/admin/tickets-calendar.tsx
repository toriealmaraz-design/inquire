'use client'

import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, panel, secondaryButton } from '@/components/admin/ui'
import type { BoardTicket } from './tickets-board'

const DAY = 86_400_000
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const addDays = (d: Date, n: number) => new Date(startOfDay(d).getTime() + n * DAY)
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))

function chipClass(ticket: BoardTicket, now: Date) {
  const status = ticket.status || ''
  if (/cancel/i.test(status)) return 'border-white/10 bg-white/[0.04] text-slate-500 line-through'
  if (/paid/i.test(status)) return 'border-white/15 bg-slate-500/20 text-slate-300'
  if (/delivered/i.test(status)) return 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200'
  const due = ticket.dueAt ? new Date(ticket.dueAt).getTime() : NaN
  if (Number.isFinite(due) && due < now.getTime()) return 'border-transparent bg-[var(--c3)] font-bold text-[var(--ink)]'
  if (Number.isFinite(due) && due - now.getTime() <= 48 * 3_600_000) return 'border-cyan-300/50 bg-cyan-300/15 text-cyan-100'
  if (/pending quote|quoted/i.test(status)) return 'border-amber-300/30 bg-amber-300/10 text-amber-200'
  return 'border-violet-300/25 bg-violet-300/10 text-violet-200'
}

export function TicketsCalendar({ tickets, loading, error, onRetry, onOpen }: {
  tickets: BoardTicket[]
  loading: boolean
  error: string
  onRetry: () => void
  onOpen: (id: number) => void
}) {
  const [mode, setMode] = useState<'week' | 'month'>('month')
  const [anchor, setAnchor] = useState(() => mondayOf(new Date()))

  const now = useMemo(() => new Date(), [])
  const byDay = useMemo(() => {
    const map = new Map<string, BoardTicket[]>()
    for (const ticket of tickets) {
      if (!ticket.dueAt) continue
      const key = dayKey(new Date(ticket.dueAt))
      map.set(key, [...(map.get(key) || []), ticket])
    }
    return map
  }, [tickets])
  const noDeadline = useMemo(() => tickets.filter((t) => !t.dueAt), [tickets])

  const days = useMemo(() => {
    if (mode === 'week') return Array.from({ length: 7 }, (_, i) => addDays(anchor, i))
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    const start = mondayOf(first)
    return Array.from({ length: 42 }, (_, i) => addDays(start, i))
  }, [anchor, mode])

  const title = mode === 'week'
    ? `${days[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : anchor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

  const step = (n: number) => setAnchor((current) => addDays(current, n * (mode === 'week' ? 7 : 30)))

  if (loading) return <LoadingState label="Loading calendar…" />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (tickets.length === 0) {
    return <EmptyState title="No tickets to show" hint="Tickets with deadlines will appear here by day." icon={<CalendarDays className="size-5" />} />
  }

  return (
    <section className={`${panel} p-4`} aria-label="Ticket calendar by deadline">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-bold text-white">{title}</h3>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-white/10 p-1" role="group" aria-label="Calendar view">
            {(['week', 'month'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => setMode(option)}
                className={`min-h-11 rounded-lg px-4 text-xs font-semibold capitalize ${mode === option ? 'bg-[var(--c3)] text-[var(--ink)]' : 'text-slate-300 hover:bg-white/5'}`}
              >
                {option}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => step(-1)} aria-label="Previous period" className="flex size-11 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white"><ChevronLeft className="size-4" /></button>
          <button type="button" onClick={() => setAnchor(mondayOf(new Date()))} className={`${secondaryButton} !min-h-11`}>Today</button>
          <button type="button" onClick={() => step(1)} aria-label="Next period" className="flex size-11 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400" aria-hidden="true">
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-[var(--c3)]" />Overdue</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm border border-cyan-300/50 bg-cyan-300/15" />Due within 48 hours</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-amber-300/40" />Awaiting quote</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-violet-300/40" />In progress</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-emerald-300/40" />Delivered</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-slate-500/40" />Paid</span>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1.5 max-sm:grid-cols-1" aria-label="Days">
        {mode === 'month' && WEEKDAYS.map((day) => (
          <div key={day} className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 max-sm:hidden">{day}</div>
        ))}
        {days.map((day) => {
          const dayTickets = byDay.get(dayKey(day)) || []
          const today = dayKey(day) === dayKey(now)
          const outside = mode === 'month' && day.getMonth() !== anchor.getMonth()
          const shown = mode === 'week' ? dayTickets : dayTickets.slice(0, 3)
          return (
            <div
              key={dayKey(day)}
              className={`min-h-[92px] rounded-xl border p-1.5 ${today ? 'border-cyan-300/40 bg-cyan-300/[0.04]' : 'border-white/10 bg-white/[0.03]'} ${outside ? 'opacity-40' : ''}`}
            >
              <p className={`text-[11px] font-bold ${today ? 'text-cyan-200' : 'text-slate-400'}`}>
                <span className="max-sm:hidden">{day.toLocaleDateString('en-GB', { weekday: 'short' })} </span>{day.getDate()}
              </p>
              <div className="mt-1 flex flex-col gap-1">
                {shown.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => onOpen(ticket.id)}
                    className={`w-full truncate rounded-md border px-1.5 py-1 text-left text-[11px] ${mode === 'week' ? 'min-h-11' : 'min-h-8'} ${chipClass(ticket, now)}`}
                    title={`${ticket.ticketId} · ${ticket.serviceType || ticket.category}`}
                  >
                    <span className="sm:hidden">{day.toLocaleDateString('en-GB', { weekday: 'short' })} · </span>{ticket.ticketId}
                  </button>
                ))}
                {mode === 'month' && dayTickets.length > shown.length && (
                  <button
                    type="button"
                    onClick={() => { setAnchor(mondayOf(day)); setMode('week') }}
                    className="min-h-8 rounded-md px-1.5 text-left text-[11px] font-semibold text-cyan-200 hover:bg-white/5"
                  >
                    +{dayTickets.length - shown.length} more
                  </button>
                )}
                {dayTickets.length === 0 && <span className="px-1 text-[11px] text-slate-600">—</span>}
              </div>
            </div>
          )
        })}
      </div>

      {noDeadline.length > 0 && (
        <div className="mt-4 border-t border-white/10 pt-3">
          <h4 className="text-sm font-bold text-white">No deadline ({noDeadline.length})</h4>
          <div className="mt-2 flex flex-wrap gap-2">
            {noDeadline.slice(0, 20).map((ticket) => (
              <button key={ticket.id} type="button" onClick={() => onOpen(ticket.id)} className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-xs ${chipClass(ticket, now)}`}>
                {ticket.ticketId} · {ticket.serviceType || ticket.category}
              </button>
            ))}
            {noDeadline.length > 20 && <span className="inline-flex items-center text-xs text-slate-400">+{noDeadline.length - 20} more</span>}
          </div>
        </div>
      )}
    </section>
  )
}
