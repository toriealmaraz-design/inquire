'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Blockers = { openTickets: number; unpaidGhs: number }
type Preflight = { canDelete: boolean; blockers: Blockers; reasons: string[] }

const panel = 'rounded-3xl border border-white/15 bg-white/[0.075] p-5 shadow-2xl shadow-black/20 sm:p-6'
const dangerButton = 'inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-500 px-5 text-sm font-bold text-white transition hover:bg-rose-400 disabled:opacity-50'

/**
 * Self-service account deletion (Group 2), available inside the app.
 * Offers the data download first, explains blockers in plain language, and
 * only then allows the typed confirmation.
 */
export function AccountDeletePanel() {
  const router = useRouter()
  const [preflight, setPreflight] = useState<Preflight | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/account/delete')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not check your account.')
      setPreflight(data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not check your account.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const deleteAccount = async () => {
    if (busy || confirmText !== 'DELETE') return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: confirmText }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not delete your account.')
      // The server has ended all sessions; clear this browser too.
      await createClient().auth.signOut().catch(() => null)
      router.push('/auth/signin')
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete your account.')
      setBusy(false)
      void load()
    }
  }

  const canDelete = !!preflight?.canDelete && confirmText === 'DELETE'

  return (
    <section className={`${panel} border-rose-300/25`} aria-labelledby="delete-account-title">
      <h2 id="delete-account-title" className="flex items-center gap-2 text-base font-bold text-white">
        <Trash2 className="size-4 text-rose-300" /> Delete my account
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
        Closing your account anonymizes your profile and payout destination, ends every signed-in session, and
        unlinks you from tickets. Financial amounts and audit records the business must keep are retained with
        your personal details removed.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <a
          href="/api/account/export"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-bold text-cyan-100 transition hover:border-cyan-300/50"
        >
          <Download className="size-4" /> Download my data first
        </a>
        <span className="text-xs text-slate-400">A JSON file with your profile, roles and payout history.</span>
      </div>

      {loading ? (
        <p className="mt-5 text-sm text-slate-400" role="status">Checking whether anything blocks deletion…</p>
      ) : error ? (
        <p className="mt-5 text-sm text-rose-300" role="alert">{error}</p>
      ) : preflight && !preflight.canDelete ? (
        <div className="mt-5 rounded-2xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm leading-6 text-amber-100" role="alert">
          <p className="font-bold">Your account can’t be deleted yet:</p>
          <ul className="mt-1 list-disc pl-5">
            {preflight.reasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
          <p className="mt-2 text-amber-200/90">Once those are cleared, this page will let you close the account.</p>
        </div>
      ) : (
        <div className="mt-5">
          <label htmlFor="delete-confirm" className="block text-xs font-semibold text-slate-300">
            Type DELETE to confirm this closes your account for good
          </label>
          <input
            id="delete-confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            autoComplete="off"
            className="mt-1 h-12 w-full max-w-xs rounded-xl border border-white/10 bg-white/5 px-4 font-mono text-sm text-white outline-none placeholder:text-slate-500 focus:border-rose-400/60"
          />
          <div className="mt-3">
            <button type="button" onClick={() => void deleteAccount()} disabled={!canDelete || busy} className={dangerButton}>
              <Trash2 className="size-4" /> {busy ? 'Deleting your account…' : 'Delete my account'}
            </button>
          </div>
        </div>
      )}
      {preflight?.canDelete && error === '' && !loading && (
        <p className="mt-4 text-xs leading-5 text-slate-400">
          Nothing blocks deletion: no open tickets assigned to you and no unpaid earnings waiting.
        </p>
      )}
    </section>
  )
}
