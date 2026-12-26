'use client'

import { CONTAINER, EYEBROW, SECTION } from './styles'

type WorkflowSectionProps = {
  onStartBrief: () => void
  onLaneStep: () => void
  onQuoteStep: () => void
  onOpenProof: () => void
}

export function WorkflowSection({ onStartBrief, onLaneStep, onQuoteStep, onOpenProof }: WorkflowSectionProps) {
  const steps = [
    {
      number: '01',
      hint: 'Brief received',
      title: 'Brief received',
      description: 'One-question-at-a-time intake with auto-saved drafts and zero personal phone exposure.',
      action: onStartBrief,
      ariaLabel: 'Brief received: open the Start a brief popup',
    },
    {
      number: '02',
      hint: 'Specialist routing',
      title: 'Specialist routing',
      description: 'Your scope is anonymized and assigned to a verified specialist in your lane.',
      action: onLaneStep,
      ariaLabel: 'Specialist routing: open the brief popup at lane selection',
    },
    {
      number: '03',
      hint: 'Quote confirmation',
      title: 'Quote confirmation',
      description: 'Confirm your GHS quote first, then pay via Paystack (card or Mobile Money) only when ready.',
      action: onQuoteStep,
      ariaLabel: 'Quote confirmation: jump to the GHS estimator',
    },
  ]

  return (
    <section id="how-it-works" className={`landing-reveal ${SECTION}`} aria-labelledby="how-it-works-title">
      <div className={CONTAINER}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className={EYEBROW}>Workflow</p>
            <h2 id="how-it-works-title" className="mt-3 font-display text-3xl font-bold tracking-[-0.02em] text-landing-ink [text-wrap:balance] sm:text-4xl">
              How it works
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenProof}
            className="self-start text-sm font-medium text-landing-muted transition duration-200 hover:text-landing-cyan sm:self-auto"
          >
            Inspect anonymized proof samples
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {steps.map((step, idx) => {
            const tone =
              idx === 0
                ? 'bg-[var(--c4)] text-[var(--ink)] border-[rgba(12,71,90,0.12)]'
                : idx === 1
                  ? 'bg-[var(--c5)] text-[var(--ink)] border-[rgba(12,71,90,0.10)]'
                  : 'bg-[var(--c2)] text-white border-[rgba(255,255,255,0.16)]'
            const hint = idx === 2 ? 'text-white/75' : 'text-[var(--c1)]/75'
            const body = idx === 2 ? 'text-white/90' : 'text-[#0C475A]'
            const chip = idx === 2 ? 'border-white/25 bg-white/10 text-white' : 'border-[rgba(12,71,90,0.18)] bg-white/35 text-[var(--ink)]'
            return (
            <article key={step.number} className={`landing-lane group relative rounded-[20px] border p-5 sm:p-6 ${tone}`}>
              <button
                type="button"
                onClick={step.action}
                aria-label={step.ariaLabel}
                className="absolute inset-0 z-10 rounded-[20px]"
              />
              <div className="flex items-center justify-between gap-3">
                <span className={`flex size-8 items-center justify-center rounded-lg border font-mono text-xs font-semibold ${chip}`}>
                  {step.number}
                </span>
                <span className={`text-xs font-medium transition ${hint}`}>
                  {step.hint}
                </span>
              </div>
              <h3 className={`mt-4 font-display text-base font-semibold ${idx === 2 ? 'text-white' : 'text-[var(--ink)]'}`}>
                {step.title}
              </h3>
              <p className={`mt-1.5 text-sm leading-relaxed ${body}`}>{step.description}</p>
            </article>
          )})}
        </div>
      </div>
    </section>
  )
}
