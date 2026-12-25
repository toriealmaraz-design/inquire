'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Loader2, PauseCircle, PlayCircle, Send, X } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, dangerButton, formatDate, formatGhs, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'

type Application = {
  id: number
  name: string
  email: string
  role: string | null
  status: string
  field: string | null
  createdAt: string
  referrerStatus: string
  workerStatus: string
  workerProfile: Record<string, unknown> | null
  referrerProfile: Record<string, unknown> | null
  profile: Record<string, unknown> | null
  applicationNote: string | null
  commissionRatePercent: string | null
  specialistRatePercent: string | null
  payoutMethod: string | null
  payoutLast3: string | null
}

type Person = {
  id: number
  name: string
  email: string
  role: string | null
  status: string
  field: string | null
  created_at: string
  referrer_status: string
  worker_status: string
  commission_rate_percent: string | null
  specialist_rate_percent: string | null
  active_tickets: number
  worker_earnings_ghs: number
  referral_count: number
  paid_referrals: number
  referral_earnings_ghs: number
  ratings_count: number
  avg_rating: number | null
  nominated_at: string | null
  nomination_reason: string | null
}

const th = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const thNum = 'px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const td = 'px-4 py-3 text-sm text-slate-200'
const tdNum = 'px-4 py-3 text-right text-sm tabular-nums text-slate-200'

function ModeChip({ label, status }: { label: string; status: string }) {
  const tone = status === 'approved'
    ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200'
    : status === 'pending'
      ? 'border-amber-300/30 bg-amber-300/10 text-amber-200'
      : status === 'suspended'
        ? 'border-rose-300/30 bg-rose-300/10 text-rose-200'
        : status === 'rejected'
          ? 'border-white/15 bg-white/[0.04] text-slate-400'
          : 'border-white/10 bg-white/[0.02] text-slate-500'
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`}>{label}: {status}</span>
}

const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') as string[] : [])

export function PeoplePanel() {
  const [applications, setApplications] = useState<Application[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [appError, setAppError] = useState('')
  const [peopleError, setPeopleError] = useState('')
  const [degraded, setDegraded] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [reasons, setReasons] = useState<Record<number, string>>({})
  const [rateInputs, setRateInputs] = useState<Record<number, { commission: string; specialist: string }>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setAppError('')
    setPeopleError('')
    setDegraded(null)
    const [appRes, peopleRes] = await Promise.all([
      fetch('/api/admin/applications').catch(() => null),
      fetch('/api/admin/people').catch(() => null),
    ])
    if (!appRes) {
      setAppError('Could not load applications.')
    } else {
      const appData = await appRes.json().catch(() => ({}))
      if (!appRes.ok) setAppError(appData.error || 'Could not load applications.')
      else {
        setApplications(Array.isArray(appData.rows) ? appData.rows : [])
        if (appData.degraded) setDegraded(String(appData.missing || 'Some database setup is missing.'))
      }
    }
    if (!peopleRes) {
      setPeopleError('Could not load people.')
    } else {
      const peopleData = await peopleRes.json().catch(() => ({}))
      if (!peopleRes.ok) setPeopleError(peopleData.detail || peopleData.error || 'Could not load people.')
      else {
        setPeople(Array.isArray(peopleData.rows) ? peopleData.rows : [])
        if (peopleData.degraded) setDegraded(String(peopleData.missing || 'Some database setup is missing.'))
      }
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const act = async (key: string, userId: number, body: Record<string, unknown>, success: string) => {
    setBusyId(key)
    setNotice('')
    try {
      const response = await fetch(`/api/admin/applications/${userId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save that change.')
      setNotice(success)
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save that change.')
    } finally {
      setBusyId(null)
    }
  }

  const nominate = async (person: Person) => {
    const reason = window.prompt(`Nomination reason for ${person.name} (promotion review):`)
    if (!reason?.trim()) return
    setBusyId(`nom-${person.id}`)
    setNotice('')
    try {
      const response = await fetch(`/api/admin/people/${person.id}/nominate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not nominate.')
      setNotice(`${person.name} nominated for promotion review.`)
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not nominate.')
    } finally {
      setBusyId(null)
    }
  }

  const reasonFor = (id: number) => (reasons[id] || '').trim()
  const ratesFor = (id: number, c: string | null, s: string | null) => rateInputs[id] || { commission: c || '', specialist: s || '' }

  if (loading) return <LoadingState label="Loading applications and people…" />

  return (
    <div className="mt-6 flex flex-col gap-4">
      {notice && <p role="status" className="rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{notice}</p>}
      {degraded && (
        <p role="alert" className="rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3 py-2 text-xs leading-5 text-amber-100">
          Some figures are unavailable because part of the database setup has not been applied yet.
          Open <a href="/dashboard/help?slug=security" className="underline">Help → Setup checklist</a> to see which SQL sections are missing.
          <span className="mt-0.5 block text-[11px] text-amber-200/70">{degraded}</span>
        </p>
      )}

      <section className={`${panel} p-5`} aria-label="Applications queue">
        <h3 className="text-base font-bold text-white">Applications</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">People waiting for a mode decision. Approving a worker also grants specialist access; referrers are approved automatically once their email is verified, unless suspended here.</p>
        {appError ? (
          <div role="alert" className="mt-4 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs leading-5 text-rose-200">
            {appError}{' '}
            <button type="button" onClick={load} className="font-bold underline">Retry</button>
          </div>
        ) : applications.length === 0 ? (
          <EmptyState title="No applications waiting" hint="New sign-ups that choose Referrer or Worker will appear here." />
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {applications.map((app) => {
              const wp = app.workerProfile || {}
              const rp = app.referrerProfile || {}
              const prof = app.profile || {}
              const rates = ratesFor(app.id, app.commissionRatePercent, app.specialistRatePercent)
              return (
                <li key={app.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white">{app.name} <span className="font-normal text-slate-400">· {app.email}</span></p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Applied {formatDate(app.createdAt)}
                        {typeof prof.phone === 'string' && prof.phone ? ` · ${prof.phone}` : ''}
                        {typeof prof.city === 'string' && prof.city ? ` · ${prof.city}` : ''}
                      </p>
                    </div>
                    <span className="flex flex-wrap gap-1.5">
                      <ModeChip label="Referrer" status={app.referrerStatus} />
                      <ModeChip label="Worker" status={app.workerStatus} />
                    </span>
                  </div>

                  {app.workerStatus === 'pending' && (
                    <div className="mt-3 text-xs leading-5 text-slate-300">
                      <p><strong className="text-slate-100">Worker:</strong> lanes {(wp.lanes as string[])?.join(', ') || '—'} · skills {(wp.skills as string[])?.join(', ') || '—'}</p>
                      {typeof wp.portfolio === 'string' && wp.portfolio && <p className="mt-0.5">Portfolio: <a href={wp.portfolio} target="_blank" rel="noreferrer" className="break-all text-cyan-300 underline">{wp.portfolio}</a></p>}
                      {typeof wp.sampleText === 'string' && wp.sampleText && <p className="mt-0.5 whitespace-pre-wrap rounded-lg bg-black/20 px-2 py-1.5">Sample: {wp.sampleText}</p>}
                      <p className="mt-0.5 text-slate-500">Experience {(wp.experienceYears as number) ?? '—'} yrs · {(wp.hoursPerWeek as number) ?? '—'} h/week · levels {(wp.levels as string[])?.join(', ') || '—'}</p>
                    </div>
                  )}
                  {app.referrerStatus === 'pending' && (
                    <p className="mt-3 text-xs leading-5 text-slate-300">
                      <strong className="text-slate-100">Referrer:</strong> shares via {strList(rp.shareChannels).join(', ') || '—'}
                      {app.payoutMethod ? ` · payout ${app.payoutMethod} •••${app.payoutLast3 || ''}` : ''}
                    </p>
                  )}
                  {app.applicationNote && (
                    <p className="mt-2 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] px-3 py-2 text-xs leading-5 text-amber-100">Last admin message: {app.applicationNote}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      value={reasons[app.id] || ''}
                      onChange={(e) => setReasons((cur) => ({ ...cur, [app.id]: e.target.value }))}
                      placeholder="Reason (for reject / more info)"
                      aria-label={`Reason for ${app.name}`}
                      className={`${input} !w-64`}
                    />
                    {app.workerStatus === 'pending' && (
                      <>
                        <button type="button" disabled={busyId === `w-${app.id}`} onClick={() => act(`w-${app.id}`, app.id, { action: 'approve', mode: 'worker' }, `${app.name} approved as a Worker.`)} className={primaryButton}><Check className="size-4" /> {busyId === `w-${app.id}` ? 'Approving…' : 'Approve worker'}</button>
                        <button type="button" disabled={busyId === `w-${app.id}`} onClick={() => reasonFor(app.id) ? act(`w-${app.id}`, app.id, { action: 'reject', mode: 'worker', reason: reasonFor(app.id) }, `${app.name} declined as a Worker.`) : setNotice('Write a reason before rejecting.')} className={dangerButton}><X className="size-4" /> {busyId === `w-${app.id}` ? 'Rejecting…' : 'Reject worker'}</button>
                      </>
                    )}
                    {app.referrerStatus === 'pending' && (
                      <>
                        <button type="button" disabled={busyId === `r-${app.id}`} onClick={() => act(`r-${app.id}`, app.id, { action: 'approve', mode: 'referrer' }, `${app.name} approved as a Referrer.`)} className={primaryButton}><Check className="size-4" /> {busyId === `r-${app.id}` ? 'Approving…' : 'Approve referrer'}</button>
                        <button type="button" disabled={busyId === `r-${app.id}`} onClick={() => reasonFor(app.id) ? act(`r-${app.id}`, app.id, { action: 'reject', mode: 'referrer', reason: reasonFor(app.id) }, `${app.name} declined as a Referrer.`) : setNotice('Write a reason before rejecting.')} className={dangerButton}><X className="size-4" /> {busyId === `r-${app.id}` ? 'Rejecting…' : 'Reject referrer'}</button>
                      </>
                    )}
                    <button type="button" disabled={busyId === `m-${app.id}`} onClick={() => reasonFor(app.id) ? act(`m-${app.id}`, app.id, { action: 'ask_info', reason: reasonFor(app.id) }, `Message sent to ${app.name}.`) : setNotice('Write what you need from the applicant first.')} className={secondaryButton}><Send className="size-4" /> Ask for more info</button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-white/[0.06] pt-3">
                    <label>
                      <span className={label}>Commission % (blank = Settings rate)</span>
                      <input type="number" min={0} step="0.5" value={rates.commission} onChange={(e) => setRateInputs((cur) => ({ ...cur, [app.id]: { ...rates, commission: e.target.value } }))} className={`${input} mt-1 !w-36`} placeholder="Default" />
                    </label>
                    <label>
                      <span className={label}>Specialist fee % (blank = manual)</span>
                      <input type="number" min={0} step="0.5" value={rates.specialist} onChange={(e) => setRateInputs((cur) => ({ ...cur, [app.id]: { ...rates, specialist: e.target.value } }))} className={`${input} mt-1 !w-36`} placeholder="Manual" />
                    </label>
                    <button
                      type="button"
                      disabled={busyId === `rates-${app.id}`}
                      onClick={() => act(`rates-${app.id}`, app.id, { action: 'rates', commissionRatePercent: rates.commission.trim() === '' ? null : Number(rates.commission), specialistRatePercent: rates.specialist.trim() === '' ? null : Number(rates.specialist) }, `Rates saved for ${app.name}.`)}
                      className={secondaryButton}
                    >
                      {busyId === `rates-${app.id}` ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Save rates
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className={`${panel} overflow-hidden`} aria-label="People">
        <div className="px-5 pt-5">
          <h3 className="text-base font-bold text-white">People</h3>
          <p className="mt-1 text-xs leading-5 text-slate-400">Modes and status per person, with earnings, referrals, active tickets and ratings. Suspend or resume each mode separately.</p>
        </div>
        {peopleError ? (
          <div role="alert" className="m-5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs leading-5 text-rose-200">
            {peopleError}{' '}
            <button type="button" onClick={load} className="font-bold underline">Retry</button>
          </div>
        ) : people.length === 0 ? (
          <EmptyState title="No people yet" hint="Accounts appear here after sign-up." />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <caption className="sr-only">People with participation modes, earnings, referrals, active tickets and ratings</caption>
              <thead><tr className="border-b border-white/10">
                <th scope="col" className={th}>Person</th>
                <th scope="col" className={th}>Modes</th>
                <th scope="col" className={thNum}>Worker earnings</th>
                <th scope="col" className={thNum}>Referral earnings</th>
                <th scope="col" className={thNum}>Referrals</th>
                <th scope="col" className={thNum}>Active tickets</th>
                <th scope="col" className={thNum}>Rating</th>
                <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">Mode actions</th>
              </tr></thead>
              <tbody>
                {people.map((person) => (
                  <tr key={person.id} className="border-b border-white/[.06] align-top">
                    <td className="px-4 py-3">
                      <span className="block text-sm font-semibold text-white">{person.name}</span>
                      <span className="block text-xs text-slate-500">{person.email} · {person.role || 'no role'} · {person.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap gap-1.5">
                        <ModeChip label="Referrer" status={person.referrer_status} />
                        <ModeChip label="Worker" status={person.worker_status} />
                      </span>
                    </td>
                    <td className={tdNum}>{formatGhs(person.worker_earnings_ghs)}</td>
                    <td className={tdNum}>{formatGhs(person.referral_earnings_ghs)}</td>
                    <td className={tdNum}>{person.paid_referrals}/{person.referral_count}</td>
                    <td className={tdNum}>{person.active_tickets}</td>
                    <td className={tdNum}>{person.ratings_count ? `${Number(person.avg_rating || 0).toFixed(2)} (${person.ratings_count})` : '—'}</td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap justify-end gap-1.5">
                        {person.nominated_at && <span className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200">Nominated</span>}
                        {person.status === 'active' ? (
                          <button type="button" disabled={busyId === `pa-${person.id}`} onClick={() => { const reason = window.prompt('Reason for pausing this account:'); if (reason?.trim()) act(`pa-${person.id}`, person.id, { action: 'pause_account', reason: reason.trim() }, `${person.name}'s account paused.`) }} className={`${dangerButton} !min-h-9 !px-2.5 !text-[11px]`}><PauseCircle className="size-3.5" /> Pause account</button>
                        ) : person.status === 'disabled' ? (
                          <button type="button" disabled={busyId === `ra-${person.id}`} onClick={() => act(`ra-${person.id}`, person.id, { action: 'resume_account' }, `${person.name}'s account resumed.`)} className={`${secondaryButton} !min-h-9 !px-2.5 !text-[11px]`}><PlayCircle className="size-3.5" /> Resume account</button>
                        ) : null}
                        <button type="button" disabled={busyId === `nom-${person.id}`} onClick={() => nominate(person)} className={`${secondaryButton} !min-h-9 !px-2.5 !text-[11px]`}>Nominate for review</button>
                        {person.referrer_status === 'approved' && (
                          <button type="button" disabled={busyId === `sr-${person.id}`} onClick={() => act(`sr-${person.id}`, person.id, { action: 'suspend', mode: 'referrer' }, `${person.name}'s referrer mode suspended.`)} className={`${dangerButton} !min-h-9 !px-2.5 !text-[11px]`}><PauseCircle className="size-3.5" /> Suspend referrer</button>
                        )}
                        {person.referrer_status === 'suspended' && (
                          <button type="button" disabled={busyId === `rr-${person.id}`} onClick={() => act(`rr-${person.id}`, person.id, { action: 'resume', mode: 'referrer' }, `${person.name}'s referrer mode resumed.`)} className={`${secondaryButton} !min-h-9 !px-2.5 !text-[11px]`}><PlayCircle className="size-3.5" /> Resume referrer</button>
                        )}
                        {person.worker_status === 'approved' && (
                          <button type="button" disabled={busyId === `sw-${person.id}`} onClick={() => act(`sw-${person.id}`, person.id, { action: 'suspend', mode: 'worker' }, `${person.name}'s worker mode suspended.`)} className={`${dangerButton} !min-h-9 !px-2.5 !text-[11px]`}><PauseCircle className="size-3.5" /> Suspend worker</button>
                        )}
                        {person.worker_status === 'suspended' && (
                          <button type="button" disabled={busyId === `rw-${person.id}`} onClick={() => act(`rw-${person.id}`, person.id, { action: 'resume', mode: 'worker' }, `${person.name}'s worker mode resumed.`)} className={`${secondaryButton} !min-h-9 !px-2.5 !text-[11px]`}><PlayCircle className="size-3.5" /> Resume worker</button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
