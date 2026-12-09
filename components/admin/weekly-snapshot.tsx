'use client'

import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Info, Link2, RefreshCw } from 'lucide-react'
import { AnimatedHeading } from '@/components/visual/animated-heading'

const glass = 'border border-white/15 bg-white/[0.075] shadow-2xl shadow-black/20 backdrop-blur-2xl'
const DAY = 86_400_000
// System monospace stack: no third-party font request, no layout shift.
const MONO = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace" } as const

function ghs(n: number) {
  return `GHS ${Math.round(n).toLocaleString('en-GB')}`
}

type SnapshotBrief = {
  createdAt?: string | null
  assignedTo?: number | null
  priceGhs?: string | null
  paidAt?: string | null
  refundStatus?: string | null
  refundAmountGhs?: string | null
  commissionGhs?: string | null
}

type WeekFigures = { briefs: number; accepted: number; paid: number; gross: number; net: number }

function summarize(list: SnapshotBrief[], fallbackRate: number): WeekFigures {
  const accepted = list.filter((b) => !!b.assignedTo && Number(b.priceGhs) > 0)
  const paid = list.filter((b) => !!b.paidAt)
  const gross = Math.max(0, paid.reduce((sum, b) => sum + Number(b.priceGhs || 0), 0)
    - paid.reduce((sum, b) => sum + (/refunded|disputed/i.test(b.refundStatus || '') ? Number(b.refundAmountGhs || 0) : 0), 0))
  const commission = paid.reduce((sum, b) => {
    const explicit = Number(b.commissionGhs)
    return sum + (Number.isFinite(explicit) && explicit > 0 ? explicit : Number(b.priceGhs || 0) * fallbackRate)
  }, 0)
  return {
    briefs: list.length,
    accepted: accepted.length,
    paid: paid.length,
    gross,
    net: Math.max(0, gross - commission),
  }
}

function deltaText(now: number, prev: number, money = false) {
  const diff = now - prev
  if (diff === 0) return { text: 'No change vs last week', tone: 'text-slate-400', Icon: null as typeof ArrowUp | null }
  const amount = money ? ghs(Math.abs(diff)) : `${Math.abs(diff)}`
  return diff > 0
    ? { text: `Up ${amount} vs last week`, tone: 'text-emerald-300', Icon: ArrowUp }
    : { text: `Down ${amount} vs last week`, tone: 'text-rose-300', Icon: ArrowDown }
}

/**
 * Seven-day revenue + conversion strip built from the submissions already
 * loaded in the dashboard. Wide containers show five metrics in a row;
 * narrow containers stack two per row with the last spanning both.
 */
export function WeeklySnapshot({ briefs, commissionPercent, loading = false, error = false, lastUpdated = null, onRetry }: {
  briefs: SnapshotBrief[]
  commissionPercent?: string | number | null
  loading?: boolean
  error?: boolean
  lastUpdated?: Date | string | null
  onRetry?: () => void
}) {
  const [copied, setCopied] = useState(false)

  const { week, prev } = useMemo(() => {
    const now = Date.now()
    const cutoff = now - 7 * DAY
    const prevCutoff = now - 14 * DAY
    const savedRate = Number(commissionPercent)
    const fallbackRate = Number.isFinite(savedRate) && savedRate >= 0 ? savedRate / 100 : 0.1
    const inWindow = (from: number, to: number) => briefs.filter((b) => {
      const ts = b.createdAt ? Date.parse(b.createdAt) : NaN
      return Number.isFinite(ts) && ts >= from && ts < to
    })
    return {
      week: summarize(inWindow(cutoff, now + DAY), fallbackRate),
      prev: summarize(inWindow(prevCutoff, cutoff), fallbackRate),
    }
  }, [briefs, commissionPercent])

  const acceptRate = week.briefs ? Math.round((week.accepted / week.briefs) * 100) : 0
  const payRate = week.accepted ? Math.round((week.paid / week.accepted) * 100) : 0
  const isEmpty = !loading && !error && week.briefs === 0 && week.accepted === 0 && week.paid === 0

  const copyIntakeLink = async () => {
    const url = `${window.location.origin}/intake`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const area = document.createElement('textarea')
      area.value = url
      document.body.appendChild(area)
      area.select()
      try { document.execCommand('copy') } catch { /* clipboard unavailable */ }
      area.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2500)
  }

  const cells = [
    { label: 'Briefs received', value: String(week.briefs), sub: 'submitted this week', delta: deltaText(week.briefs, prev.briefs) },
    { label: 'Quotes accepted', value: String(week.accepted), sub: `${acceptRate}% of briefs`, delta: deltaText(week.accepted, prev.accepted) },
    { label: 'Paid', value: String(week.paid), sub: `${payRate}% of accepted quotes`, delta: deltaText(week.paid, prev.paid) },
    { label: 'Gross revenue', value: ghs(week.gross), sub: 'paid jobs only', delta: deltaText(week.gross, prev.gross, true) },
    { label: 'Net margin', value: ghs(week.net), sub: 'after specialist costs', delta: deltaText(week.net, prev.net, true), tip: 'Net margin = gross revenue from paid jobs minus specialist commission (including referral commission where recorded).' },
  ]

  const funnel = [
    { label: 'Briefs', count: week.briefs, note: '' },
    { label: 'Quotes accepted', count: week.accepted, note: week.briefs ? `${acceptRate}% of briefs` : '' },
    { label: 'Paid', count: week.paid, note: week.accepted ? `${payRate}% of accepted quotes` : '' },
  ]
  const funnelMax = Math.max(1, week.briefs)

  const updatedLabel = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <section className={`${glass} @container rounded-3xl p-6`} aria-label="Weekly revenue and conversion snapshot" aria-busy={loading || undefined}>
      <AnimatedHeading as="h2" className="text-base font-bold">This week at a glance</AnimatedHeading>

      {loading ? (
        <div className="mt-6" aria-label="Loading this week's figures">
          <div className="grid grid-cols-2 gap-6 @min-[900px]:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className={`rounded-2xl border border-white/10 bg-white/5 p-4 ${i === 4 ? 'col-span-2 @min-[900px]:col-span-1' : ''}`}>
                <div className="h-4 w-20 animate-pulse rounded bg-white/10" />
                <div className="mt-3 h-7 w-24 animate-pulse rounded bg-white/10" />
                <div className="mt-2 h-4 w-28 animate-pulse rounded bg-white/10" />
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-col gap-3" aria-hidden="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-4 w-28 shrink-0 animate-pulse rounded bg-white/10" />
                <div className="h-3 flex-1 animate-pulse rounded-full bg-white/10" />
                <div className="h-4 w-16 shrink-0 animate-pulse rounded bg-white/10" />
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="mt-6">
          <p className="text-[13px] leading-snug text-slate-200">Couldn't load this week's figures.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRetry ?? (() => window.location.reload())}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-4 text-[13px] font-semibold text-cyan-100 transition hover:bg-cyan-300/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              <RefreshCw className="size-4" /> Retry
            </button>
            {updatedLabel && <p className="text-[13px] leading-snug text-slate-400">Last updated {updatedLabel}</p>}
          </div>
        </div>
      ) : isEmpty ? (
        <div className="mt-6">
          <p className="text-[13px] leading-snug text-slate-200">No briefs yet this week.</p>
          <p className="mt-1 text-[13px] leading-snug text-slate-400">Briefs will appear here once clients submit them.</p>
          <button
            type="button"
            onClick={copyIntakeLink}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-4 text-[13px] font-semibold text-cyan-100 transition hover:bg-cyan-300/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            aria-live="polite"
          >
            {copied ? <Copy className="size-4" /> : <Link2 className="size-4" />} {copied ? 'Link copied' : 'Copy intake link'}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-6 @min-[900px]:grid-cols-5">
            {cells.map((cell, index) => (
              <div
                key={cell.label}
                className={`min-w-0 rounded-2xl border border-white/10 bg-white/[0.04] p-4 ${index === cells.length - 1 ? 'col-span-2 @min-[900px]:col-span-1' : ''}`}
              >
                <div className="flex items-start justify-between gap-1">
                  <p className="min-w-0 text-[13px] leading-snug text-[#93A4BC]">{cell.label}</p>
                  {cell.tip && (
                    <button
                      type="button"
                      tabIndex={0}
                      title={cell.tip}
                      aria-label={`How net margin is calculated: ${cell.tip}`}
                      className="-my-3 -mr-3 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-[#93A4BC] transition hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
                    >
                      <Info className="size-4" />
                    </button>
                  )}
                </div>
                <p className="mt-2 text-[20px] font-semibold leading-tight text-slate-50 tabular-nums @min-[900px]:text-[24px]" style={MONO}>{cell.value}</p>
                <p className="mt-2 text-[13px] leading-snug text-slate-300">{cell.sub}</p>
                <p className={`mt-1 flex items-center gap-1 text-[13px] leading-snug ${cell.delta.tone}`}>
                  {cell.delta.Icon && <cell.delta.Icon className="size-3.5 shrink-0" aria-hidden="true" />}
                  <span>{cell.delta.text}</span>
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t border-white/10 pt-5">
            <div className="flex flex-col gap-3" aria-hidden="true">
              {funnel.map((row) => (
                <div key={row.label} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="w-[104px] shrink-0 text-[13px] leading-snug text-slate-200">{row.label}</span>
                  <span className="order-3 h-3 w-full min-w-[48px] overflow-hidden rounded-full bg-slate-800 @min-[560px]:order-0 @min-[560px]:w-auto @min-[560px]:flex-1">
                    <span
                      className="block h-full rounded-full bg-slate-400"
                      style={{ width: `${Math.round((row.count / funnelMax) * 100)}%` }}
                    />
                  </span>
                  <span className="ml-auto text-right text-[13px] leading-snug text-slate-200 @min-[560px]:ml-0 @min-[560px]:w-[128px] @min-[560px]:shrink-0">
                    <span className="tabular-nums" style={MONO}>{row.count}</span>
                    {row.note && <span className="text-slate-400"> · {row.note}</span>}
                  </span>
                </div>
              ))}
            </div>
            <p className="sr-only">
              Funnel for this week: {week.briefs} briefs received, {week.accepted} quotes accepted ({acceptRate}% of briefs), {week.paid} paid ({payRate}% of accepted quotes).
            </p>
          </div>
        </>
      )}
    </section>
  )
}
