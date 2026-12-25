'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { BrandLogo } from '@/components/branding'

export default function SetPasswordPage() {
  const router = useRouter()
  const [ready, setReady] = useState<boolean | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => setReady(!!data.user)).catch(() => setReady(false))
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (password.length < 8) { setError('Use at least 8 characters for your new password.'); return }
    if (password !== confirm) { setError('Those passwords do not match.'); return }
    setBusy(true)
    setError('')
    try {
      const supabase = createClient()
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw new Error('change_failed')
      // End every other session for this account, then this one locally.
      await fetch('/api/auth/reset-complete', { method: 'POST' }).catch(() => null)
      await supabase.auth.signOut()
      router.push('/auth/signin?reset=done')
      router.refresh()
    } catch {
      setError('We could not change your password. Please open your reset link again and try once more.')
      setBusy(false)
    }
  }

  const field = 'h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500/50'

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#06121d] px-5 py-10">
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-white/[0.06] p-8 shadow-2xl shadow-black/30">
        <div className="text-center">
          <BrandLogo alt="Gemini Nexus" className="mx-auto size-16 rounded-2xl object-cover" />
          <h1 className="mt-5 text-2xl font-bold text-white">Set a new password</h1>
          <p className="mt-2 text-sm text-slate-400">Choose a new password. Every other signed-in session will be signed out.</p>
        </div>

        {ready === null ? (
          <p className="mt-6 text-center text-sm text-slate-400" role="status">Checking your reset link…</p>
        ) : !ready ? (
          <div className="mt-6 rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-sm leading-6 text-amber-100" role="alert">
            <p>This reset link has expired or was already used.</p>
            <p className="mt-2">Go to sign-in, enter your email, and choose “Forgot your password?” to get a fresh link. Open that link on any device — it works once.</p>
            <a href="/auth/signin" className="mt-3 inline-flex min-h-11 items-center font-semibold text-cyan-200 underline">Back to sign-in</a>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}
            <div>
              <label htmlFor="new-password" className="block text-xs font-semibold text-slate-300">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required className={`${field} mt-1`} />
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-xs font-semibold text-slate-300">Confirm new password</label>
              <input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required className={`${field} mt-1`} />
            </div>
            <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center rounded-xl bg-cyan-500 text-sm font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50">
              {busy ? 'Changing your password…' : 'Change password'}
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
