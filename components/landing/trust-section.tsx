'use client'

import { ShieldCheck } from 'lucide-react'
import { CONTAINER, EYEBROW, SECTION } from './styles'

export function TrustSection({ onOpenProof }: { onOpenProof: () => void }) {
  return (
    <section className={`landing-reveal ${SECTION}`} aria-labelledby="trust-title">
      <div className={`${CONTAINER} space-y-10`}>
        <div className="landing-glass landing-frame rounded-2xl p-6 sm:p-8">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className={EYEBROW}>Confidentiality Protocol</p>
              <h2 id="trust-title" className="mt-3 font-display text-3xl font-bold tracking-[-0.02em] text-landing-ink [text-wrap:balance] sm:text-4xl">
                Anonymized by default.
              </h2>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-landing-green/25 bg-landing-green/[0.08] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-landing-green shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Verified intake
              </span>
            </div>
            <div className="lg:col-span-7">
              <p className="text-sm leading-relaxed text-landing-muted">
                Unlike open directories, Gemini Nexus strips personal identifiers before routing briefs.
                Files are deleted 7 days after your ticket closes, and campus referrals (
                <code className="rounded bg-landing-bg px-1.5 py-0.5 font-mono text-xs text-landing-cyan">?ref=</code>
                ) never inflate your quote.
              </p>
            </div>
          </div>
        </div>

        <div>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h3 className="font-display text-xl font-bold tracking-tight text-landing-ink">Verified student reviews</h3>
              <p className="mt-1 text-xs leading-relaxed text-landing-muted">
                No fabricated testimonials—approved ticket ratings appear here after sign-off.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenProof}
              className="self-start text-sm font-medium text-landing-muted transition duration-200 hover:text-landing-cyan sm:self-auto"
            >
              View proof samples
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="rounded-xl border border-dashed border-landing-line bg-landing-surface/40 p-6">
                <p className="text-sm font-medium text-landing-muted">Approved review appears here</p>
                <p className="mt-1.5 text-xs leading-relaxed text-landing-subtle">
                  Shown only after a real ticket rating is approved.
                </p>
                <p className="mt-5 font-mono text-xs text-landing-subtle/80">Rating and first name</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
