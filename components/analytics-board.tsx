'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CircleDollarSign,
  Clock3,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react'
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'

type Ticket = {
  ticketId: string
  lane: string
  specialist: string
  quote: number | null
  deadline: string
  status: 'Awaiting quote' | 'In progress' | 'Due soon' | 'Overdue' | 'Delivered'
  overdue: boolean
}

type OperationsData = {
  metrics: {
    atRisk: number
    atRiskPrevious: number
    revenueWeek: number
    revenuePrevious: number
    conversionWeek: number | null
    conversionPrevious: number | null
    turnaroundWeek: number | null
  }
  daily: { day: string; briefs: number }[]
  lanes: { lane: string; count: number }[]
  tickets: Ticket[]
  updatedAt: string
}

const fetcher = async (url: string): Promise<OperationsData> => {
  const response = await fetch(url, { cache: 'no-store' })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || "Couldn't load tickets")
  return data
}

const navigation: { label: string; icon: typeof LayoutDashboard; target?: string }[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Tickets', icon: FileText, target: 'Submissions' },
  { label: 'Quotes', icon: CircleDollarSign, target: 'Submissions' },
  { label: 'Specialists', icon: Users, target: 'User Management' },
  { label: 'Chat', icon: MessageCircle, target: 'Chats' },
  { label: 'Feedback', icon: MessageSquareText, target: 'Feedback' },
]

const ghs = (value: number) => `GHS ${Math.round(value).toLocaleString('en-GB')}`
const formatGMT = (value: string, includeDate = true) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  ...(includeDate ? { weekday: 'short', day: '2-digit', month: 'short' } : {}),
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
}).format(new Date(value))
const formatDay = (day: string) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', weekday: 'short', day: '2-digit',
}).format(new Date(`${day}T12:00:00Z`))
const direction = (current: number, previous: number) => current < previous ? 'good' : current > previous ? 'bad' : 'neutral'

function Delta({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'good' | 'bad' | 'neutral' }) {
  const toneClass = tone === 'good' ? 'text-ops-green' : tone === 'bad' ? 'text-ops-red' : 'text-ops-muted'
  return <p className={`mt-1 text-xs ${toneClass}`}>{children}</p>
}

function MetricCard({ label, value, detail, icon: Icon, tone = 'neutral' }: {
  label: string
  value: string
  detail: React.ReactNode
  icon: typeof Wallet
  tone?: 'action' | 'neutral'
}) {
  return (
    <section className="rounded-2xl border border-ops-line bg-ops-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-ops-muted">{label}</h2>
        <Icon className={`size-4 ${tone === 'action' ? 'text-ops-cyan' : 'text-ops-muted'}`} aria-hidden="true" />
      </div>
      <p className={`mt-4 font-mono text-2xl font-semibold tabular-nums tracking-tight ${tone === 'action' ? 'text-ops-cyan sm:text-4xl' : 'text-ops-foreground'}`}>{value}</p>
      <div className="mt-1 min-h-5">{detail}</div>
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-label="Loading operations dashboard" aria-busy="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <Skeleton key={item} className={`h-28 rounded-2xl bg-ops-foreground/[0.06] ${item === 0 ? 'xl:h-36' : ''}`} />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-2xl bg-ops-foreground/[0.06] lg:col-span-2" />
        <Skeleton className="h-72 rounded-2xl bg-ops-foreground/[0.06]" />
      </div>
      <section className="rounded-2xl border border-ops-line bg-ops-card p-4">
        <Skeleton className="mb-5 h-5 w-40 bg-ops-foreground/[0.07]" />
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3, 4].map((item) => <Skeleton key={item} className="h-10 w-full animate-pulse rounded-lg bg-ops-foreground/[0.06]" />)}
        </div>
      </section>
    </div>
  )
}

function TrendCard({ data }: { data: OperationsData['daily'] }) {
  const total = data.reduce((sum, item) => sum + item.briefs, 0)
  const average = data.length ? total / data.length : 0
  const chartData = data.map((item) => ({ ...item, label: formatDay(item.day) }))

  return (
    <section className="rounded-2xl border border-ops-line bg-ops-card p-4 sm:p-5 lg:col-span-2">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-ops-foreground">New briefs</h2>
          <p className="mt-1 text-xs text-ops-muted">Daily intake · last 30 days</p>
        </div>
        {total > 0 && <p className="shrink-0 font-mono text-xs text-ops-muted">Avg {average.toFixed(1)} / day</p>}
      </div>
      {total === 0 ? (
        <div className="mt-6 flex h-52 items-center justify-center rounded-xl border border-dashed border-ops-line text-sm text-ops-muted">No brief activity yet</div>
      ) : (
        <ChartContainer
          config={{ briefs: { label: 'New briefs', color: 'var(--chart-1)' } }}
          className="mt-4 h-56 w-full aspect-auto"
        >
          <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: -16 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--ops-line)" strokeDasharray="3 5" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: 'var(--ops-muted)', fontSize: 10 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={30} tick={{ fill: 'var(--ops-muted)', fontSize: 10 }} />
            <Tooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
            <ReferenceLine y={average} stroke="var(--ops-muted)" strokeDasharray="5 5" strokeWidth={1} />
            <Line type="monotone" dataKey="briefs" stroke="var(--color-briefs)" strokeWidth={2} dot={false} activeDot={{ r: 3 }} />
          </LineChart>
        </ChartContainer>
      )}
      <div className="mt-2 flex items-center gap-2 text-[11px] text-ops-muted">
        <span className="h-px w-5 border-t border-dashed border-ops-muted" /> 30-day average
      </div>
    </section>
  )
}

function LaneCard({ lanes }: { lanes: OperationsData['lanes'] }) {
  const total = lanes.reduce((sum, lane) => sum + lane.count, 0)
  const chartData = ['Academic', 'Media', 'Technical'].map((lane) => ({
    lane,
    count: lanes.find((item) => item.lane === lane)?.count ?? 0,
  }))

  return (
    <section className="rounded-2xl border border-ops-line bg-ops-card p-4 sm:p-5">
      <div>
        <h2 className="font-display text-base font-semibold text-ops-foreground">Open by lane</h2>
        <p className="mt-1 text-xs text-ops-muted">{total} active tickets</p>
      </div>
      {total === 0 ? (
        <div className="mt-6 flex h-52 items-center justify-center rounded-xl border border-dashed border-ops-line text-sm text-ops-muted">No open tickets</div>
      ) : (
        <ChartContainer
          config={{ count: { label: 'Tickets', color: 'var(--chart-2)' } }}
          className="mt-4 h-56 w-full aspect-auto"
        >
          <BarChart data={chartData} layout="vertical" margin={{ top: 2, right: 25, bottom: 0, left: 0 }} accessibilityLayer>
            <CartesianGrid horizontal={false} stroke="var(--ops-line)" strokeDasharray="3 5" />
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="lane" width={78} axisLine={false} tickLine={false} tick={{ fill: 'var(--ops-muted)', fontSize: 11 }} />
            <Tooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={[0, 4, 4, 0]} maxBarSize={24}>
              <LabelList dataKey="count" position="right" className="fill-ops-foreground" fontSize={11} />
            </Bar>
          </BarChart>
        </ChartContainer>
      )}
    </section>
  )
}

function TicketTable({ tickets }: { tickets: Ticket[] }) {
  const [ascending, setAscending] = useState(true)
  const sorted = useMemo(() => [...tickets].sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
    const difference = new Date(a.deadline).getTime() - new Date(b.deadline).getTime()
    return ascending ? difference : -difference
  }), [ascending, tickets])
  const headers = ['Ticket ID', 'Lane', 'Specialist', 'Quote (GHS)', 'Deadline', 'Status']

  return (
    <section className="overflow-hidden rounded-2xl border border-ops-line bg-ops-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ops-line px-4 py-4 sm:px-5">
        <div>
          <h2 className="font-display text-base font-semibold text-ops-foreground">Active tickets</h2>
          <p className="mt-1 text-xs text-ops-muted">Anonymized client records · deadlines estimated from turnaround · GMT</p>
        </div>
        <span className="font-mono text-xs tabular-nums text-ops-muted">{tickets.length} shown</span>
      </div>
      {tickets.length === 0 ? (
        <div className="flex flex-col items-center px-5 py-12 text-center">
          <FileText className="size-7 text-ops-muted" aria-hidden="true" />
          <p className="mt-3 font-display font-semibold text-ops-foreground">No active tickets</p>
          <a href="/" className="mt-2 text-sm text-ops-muted underline decoration-ops-line underline-offset-4 hover:text-ops-foreground">Start a brief</a>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="bg-ops-foreground/[0.025] text-xs text-ops-muted">
              <tr>
                {headers.map((header) => (
                  <th key={header} scope="col" className="px-4 py-3 font-medium sm:px-5" aria-sort={header === 'Deadline' ? (ascending ? 'ascending' : 'descending') : undefined}>
                    {header === 'Deadline' ? (
                      <button type="button" onClick={() => setAscending((current) => !current)} className="inline-flex items-center gap-1.5 hover:text-ops-foreground">
                        {header}<ArrowDown className={`size-3 transition-transform ${ascending ? '' : 'rotate-180'}`} aria-hidden="true" />
                        <span className="sr-only">Sort by deadline</span>
                      </button>
                    ) : header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ops-line/70">
              {sorted.map((ticket) => (
                <tr key={ticket.ticketId} className="transition-colors hover:bg-ops-foreground/[0.025]">
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-ops-foreground sm:px-5">{ticket.ticketId}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-ops-muted sm:px-5">{ticket.lane}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-ops-muted sm:px-5">{ticket.specialist}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono tabular-nums text-ops-foreground sm:px-5">{ticket.quote === null ? '—' : ghs(ticket.quote)}</td>
                  <td className={`whitespace-nowrap px-4 py-3.5 font-mono text-xs tabular-nums sm:px-5 ${ticket.status === 'Overdue' || ticket.status === 'Due soon' ? 'text-ops-cyan' : 'text-ops-muted'}`}>{formatGMT(ticket.deadline)}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 sm:px-5"><StatusBadge status={ticket.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function StatusBadge({ status }: { status: Ticket['status'] }) {
  const needsAction = status === 'Overdue' || status === 'Due soon'
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium ${needsAction ? 'border-ops-cyan/40 bg-ops-cyan/10 text-ops-cyan' : 'border-ops-line bg-ops-foreground/[0.035] text-ops-muted'}`}>
      {status}
    </span>
  )
}

function ErrorState({ error, lastUpdated, onRetry }: { error: string; lastUpdated?: string; onRetry: () => void }) {
  return (
    <section role="alert" className="rounded-2xl border border-ops-line bg-ops-card px-5 py-12 text-center">
      <p className="font-display text-lg font-semibold text-ops-foreground">Couldn&apos;t load tickets</p>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ops-muted">{error}</p>
      <button type="button" onClick={onRetry} className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-ops-line px-4 text-sm font-medium text-ops-foreground transition hover:bg-ops-foreground/[0.05]">
        <RefreshCw className="size-4" aria-hidden="true" /> Retry
      </button>
      <p className="mt-4 text-xs text-ops-muted">Last updated: {lastUpdated ? `${formatGMT(lastUpdated, false)} GMT` : 'Not available'}</p>
    </section>
  )
}

export function AnalyticsBoard({
  onNavigate,
  onSignOut,
  userName,
  userRole,
}: {
  onNavigate?: (tab: string) => void
  onSignOut: () => void
  userName?: string | null
  userRole?: string | null
}) {
  const { data, error, isLoading, mutate } = useSWR<OperationsData, Error>('/api/operations', fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    shouldRetryOnError: false,
  })
  const [activeNav, setActiveNav] = useState('Overview')
  const [refreshing, setRefreshing] = useState(false)
  const avgTurnaround = data?.metrics.turnaroundWeek
  const revenueDelta = data ? data.metrics.revenueWeek - data.metrics.revenuePrevious : 0
  const conversionDelta = data?.metrics.conversionWeek !== null && data?.metrics.conversionWeek !== undefined && data?.metrics.conversionPrevious !== null && data?.metrics.conversionPrevious !== undefined
    ? data.metrics.conversionWeek - data.metrics.conversionPrevious
    : null
  const turnaroundDelta = avgTurnaround !== null && avgTurnaround !== undefined ? avgTurnaround - 36 : null
  const lastUpdated = data?.updatedAt

  const refresh = async () => {
    setRefreshing(true)
    try {
      await mutate()
    } finally {
      setRefreshing(false)
    }
  }

  const navigate = (item: (typeof navigation)[number]) => {
    setActiveNav(item.label)
    if (item.target) {
      const target = item.label === 'Specialists' && userRole !== 'super_admin' ? 'Leaderboard' : item.target
      onNavigate?.(target)
    }
  }

  return (
    <main className="dark min-h-screen bg-ops-bg font-sans text-ops-foreground">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="hidden w-60 shrink-0 flex-col border-r border-ops-line/80 px-4 py-6 lg:flex">
          <a href="/" className="mb-10 flex items-center gap-3 px-3" aria-label="Gemini Nexus home">
            <span className="flex size-9 items-center justify-center rounded-xl border border-ops-line bg-ops-card"><BarChart3 className="size-4 text-ops-muted" aria-hidden="true" /></span>
            <span><span className="block font-display text-sm font-semibold tracking-tight">Gemini Nexus</span><span className="mt-0.5 block text-[11px] text-ops-muted">Operations</span></span>
          </a>
          <nav aria-label="Main navigation" className="flex flex-col gap-1">
            {navigation.map(({ label, icon: Icon, ...item }) => (
              <button key={label} type="button" onClick={() => navigate({ label, icon: Icon, ...item })} aria-current={activeNav === label ? 'page' : undefined} className={`flex h-11 items-center gap-3 rounded-lg px-3 text-left text-sm transition ${activeNav === label ? 'bg-ops-foreground/[0.07] text-ops-foreground' : 'text-ops-muted hover:bg-ops-foreground/[0.04] hover:text-ops-foreground'}`}>
                <Icon className={`size-4 ${activeNav === label ? 'text-ops-foreground' : ''}`} aria-hidden="true" />{label}
              </button>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-3 border-t border-ops-line pt-4">
            <div className="px-3"><p className="truncate text-xs font-medium text-ops-foreground">{userName || 'Gemini Nexus Admin'}</p><p className="mt-1 text-[11px] text-ops-muted">{userRole?.replace(/_/g, ' ') || 'Owner'}</p></div>
            <button type="button" onClick={onSignOut} className="flex h-10 items-center gap-3 rounded-lg px-3 text-left text-sm text-ops-muted transition hover:bg-ops-foreground/[0.04] hover:text-ops-foreground"><LogOut className="size-4" aria-hidden="true" />Sign out</button>
          </div>
        </aside>

        <div className="min-w-0 flex-1 pb-24 lg:pb-0">
          <header className="flex items-center justify-between gap-4 border-b border-ops-line/80 px-4 py-4 sm:px-6 lg:px-8">
            <div>
              <p className="font-display text-xs font-medium uppercase tracking-[0.14em] text-ops-muted">Morning operations</p>
              <h1 className="mt-1 font-display text-xl font-semibold tracking-tight sm:text-2xl">Overview</h1>
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              <p className="hidden text-xs text-ops-muted sm:block">{formatGMT(new Date().toISOString()).split(',').slice(0, 2).join(',')} · GMT</p>
              <button type="button" onClick={onSignOut} aria-label="Sign out" className="flex size-10 items-center justify-center rounded-lg border border-ops-line text-ops-muted transition hover:bg-ops-foreground/[0.04] hover:text-ops-foreground lg:hidden"><LogOut className="size-4" aria-hidden="true" /></button>
              <button type="button" onClick={refresh} aria-label="Refresh dashboard" className="flex size-10 items-center justify-center rounded-lg border border-ops-line text-ops-muted transition hover:bg-ops-foreground/[0.04] hover:text-ops-foreground"><RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" /></button>
            </div>
          </header>

          <div className="flex flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
            {isLoading && !data ? <DashboardSkeleton /> : error ? (
              <ErrorState error={error.message || "Couldn't load tickets"} lastUpdated={lastUpdated} onRetry={refresh} />
            ) : data ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricCard
                    label="At-risk tickets"
                    value={String(data.metrics.atRisk)}
                    icon={CalendarClock}
                    tone="action"
                    detail={<Delta tone={direction(data.metrics.atRisk, data.metrics.atRiskPrevious) === 'good' ? 'good' : direction(data.metrics.atRisk, data.metrics.atRiskPrevious) === 'bad' ? 'bad' : 'neutral'}><span className="inline-flex items-center gap-1">{data.metrics.atRisk < data.metrics.atRiskPrevious ? <ArrowDownRight className="size-3.5" aria-hidden="true" /> : <ArrowUpRight className="size-3.5" aria-hidden="true" />}vs {data.metrics.atRiskPrevious} last week · Target ≤ 5</span></Delta>}
                  />
                  <MetricCard
                    label="Revenue this week"
                    value={ghs(data.metrics.revenueWeek)}
                    icon={Wallet}
                    detail={<Delta tone={revenueDelta > 0 ? 'good' : revenueDelta < 0 ? 'bad' : 'neutral'}>{data.metrics.revenuePrevious ? `${revenueDelta >= 0 ? '+' : '−'}${Math.round(Math.abs(revenueDelta / data.metrics.revenuePrevious) * 100)}% vs last week` : 'No previous-week data'}</Delta>}
                  />
                  <MetricCard
                    label="Quote-to-paid conversion"
                    value={data.metrics.conversionWeek === null ? '—' : `${data.metrics.conversionWeek}%`}
                    icon={CircleDollarSign}
                    detail={<Delta tone={conversionDelta === null ? 'neutral' : conversionDelta > 0 ? 'good' : conversionDelta < 0 ? 'bad' : 'neutral'}>{conversionDelta === null ? 'No previous-week data' : `${conversionDelta > 0 ? '+' : ''}${conversionDelta} pts vs last week`}</Delta>}
                  />
                  <MetricCard
                    label="Avg turnaround"
                    value={avgTurnaround == null ? '—' : `${Math.round(avgTurnaround)}h`}
                    icon={Clock3}
                    detail={<Delta tone={turnaroundDelta === null ? 'neutral' : turnaroundDelta <= 0 ? 'good' : 'bad'}>{turnaroundDelta === null ? 'No completed tickets this week' : turnaroundDelta <= 0 ? `${Math.abs(Math.round(turnaroundDelta))}h faster than the 36h target` : `${Math.round(turnaroundDelta)}h over the 36h target`}</Delta>}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                  <TrendCard data={data.daily} />
                  <LaneCard lanes={data.lanes} />
                </div>

                <TicketTable tickets={data.tickets} />
                <div className="flex items-center justify-end gap-1.5 text-[11px] text-ops-muted">
                  <RefreshCw className="size-3" aria-hidden="true" /> Updated {formatGMT(data.updatedAt, false)} GMT
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-20 border-t border-ops-line bg-ops-bg/95 px-2 pb-3 pt-2 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-6 gap-1">
          {navigation.map(({ label, icon: Icon, ...item }) => (
            <button key={label} type="button" onClick={() => navigate({ label, icon: Icon, ...item })} aria-current={activeNav === label ? 'page' : undefined} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[10px] ${activeNav === label ? 'text-ops-foreground' : 'text-ops-muted'}`}>
              <Icon className="size-4" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </main>
  )
}
