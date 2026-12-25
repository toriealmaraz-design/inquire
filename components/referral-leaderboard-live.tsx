'use client'

import { useCallback, useEffect, useState } from 'react'
import { RotateCw, Trophy } from 'lucide-react'
import {
  ReferralLeaderboard,
  defaultReferralLeaderboardConfig,
  type ReferralLeaderboardConfig,
} from '@/components/referral-leaderboard'

type ApiRow = {
  id: number
  name: string
  referrals: number
  isMe: boolean
}

function currentMonthLabel() {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date())
}

/**
 * Live monthly referral contest. Reads the existing staff leaderboard endpoint
 * and re-ranks the month by referrals without changing the backend contract.
 */
export function ReferralLeaderboardLive({
  currentUserName,
  onInvite,
  trackClick,
}: {
  currentUserName?: string
  onInvite?: () => void
  trackClick?: (event: string, payload?: Record<string, string | number | boolean>) => void
}) {
  const [config, setConfig] = useState<ReferralLeaderboardConfig | null>(null)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const fetchBoard = useCallback(async (): Promise<Partial<ReferralLeaderboardConfig>> => {
    const response = await fetch('/api/leaderboard?period=month', { cache: 'no-store' })
    if (!response.ok) throw new Error('Could not load the referral leaderboard.')

    const payload = (await response.json()) as { board?: ApiRow[] }
    const board = [...(payload.board ?? [])].sort(
      (a, b) => b.referrals - a.referrals || a.name.localeCompare(b.name),
    )
    const meIndex = board.findIndex((row) => row.isMe)
    const me = meIndex >= 0 ? board[meIndex] : undefined

    return {
      monthLabel: currentMonthLabel(),
      referrers: board.slice(0, 5).map(({ name, referrals }) => ({ name, referrals })),
      currentUserName: me?.name ?? (currentUserName || undefined),
      currentUserReferrals: me?.referrals ?? 0,
      currentUserRank: meIndex >= 0 ? meIndex + 1 : undefined,
      refreshIntervalSeconds: defaultReferralLeaderboardConfig.refreshIntervalSeconds,
    }
  }, [currentUserName])

  useEffect(() => {
    let cancelled = false
    setError('')

    fetchBoard()
      .then((patch) => {
        if (cancelled) return
        setConfig({ ...defaultReferralLeaderboardConfig, ...patch })
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : 'Could not load the referral leaderboard.')
      })

    return () => {
      cancelled = true
    }
  }, [fetchBoard, reloadKey])

  if (!config && !error) {
    return (
      <div className="referral-leaderboard flex justify-center bg-[hsl(var(--rl-background))] p-4">
        <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[hsl(var(--rl-border))] bg-[hsl(var(--rl-card))] shadow-2xl shadow-black/40">
          <div className="px-6 pb-4 pt-6" style={{ background: 'linear-gradient(135deg, hsl(195 60% 12%) 0%, hsl(185 55% 22%) 100%)' }}>
            <div className="flex items-center justify-between gap-3">
              <div className="h-7 w-32 motion-reduce:animate-none animate-pulse rounded-full bg-white/10" />
              <div className="h-11 w-24 motion-reduce:animate-none animate-pulse rounded-full bg-white/10" />
            </div>
            <div className="mt-5 h-5 w-4/5 motion-reduce:animate-none animate-pulse rounded bg-white/10" />
            <div className="mt-2 h-3.5 w-3/5 motion-reduce:animate-none animate-pulse rounded bg-white/10" />
            <div className="mt-4 h-7 w-40 motion-reduce:animate-none animate-pulse rounded-full bg-white/10" />
          </div>
          <div className="h-9 bg-[hsl(var(--rl-muted))]" />
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center gap-3 border-b border-[hsl(var(--rl-border))] px-4 py-3"
            >
              <div className="size-5 motion-reduce:animate-none animate-pulse rounded bg-white/10" />
              <div className="size-[38px] motion-reduce:animate-none animate-pulse rounded-full bg-white/10" />
              <div className="h-3.5 flex-1 motion-reduce:animate-none animate-pulse rounded bg-white/10" />
              <div className="h-3.5 w-9 motion-reduce:animate-none animate-pulse rounded bg-white/10" />
              <div className="h-5 w-16 motion-reduce:animate-none animate-pulse rounded-full bg-white/10" />
            </div>
          ))}
          <div className="h-20 bg-[hsl(var(--rl-secondary))]" />
        </div>
      </div>
    )
  }

  if (!config && error) {
    return (
      <div className="referral-leaderboard flex justify-center bg-[hsl(var(--rl-background))] p-4">
        <div className="w-full max-w-lg rounded-2xl border border-[hsl(var(--rl-border))] bg-[hsl(var(--rl-card))] p-6 text-center shadow-2xl shadow-black/40">
          <Trophy className="mx-auto size-8 text-[hsl(var(--rl-gold))]" aria-hidden />
          <p className="mt-3 text-sm font-bold text-[hsl(var(--rl-foreground))]">
            Leaderboard unavailable
          </p>
          <p className="mt-1 text-xs text-[hsl(var(--rl-muted-foreground))]">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[hsl(var(--rl-primary))] px-4 text-[12px] font-semibold text-[hsl(var(--rl-primary-foreground))] transition hover:opacity-90 active:scale-95"
          >
            <RotateCw className="size-3.5" aria-hidden />
            Try again
          </button>
        </div>
      </div>
    )
  }

  return (
    <ReferralLeaderboard
      config={config ?? undefined}
      onRefresh={fetchBoard}
      onInvite={onInvite}
      trackClick={trackClick}
    />
  )
}
