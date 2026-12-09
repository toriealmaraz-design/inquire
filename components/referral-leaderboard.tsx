'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Gift, Link2, Medal, RefreshCw, Star, Trophy } from 'lucide-react'

export type ReferralLeaderboardEntry = {
  name: string
  referrals: number
}

export type ReferralLeaderboardConfig = {
  headline: string
  subheadline: string
  monthLabel: string
  prizeDescription: string
  referrers: ReferralLeaderboardEntry[]
  currentUserName?: string
  currentUserReferrals?: number
  currentUserRank?: number
  goldThreshold: number
  silverThreshold: number
  bronzeThreshold: number
  refreshIntervalSeconds: number
}

export type ReferralLeaderboardStyleOverrides = Record<string, CSSProperties>

type TrackClick = (event: string, payload?: Record<string, string | number | boolean>) => void

/** Default telemetry bridge: a DOM event plus a dataLayer push when one exists. */
function emitTrack(event: string, payload?: Record<string, string | number | boolean>) {
  if (typeof window === 'undefined') return
  const detail = { event, ...payload }
  window.dispatchEvent(new CustomEvent('gemini-nexus:track', { detail }))
  const w = window as Window & { dataLayer?: unknown[] }
  if (Array.isArray(w.dataLayer)) w.dataLayer.push(detail)
}

type Props = {
  config?: Partial<ReferralLeaderboardConfig>
  /** Returns the next visible state. Called by the refresh button and the auto-refresh timer. */
  onRefresh?: () => Promise<Partial<ReferralLeaderboardConfig> | void>
  onInvite?: () => void
  trackClick?: TrackClick
  styleOverrides?: ReferralLeaderboardStyleOverrides
  /** Drop the page-level padding/background when the card is placed inside a portal. */
  embedded?: boolean
  className?: string
}

const HEADER_BACKGROUND = 'linear-gradient(135deg, hsl(195 60% 12%) 0%, hsl(185 55% 22%) 100%)'

/** Five accessible pastel pairs. Text is dark so initials stay readable. */
const AVATAR_PALETTE = [
  { background: 'hsl(262 60% 88%)', color: 'hsl(262 45% 30%)' },
  { background: 'hsl(213 80% 86%)', color: 'hsl(219 55% 28%)' },
  { background: 'hsl(330 70% 89%)', color: 'hsl(335 55% 32%)' },
  { background: 'hsl(145 55% 85%)', color: 'hsl(150 50% 24%)' },
  { background: 'hsl(42 90% 82%)', color: 'hsl(32 65% 26%)' },
] as const

const TIER_STYLES = {
  Gold: 'border-[hsl(var(--rl-gold),0.38)] bg-[hsl(var(--rl-gold),0.14)] text-[hsl(38,92%,72%)]',
  Silver: 'border-[hsl(var(--rl-silver),0.38)] bg-[hsl(var(--rl-silver),0.14)] text-[hsl(215,25%,84%)]',
  Bronze: 'border-[hsl(var(--rl-bronze),0.38)] bg-[hsl(var(--rl-bronze),0.14)] text-[hsl(24,80%,74%)]',
} as const

const KEEP_GOING_STYLE = 'border-[hsl(185,50%,28%)] bg-[hsl(185,40%,16%)] text-[hsl(183,60%,72%)]'

const MEDAL_STYLES = [
  'text-[hsl(var(--rl-gold))]',
  'text-[hsl(var(--rl-silver))]',
  'text-[hsl(var(--rl-bronze))]',
] as const

type TierName = keyof typeof TIER_STYLES

export const defaultReferralLeaderboardConfig: ReferralLeaderboardConfig = {
  headline: 'Top referrers may be invited to join the admin team',
  subheadline: 'Refer friends to climb the leaderboard. Rankings update live — no prizes, just recognition.',
  monthLabel: 'July 2026',
  prizeDescription: '',
  referrers: [
    { name: 'Sarah K.', referrals: 24 },
    { name: 'Mike T.', referrals: 18 },
    { name: 'Priya M.', referrals: 13 },
    { name: 'James R.', referrals: 9 },
    { name: 'Chloe D.', referrals: 6 },
  ],
  currentUserName: 'You',
  currentUserReferrals: 3,
  currentUserRank: 8,
  goldThreshold: 20,
  silverThreshold: 12,
  bronzeThreshold: 5,
  refreshIntervalSeconds: 30,
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : ''
  return (first + last).toUpperCase()
}

function tierFor(referrals: number, config: ReferralLeaderboardConfig): TierName | null {
  if (referrals >= config.goldThreshold) return 'Gold'
  if (referrals >= config.silverThreshold) return 'Silver'
  if (referrals >= config.bronzeThreshold) return 'Bronze'
  return null
}

function elementProps(
  id: string,
  type: string,
  label: string,
  overrides?: ReferralLeaderboardStyleOverrides,
  extraStyle?: CSSProperties,
) {
  const style = { ...extraStyle, ...overrides?.[id] }
  return {
    'data-element-id': id,
    'data-element-type': type,
    'data-element-label': label,
    ...(Object.keys(style).length > 0 ? { style } : {}),
  }
}

function TierBadge({ tier }: { tier: TierName | null }) {
  if (!tier) return <span aria-hidden className="inline-block h-5 min-w-16" />
  return (
    <span
      className={`inline-flex h-5 min-w-16 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2 text-[12px] font-bold ${TIER_STYLES[tier]}`}
    >
      <Star className="size-3" aria-hidden />
      {tier}
    </span>
  )
}

/**
 * Brand-themed monthly referral contest card.
 *
 * Data mirrors the Embeddable widget config so the same component can be driven
 * by a live API, a CMS payload, or sample data.
 */
export function ReferralLeaderboard({
  config,
  onRefresh,
  onInvite,
  trackClick,
  styleOverrides,
  embedded = false,
  className = '',
}: Props) {
  const track = trackClick ?? emitTrack
  const [data, setData] = useState<ReferralLeaderboardConfig>(() => ({
    ...defaultReferralLeaderboardConfig,
    ...config,
  }))
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [fading, setFading] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const [animationKey, setAnimationKey] = useState(0)
  const busyRef = useRef(false)

  // Parent-owned config wins whenever it changes (the live wrapper keeps it stable).
  useEffect(() => {
    if (!config) return
    setData((previous) => ({ ...previous, ...config }))
  }, [config])

  useEffect(() => {
    setUpdatedAt(new Date())
  }, [])

  const refresh = useCallback(
    async (source: 'manual' | 'auto') => {
      if (busyRef.current) return
      busyRef.current = true
      setRefreshing(true)
      setFading(true)
      setRefreshError('')
      track('refresh_leaderboard', { source })

      try {
        const [patch] = await Promise.all([
          onRefresh?.(),
          new Promise((resolve) => window.setTimeout(resolve, 300)),
        ])
        if (patch) setData((previous) => ({ ...previous, ...patch }))
        setUpdatedAt(new Date())
        setAnimationKey((key) => key + 1)
        setFading(false)
        // Keep the spinner class for the full 0.6s rotation before re-enabling.
        await new Promise((resolve) => window.setTimeout(resolve, 300))
      } catch {
        setRefreshError('Could not refresh. Try again.')
        setFading(false)
      } finally {
        setRefreshing(false)
        busyRef.current = false
      }
    },
    [onRefresh, track],
  )

  useEffect(() => {
    const seconds = data.refreshIntervalSeconds
    if (!seconds || seconds <= 0) return
    // Only refresh while the tab is visible; a hidden tab does nothing.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh('auto')
    }, seconds * 1000)
    const onVis = () => {
      if (document.visibilityState === 'visible') void refresh('auto')
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [data.refreshIntervalSeconds, refresh])

  const rows = data.referrers.slice(0, 5)
  const myTier = tierFor(data.currentUserReferrals ?? 0, data)
  const updatedLabel = updatedAt
    ? updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '--:--'

  const gridColumns =
    'grid grid-cols-[32px_38px_minmax(0,1fr)_minmax(60px,auto)_minmax(64px,auto)] items-center gap-3'

  return (
    <div
      className={`referral-leaderboard ${
        embedded
          ? className
          : `flex min-h-full items-start justify-center bg-[hsl(var(--rl-background))] p-4 ${className}`
      }`}
      {...elementProps('root', 'container', 'Referral leaderboard wrapper', styleOverrides)}
    >
      <section
        aria-label="Monthly referral leaderboard"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[hsl(var(--rl-border))] bg-[hsl(var(--rl-card))] shadow-2xl shadow-black/40"
        {...elementProps('card', 'card', 'Referral leaderboard card', styleOverrides)}
      >
        <header
          className="px-6 pb-4 pt-6"
          {...elementProps('header', 'header', 'Contest header', styleOverrides, {
            background: HEADER_BACKGROUND,
          })}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Trophy
                className="size-7 shrink-0 text-[hsl(var(--rl-gold))]"
                aria-hidden
              />
              <span
                className="inline-flex min-h-6 items-center rounded-full border border-[hsl(var(--rl-primary),0.22)] bg-[hsl(var(--rl-primary),0.12)] px-2.5 text-[12px] font-bold uppercase tracking-[0.14em] text-[hsl(var(--rl-accent-foreground))]"
                {...elementProps('month-label', 'badge', 'Month label', styleOverrides)}
              >
                {data.monthLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void refresh('manual')}
              disabled={refreshing}
              aria-label="Refresh leaderboard"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-[hsl(var(--rl-primary),0.28)] bg-[hsl(var(--rl-primary),0.08)] px-3 text-[12px] font-semibold text-[hsl(var(--rl-accent-foreground))] transition hover:opacity-80 active:scale-95 disabled:cursor-wait disabled:opacity-60"
              {...elementProps('refresh', 'button', 'Refresh leaderboard', styleOverrides)}
            >
              <RefreshCw
                className={`size-3.5 ${refreshing ? 'rl-refresh-spin' : ''}`}
                aria-hidden
              />
              Refresh
            </button>
          </div>

          <h1
            className="mt-4 text-xl font-extrabold leading-tight text-white"
            {...elementProps('headline', 'heading', 'Contest headline', styleOverrides)}
          >
            {data.headline}
          </h1>
          <p
            className="mt-1 text-sm leading-5 text-[hsl(183,40%,72%)]"
            {...elementProps('subheadline', 'text', 'Contest subheadline', styleOverrides)}
          >
            {data.subheadline}
          </p>

          {data.prizeDescription ? (
            <div
              className="mt-3 flex items-center gap-2"
              {...elementProps('prize', 'badge', 'Prize row', styleOverrides)}
            >
              <Gift className="size-4 text-[hsl(var(--rl-gold))]" aria-hidden />
              <span className="inline-flex items-center rounded-full bg-[hsl(var(--rl-gold))] px-3 py-1 text-sm font-bold text-[hsl(38,80%,12%)]">
                {data.prizeDescription}
              </span>
            </div>
          ) : null}
        </header>

        <div role="table" aria-label="Top five referrers this month" aria-busy={refreshing}>
          <div role="rowgroup">
            <div
              role="row"
              className={`${gridColumns} border-b-2 border-[hsl(var(--rl-border))] bg-[hsl(var(--rl-muted))] px-4 py-2.5 text-[12px] font-bold uppercase tracking-[0.12em] text-[hsl(var(--rl-muted-foreground))]`}
              {...elementProps('table-header', 'table-header', 'Leaderboard column headers', styleOverrides)}
            >
              <span role="columnheader" className="text-center">#</span>
              <span role="columnheader" aria-label="Avatar" />
              <span role="columnheader">Referrer</span>
              <span role="columnheader" className="text-right">Refs</span>
              <span role="columnheader" className="text-center">Badge</span>
            </div>
          </div>

          <div
            role="rowgroup"
            className={`transition-opacity duration-300 ${fading ? 'opacity-30' : 'opacity-100'}`}
          >
            {rows.map((entry, index) => {
              const rank = index + 1
              const tier = tierFor(entry.referrals, data)
              const avatar = AVATAR_PALETTE[index % AVATAR_PALETTE.length]
              return (
                <div
                  key={`${animationKey}-${entry.name}-${index}`}
                  role="row"
                  className={`${gridColumns} border-b border-[hsl(var(--rl-border))] px-4 py-3 rl-row-enter ${
                    index % 2 === 0
                      ? 'bg-[hsl(var(--rl-card))]'
                      : 'bg-[hsl(var(--rl-secondary))]'
                  }`}
                  {...elementProps(
                    `referrer-${rank}`,
                    'row',
                    `Rank ${rank} referrer`,
                    styleOverrides,
                    { animationDelay: `${index * 60}ms` },
                  )}
                >
                  <div role="cell" className="flex justify-center">
                    {rank <= 3 ? (
                      <>
                        <span className="sr-only">{['Gold', 'Silver', 'Bronze'][rank - 1]} medal</span>
                        <Medal className={`size-[22px] ${MEDAL_STYLES[rank - 1]}`} aria-hidden />
                      </>
                    ) : (
                      <span className="text-sm font-bold text-[hsl(var(--rl-muted-foreground))]">
                        {rank}
                      </span>
                    )}
                  </div>

                  <div
                    role="cell"
                    aria-hidden
                    className="flex size-[38px] items-center justify-center rounded-full text-[12px] font-bold"
                    style={{ backgroundColor: avatar.background, color: avatar.color }}
                  >
                    {initials(entry.name)}
                  </div>

                  <div role="rowheader" className="min-w-0">
                    <p
                      className="truncate text-sm font-semibold text-[hsl(var(--rl-foreground))]"
                      title={entry.name}
                    >
                      {entry.name}
                    </p>
                  </div>

                  <div
                    role="cell"
                    className="flex items-center justify-end gap-1 whitespace-nowrap text-sm font-semibold text-[hsl(var(--rl-primary))]"
                  >
                    <Link2 className="size-3.5" aria-hidden />
                    <span>{entry.referrals}</span>
                    <span className="sr-only">referrals</span>
                  </div>

                  <div role="cell" className="flex justify-center">
                    <TierBadge tier={tier} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {data.currentUserName ? (
          <div
            {...elementProps('current-user', 'section', 'Your rank', styleOverrides)}
          >
            <div className="flex items-center gap-3 bg-[hsl(190,72%,8%)] px-4 py-2">
              <span className="h-px flex-1 bg-[hsl(185,60%,22%)]" aria-hidden />
              <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[hsl(183,60%,70%)]">
                Your rank
              </span>
              <span className="h-px flex-1 bg-[hsl(185,60%,22%)]" aria-hidden />
            </div>

            <div
              className={`${gridColumns} rl-pulse border-y-2 border-[hsl(185,72%,42%)] bg-[hsl(190,72%,12%)] px-4 py-3`}
              {...elementProps('your-rank-row', 'row', 'Your current rank', styleOverrides)}
            >
              <div className="text-center text-sm font-bold text-[hsl(183,60%,70%)]">
                #{data.currentUserRank ?? '—'}
              </div>

              <div className="flex size-[38px] items-center justify-center rounded-full border-2 border-[hsl(185,72%,55%)] bg-[hsl(190,72%,26%)] text-[12px] font-bold text-white">
                {initials(data.currentUserName)}
              </div>

              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white" title={data.currentUserName}>
                  {data.currentUserName}{' '}
                  <span className="font-medium text-[hsl(183,80%,78%)]">(You)</span>
                </p>
              </div>

              <div className="flex items-center justify-end gap-1 whitespace-nowrap text-sm font-semibold text-[hsl(183,80%,72%)]">
                <Link2 className="size-3.5" aria-hidden />
                <span>{data.currentUserReferrals ?? 0}</span>
                <span className="sr-only">referrals</span>
              </div>

              <div className="flex justify-center">
                {myTier ? (
                  <TierBadge tier={myTier} />
                ) : (
                  <span className={`inline-flex h-5 min-w-16 items-center justify-center whitespace-nowrap rounded-full border px-2 text-[12px] font-bold ${KEEP_GOING_STYLE}`}>
                    Keep going
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <footer
          className="flex items-center justify-between gap-3 border-t border-[hsl(var(--rl-border))] bg-[hsl(var(--rl-secondary))] px-4 py-3"
          {...elementProps('footer', 'footer', 'Leaderboard footer', styleOverrides)}
        >
          <p
            className={`text-[12px] ${refreshError ? 'text-rose-300' : 'text-[hsl(var(--rl-muted-foreground))]'}`}
            aria-live="polite"
            {...elementProps('updated-at', 'text', 'Last updated time', styleOverrides)}
          >
            {refreshError || `Updated ${updatedLabel}`}
          </p>

          <button
            type="button"
            onClick={() => {
              track('invite_friends', { month: data.monthLabel })
              onInvite?.()
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[hsl(var(--rl-primary))] px-4 py-2 text-[12px] font-semibold text-[hsl(var(--rl-primary-foreground))] transition hover:opacity-90 active:scale-95"
            {...elementProps('invite-friends', 'button', 'Invite friends', styleOverrides)}
          >
            <Link2 className="size-3.5" aria-hidden />
            Invite Friends
          </button>
        </footer>
      </section>
    </div>
  )
}
