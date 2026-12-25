'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { BrandLogo } from '@/components/branding'
import { createClient } from '@/lib/supabase/client'
import { safePath } from '@/lib/safe-path'

function MfaInner() {
  const searchParams = useSearchParams()
  const redirectTo = safePath(searchParams.get('redirectTo'))
  const [factorId, setFactorId] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data, error } = await supabase.auth.mfa.listFactors()
      if (error) {
        setError('Could not load your two-factor settings.')
        setLoading(false)
        return
      }
      const factor = data?.totp?.find((item) => item.status === 'verified')
      if (!factor) {
        setError('Two-factor is not enabled on this account. Return to the dashboard.')
      } else {
        setFactorId(factor.id)
      }
      setLoading(false)
    }
    load()
  }, [])

  const verify = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!factorId) return
    setVerifying(true)
    setError('')
    const supabase = createClient()
    const challenge = await supabase.auth.mfa.challenge({ factorId })
    if (challenge.error || !challenge.data) {
      setError(challenge.error?.message || 'Could not start verification.')
      setVerifying(false)
      return
    }
    const result = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code: code.trim() })
    if (result.error) {
      setError(result.error.message || 'That code did not work. Try the next one.')
      setVerifying(false)
      return
    }
    // Keep the existing idle policy; if none was issued, default 30 minutes.
    let target = redirectTo
    try {
      const response = await fetch(`/api/auth/landing?stay=0&redirectTo=${encodeURIComponent(redirectTo)}`)
      const data = response.ok ? (await response.json()) as { path?: string } : null
      if (data?.path) target = data.path
    } catch {
      // Fall back to the validated redirect.
    }
    window.location.replace(target)
  }

  const signOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.assign('/auth/signin')
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#06121d] px-5 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-white/[0.06] p-8 shadow-2xl shadow-black/30 backdrop-blur-2xl">
        <BrandLogo alt="Gemini Nexus" className="mx-auto size-14 rounded-2xl object-cover" />
        <div className="mt-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-cyan-400/10 text-cyan-300"><ShieldCheck className="size-6" /></span>
          <h1 className="mt-4 text-xl font-bold text-white">Two-factor check</h1>
          <p className="mt-2 text-sm text-slate-400">Enter the six-digit code from your authenticator app.</p>
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}

        {loading ? (
          <p className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-400"><Loader2 className="size-4 animate-spin" /> Loading…</p>
        ) : factorId ? (
          <form onSubmit={verify} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-slate-400" htmlFor="mfa-code">Authenticator code</label>
            <div className="relative">
              <KeyRound className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-500" />
              <input
                id="mfa-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                className="h-12 w-full rounded-xl border border-white/10 bg-white/5 pl-12 pr-4 text-lg tracking-[.4em] text-white outline-none focus:border-cyan-500/50"
                placeholder="000000"
              />
            </div>
            <button type="submit" disabled={verifying || code.length !== 6} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 text-sm font-bold text-[#06121d] transition hover:bg-cyan-300 disabled:opacity-50">
              {verifying && <Loader2 className="size-4 animate-spin" />} Verify and continue
            </button>
            <button type="button" onClick={signOut} className="h-11 w-full text-xs font-semibold text-slate-400 hover:text-white">Sign out</button>
          </form>
        ) : (
          <button type="button" onClick={() => window.location.assign('/dashboard')} className="mt-6 h-12 w-full rounded-xl border border-white/15 text-sm font-semibold text-white hover:bg-white/5">Back to dashboard</button>
        )}
      </div>
    </main>
  )
}

export default function MfaPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#06121d]" />}>
      <MfaInner />
    </Suspense>
  )
}
