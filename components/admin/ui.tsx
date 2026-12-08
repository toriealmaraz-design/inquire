'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react'

export const panel = 'rounded-3xl border border-white/10 bg-white/[0.045] shadow-2xl shadow-black/20 backdrop-blur-xl'
export const input = 'h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00F0FF]'
export const label = 'block text-[11px] font-semibold text-slate-400'
export const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#00F0FF] px-4 text-sm font-bold text-[#060B14] transition hover:bg-[#F8FAFC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00F0FF] disabled:cursor-not-allowed disabled:opacity-50'
export const secondaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-semibold text-[#F8FAFC] transition hover:border-cyan-300/40 hover:text-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00F0FF] disabled:cursor-not-allowed disabled:opacity-50'
export const dangerButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:cursor-not-allowed disabled:opacity-50'

export function LoadingState({ label: text = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-10 text-sm text-slate-400">
      <Loader2 className="size-4 animate-spin" /> {text}
    </div>
  )
}

export function EmptyState({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-12 text-center">
      <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-white/5 text-slate-400">{icon ?? <CheckCircle2 className="size-5" />}</div>
      <p className="mt-3 text-sm font-semibold text-white">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-400">{hint}</p>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-5 py-8 text-center text-sm text-rose-200">
      <AlertTriangle className="size-5" />
      <p>{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className={secondaryButton}>Try again</button>}
    </div>
  )
}

export function StatusPill({ status }: { status: string | null | undefined }) {
  const value = (status || 'Unknown').trim()
  const tone = /paid/i.test(value)
    ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200'
    : /delivered|complete/i.test(value)
      ? 'border-cyan-300/25 bg-cyan-300/10 text-cyan-200'
      : /cancel/i.test(value)
        ? 'border-slate-400/20 bg-slate-400/10 text-slate-300'
        : /revision|in progress|assigned/i.test(value)
          ? 'border-violet-300/25 bg-violet-300/10 text-violet-200'
          : 'border-amber-300/25 bg-amber-300/10 text-amber-200'
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.08em] ${tone}`}>{value}</span>
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'max-w-lg',
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  width?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    box.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#02060D]/75 p-0 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-modal-title"
        tabIndex={-1}
        className={`max-h-[92vh] w-full ${width} overflow-y-auto rounded-t-3xl border border-white/15 bg-[#0A0F1C] p-5 shadow-2xl shadow-black/50 outline-none sm:rounded-3xl sm:p-6`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="admin-modal-title" className="text-lg font-bold text-white">{title}</h2>
            {description && <p className="mt-1 text-xs leading-5 text-slate-400">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/5 hover:text-white">
            <X className="size-5" />
          </button>
        </div>
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  )
}

export function formatGhs(value: number | string | null | undefined) {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount)) return 'GHS 0.00'
  return `GHS ${amount.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  // Explicit UTC/GMT label (Group 3): business deadlines are GMT, and a
  // client or admin abroad must see the same instant without guessing.
  return `${date.toLocaleString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} GMT`
}

export function relativeHours(hours: number | null | undefined) {
  if (hours === null || hours === undefined) return 'No deadline'
  if (hours < 0) return `${Math.abs(hours).toFixed(0)}h overdue`
  if (hours < 1) return `${Math.round(hours * 60)}m left`
  return `${hours.toFixed(0)}h left`
}
