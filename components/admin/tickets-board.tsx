'use client'

import { useMemo, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { BOARD_COLUMNS, boardColumnFor, hasExtraRevisions, statusForBoardColumn, type BoardColumnId } from '@/lib/ticket-status'
import { EmptyState, ErrorState, LoadingState, panel } from '@/components/admin/ui'

export type BoardTicket = {
  id: number
  ticketId: string
  category: string
  serviceType?: string | null
  status: string | null
  dueAt?: string | null
  assigneeName?: string | null
  integrityFlag?: boolean | null
  revisionCount?: number | null
}

function dueLabel(iso: string | null | undefined) {
  if (!iso) return 'No deadline'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'No deadline'
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function TicketsBoard({ tickets, loading, error, onRetry, onOpen, onMove, movingId, revisionRoundsIncluded = 2 }: {
  tickets: BoardTicket[]
  loading: boolean
  error: string
  onRetry: () => void
  onOpen: (id: number) => void
  onMove: (id: number, status: string) => void
  movingId: number | null
  revisionRoundsIncluded?: number
}) {
  const [dragId, setDragId] = useState<number | null>(null)
  const [hoverCol, setHoverCol] = useState<BoardColumnId | null>(null)
  const justDragged = useRef(false)

  const columns = useMemo(() => {
    const grouped = new Map<BoardColumnId, BoardTicket[]>()
    for (const col of BOARD_COLUMNS) grouped.set(col.id, [])
    for (const ticket of tickets) {
      const col = boardColumnFor(ticket)
      if (col) grouped.get(col)?.push(ticket)
    }
    return grouped
  }, [tickets])

  if (loading) return <LoadingState label="Loading board…" />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (tickets.length === 0) {
    return <EmptyState title="No tickets on the board" hint="Tickets matching the current filters will appear here by status and deadline." icon={<AlertTriangle className="size-5" />} />
  }

  return (
    <div>
      <div className="flex snap-x gap-4 overflow-x-auto pb-2" aria-label="Ticket board">
        {BOARD_COLUMNS.map((col) => {
          const colTickets = columns.get(col.id) || []
          const isHover = hoverCol === col.id
          return (
            <section
              key={col.id}
              aria-label={`${col.label} (${colTickets.length})`}
              onDragOver={(e) => { e.preventDefault(); setHoverCol(col.id) }}
              onDragLeave={() => setHoverCol((current) => (current === col.id ? null : current))}
              onDrop={(e) => {
                e.preventDefault()
                setHoverCol(null)
                const id = Number(e.dataTransfer.getData('text/plain') || dragId || 0)
                if (id) onMove(id, statusForBoardColumn(col.id))
              }}
              className={`flex w-[280px] shrink-0 snap-start flex-col rounded-3xl border bg-[#0A0F1C]/60 ${isHover ? 'border-cyan-300/50' : 'border-white/10'}`}
            >
              <header className="flex items-center justify-between px-4 pt-4">
                <h3 className="text-sm font-bold text-white">{col.label}</h3>
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-300">{colTickets.length}</span>
              </header>
              <div className="flex max-h-[65vh] flex-col gap-2 overflow-y-auto p-3">
                {colTickets.length === 0 && <p className="px-1 py-3 text-xs text-slate-500">No tickets</p>}
                {colTickets.map((ticket) => {
                  const extraRounds = hasExtraRevisions(ticket.revisionCount, revisionRoundsIncluded, ticket.status)
                  return (
                    <article
                      key={ticket.id}
                      draggable
                      onDragStart={(e) => { justDragged.current = true; setDragId(ticket.id); e.dataTransfer.setData('text/plain', String(ticket.id)); e.dataTransfer.effectAllowed = 'move' }}
                      onDragEnd={() => { setDragId(null); setHoverCol(null); window.setTimeout(() => { justDragged.current = false }, 50) }}
                      onClick={() => { if (!justDragged.current) onOpen(ticket.id) }}
                      className={`cursor-pointer rounded-2xl border border-white/10 bg-white/[0.04] p-3 transition hover:border-cyan-300/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00F0FF] ${dragId === ticket.id ? 'opacity-50' : ''}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`Open ticket ${ticket.ticketId}`}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(ticket.id) } }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-200">{ticket.ticketId}</span>
                        {ticket.integrityFlag && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            <AlertTriangle className="size-3" /> Review needed
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm font-medium leading-snug text-slate-100">{ticket.serviceType || ticket.category}</p>
                      <p className={`mt-1 text-xs ${col.id === 'overdue' ? 'font-semibold text-rose-300' : col.id === 'duesoon' ? 'font-semibold text-amber-200' : 'text-slate-400'}`}>
                        {dueLabel(ticket.dueAt)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">{ticket.assigneeName || 'Unassigned'}</p>
                      {extraRounds && (
                        <p className="mt-1.5 inline-block rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">Extra revision rounds</p>
                      )}
                      <label className="mt-2 block" onClick={(e) => e.stopPropagation()}>
                        <span className="sr-only">Move {ticket.ticketId} to column</span>
                        <select
                          aria-label={`Move ${ticket.ticketId}`}
                          disabled={movingId === ticket.id}
                          value={col.id}
                          onChange={(e) => onMove(ticket.id, statusForBoardColumn(e.target.value as BoardColumnId))}
                          className="h-11 w-full rounded-lg border border-white/10 bg-[#0F2847] px-2 text-xs text-slate-200 outline-none focus:border-cyan-400/60 disabled:opacity-50"
                        >
                          {BOARD_COLUMNS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                        </select>
                      </label>
                    </article>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      <p className="mt-2 text-[11px] leading-4 text-slate-500">Drag a card to another column to change its status. “Due soon” and “Overdue” follow the deadline automatically (within 48 hours / past due).</p>
    </div>
  )
}
