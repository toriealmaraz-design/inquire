'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ArrowUpRight, BarChart3, FileText, Clock3, Copy, Check, Wallet, Network, Gift } from 'lucide-react'
import { PushPrompt } from '@/components/push-prompt'
import { NotificationBell } from '@/components/notification-bell'
import { Announcements } from '@/components/announcements'
import { ReferralLeaderboardLive } from '@/components/referral-leaderboard-live'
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
import { DashboardShell } from '@/components/dashboard/shell'
import { StatCard } from '@/components/dashboard/stat-card'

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
  const [activeSection, setActiveSection] = useState('Overview')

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

  const firstName = user.name?.trim().split(/\s+/)[0]
  const sectionIds: Record<string, string> = {
    Overview: 'agent-overview',
    Referrals: 'agent-referrals',
    Network: 'agent-network',
    Assignments: 'agent-assignments',
    Payouts: 'agent-payouts',
  }
  const handleNav = (label: string) => {
    setActiveSection(label)
    document.getElementById(sectionIds[label] ?? 'agent-overview')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <DashboardShell
      product="Agent console"
      roleLabel="Agent workspace"
      title={firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
      subtitle="Your assignments, referral earnings, and payout status in one place. Every figure here is tied to your verified agent account."
      nav={[
        { label: 'Overview', icon: BarChart3, hint: 'Earnings and streak' },
        { label: 'Referrals', icon: Gift, hint: 'Share links and campaigns' },
        { label: 'Network', icon: Network, hint: 'Sub-agents and overrides' },
        { label: 'Assignments', icon: FileText, hint: 'Work assigned by admins' },
        { label: 'Payouts', icon: Wallet, hint: 'Payment history' },
      ]}
      active={activeSection}
      onSelect={handleNav}
      user={user}
      onSignOut={handleSignOut}
      topbarExtra={<NotificationBell />}
      actions={
        <>
          <a href="/onboarding" className="portal-focus inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#1B2A40] bg-white/[.03] px-4 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#00F0FF]/40 hover:text-[#00F0FF]">
            Edit skills profile <ArrowUpRight className="size-3.5" />
          </a>
          <a href="/complaints" className="portal-focus inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/[.07] px-4 text-xs font-semibold text-amber-200 transition hover:bg-amber-300/15">
            Lodge a complaint
          </a>
        </>
      }
    >
      <RoleWatcher role={user.role} field={user.field} />
      <div className="mt-5"><PushPrompt showTest /></div>

      <section id="agent-overview" className="scroll-mt-24">
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Assignments" value={earnings?.assignedCount ?? 0} hint="Jobs an admin routed to you" icon={FileText} tone="violet" pill="workload" />
          <StatCard label="Pending clearance" value={`GHS ${(earnings?.pendingEarnings ?? 0).toFixed(2)}`} hint="In-progress tickets, not yet cleared" icon={Clock3} tone="amber" pill="in flight" />
          <StatCard label="Available for MoMo withdrawal" value={`GHS ${(earnings?.totalEarned ?? 0).toFixed(2)}`} hint="Cleared paid referrals and assignments" icon={Wallet} tone="emerald" pill="cleared" />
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
      </section>

      <section id="agent-referrals" className="scroll-mt-24">
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#00F0FF]">Growth</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#F8FAFC]">Referral hub</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">Share your link, track referred briefs, and see the commission each job carries.</p>
          </div>
          <span className="rounded-full border border-[#1B2A40] bg-white/[.03] px-3 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-[#94A3B8]">{earnings ? `${earnings.commissionPercent}% commission` : 'Commission loading'}</span>
        </div>

        <div className={`${glass} mt-4 rounded-3xl p-5 sm:p-6`}>
          <AnimatedHeading as="h3" className="flex items-center gap-2 font-bold"><Wallet className="size-4 text-emerald-300" /> Your referral link</AnimatedHeading>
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
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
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

        <div className="mt-4">
          <CampaignCards clientLink={referralLink} subAgentLink={inviteLink} />
        </div>
      </section>

      <section id="agent-network" className="scroll-mt-24">
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#00F0FF]">Team</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#F8FAFC]">Your network</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">Invite sub-agents and watch overrides accrue from platform margin only.</p>
          </div>
        </div>

        <div className={`${glass} mt-4 rounded-3xl p-5 sm:p-6`}>
          <AnimatedHeading as="h3" className="flex items-center gap-2 font-bold"><Network className="size-4 text-violet-300" /> Invite sub-agents</AnimatedHeading>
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
      </section>

      <section id="agent-assignments" className="scroll-mt-24">
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#00F0FF]">Delivery</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#F8FAFC]">Assignments</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">Work routed to you by admins, with the job price and your commission.</p>
          </div>
        </div>

        <div className={`${glass} mt-4 rounded-3xl p-5 sm:p-6`}>
          <AnimatedHeading as="h3" className="font-bold">My assignments</AnimatedHeading>
          <p className="mt-1 text-xs text-slate-500">Commission is earned when the job is marked paid.</p>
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

        <details className={`${glass} mt-4 rounded-2xl p-5 text-sm text-slate-300`}>
          <summary className="cursor-pointer font-bold text-cyan-200">How your commission is calculated</summary>
          <p className="mt-3 text-xs leading-6 text-slate-400">
            When a classmate submits a brief through your referral link and pays for the finished job, the direct commission shown on that ticket is yours. A ticket is only Paid Out after payment is recorded; Delivered &amp; Cleared means delivery was confirmed and the commission is ready for payout. If you invited a sub-agent, an upline override can be earned from that job, but only out of the Gemini Nexus platform margin. It never comes out of the specialist&apos;s pay or the referring agent&apos;s direct commission.
          </p>
        </details>
      </section>

      <section id="agent-payouts" className="scroll-mt-24">
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#00F0FF]">Money</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#F8FAFC]">Payouts and standing</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">Withdrawal history, the monthly referral contest, and announcements.</p>
          </div>
        </div>

        <PayoutHistory
          payouts={payoutData?.payouts ?? null}
          totalPaidGhs={payoutData?.totalPaidGhs ?? 0}
          agentName={user.name || ''}
        />

        <div className="mt-4"><ReferralLeaderboardLive currentUserName={user.name || ''} onInvite={() => document.getElementById('agent-referrals')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} /></div>

        <div className="mt-4"><Announcements role={user.role} field={user.field} limit={5} /></div>
      </section>
    </DashboardShell>
  )
}
