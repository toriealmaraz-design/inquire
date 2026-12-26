'use client'

import { useEffect } from 'react'
import { logError } from '@/lib/log'

/**
 * Route error boundary (Group 4): plain sentence-case copy, a retry action,
 * and the Next error digest as the support reference when present.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    logError('Page error:')
  }, [error])

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--c1)] px-5 py-10 text-[var(--ice)]">
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-white/[0.06] p-8 text-center shadow-2xl shadow-black/30">
        <h1 className="text-2xl font-bold tracking-tight">Something went wrong</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          That page hit a problem on our side. Please try again — your saved work in this browser is not affected.
        </p>
        {error.digest && <p className="mt-3 text-xs text-slate-400">Reference: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center rounded-xl bg-cyan-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-cyan-300"
          >
            Try again
          </button>
          <a href="/" className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-5 text-sm font-bold text-slate-100 transition hover:border-cyan-300/50">
            Go to the home page
          </a>
        </div>
      </div>
    </main>
  )
}
