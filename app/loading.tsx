// Branded loading screen shown during route transitions and while pages suspend.
// Uses the LogoTraceLoader component to trace the Gemini Nexus logo, then resolve
"use client"
// into the filled logo mark when loading completes.
import { LogoTraceLoader } from '@/components/LogoTraceLoader'

export default function Loading() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-[#06121d]">
      <div className="relative flex size-24 items-center justify-center">
        <LogoTraceLoader
          loading={true}
          isComplete={false}
          size={48}
          strokeWidth={24}
          loopDurationSeconds={1.2}
          fillFadeSeconds={0.4}
          ariaLabel="Gemini Nexus loading"
          onDone={() => {}}
        />
      </div>
      <p className="text-xs font-semibold uppercase tracking-[.3em] text-slate-500 mt-4">Loading…</p>
    </div>
  )
}
