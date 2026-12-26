'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ArrowUpRight, BarChart3, Briefcase, FileText, Clock3, Copy, Check, Wallet, Network, Gift, Link2, PauseCircle, PlayCircle, Share2, Star, User } from 'lucide-react'
import { PushPrompt } from '@/components/push-prompt'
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
import { SHARE_MESSAGE_TEMPLATE, TIKTOK_SHARE_CAPTION, fillShareTemplate } from '@/lib/share-kit'
import { DashboardShell } from '@/components/dashboard/shell'
import { StatCard } from '@/components/dashboard/stat-card'

type User = {
  id?: string
  name?: string | null
  email?: string | null
  image?: string | null
  role?: string | null
  field?: string | null
  referrerStatus?: string | null
  workerStatus?: string | null
  profile?: unknown
  workerProfile?: unknown
  payoutLast3?: string | null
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
  clicks?: number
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
  const [shareCopiedW, setShareCopiedW] = useState(false)
  const [shareCopiedT, setShareCopiedT] = useState(false)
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

  const referralLink = earnings && origin ? `${origin}/r/${earnings.referralCode}` : ''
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
  const canRefer = user.referrerStatus === 'approved'
  const canWork = user.workerStatus === 'approved'
  const sectionIds: Record<string, string> = {
    Overview: 'agent-overview',
    Referrals: 'agent-referrals',
    Network: 'agent-network',
    Assignments: 'agent-assignments',
    Payouts: 'agent-payouts',
    'My work': 'agent-work',
    Profile: 'agent-profile',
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
        ...(canRefer ? [
          { label: 'Referrals', icon: Gift, hint: 'Share links and campaigns' },
          { label: 'Network', icon: Network, hint: 'Sub-agents and overrides' },
        ] : []),
        ...(canWork ? [{ label: 'My work', icon: Briefcase, hint: 'Assigned tickets and fees' }] : []),
        { label: 'Assignments', icon: FileText, hint: 'Work assigned by admins' },
        ...(canRefer ? [{ label: 'Payouts', icon: Wallet, hint: 'Payment history' }] : []),
        { label: 'Profile', icon: User, hint: 'Modes, payout and preferences' },
      ]}
      active={activeSection}
      onSelect={handleNav}
      user={user}
      onSignOut={handleSignOut}
      actions={
        <>
          <a href="/onboarding" className="portal-focus inline-flex min-h-11 items-center gap-2 rounded-xl border border-[rgba(120,208,237,0.22)] bg-white/[.03] px-4 text-xs font-semibold text-[var(--ice)] transition hover:border-[var(--c3)]/40 hover:text-[var(--c4)]">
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

      <section id="agent-referrals" className={`scroll-mt-24 ${canRefer ? '' : 'hidden'}`}>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--c4)]">Growth</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ice)]">Referral hub</h2>
            <p className="mt-1 text-xs text-[#C9DFE8]">Share your link, track referred briefs, and see the commission each job carries.</p>
          </div>
          <span className="rounded-full border border-[rgba(120,208,237,0.22)] bg-white/[.03] px-3 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-[#C9DFE8]">{earnings ? `${earnings.commissionPercent}% commission` : 'Commission loading'}</span>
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
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Briefs referred', String(earnings.referred)],
                  ['Paid jobs', String(earnings.paidCount)],
                  ['Link clicks', String(earnings.clicks ?? 0)],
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

      <section id="agent-network" className={`scroll-mt-24 ${canRefer ? '' : 'hidden'}`}>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--c4)]">Team</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ice)]">Your network</h2>
            <p className="mt-1 text-xs text-[#C9DFE8]">Invite sub-agents and watch overrides accrue from platform margin only.</p>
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

      {canWork && <WorkerSection />}

      <section id="agent-assignments" className="scroll-mt-24">
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--c4)]">Delivery</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ice)]">Assignments</h2>
            <p className="mt-1 text-xs text-[#C9DFE8]">Work routed to you by admins, with the job price and your commission.</p>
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

      <section id="agent-payouts" className={`scroll-mt-24 ${canRefer ? '' : 'hidden'}`}>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--c4)]">Money</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ice)]">Payouts and standing</h2>
            <p className="mt-1 text-xs text-[#C9DFE8]">Withdrawal history, the monthly referral contest, and announcements.</p>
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

      {canRefer && (
        <section id="agent-sharekit" className="scroll-mt-24">
          <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--c4)]">Share kit</p>
              <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ice)]">Ready-to-share messages</h2>
              <p className="mt-1 text-xs text-[#C9DFE8]">Guidance, structuring, debugging and formatting support — your link is already included.</p>
            </div>
          </div>
          <div className={`${glass} mt-4 grid gap-4 rounded-3xl p-5 sm:p-6 lg:grid-cols-2`}>
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-white"><Share2 className="size-4 text-emerald-300" /> Share message</p>
              <p className="mt-2 whitespace-pre-wrap rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm leading-6 text-slate-200">{fillShareTemplate(SHARE_MESSAGE_TEMPLATE, referralLink)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => copy(fillShareTemplate(SHARE_MESSAGE_TEMPLATE, referralLink), setShareCopiedW)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-300 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-200">
                  {shareCopiedW ? <><Check className="size-4" /> Copied</> : <><Copy className="size-4" /> Copy message</>}
                </button>
                <button type="button" onClick={() => { const text = fillShareTemplate(SHARE_MESSAGE_TEMPLATE, referralLink); if (navigator.share) { void navigator.share({ text }).catch(() => {}) } else void copy(text, setShareCopiedW) }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-300/10 px-4 text-xs font-bold text-emerald-100 hover:bg-emerald-300/20">
                  <Share2 className="size-4" /> Share…
                </button>
              </div>
            </div>
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-white"><Share2 className="size-4 text-violet-300" /> TikTok caption</p>
              <p className="mt-2 whitespace-pre-wrap rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm leading-6 text-slate-200">{fillShareTemplate(TIKTOK_SHARE_CAPTION, referralLink)}</p>
              <button type="button" onClick={() => copy(fillShareTemplate(TIKTOK_SHARE_CAPTION, referralLink), setShareCopiedT)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-300 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-200">
                {shareCopiedT ? <><Check className="size-4" /> Copied</> : <><Copy className="size-4" /> Copy caption</>}
              </button>
            </div>
          </div>
        </section>
      )}

      <ProfileSection user={user} />
    </DashboardShell>
  )
}


type WorkerTicket = {
  id: number
  ticketId: string
  serviceType: string
  category: string
  title: string | null
  status: string | null
  dueAt: string | null
  deadlineLabel?: string | null
  deadlineRelative?: string | null
  priceGhs: string | null
  specialistFeeGhs: string | null
  paidAt: string | null
  payoutReference: string | null
  settlementDate: string | null
}

function WorkerSection() {
  const [data, setData] = useState<{ tickets: WorkerTicket[]; feesEarnedGhs: number; feesPaidGhs: number; feesAwaitingGhs: number; avgRating: number | null; ratingsCount: number } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/agent/tickets')
      .then(async (r) => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(d.error || 'Could not load your work.')
        setData(d)
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your work.'))
  }, [])

  const now = Date.now()
  return (
    <section id="agent-work" className="scroll-mt-24">
      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--c4)]">Delivery</p>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ice)]">My work</h2>
          <p className="mt-1 text-xs text-[#C9DFE8]">Tickets assigned to you, your specialist fees, and your rating.</p>
        </div>
      </div>
      <div className={`${glass} mt-4 rounded-3xl p-5 sm:p-6`}>
        {error ? (
          <p role="alert" className="text-sm text-rose-300">{error}</p>
        ) : !data ? (
          <p className="text-sm text-slate-500">Loading your work…</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {[
                ['Fees earned', `GHS ${data.feesEarnedGhs.toFixed(2)}`],
                ['Settled', `GHS ${data.feesPaidGhs.toFixed(2)}`],
                ['Awaiting settlement', `GHS ${data.feesAwaitingGhs.toFixed(2)}`],
                ['Average rating', data.avgRating !== null ? `${data.avgRating.toFixed(2)} (${data.ratingsCount})` : 'No ratings yet'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="mt-2 text-lg font-bold tabular-nums">{value}</p>
                </div>
              ))}
            </div>
            {data.tickets.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No tickets assigned yet. An admin will route work to you.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {data.tickets.map((t) => {
                  const overdue = !!t.dueAt && !t.paidAt && new Date(t.dueAt).getTime() < now && !/delivered|paid/i.test(t.status || '')
                  return (
                    <li key={t.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-white" title={t.title || ''}>{t.title || t.serviceType}</span>
                          <span className="text-[11px] text-slate-500"><span className="font-mono text-cyan-300/80">{t.ticketId}</span> · {t.serviceType}</span>
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] ${t.paidAt ? 'bg-emerald-500/15 text-emerald-300' : overdue ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-500/15 text-amber-300'}`}>{t.paidAt ? 'Paid' : overdue ? 'Overdue' : t.status || 'Pending'}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Due {t.deadlineLabel ? `${t.deadlineLabel}${t.deadlineRelative ? ` · ${t.deadlineRelative}` : ''}` : t.dueAt ? new Date(t.dueAt).toLocaleString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'no deadline'}
                        {t.specialistFeeGhs ? ` · fee GHS ${Number(t.specialistFeeGhs).toFixed(2)}` : ''}
                        {t.settlementDate ? ' · settled' : t.paidAt ? ' · awaiting settlement' : ''}
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function ProfileSection({ user }: { user: User }) {
  const profile = (user.profile && typeof user.profile === 'object' ? user.profile : {}) as Record<string, unknown>
  const workerProfile = (user.workerProfile && typeof user.workerProfile === 'object' ? user.workerProfile : {}) as Record<string, unknown>
  const prefs = (profile.notificationPrefs && typeof profile.notificationPrefs === 'object' ? profile.notificationPrefs : {}) as Record<string, unknown>
  const [prefState, setPrefState] = useState({
    briefFromLink: prefs.briefFromLink !== false,
    ticketAssigned: prefs.ticketAssigned !== false,
    payoutSent: prefs.payoutSent !== false,
  })
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [modeBusy, setModeBusy] = useState('')
  const [notice, setNotice] = useState('')

  const referrerStatus = user.referrerStatus || 'none'
  const workerStatus = user.workerStatus || 'none'
  const items: { label: string; done: boolean }[] = [
    { label: 'Add your phone number (private)', done: !!profile.phone },
    { label: 'Add your city or town', done: !!profile.city },
    { label: 'Add a short bio', done: !!profile.bio },
    { label: 'Add a profile photo', done: !!profile.photoUrl },
  ]
  if (workerStatus !== 'none') {
    items.push(
      { label: 'Choose your work lanes', done: Array.isArray(workerProfile.lanes) && (workerProfile.lanes as unknown[]).length > 0 },
      { label: 'Pick at least two skills', done: Array.isArray(workerProfile.skills) && (workerProfile.skills as unknown[]).length >= 2 },
      { label: 'Add a portfolio or sample link', done: !!workerProfile.portfolio || !!workerProfile.sampleText },
    )
  }
  if (referrerStatus !== 'none') {
    items.push(
      { label: 'Add your payout details', done: !!user.payoutLast3 },
      { label: 'Choose how you share your link', done: Array.isArray((user as { referrerProfile?: unknown }).referrerProfile) === false && !!((user as { referrerProfile?: Record<string, unknown> }).referrerProfile?.shareChannels) },
    )
  }
  const doneCount = items.filter((i) => i.done).length
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 100

  const modeAction = async (mode: 'referrer' | 'worker', action: 'pause' | 'resume') => {
    setModeBusy(mode + action)
    setNotice('')
    try {
      const response = await fetch('/api/agent/modes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, action }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not update your mode.')
      window.location.reload()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not update your mode.')
      setModeBusy('')
    }
  }

  const savePrefs = async () => {
    setSavingPrefs(true)
    setNotice('')
    try {
      const response = await fetch('/api/agent/prefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefs: prefState }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save preferences.')
      setNotice('Notification preferences saved.')
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save preferences.')
    } finally {
      setSavingPrefs(false)
    }
  }

  const modeRow = (mode: 'referrer' | 'worker', label: string, status: string, applyText: string) => (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <span className="text-sm text-slate-200">
        <strong className="text-white">{label}</strong>{' '}
        <span className="capitalize text-slate-400">{status === 'none' ? 'not joined' : status}</span>
      </span>
      <span className="inline-flex flex-wrap gap-2">
        {(status === 'none' || status === 'rejected') && (
          <a href="/onboarding" className="inline-flex min-h-11 items-center rounded-xl bg-cyan-300 px-3 text-xs font-bold text-slate-950 hover:bg-cyan-200">{applyText}</a>
        )}
        {status === 'approved' && (
          <button type="button" disabled={modeBusy === mode + 'pause'} onClick={() => modeAction(mode, 'pause')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-rose-300/40 hover:text-rose-200">
            <PauseCircle className="size-4" /> Pause {mode}
          </button>
        )}
        {status === 'suspended' && (
          <button type="button" disabled={modeBusy === mode + 'resume'} onClick={() => modeAction(mode, 'resume')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-3 text-xs font-bold text-cyan-100 hover:bg-cyan-300/20">
            <PlayCircle className="size-4" /> Resume {mode}
          </button>
        )}
        {status === 'pending' && <span className="inline-flex min-h-11 items-center text-xs text-amber-200">Application under review</span>}
      </span>
    </div>
  )

  return (
    <section id="agent-profile" className="scroll-mt-24">
      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--c4)]">Account</p>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ice)]">Profile &amp; modes</h2>
          <p className="mt-1 text-xs text-[#C9DFE8]">How you take part, what is still missing, and what you get notified about.</p>
        </div>
      </div>

      <div className={`${glass} mt-4 rounded-3xl p-5 sm:p-6`}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-white">Profile completeness</p>
          <p className="text-xs tabular-nums text-slate-400">{pct}%</p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness">
          <div className="h-full rounded-full bg-[var(--c3)]" style={{ width: `${pct}%` }} />
        </div>
        {items.some((i) => !i.done) ? (
          <ul className="mt-3 space-y-1 text-xs leading-5 text-slate-400">
            {items.filter((i) => !i.done).map((i) => <li key={i.label}>• {i.label}</li>)}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-emerald-300">Your profile looks complete.</p>
        )}
        <a href="/onboarding" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-cyan-100">
          Edit profile
        </a>

        <div className="mt-5 flex flex-col gap-2">
          {modeRow('referrer', 'Referrer', referrerStatus, 'Start referring')}
          {modeRow('worker', 'Worker', workerStatus, 'Apply to work')}
          <p className="text-xs text-slate-500">
            Payout: {user.payoutLast3 ? `Mobile Money •••${user.payoutLast3}` : 'not set yet'}
            {' · '}Joining is free, and you can pause a mode any time.
          </p>
        </div>

        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="text-sm font-bold text-white">Notification preferences</p>
          <div className="mt-2 flex flex-col gap-1">
            {([
              ['briefFromLink', 'New brief from my link'],
              ['ticketAssigned', 'A ticket is assigned to me'],
              ['payoutSent', 'A payout is sent to me'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 text-sm text-slate-200 hover:bg-white/[0.03]">
                <input
                  type="checkbox"
                  checked={prefState[key]}
                  onChange={(e) => setPrefState((cur) => ({ ...cur, [key]: e.target.checked }))}
                  className="size-5 accent-cyan-400"
                />
                {label}
              </label>
            ))}
          </div>
          <button type="button" disabled={savingPrefs} onClick={savePrefs} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-300 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-50">
            {savingPrefs ? 'Saving…' : 'Save preferences'}
          </button>
          {notice && <p role="status" className="mt-2 text-xs text-cyan-200">{notice}</p>}
        </div>
      </div>
    </section>
  )
}

