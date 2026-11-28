'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { LogOut, FileText, Clock3, Zap, Copy, Check, Wallet, BookOpen, Network } from 'lucide-react'
import { PushPrompt } from '@/components/push-prompt'
import { NotificationBell } from '@/components/notification-bell'
import { Announcements } from '@/components/announcements'
import { Leaderboard } from '@/components/leaderboard'
import { RoleWatcher } from '@/components/role-watcher'
import { QrPosterButton } from '@/components/agent/qr-poster'
import { PromoLinks } from '@/components/agent/promo-links'
import { PayoutHistory, type Payout } from '@/components/agent/payout-history'
import { AgentStreak } from '@/components/agent/streak-tracker'
import { SubagentRoster, type SubagentSummary } from '@/components/agent/subagent-roster'
import { VerifiedTierCard } from '@/components/agent/verified-tier-card'
import { VerifiedNetwork } from '@/components/agent/verified-network'
import { CommissionBreakdown } from '@/components/agent/commission-breakdown'
import { CampaignCards } from '@/components/agent/campaign-cards'
import type { CommissionStage } from '@/lib/commission'
import { urgencyLabel } from '@/components/intake/trust-terms'

type User = {
  id?: string
  name?: string | null
  email?: string | null
  image?: string | null
  role?: string | null
  field?: string | null
}


type Earnings = {
  referralCode: string
  commissionPercent: number
  assignedCount: number
  referred: number
  paidCount: number
  paidReferralCount: number
  paidReferralTotalGhs: number
  totalEarned: number
  pendingEarnings: number
  items: {
    id: number
    ticketId: string
    category: string
    serviceType: string
    title: string
    scope: string | null
    urgency: string | null
    briefDetails: string | null
    status: string | null
    commissionStatus: string | null
    stage: CommissionStage
    clientSignoffAt: string | null
    priceGhs: string | null
    myCommission: number
    directCommissionGhs: number
    overrideGhs: number
    assignedToMe: boolean
    referredByMe: boolean
    paidAt: string | null
    createdAt: string | null
  }[]
}

const glass = 'border border-white/15 bg-white/[0.075] shadow-2xl shadow-black/20 backdrop-blur-2xl'



export function AgentDashboardClient({ user }: { user: User }) {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [earnings, setEarnings] = useState<Earnings | null>(null)
  const [earningsError, setEarningsError] = useState('')
  const [earningsLoading, setEarningsLoading] = useState(true)
  const [payoutsLoading, setPayoutsLoading] = useState(true)
  const [payoutData, setPayoutData] = useState<{ payouts: Payout[]; totalPaidGhs: number; overridePaidGhs: number } | null>(null)
  const [roster, setRoster] = useState<SubagentSummary | null>(null)
  const [rosterError, setRosterError] = useState('')
  const [copied, setCopied] = useState(false)
  const [uplineCopied, setUplineCopied] = useState(false)
  const [origin, setOrigin] = useState('')

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  // Agents don't handle client chat (admins only), so there is nothing to load here
  const load = useCallback(async () => {}, [])

  useEffect(() => {
    setOrigin(window.location.origin)
    fetch('/api/agent/earnings')
      .then(async (r) => {
        const data = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(data.error || 'Could not load your referral link.')
        setEarnings(data)
      })
      .catch((e) => setEarningsError(e instanceof Error ? e.message : 'Could not load your referral link.'))
      .finally(() => setEarningsLoading(false))

    fetch('/api/agent/payouts')
      .then(async (r) => {
        const data = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(data.error || 'Could not load payout history.')
        return data
      })
      .then((data) => setPayoutData({ payouts: data.payouts || [], totalPaidGhs: Number(data.totalPaidGhs || 0), overridePaidGhs: Number(data.overridePaidGhs || 0) }))
      .catch(() => setPayoutData({ payouts: [], totalPaidGhs: 0, overridePaidGhs: 0 }))
      .finally(() => setPayoutsLoading(false))

    fetch('/api/agent/subagents')
      .then(async (r) => {
        const data = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(data.error || 'Could not load your roster.')
        setRoster(data as SubagentSummary)
      })
      .catch((e) => setRosterError(e instanceof Error ? e.message : 'Could not load your roster.'))
  }, [])

  const referralLink = earnings && origin ? `${origin}/?ref=${earnings.referralCode}` : ''
  const inviteLink = earnings && origin ? `${origin}/onboarding?upline=${earnings.referralCode}` : ''

  const copy = async (text: string, done: (v: boolean) => void) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      done(true)
      setTimeout(() => done(false), 2000)
    } catch {
      window.prompt('Copy your link:', text)
    }
  }

  const copyLink = () => copy(referralLink, setCopied)


  useEffect(() => {
    load()
    let timer: ReturnType<typeof setTimeout> | undefined
    const scheduleReload = () => {
      clearTimeout(timer)
      timer = setTimeout(load, 300)
    }
    const channel = supabase
      .channel('agent-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, scheduleReload)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        scheduleReload()
      })
      .subscribe()
    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [supabase, load])

  return (
    <main className="min-h-screen bg-[#06121d] text-slate-100">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div className="absolute -left-24 top-24 size-96 rounded-full bg-cyan-400/10 blur-[110px]" />
        <div className="absolute right-0 top-0 size-[34rem] rounded-full bg-indigo-500/15 blur-[140px]" />
      </div>

      <div className="relative mx-auto max-w-4xl px-5 py-8 lg:px-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {user.image ? (
              <img src={user.image} alt="" className="size-11 rounded-full" />
            ) : (
              <div className="size-11 rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center font-bold text-white">
                {user.name?.[0] || 'A'}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold" title={user.name || ''}>{user.name}</p>
              <p className="text-[10px] uppercase tracking-wider text-cyan-300">{user.role?.replace(/_/g, ' ')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a href="/help" aria-label="Help" className="flex h-11 items-center gap-2 rounded-2xl px-3 text-xs text-slate-400 hover:text-white">
              <BookOpen className="size-4" /> <span className="hidden sm:inline">Help</span>
            </a>
            <NotificationBell />
            <button onClick={handleSignOut} aria-label="Sign out" className="flex items-center gap-2 rounded-2xl px-3 py-2 text-xs text-slate-400 hover:text-white">
              <LogOut className="size-4" /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        <RoleWatcher role={user.role} field={user.field} />
        <div className="mt-6"><PushPrompt showTest /></div>

        <AnimatedHeading as="h1" className="mt-2 text-3xl font-bold tracking-tight">Agent Portal</AnimatedHeading>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <a href="/onboarding" className="text-cyan-300 hover:underline">Edit my skills profile →</a>
          <a href="/complaints" className="text-amber-300 hover:underline">Lodge a complaint →</a>
        </div>
        <p className="mt-1 text-sm text-slate-400">Your assignments, referral link and commission.</p>

        {/* Earnings & streak counters */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={`${glass} rounded-2xl p-5`}>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Assignments</span>
              <FileText className="size-4 text-violet-400" />
            </div>
            <p className="mt-4 text-2xl font-bold">{earnings?.assignedCount ?? 0}</p>
          </div>
          <div className={`${glass} rounded-2xl p-5`}>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Pending Clearance</span>
              <Clock3 className="size-4 text-amber-300" />
            </div>
            <p className="mt-4 text-2xl font-bold">GHS {(earnings?.pendingEarnings ?? 0).toFixed(2)}</p>
            <p className="mt-1 text-[11px] leading-4 text-slate-500">In-progress tickets, not yet cleared</p>
          </div>
          <div className={`${glass} rounded-2xl p-5`}>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Available for MoMo Withdrawal</span>
              <Wallet className="size-4 text-emerald-300" />
            </div>
            <p className="mt-4 text-2xl font-bold">GHS {(earnings?.totalEarned ?? 0).toFixed(2)}</p>
            <p className="mt-1 text-[11px] leading-4 text-slate-500">Cleared paid referrals and assignments</p>
          </div>
          <AgentStreak payouts={payoutData?.payouts ?? null} />
        </div>

        <VerifiedTierCard
          paidReferralCount={earnings?.paidReferralCount ?? 0}
          paidReferralGhs={earnings?.paidReferralTotalGhs ?? 0}
          loading={earningsLoading}
          error={earningsError}
        />
        <VerifiedNetwork
          paidReferralCount={earnings?.paidReferralCount ?? 0}
          activeSubAgents={roster?.activeThisWeek ?? 0}
          totalPaidGhs={payoutData?.totalPaidGhs ?? 0}
          loading={earningsLoading || payoutsLoading || (!roster && !rosterError)}
          error={earningsError}
        />

        {/* Referral link + commission */}
        <div className={`${glass} mt-6 rounded-3xl p-5 sm:p-6`}>
          <AnimatedHeading as="h2" className="flex items-center gap-2 font-bold"><Wallet className="size-4 text-emerald-300" /> Your referral link</AnimatedHeading>
          <p className="mt-1 text-xs text-slate-500">
            Share this link. When a client submits a brief through it and the job is paid, you earn {earnings ? `${earnings.commissionPercent}%` : 'a commission'} of the job price.
          </p>
          {earningsError ? (
            <p role="alert" className="mt-4 text-sm text-rose-300">{earningsError}</p>
          ) : !earnings ? (
            <p className="mt-4 text-sm text-slate-500">Loading…</p>
          ) : (
            <>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={referralLink}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Your referral link"
                  className="h-11 flex-1 rounded-xl border border-white/10 bg-black/20 px-4 font-mono text-xs text-cyan-100 outline-none"
                />
                <button
                  onClick={copyLink}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-200"
                >
                  {copied ? <><Check className="size-4" /> Copied</> : <><Copy className="size-4" /> Copy link</>}
                </button>
              </div>
              <QrPosterButton link={referralLink} code={earnings.referralCode} name={user.name || ''} />
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  ['Briefs referred', String(earnings.referred)],
                  ['Paid jobs', String(earnings.paidCount)],
                  ['Commission', `${earnings.commissionPercent}%`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-[11px] text-slate-500">{label}</p>
                    <p className="mt-2 text-lg font-bold">{value}</p>
                  </div>
                ))}
              </div>
              <PromoLinks code={earnings.referralCode} origin={origin} />
            </>
          )}
        </div>

        {/* Sub-agent invite + anonymized roster */}
        <div className={`${glass} mt-6 rounded-3xl p-5 sm:p-6`}>
          <AnimatedHeading as="h2" className="flex items-center gap-2 font-bold"><Network className="size-4 text-violet-300" /> Invite sub-agents</AnimatedHeading>
          <p className="mt-1 text-xs text-slate-500">Share this link. The network stops at two levels, and your overrides come only from Gemini Nexus margin — never from a sub-agent&apos;s pay or the specialist&apos;s fee.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={inviteLink}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Your sub-agent invite link"
              className="h-11 flex-1 rounded-xl border border-white/10 bg-black/20 px-4 font-mono text-xs text-cyan-100 outline-none"
            />
            <button type="button" onClick={() => copy(inviteLink, setUplineCopied)} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-300 px-4 text-sm font-bold text-slate-950 hover:bg-violet-200">
              {uplineCopied ? <><Check className="size-4" /> Copied</> : <><Copy className="size-4" /> Copy invite</>}
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Override earnings: <strong className="text-emerald-300">GHS {(payoutData?.overridePaidGhs ?? 0).toFixed(2)}</strong> · funded from Gemini Nexus platform margin.
          </p>
        </div>

        <SubagentRoster roster={roster} error={rosterError} />

        <div className="mt-6">
          <CampaignCards clientLink={referralLink} subAgentLink={inviteLink} />
        </div>

        {/* Assignments (from admins) */}
        <div className={`${glass} mt-6 rounded-3xl p-5 sm:p-6`}>
          <AnimatedHeading as="h2" className="font-bold">My assignments</AnimatedHeading>
          <p className="mt-1 text-xs text-slate-500">Jobs an admin gave you, with the price and your commission. Commission is earned when the job is marked paid.</p>
          {!earnings ? (
            <p className="mt-4 text-sm text-slate-500">Loading…</p>
          ) : earnings.items.filter((i) => i.assignedToMe || i.referredByMe).length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No assignments yet. An admin will assign work to you.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {earnings.items.map((item) => (
                <li key={item.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white" title={item.title}>{item.title}</span><span className="text-[11px] text-slate-500"><span className="font-mono text-cyan-300/80">{item.ticketId}</span> · {item.serviceType}</span></span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] ${item.paidAt ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{item.paidAt ? 'Paid' : item.status || 'Pending'}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {[item.assignedToMe ? 'Assigned to you' : null, item.referredByMe ? 'Your referral' : null, item.scope, item.urgency ? urgencyLabel(item.urgency) : null].filter(Boolean).join(' · ')}
                  </p>
                  {item.briefDetails && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">{item.briefDetails}</p>}
                  <div className="mt-3 flex flex-wrap gap-4 border-t border-white/10 pt-3 text-xs">
                    {item.priceGhs && <span className="text-slate-400">Job price <strong className="text-white">GHS {Number(item.priceGhs).toFixed(2)}</strong></span>}
                    <span className="text-slate-400">Your commission <strong className={item.paidAt ? 'text-emerald-300' : 'text-amber-200'}>{item.myCommission ? `GHS ${item.myCommission.toFixed(2)}` : 'set when an admin prices it'}</strong></span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <CommissionBreakdown
          items={earnings?.items ?? []}
          overridePaidGhs={payoutData?.overridePaidGhs ?? 0}
          loading={earningsLoading}
          error={earningsError}
        />

        <details className={`${glass} mt-6 rounded-2xl p-5 text-sm text-slate-300`}>
          <summary className="cursor-pointer font-bold text-cyan-200">How your commission is calculated</summary>
          <p className="mt-3 text-xs leading-6 text-slate-400">
            When a classmate submits a brief through your referral link and pays for the finished job, the direct commission shown on that ticket is yours. A ticket is only Paid Out after payment is recorded; Delivered &amp; Cleared means delivery was confirmed and the commission is ready for payout. If you invited a sub-agent, an upline override can be earned from that job, but only out of the Gemini Nexus platform margin. It never comes out of the specialist&apos;s pay or the referring agent&apos;s direct commission.
          </p>
        </details>

        <PayoutHistory
          payouts={payoutData?.payouts ?? null}
          totalPaidGhs={payoutData?.totalPaidGhs ?? 0}
          agentName={user.name || ''}
        />

        <div className="mt-6"><Leaderboard compact /></div>

        <div className="mt-6"><Announcements role={user.role} field={user.field} limit={5} /></div>

        <a href="/" className="mt-6 inline-flex items-center gap-2 text-xs text-slate-500 hover:text-white">
          <Zap className="size-4" /> View Site
        </a>
      </div>
    </main>
  )
}
