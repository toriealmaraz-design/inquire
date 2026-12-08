'use client'

import { useEffect, useState } from 'react'
import { Bell, Check, Loader2, RotateCcw, Save, Wallet, Wrench } from 'lucide-react'
import { ErrorState, LoadingState, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'
import type { PricingConfig } from '@/lib/quote'
import type { NotificationConfig } from '@/lib/notifications'
import type { OperationsConfig } from '@/lib/operations'

export function SettingsPanel({ canEditPayments = false }: { canEditPayments?: boolean }) {
  const [pricing, setPricing] = useState<PricingConfig | null>(null)
  const [defaults, setDefaults] = useState<{ pricingConfig: PricingConfig; notificationConfig: NotificationConfig } | null>(null)
  const [notifications, setNotifications] = useState<NotificationConfig | null>(null)
  const [operations, setOperations] = useState<OperationsConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    fetch('/api/admin/settings')
      .then(async (response) => {
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'Could not load settings.')
        setPricing(data.pricingConfig)
        setNotifications(data.notificationConfig)
        setOperations(data.operationsConfig || { revisionRoundsIncluded: 2, anonymizeClosedAfterMonths: 12 })
        setDefaults(data.defaults)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load settings.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const save = async () => {
    if (!pricing || !notifications || !operations) return
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pricingConfig: pricing, notificationConfig: notifications, operationsConfig: operations }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save settings.')
      setPricing(data.pricingConfig)
      setNotifications(data.notificationConfig)
      if (data.operationsConfig) setOperations(data.operationsConfig)
      setNotice('Settings saved. New quotes and alerts use these values immediately.')
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save settings.')
    } finally {
      setBusy(false)
    }
  }

  const updateCategory = (index: number, key: 'lowRate' | 'highRate', value: string) => {
    if (!pricing) return
    const next = structuredClone(pricing)
    next.categories[index][key] = Number(value)
    setPricing(next)
  }

  const updateDeadline = (index: number, value: string) => {
    if (!pricing) return
    const next = structuredClone(pricing)
    next.deadlines[index].multiplier = Number(value)
    setPricing(next)
  }

  const updateLevel = (level: string, value: string) => {
    if (!pricing) return
    setPricing({ ...pricing, levels: { ...pricing.levels, [level]: Number(value) } })
  }

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Pricing and notifications</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">Change rates, deadline multipliers, and alert options without touching code. The quote builder and public estimator read the same values.</p>
          </div>
          <div className="flex gap-2">
            {defaults && <button type="button" onClick={() => setPricing(defaults.pricingConfig)} className={secondaryButton}><RotateCcw className="size-4" /> Reset pricing</button>}
            <button type="button" onClick={save} disabled={busy || !pricing || !notifications} className={primaryButton}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save settings</button>
          </div>
        </div>
        {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs text-cyan-100">{notice}</p>}
      </section>

      {loading ? <LoadingState label="Loading settings…" /> : error ? <ErrorState message={error} onRetry={load} /> : pricing && notifications ? (
        <>
          <section className={`${panel} p-5`}>
            <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Wallet className="size-4 text-cyan-300" /> Lane rates</h3>
            <p className="mt-1 text-xs text-slate-400">GHS per unit. The total is rate × volume × level × deadline multiplier, rounded like the public estimator.</p>
            <div className="mt-4 max-w-full overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-left text-sm">
                <caption className="sr-only">Editable pricing rates per lane</caption>
                <thead><tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500"><th scope="col" className="py-2 pr-4">Lane</th><th scope="col" className="py-2 pr-4">Unit</th><th scope="col" className="py-2 pr-4">Low rate</th><th scope="col" className="py-2 pr-4">High rate</th></tr></thead>
                <tbody>
                  {pricing.categories.map((category, index) => (
                    <tr key={category.id} className="border-b border-white/[.06]">
                      <td className="py-2 pr-4"><span className="block font-semibold text-white">{category.title}</span><span className="block text-[10px] capitalize text-slate-500">{category.track}</span></td>
                      <td className="py-2 pr-4 text-xs capitalize text-slate-400">{category.unit}</td>
                      <td className="py-2 pr-4"><input type="number" min="0" step="0.5" value={category.lowRate} aria-label={`${category.title} low rate`} onChange={(event) => updateCategory(index, 'lowRate', event.target.value)} className={`${input} !h-10 w-24`} /></td>
                      <td className="py-2 pr-4"><input type="number" min="0" step="0.5" value={category.highRate} aria-label={`${category.title} high rate`} onChange={(event) => updateCategory(index, 'highRate', event.target.value)} className={`${input} !h-10 w-24`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label><span className={label}>Max volume per quote</span><input type="number" min="1" max="200" value={pricing.maxVolume} onChange={(event) => setPricing({ ...pricing, maxVolume: Number(event.target.value) })} className={`${input} mt-1`} /></label>
              <label><span className={label}>Citation audit add-on (GHS)</span><input type="number" min="0" value={pricing.citationAudit} onChange={(event) => setPricing({ ...pricing, citationAudit: Number(event.target.value) })} className={`${input} mt-1`} /></label>
            </div>
          </section>

          <section className={`${panel} p-5`}>
            <h3 className="text-sm font-bold text-white">Deadline multipliers</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {pricing.deadlines.map((deadline, index) => (
                <label key={deadline.value}><span className={label}>{deadline.value}</span><input type="number" min="0.1" max="5" step="0.05" value={deadline.multiplier} aria-label={`${deadline.value} multiplier`} onChange={(event) => updateDeadline(index, event.target.value)} className={`${input} mt-1`} /></label>
              ))}
            </div>
            <h3 className="mt-5 text-sm font-bold text-white">Academic level multipliers</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {Object.entries(pricing.levels).map(([level, value]) => (
                <label key={level}><span className={label}>{level}</span><input type="number" min="0.1" max="5" step="0.05" value={value} aria-label={`${level} multiplier`} onChange={(event) => updateLevel(level, event.target.value)} className={`${input} mt-1`} /></label>
              ))}
            </div>
          </section>

          <section className={`${panel} p-5`}>
            <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Bell className="size-4 text-cyan-300" /> Deadline alerts</h3>
            <p className="mt-1 text-xs text-slate-400">Dashboard alerts are always on. Email alerts are optional and require a recipient list.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                { key: 'deadline24h', label: 'Warn 24 hours before due' },
                { key: 'deadline6h', label: 'Warn 6 hours before due' },
                { key: 'email', label: 'Send email alerts' },
                { key: 'weeklyDigest', label: 'Weekly digest' },
              ].map((option) => (
                <label key={option.key} className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-slate-200">
                  <input type="checkbox" checked={Boolean(notifications[option.key as keyof NotificationConfig])} onChange={(event) => setNotifications({ ...notifications, [option.key]: event.target.checked })} className="size-4 accent-cyan-400" />
                  {option.label}
                </label>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label><span className={label}>Email recipients (comma separated)</span><input value={notifications.recipients} onChange={(event) => setNotifications({ ...notifications, recipients: event.target.value })} placeholder="ops@example.com" className={`${input} mt-1`} /></label>
            </div>
          </section>

          <section className={`${panel} p-5`}>
            <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Wrench className="size-4 text-cyan-300" /> Workflow</h3>
            <p className="mt-1 text-xs text-slate-400">Revision rounds included free per ticket. Tickets asking for revisions beyond this are flagged in the ticket drawer.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>
                <span className={label}>Revision rounds included free</span>
                <input type="number" min={0} max={20} step={1} value={operations?.revisionRoundsIncluded ?? 2} onChange={(event) => operations && setOperations({ ...operations, revisionRoundsIncluded: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Anonymize closed tickets after (months)</span>
                <input type="number" min={1} max={60} step={1} value={operations?.anonymizeClosedAfterMonths ?? 12} onChange={(event) => operations && setOperations({ ...operations, anonymizeClosedAfterMonths: Number(event.target.value) })} className={`${input} mt-1`} />
                <span className="mt-1 block text-[11px] leading-4 text-slate-500">Applied by the weekly cleanup: contact and brief text are removed, totals are kept.</span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-slate-200 sm:col-span-2">
                <input type="checkbox" checked={operations?.rolesEngineEnabled === true} onChange={(event) => operations && setOperations({ ...operations, rolesEngineEnabled: event.target.checked })} className="size-4 accent-cyan-400" />
                <span>Data-driven role engine (roles/capabilities from the database). Leave off until the matrix comparison shows no unexpected differences.</span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-slate-200 sm:col-span-2">
                <input type="checkbox" checked={operations?.laneLeadScoped === true} onChange={(event) => operations && setOperations({ ...operations, laneLeadScoped: event.target.checked })} className="size-4 accent-cyan-400" />
                <span>Lane leads use lane-scoped roles (instead of full Admin) when the role engine is on.</span>
              </label>
              <label>
                <span className={label}>Max referrer commission per person (%)</span>
                <input type="number" min={0} max={100} step={1} value={operations?.commissionRateMaxPercent ?? 25} onChange={(event) => operations && setOperations({ ...operations, commissionRateMaxPercent: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Max deliverable file size (MB)</span>
                <input type="number" min={1} max={200} step={1} value={operations?.maxDeliverableMb ?? 25} onChange={(event) => operations && setOperations({ ...operations, maxDeliverableMb: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Max deliverables per ticket (MB)</span>
                <input type="number" min={1} max={1000} step={1} value={operations?.maxTicketDeliverableMb ?? 100} onChange={(event) => operations && setOperations({ ...operations, maxTicketDeliverableMb: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Delete files after sign-off (days)</span>
                <input type="number" min={1} max={365} step={1} value={operations?.deliverableRetentionAfterSignoffDays ?? 30} onChange={(event) => operations && setOperations({ ...operations, deliverableRetentionAfterSignoffDays: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Delete files after approval if unsigned (days)</span>
                <input type="number" min={1} max={365} step={1} value={operations?.deliverableRetentionAfterApprovalDays ?? 60} onChange={(event) => operations && setOperations({ ...operations, deliverableRetentionAfterApprovalDays: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Flag reviews waiting longer than (hours)</span>
                <input type="number" min={1} max={720} step={1} value={operations?.reviewWarnHours ?? 48} onChange={(event) => operations && setOperations({ ...operations, reviewWarnHours: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
              <label>
                <span className={label}>Paystack deposit (% of quote)</span>
                <input type="number" min={5} max={100} step={1} value={operations?.depositPercent ?? 100} onChange={(event) => operations && setOperations({ ...operations, depositPercent: Number(event.target.value) })} className={`${input} mt-1`} />
                <span className="mt-1 block text-[11px] leading-4 text-slate-500">First Paystack link charges this share; the balance link charges the rest. 100 = pay in full.</span>
              </label>
              <label>
                <span className={label}>Storage plan limit (GB, 0 = auto)</span>
                <input type="number" min={0} max={100000} step={1} value={operations?.storageLimitGb ?? 0} onChange={(event) => operations && setOperations({ ...operations, storageLimitGb: Number(event.target.value) })} className={`${input} mt-1`} />
                <span className="mt-1 block text-[11px] leading-4 text-slate-500">Auto uses the plan allowance (Supabase free 1 GB, R2 free 10 GB) for the storage-health warnings.</span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-slate-200 sm:col-span-2">
                <input type="checkbox" checked={operations?.uplineOverrideEnabled === true} onChange={(event) => operations && setOperations({ ...operations, uplineOverrideEnabled: event.target.checked })} className="size-4 accent-amber-400" />
                <span>Upline override (15% of margin to the referrer’s upline). Multi-level payments can attract regulatory attention — leave off unless reviewed.</span>
              </label>
              <label>
                <span className={label}>Max specialist rate per person (% of price)</span>
                <input type="number" min={0} max={100} step={1} value={operations?.specialistRateMaxPercent ?? 70} onChange={(event) => operations && setOperations({ ...operations, specialistRateMaxPercent: Number(event.target.value) })} className={`${input} mt-1`} />
              </label>
            </div>
          </section>

          {canEditPayments && <PaymentsKeysSection />}

          <div className="flex justify-end">
            <button type="button" onClick={save} disabled={busy} className={primaryButton}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Save settings</button>
          </div>
        </>
      ) : null}
    </div>
  )
}

type PaystackKeyStatus = {
  secret: { configured: boolean; source: string | null; last4: string | null; needsReentry: boolean }
  publicKey: { configured: boolean; source: string | null; last4: string | null; needsReentry: boolean }
  webhook: { configured: boolean; source: string | null; last4: string | null; needsReentry: boolean }
  vaultUnlocked: boolean
  webhookUrlPath?: string
}

function PaymentsKeysSection() {
  const [status, setStatus] = useState<PaystackKeyStatus | null>(null)
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [testSecret, setTestSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const load = () => {
    fetch('/api/admin/payments/keys')
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (r.ok) setStatus(d) })
      .catch(() => {})
  }
  useEffect(load, [])

  const saveKey = async (kind: string) => {
    setBusy(true); setMsg('')
    try {
      const res = await fetch('/api/admin/payments/keys', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, value: inputs[kind] || '' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not save that key.')
      setInputs((cur) => ({ ...cur, [kind]: '' }))
      setMsg('Key saved encrypted. It is never shown again — only the last 4 digits.')
      if (data.secret) setStatus(data as PaystackKeyStatus)
      load()
    } catch (caught) {
      setMsg(caught instanceof Error ? caught.message : 'Could not save that key.')
    } finally { setBusy(false) }
  }

  const removeKey = async (kind: string) => {
    if (!window.confirm('Remove the saved key from the server vault?')) return
    setBusy(true); setMsg('')
    try {
      const res = await fetch('/api/admin/payments/keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not remove that key.')
      setMsg('Saved key removed.')
      load()
    } catch (caught) {
      setMsg(caught instanceof Error ? caught.message : 'Could not remove that key.')
    } finally { setBusy(false) }
  }

  const testKey = async () => {
    setBusy(true); setMsg('')
    try {
      const res = await fetch('/api/admin/payments/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secretKey: testSecret.trim() || undefined }),
      })
      const data = await res.json().catch(() => ({}))
      setMsg(res.ok && data.ok ? 'Key works — Paystack accepted it.' : `Key test failed${data.error ? `: ${data.error}` : ''}`)
    } catch {
      setMsg('Key test failed — network error.')
    } finally { setBusy(false) }
  }

  const rows: Array<{ kind: string; label: string; hint: string; st: PaystackKeyStatus['secret'] | undefined }> = [
    { kind: 'secret', label: 'Secret key (sk_…)', hint: 'Server-side only. Start with your test key (sk_test_…); replace with the live key when you go live.', st: status?.secret },
    { kind: 'public', label: 'Public key (pk_…)', hint: 'Optional — stored for completeness; hosted redirect checkout does not need it.', st: status?.publicKey },
    { kind: 'webhook', label: 'Webhook signing secret (whsec_…)', hint: 'From Paystack dashboard → Developers → API configuration. Newer events are signed with this, not the secret key.', st: status?.webhook },
  ]

  return (
    <section className={`${panel} p-5`} aria-label="Paystack payments">
      <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Wallet className="size-4 text-cyan-300" /> Payments (Paystack)</h3>
      <p className="mt-1 text-xs leading-5 text-slate-400">
        Clients pay by card or Mobile Money through Paystack after a quote is accepted. Keys entered here are encrypted at rest and owner-only
        (two-factor required to change). Environment variables, when set, take precedence over the vault.
        Set this webhook URL in your Paystack dashboard: <span className="font-mono text-cyan-200">/api/payments/paystack/webhook</span> on your domain.
      </p>
      {status && !status.vaultUnlocked && (
        <p role="alert" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs leading-5 text-amber-100">
          AI_ENCRYPTION_KEY is not set, so keys cannot be saved here yet. Add it in Vercel → Settings → Environment Variables, redeploy, or set the PAYSTACK_* env vars instead.
        </p>
      )}
      {msg && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{msg}</p>}
      <div className="mt-4 flex flex-col gap-3">
        {rows.map(({ kind, label, hint, st }) => (
          <div key={kind} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-white">{label}</span>
              {st?.configured
                ? <span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-2 py-0.5 text-[10px] font-bold text-emerald-200">{st.source === 'env' ? 'Env' : 'Saved'} ····{st.last4 || ''}</span>
                : <span className="text-[11px] text-slate-500">Not configured</span>}
              {st?.needsReentry && <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">Needs re-entry (encryption key changed)</span>}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <label>
                <span className={label}>Paste {kind} key</span>
                <input type="password" value={inputs[kind] || ''} onChange={(e) => setInputs((cur) => ({ ...cur, [kind]: e.target.value }))} placeholder={kind === 'webhook' ? 'whsec_…' : kind === 'public' ? 'pk_test_…' : 'sk_test_…'} autoComplete="off" className={`${input} mt-1`} />
              </label>
              <div className="flex items-end">
                <button type="button" disabled={busy || (inputs[kind] || '').trim().length < 10} onClick={() => void saveKey(kind)} className={primaryButton}><Check className="size-4" /> Save key</button>
              </div>
              {st?.source === 'vault' && (
                <div className="flex items-end">
                  <button type="button" disabled={busy} onClick={() => void removeKey(kind)} className={secondaryButton}>Remove saved</button>
                </div>
              )}
            </div>
          </div>
        ))}
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <label>
            <span className={label}>Test a secret key (optional — tests the saved key when empty)</span>
            <input type="password" value={testSecret} onChange={(e) => setTestSecret(e.target.value)} placeholder="sk_test_… or sk_live_…" autoComplete="off" className={`${input} mt-1`} />
          </label>
          <div className="flex items-end">
            <button type="button" disabled={busy} onClick={() => void testKey()} className={secondaryButton}><Check className="size-4" /> Test key</button>
          </div>
        </div>
      </div>
    </section>
  )
}
